'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSpeechRecognition } from '@/hooks/useSpeechRecognition';
import {
  BRAVO_AI_WAKE_HINT,
  detectBravoAiWakeWord,
} from '@/lib/clinivoice-wake-word';
import {
  extractVoiceNavigation,
  VOICE_NAV_ACK,
  VOICE_NAV_HINT,
} from '@/lib/clinivoice-voice-commands';
import {
  isLikelyAssistantEcho,
  parseBirthWeightFromSpeech,
  parseChildProfileFromSpeech,
  parseDateOfBirthFromSpeech,
  parseNameFromSpeech,
  parseSexFromSpeech,
} from '@/lib/parse-child-voice';
import { getStoredUser } from '@/lib/api';
import {
  buildBravoAiChildCaptureIntro,
  buildBravoAiWakeGreeting,
} from '@/lib/bravo-ai-phrases';
import { RECOGNITION_LANGUAGE_OPTIONS, getVoiceInputBlockedReason } from '@/lib/speech-recognition';
import { speakText, stopSpeaking } from '@/lib/speech-synthesis';

type VoiceFieldKey = 'full_name' | 'date_of_birth' | 'sex' | 'birth_weight_kg';

interface VoiceStep {
  key: VoiceFieldKey;
  label: string;
  prompt: string;
  spokenPrompt: string;
  placeholder: string;
  optional?: boolean;
  inputType?: 'text' | 'date' | 'select' | 'number';
  options?: Array<{ value: string; label: string }>;
  parse: (transcript: string) => string | null;
}

const VOICE_STEPS: VoiceStep[] = [
  {
    key: 'full_name',
    label: 'Full name',
    prompt: "Say the child's full name.",
    spokenPrompt: "Could you tell me the child's full name?",
    placeholder: 'e.g. Loise Chuma',
    inputType: 'text',
    parse: (transcript) => {
      const name = parseNameFromSpeech(transcript);
      return name.length >= 2 ? name : null;
    },
  },
  {
    key: 'date_of_birth',
    label: 'Date of birth',
    prompt: 'Say the date of birth.',
    spokenPrompt: 'What is the date of birth?',
    placeholder: 'e.g. 29 June 2026',
    inputType: 'date',
    parse: parseDateOfBirthFromSpeech,
  },
  {
    key: 'sex',
    label: 'Sex',
    prompt: 'Say boy or girl.',
    spokenPrompt: 'Is the child a boy or a girl?',
    placeholder: 'Male or female',
    inputType: 'select',
    options: [
      { value: 'male', label: 'Male' },
      { value: 'female', label: 'Female' },
    ],
    parse: parseSexFromSpeech,
  },
  {
    key: 'birth_weight_kg',
    label: 'Birth weight (kg)',
    prompt: 'Say the birth weight in kilograms, or skip.',
    spokenPrompt:
      'Do you know the birth weight in kilograms? You can skip this if not.',
    placeholder: 'e.g. 3.2',
    optional: true,
    inputType: 'number',
    parse: parseBirthWeightFromSpeech,
  },
];

const STEP_SPOKEN_CONFIRM: Record<VoiceFieldKey, (value: string) => string> = {
  full_name: (value) => `Thanks. I've noted the name as ${value}.`,
  date_of_birth: (value) => `Got it. Date of birth is ${value}.`,
  sex: (value) =>
    value === 'female' ? "Okay, recorded as a girl." : "Okay, recorded as a boy.",
  birth_weight_kg: (value) => `Thanks. Birth weight is ${value} kilograms.`,
};

type SessionMode = 'wake' | 'conversation' | 'manual';

export type ChildVoiceCapture = Partial<Record<VoiceFieldKey, string>>;

export function ChildProfileVoiceAssist({
  onApply,
  onCancel,
}: {
  onApply: (fields: ChildVoiceCapture) => void;
  onCancel: () => void;
}) {
  const speech = useSpeechRecognition('en-ZW');
  const stopListeningRef = useRef(speech.stopListening);
  stopListeningRef.current = speech.stopListening;

  const [stepIndex, setStepIndex] = useState(0);
  const [captured, setCaptured] = useState<ChildVoiceCapture>({});
  const [draftValue, setDraftValue] = useState('');
  const [wakeWordEnabled, setWakeWordEnabled] = useState(true);
  const [sessionMode, setSessionMode] = useState<SessionMode>('wake');
  const [assistantStatus, setAssistantStatus] = useState(BRAVO_AI_WAKE_HINT);
  const [speaking, setSpeaking] = useState(false);
  const [autoAdvance, setAutoAdvance] = useState(true);
  const [voiceBlockedReason, setVoiceBlockedReason] = useState<string | null>(null);

  const sessionModeRef = useRef(sessionMode);
  const stepIndexRef = useRef(stepIndex);
  const draftValueRef = useRef(draftValue);
  const capturedRef = useRef(captured);
  const startListeningRef = useRef(speech.startListening);
  const stopListeningFnRef = useRef(speech.stopListening);
  const resetTranscriptRef = useRef(speech.resetTranscript);
  startListeningRef.current = speech.startListening;
  stopListeningFnRef.current = speech.stopListening;
  resetTranscriptRef.current = speech.resetTranscript;

  const lastSpokenRef = useRef('');
  const echoGuardUntilRef = useRef(0);
  const captureEpochRef = useRef(0);
  const wakeHandledRef = useRef(false);
  const autoConfirmTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const processingRef = useRef(false);

  const ensureListening = useCallback(
    (reset = false) => {
      if (!speech.supported || voiceBlockedReason) return;
      startListeningRef.current({ reset });
    },
    [speech.supported, voiceBlockedReason],
  );

  const resumeCaptureListening = useCallback(async (reset = true) => {
    if (sessionModeRef.current === 'wake') return;

    captureEpochRef.current += 1;
    const epoch = captureEpochRef.current;
    const delays = reset ? [700, 400, 600] : [300, 400];

    for (let attempt = 0; attempt < delays.length; attempt += 1) {
      if (captureEpochRef.current !== epoch) return;
      await new Promise((resolve) => setTimeout(resolve, delays[attempt]));
      if (captureEpochRef.current !== epoch) return;
      ensureListening(reset && attempt === 0);
      await new Promise((resolve) => setTimeout(resolve, 200));
    }

    echoGuardUntilRef.current = Date.now() + 1200;
  }, [ensureListening]);

  sessionModeRef.current = sessionMode;
  stepIndexRef.current = stepIndex;
  draftValueRef.current = draftValue;
  capturedRef.current = captured;

  const step = VOICE_STEPS[stepIndex];
  const isLastStep = stepIndex === VOICE_STEPS.length - 1;

  const parsedPreview = useMemo(() => {
    if (!speech.transcript.trim()) return null;
    return step.parse(speech.transcript);
  }, [speech.transcript, step]);

  const clearAutoConfirmTimer = useCallback(() => {
    if (!autoConfirmTimerRef.current) return;
    clearTimeout(autoConfirmTimerRef.current);
    autoConfirmTimerRef.current = null;
  }, []);

  const speakAssistant = useCallback(
    async (
      text: string,
      options?: { resumeListening?: boolean | { reset?: boolean } },
    ) => {
      lastSpokenRef.current = text;
      stopListeningFnRef.current();
      setSpeaking(true);
      setAssistantStatus(text);
      try {
        await speakText(text, { lang: speech.lang });
      } catch {
        // Speech output is optional; continue with capture.
      } finally {
        setSpeaking(false);
        if (!options?.resumeListening) return;

        const reset =
          typeof options.resumeListening === 'object'
            ? options.resumeListening.reset !== false
            : false;
        await resumeCaptureListening(reset);
        if (sessionModeRef.current !== 'wake') {
          setAssistantStatus(VOICE_STEPS[stepIndexRef.current].prompt);
        }
      }
    },
    [resumeCaptureListening, speech.lang],
  );

  const applyCapture = useCallback(
    (fields: ChildVoiceCapture) => {
      onApply(fields);
    },
    [onApply],
  );

  const startWakeListening = useCallback(() => {
    captureEpochRef.current += 1;
    wakeHandledRef.current = false;
    processingRef.current = false;
    echoGuardUntilRef.current = 0;
    setSessionMode('wake');
    setAssistantStatus(BRAVO_AI_WAKE_HINT);
    resetTranscriptRef.current();
    setDraftValue('');
    ensureListening(true);
  }, [ensureListening]);

  const beginStep = useCallback(
    async (mode: SessionMode = 'conversation') => {
      setSessionMode(mode);
      resetTranscriptRef.current();
      setDraftValue('');
      ensureListening(true);
      setAssistantStatus(step.prompt);
    },
    [ensureListening, step.prompt],
  );

  const speakingRef = useRef(false);
  speakingRef.current = speaking;

  const confirmStep = useCallback(
    async (options?: { auto?: boolean; voiceNav?: boolean }) => {
      if (processingRef.current) return;
      const currentStep = VOICE_STEPS[stepIndexRef.current];
      const value = draftValueRef.current.trim();
      if (!value && !currentStep.optional) {
        if (options?.voiceNav) {
          await speakAssistant(
            `Please provide ${currentStep.label.toLowerCase()} first, or say it then next.`,
            { resumeListening: { reset: false } },
          );
          return;
        }
        if (!options?.auto) {
          speech.setError(
            `Please confirm ${currentStep.label.toLowerCase()} before continuing.`,
          );
        }
        return;
      }

      processingRef.current = true;
      clearAutoConfirmTimer();
      speech.stopListening();

      const nextCaptured = value
        ? { ...capturedRef.current, [currentStep.key]: value }
        : capturedRef.current;
      setCaptured(nextCaptured);
      capturedRef.current = nextCaptured;

      const lastStep = stepIndexRef.current === VOICE_STEPS.length - 1;
      if (options?.voiceNav) {
        await speakAssistant(
          lastStep ? VOICE_NAV_ACK.apply : VOICE_NAV_ACK.next,
        );
      } else if (value && currentStep.key in STEP_SPOKEN_CONFIRM) {
        await speakAssistant(STEP_SPOKEN_CONFIRM[currentStep.key](value));
      }

      if (lastStep) {
        setAssistantStatus('Details captured. Review the form before saving.');
        applyCapture(nextCaptured);
        processingRef.current = false;
        return;
      }

      const nextIndex = stepIndexRef.current + 1;
      const nextStep = VOICE_STEPS[nextIndex];
      setStepIndex(nextIndex);
      stepIndexRef.current = nextIndex;
      speech.resetTranscript();
      setDraftValue('');
      draftValueRef.current = '';

      await speakAssistant(nextStep.spokenPrompt, {
        resumeListening: { reset: true },
      });
      setSessionMode('conversation');
      setAssistantStatus(nextStep.prompt);
      processingRef.current = false;
    },
    [applyCapture, clearAutoConfirmTimer, speakAssistant, speech],
  );

  const activateFromWakeWord = useCallback(
    async (remainder: string) => {
      if (wakeHandledRef.current || processingRef.current) return;
      wakeHandledRef.current = true;
      processingRef.current = true;
      clearAutoConfirmTimer();
      speech.stopListening();

      const parsedProfile = parseChildProfileFromSpeech(remainder);
      const parsedCount = Object.keys(parsedProfile).length;

      const greeting = buildBravoAiWakeGreeting(getStoredUser()?.fullName);
      const intro = buildBravoAiChildCaptureIntro();

      if (parsedCount >= 2) {
        const merged = { ...parsedProfile };
        setCaptured(merged);
        capturedRef.current = merged;
        setAssistantStatus(
          'I captured several details from your request. Review the form before saving.',
        );
        await speakAssistant(
          `${greeting} ${intro} I've captured several details already. Please review the form before saving.`,
        );
        applyCapture(merged);
        processingRef.current = false;
        return;
      }

      if (parsedProfile.full_name) {
        setCaptured({ full_name: parsedProfile.full_name });
        capturedRef.current = { full_name: parsedProfile.full_name };
        setDraftValue(parsedProfile.full_name);
        draftValueRef.current = parsedProfile.full_name;
        setStepIndex(1);
        stepIndexRef.current = 1;
        const nextStep = VOICE_STEPS[1];
        await speakAssistant(
          `${greeting} ${intro} I heard the name ${parsedProfile.full_name}. ${nextStep.spokenPrompt}`,
          { resumeListening: { reset: true } },
        );
        setSessionMode('conversation');
        setAssistantStatus(nextStep.prompt);
        processingRef.current = false;
        return;
      }

      const firstStep = VOICE_STEPS[0];
      setStepIndex(0);
      stepIndexRef.current = 0;
      setSessionMode('conversation');
      setAssistantStatus(firstStep.prompt);
      await speakAssistant(`${greeting} ${intro}`, { resumeListening: false });
      await speakAssistant(firstStep.spokenPrompt, {
        resumeListening: { reset: true },
      });
      processingRef.current = false;
    },
    [applyCapture, clearAutoConfirmTimer, speakAssistant, speech],
  );

  const goBack = useCallback(
    async (options?: { voiceNav?: boolean }) => {
      speech.stopListening();
      stopSpeaking();
      clearAutoConfirmTimer();
      if (stepIndexRef.current === 0) {
        if (options?.voiceNav) {
          await speakAssistant(VOICE_NAV_ACK.cancel);
        }
        onCancel();
        return;
      }

      const previousIndex = stepIndexRef.current - 1;
      const previousStep = VOICE_STEPS[previousIndex];
      setStepIndex(previousIndex);
      stepIndexRef.current = previousIndex;
      const previousValue = capturedRef.current[previousStep.key] || '';
      setDraftValue(previousValue);
      draftValueRef.current = previousValue;
      speech.resetTranscript();
      setSessionMode(wakeWordEnabled ? 'conversation' : 'manual');
      if (options?.voiceNav) {
        await speakAssistant(
          `${VOICE_NAV_ACK.previous} ${previousStep.spokenPrompt}`,
          { resumeListening: { reset: true } },
        );
      } else {
        speech.startListening({ reset: true });
      }
      setAssistantStatus(previousStep.prompt);
    },
    [clearAutoConfirmTimer, onCancel, speakAssistant, speech, wakeWordEnabled],
  );

  const applyFieldParse = useCallback((combinedText: string) => {
    const currentStep = VOICE_STEPS[stepIndexRef.current];
    const trimmed = combinedText.trim();
    if (!trimmed) return;
    if (Date.now() < echoGuardUntilRef.current) return;
    if (isLikelyAssistantEcho(trimmed, lastSpokenRef.current)) return;

    if (currentStep.key === 'full_name') {
      const name = parseNameFromSpeech(trimmed);
      if (name.length >= 2) {
        setDraftValue(name);
        draftValueRef.current = name;
        return;
      }

      const words = trimmed
        .split(/\s+/)
        .map((part) => part.replace(/[^a-zA-Z'-]/g, ''))
        .filter((part) => part.length >= 2);
      if (words.length >= 1) {
        const fallback = words
          .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
          .join(' ');
        setDraftValue(fallback);
        draftValueRef.current = fallback;
      }
      return;
    }

    const parsed = currentStep.parse(trimmed);
    if (parsed) {
      setDraftValue(parsed);
      draftValueRef.current = parsed;
    }
  }, []);

  const handleVoiceNavigation = useCallback(
    async (
      command: 'next' | 'previous' | 'skip' | 'apply' | 'cancel',
      content: string,
    ) => {
      if (processingRef.current || speakingRef.current) return;

      clearAutoConfirmTimer();
      speech.stopListening();

      if (content) {
        applyFieldParse(content);
      }

      const currentStep = VOICE_STEPS[stepIndexRef.current];

      if (command === 'cancel') {
        await speakAssistant(VOICE_NAV_ACK.cancel);
        onCancel();
        return;
      }

      if (command === 'previous') {
        await goBack({ voiceNav: true });
        return;
      }

      if (command === 'skip') {
        if (!currentStep.optional) {
          await speakAssistant('This step cannot be skipped.', {
            resumeListening: { reset: false },
          });
          return;
        }
        await speakAssistant(VOICE_NAV_ACK.skip);
        await confirmStep({ voiceNav: true });
        return;
      }

      await confirmStep({ voiceNav: command === 'apply' || command === 'next' });
    },
    [
      applyFieldParse,
      clearAutoConfirmTimer,
      confirmStep,
      goBack,
      onCancel,
      speakAssistant,
      speech,
    ],
  );

  useEffect(() => {
    setVoiceBlockedReason(getVoiceInputBlockedReason());
  }, []);

  useEffect(() => {
    return () => {
      clearAutoConfirmTimer();
      stopListeningRef.current();
      stopSpeaking();
    };
  }, [clearAutoConfirmTimer]);

  useEffect(() => {
    if (voiceBlockedReason) return;
    if (!speech.supported || !wakeWordEnabled) return;
    if (wakeHandledRef.current) return;
    startWakeListening();
  }, [speech.supported, voiceBlockedReason, wakeWordEnabled, startWakeListening]);

  useEffect(() => {
    if (!speech.supported || !wakeWordEnabled || sessionMode !== 'wake' || speaking) {
      return undefined;
    }

    const wakeWatchdog = window.setInterval(() => {
      if (
        sessionModeRef.current !== 'wake' ||
        speakingRef.current ||
        wakeHandledRef.current ||
        processingRef.current
      ) {
        return;
      }
      if (!speech.listening) {
        ensureListening(false);
      }
    }, 1200);

    return () => window.clearInterval(wakeWatchdog);
  }, [
    ensureListening,
    sessionMode,
    speaking,
    speech.listening,
    speech.supported,
    wakeWordEnabled,
  ]);

  useEffect(() => {
    if (sessionMode === 'wake' || speaking) return undefined;

    const captureWatchdog = window.setInterval(() => {
      if (
        sessionModeRef.current === 'wake' ||
        speakingRef.current ||
        processingRef.current
      ) {
        return;
      }
      if (!speech.listening) {
        void resumeCaptureListening(false);
      }
    }, 2500);

    return () => window.clearInterval(captureWatchdog);
  }, [resumeCaptureListening, sessionMode, speaking, speech.listening]);

  useEffect(() => {
    speech.setOnTranscriptChange(({ finalChunk, combinedText, interimChunk }) => {
      if (sessionModeRef.current === 'wake') {
        const wake = detectBravoAiWakeWord(combinedText);
        if (wake.detected) {
          void activateFromWakeWord(wake.remainder);
        }
        return;
      }

      if (sessionModeRef.current !== 'conversation' && sessionModeRef.current !== 'manual') {
        return;
      }

      const heard = combinedText.trim();
      if (heard && Date.now() >= echoGuardUntilRef.current) {
        if (!isLikelyAssistantEcho(heard, lastSpokenRef.current)) {
          applyFieldParse(heard);
        }
      }

      const navigation = extractVoiceNavigation(heard);
      if (finalChunk.trim() && navigation.command) {
        void handleVoiceNavigation(navigation.command, navigation.content);
        return;
      }

      if (interimChunk.trim() && !finalChunk.trim()) {
        applyFieldParse(heard);
      }

      if (!autoAdvance || !finalChunk.trim()) return;
      const currentStep = VOICE_STEPS[stepIndexRef.current];
      const value = draftValueRef.current.trim();
      if (!value && !currentStep.optional) return;

      clearAutoConfirmTimer();
      autoConfirmTimerRef.current = setTimeout(() => {
        void confirmStep({ auto: true });
      }, 1500);
    });

    return () => {
      speech.setOnTranscriptChange(null);
    };
  }, [
    activateFromWakeWord,
    applyFieldParse,
    autoAdvance,
    clearAutoConfirmTimer,
    confirmStep,
    handleVoiceNavigation,
    speech,
  ]);

  useEffect(() => {
    if (parsedPreview) {
      setDraftValue(parsedPreview);
      return;
    }
    if (step.key === 'full_name' && speech.transcript.trim()) {
      setDraftValue(parseNameFromSpeech(speech.transcript));
    }
  }, [parsedPreview, speech.transcript, step.key]);

  function handleManualListen() {
    wakeHandledRef.current = true;
    setSessionMode('manual');
    void beginStep('manual');
  }

  function skipStep() {
    if (!step.optional) return;
    void confirmStep();
  }

  if (!speech.supported) {
    return (
      <div className="voice-assist">
        <p className="error">
          Voice input is not supported in this browser. Use Chrome on desktop or
          Android, or continue with the form.
        </p>
        <button className="btn secondary" type="button" onClick={onCancel}>
          Back to form
        </button>
      </div>
    );
  }

  if (voiceBlockedReason) {
    return (
      <div className="voice-assist">
        <p className="error">{voiceBlockedReason}</p>
        <p className="muted">
          Voice needs a secure connection. Enable HTTPS on this server (for example
          with nginx and Let&apos;s Encrypt), or use the form tab to enter details
          manually.
        </p>
        <button className="btn secondary" type="button" onClick={onCancel}>
          Back to form
        </button>
      </div>
    );
  }

  return (
    <div className="voice-assist">
      <div className="voice-assist-header">
        <div>
          <h3>Voice assist</h3>
          <p className="muted">
            Step {stepIndex + 1} of {VOICE_STEPS.length}: {step.label}
          </p>
        </div>
        <label className="field" style={{ minWidth: 220 }}>
          <span className="label">Recognition language</span>
          <select
            className="input"
            value={speech.lang}
            disabled={speech.listening || speaking}
            onChange={(event) => speech.setLang(event.target.value)}
          >
            {RECOGNITION_LANGUAGE_OPTIONS.map((option) => (
              <option key={option.code} value={option.code}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div
        className={`voice-assist-prompt ${
          sessionMode === 'wake' ? 'voice-assist-prompt--wake' : ''
        }`}
      >
        <p className="voice-assist-status">
          {speaking ? 'Bravo Ai is speaking…' : assistantStatus}
        </p>
        {sessionMode === 'wake' ? (
          <p className="muted">
            Listening for <strong>Hey Bravo Ai</strong> or{' '}
            <strong>Hie Bravo Ai</strong>.
          </p>
        ) : (
          <>
            <p className="muted">{step.placeholder}</p>
            <p className="muted">
              {speaking
                ? 'Wait for Bravo Ai to finish, then speak your answer.'
                : VOICE_NAV_HINT}
            </p>
          </>
        )}
      </div>

      <div className="voice-assist-options">
        <label className="voice-assist-toggle">
          <input
            checked={wakeWordEnabled}
            type="checkbox"
            onChange={(event) => {
              const enabled = event.target.checked;
              setWakeWordEnabled(enabled);
              if (enabled) {
                startWakeListening();
              } else {
                speech.stopListening();
                setSessionMode('manual');
                setAssistantStatus(step.prompt);
              }
            }}
          />
          <span>Listen for Hey / Hie Bravo Ai</span>
        </label>
        <label className="voice-assist-toggle">
          <input
            checked={autoAdvance}
            type="checkbox"
            onChange={(event) => setAutoAdvance(event.target.checked)}
          />
          <span>Auto-continue after you stop speaking</span>
        </label>
      </div>

      <div className="voice-assist-actions">
        {sessionMode === 'wake' ? (
          <button
            className="btn secondary"
            type="button"
            onClick={() => {
              wakeHandledRef.current = true;
              void activateFromWakeWord('');
            }}
          >
            Start without wake word
          </button>
        ) : (
          <button
            className="btn"
            type="button"
            disabled={speaking}
            onClick={() =>
              speech.listening ? speech.stopListening() : handleManualListen()
            }
          >
            {speech.listening ? 'Stop listening' : 'Start listening'}
          </button>
        )}
        {step.optional && sessionMode !== 'wake' ? (
          <button className="btn secondary" type="button" onClick={skipStep}>
            Skip
          </button>
        ) : null}
        {sessionMode !== 'wake' && speech.listening && !speaking ? (
          <span className="voice-assist-live">
            Listening now — say the {step.label.toLowerCase()}
          </span>
        ) : null}
        {sessionMode !== 'wake' && !speech.listening && !speaking ? (
          <span className="muted">Microphone paused — tap Start listening</span>
        ) : null}
        {sessionMode === 'wake' && speech.listening ? (
          <span className="voice-assist-live">
            Listening for Hey / Hie Bravo Ai…
          </span>
        ) : null}
        {sessionMode === 'wake' && !speech.listening && !speaking ? (
          <span className="muted">Wake microphone paused — tap Start without wake word</span>
        ) : null}
      </div>

      <div className="voice-assist-transcript">
        <label className="label" htmlFor="voice-transcript">
          Heard
        </label>
        <textarea
          id="voice-transcript"
          className="input"
          rows={3}
          readOnly
          value={
            [speech.transcript, speech.interimTranscript]
              .filter(Boolean)
              .join(' ')
              .trim() ||
            (sessionMode === 'wake'
              ? 'Waiting for Hey Bravo Ai or Hie Bravo Ai…'
              : 'Waiting for speech…')
          }
        />
      </div>

      {sessionMode !== 'wake' ? (
        <div className="field">
          <label className="label" htmlFor="voice-field-value">
            Confirm {step.label.toLowerCase()}
          </label>
          {step.inputType === 'select' ? (
            <select
              id="voice-field-value"
              className="input"
              value={draftValue}
              onChange={(event) => setDraftValue(event.target.value)}
            >
              <option value="">Select...</option>
              {step.options?.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          ) : (
            <input
              id="voice-field-value"
              className="input"
              type={step.inputType || 'text'}
              value={draftValue}
              placeholder={step.placeholder}
              onChange={(event) => setDraftValue(event.target.value)}
            />
          )}
          <p className="muted">
            Edit the value if speech recognition got it wrong before continuing.
          </p>
        </div>
      ) : null}

      {speech.error ? <p className="error">{speech.error}</p> : null}

      {Object.keys(captured).length > 0 ? (
        <div className="voice-assist-captured">
          <p className="label">Captured so far</p>
          <ul className="detail-list compact">
            {VOICE_STEPS.filter((item) => captured[item.key]).map((item) => (
              <li key={item.key}>
                <span>{item.label}</span>
                <strong>
                  {item.key === 'sex'
                    ? item.options?.find(
                        (option) => option.value === captured[item.key],
                      )?.label || captured[item.key]
                    : captured[item.key]}
                </strong>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {sessionMode !== 'wake' ? (
        <div className="voice-assist-footer">
          <button className="btn secondary" type="button" onClick={() => void goBack()}>
            {stepIndex === 0 ? 'Back to form' : 'Previous step'}
          </button>
          <button
            className="btn"
            type="button"
            disabled={speaking}
            onClick={() => void confirmStep()}
          >
            {isLastStep ? 'Apply to form' : 'Next step'}
          </button>
        </div>
      ) : (
        <div className="voice-assist-footer">
          <button className="btn secondary" type="button" onClick={onCancel}>
            Back to form
          </button>
        </div>
      )}
    </div>
  );
}
