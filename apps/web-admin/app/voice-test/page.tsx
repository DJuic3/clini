'use client';

import { useEffect, useRef, useState } from 'react';
import { apiFetch } from '@/lib/api';

interface AssistantResponse {
  question: string;
  answer: string;
  nextAction: string;
  redFlags: string[];
  matchedId: string | null;
  score: number;
  retrieval?: 'rag' | 'keyword' | 'system';
  extractedSymptoms?: Record<string, boolean>;
}

interface SpeechRecognitionResultItem {
  transcript: string;
}

interface SpeechRecognitionResult {
  readonly length: number;
  isFinal: boolean;
  [index: number]: SpeechRecognitionResultItem;
}

interface SpeechRecognitionEvent {
  resultIndex: number;
  results: {
    readonly length: number;
    [index: number]: SpeechRecognitionResult;
  };
}

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort?: () => void;
}

interface SpeechRecognitionConstructor {
  new (): SpeechRecognitionInstance;
}

type SpeechWindow = Window & {
  SpeechRecognition?: SpeechRecognitionConstructor;
  webkitSpeechRecognition?: SpeechRecognitionConstructor;
};

const EXAMPLES = [
  'My child is breathing fast',
  'Do we have someone called Rudo Nyoni',
  'Tell me about Memory Dube',
  'How many users are there',
  'My baby cannot breastfeed',
  'I am pregnant and bleeding',
];

const RECOGNITION_LANGUAGE_OPTIONS = [
  { code: 'en-ZW', label: 'English (Zimbabwe)' },
  { code: 'en-GB', label: 'English (UK)' },
  { code: 'en-US', label: 'English (US)' },
  { code: 'en-ZA', label: 'English (South Africa)' },
];

const VERIFIED_VOICE_PROVIDERS = ['google', 'microsoft', 'apple', 'siri'];
const VERIFIED_APPLE_VOICE_NAMES = [
  'alex',
  'allison',
  'ava',
  'daniel',
  'karen',
  'moira',
  'samantha',
  'susan',
  'tom',
  'victoria',
];
const PREFERRED_VERIFIED_VOICES = [
  'Google US English',
  'Google UK English Female',
  'Google UK English Male',
  'Google English',
  'Microsoft Aria',
  'Microsoft Jenny',
  'Microsoft Ava',
  'Microsoft Emma',
  'Microsoft Sonia',
  'Microsoft Libby',
  'Samantha',
  'Karen',
  'Moira',
  'Daniel',
];
const NATURAL_VOICE_KEYWORDS = [
  'neural',
  'natural',
  'enhanced',
  'premium',
  'online',
  'google',
  'microsoft',
];

function isVerifiedSpeechVoice(voice: SpeechSynthesisVoice) {
  if (!voice.lang.toLowerCase().startsWith('en')) return false;

  const providerText = `${voice.name} ${voice.voiceURI}`.toLowerCase();
  if (VERIFIED_VOICE_PROVIDERS.some((provider) => providerText.includes(provider))) {
    return true;
  }

  return (
    voice.localService &&
    VERIFIED_APPLE_VOICE_NAMES.includes(voice.name.toLowerCase())
  );
}

function getVerifiedSpeechVoices(voices: SpeechSynthesisVoice[]) {
  return voices
    .filter(isVerifiedSpeechVoice)
    .sort((first, second) => {
      const firstName = first.name.toLowerCase();
      const secondName = second.name.toLowerCase();
      const firstQuality = getNaturalVoiceScore(first);
      const secondQuality = getNaturalVoiceScore(second);
      if (firstQuality !== secondQuality) {
        return secondQuality - firstQuality;
      }
      const firstPriority = PREFERRED_VERIFIED_VOICES.findIndex((name) =>
        firstName.includes(name.toLowerCase()),
      );
      const secondPriority = PREFERRED_VERIFIED_VOICES.findIndex((name) =>
        secondName.includes(name.toLowerCase()),
      );

      if (firstPriority !== -1 || secondPriority !== -1) {
        return (
          (firstPriority === -1 ? Number.MAX_SAFE_INTEGER : firstPriority) -
          (secondPriority === -1 ? Number.MAX_SAFE_INTEGER : secondPriority)
        );
      }

      return first.name.localeCompare(second.name);
    });
}

function getEnglishSpeechVoices(voices: SpeechSynthesisVoice[]) {
  return voices
    .filter((voice) => voice.lang.toLowerCase().startsWith('en'))
    .sort((first, second) => {
      const qualityDifference =
        getNaturalVoiceScore(second) - getNaturalVoiceScore(first);
      if (qualityDifference !== 0) return qualityDifference;
      return first.name.localeCompare(second.name);
    });
}

function getAvailableSpeechVoices(voices: SpeechSynthesisVoice[]) {
  const verifiedVoices = getVerifiedSpeechVoices(voices);
  return verifiedVoices.length > 0 ? verifiedVoices : getEnglishSpeechVoices(voices);
}

function getNaturalVoiceScore(voice: SpeechSynthesisVoice) {
  const text = `${voice.name} ${voice.voiceURI}`.toLowerCase();
  const keywordScore = NATURAL_VOICE_KEYWORDS.reduce(
    (score, keyword) => score + (text.includes(keyword) ? 3 : 0),
    0,
  );
  const preferredScore =
    PREFERRED_VERIFIED_VOICES.findIndex((name) =>
      text.includes(name.toLowerCase()),
    ) === -1
      ? 0
      : 8;
  const languageScore = ['en-us', 'en-gb', 'en-za', 'en-zw'].includes(
    voice.lang.toLowerCase(),
  )
    ? 2
    : 0;

  return keywordScore + preferredScore + languageScore + (voice.localService ? 1 : 0);
}

function chooseNaturalVoice(voices: SpeechSynthesisVoice[]) {
  const verifiedVoices = getVerifiedSpeechVoices(voices);
  const fallbackEnglishVoices = getEnglishSpeechVoices(voices);
  const availableVoices =
    verifiedVoices.length > 0 ? verifiedVoices : fallbackEnglishVoices;
  return (
    availableVoices.find((voice) =>
      PREFERRED_VERIFIED_VOICES.some((name) =>
        voice.name.toLowerCase().includes(name.toLowerCase()),
      ),
    ) ||
    availableVoices[0] ||
    null
  );
}

function questionHasUrgentLanguage(question: string) {
  const normalized = question.toLowerCase();
  const urgentPhrases = [
    'bleeding',
    'blood in stool',
    'blue lips',
    'blurred vision',
    'breathing difficulty',
    'breathing fast',
    'cannot breastfeed',
    'chest indrawing',
    'convulsion',
    'convulsions',
    'difficult to wake',
    'fast breathing',
    'heavy bleeding',
    'high fever',
    'lethargic',
    'not moving',
    'poor feeding',
    'reduced fetal movement',
    'seizure',
    'seizures',
    'severe abdominal pain',
    'severe headache',
    'shortness of breath',
    'unable to drink',
    'unable to feed',
    'unconscious',
    'vomits everything',
  ];

  return urgentPhrases.some((phrase) => normalized.includes(phrase));
}

function buildSpokenReply(response: AssistantResponse) {
  const isSystemAnswer = response.matchedId?.startsWith('system_');
  if (isSystemAnswer) {
    return [
      'Thanks. Here is what I found in the system.',
      response.answer,
      'The next step is this:',
      response.nextAction,
    ].join(' ');
  }

  const urgencyIntro =
    questionHasUrgentLanguage(response.question)
      ? 'Thanks. I hear a possible warning sign, so please take this seriously.'
      : 'Thanks. Here is what I found.';

  return [
    urgencyIntro,
    response.answer,
    'The next step is this:',
    response.nextAction,
    'Remember, this is triage guidance, not a diagnosis.',
  ].join(' ');
}

function speechSentenceParts(text: string) {
  return text
    .replace(/\s+/g, ' ')
    .replace(/[:;]+/g, '.')
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => sentence.trim())
    .filter(Boolean);
}

function speechUtteranceChunks(text: string) {
  const sentences = speechSentenceParts(text);
  const chunks: string[] = [];
  let current = '';

  for (const sentence of sentences) {
    const next = current ? `${current} ${sentence}` : sentence;
    if (next.length <= 420) {
      current = next;
      continue;
    }
    if (current) chunks.push(current);
    current = sentence;
  }

  if (current) chunks.push(current);
  return chunks.length > 0 ? chunks : [text];
}

function speakPhoneNumber(value: string) {
  return value.replace(/\d/g, (digit) => `${digit} `).replace(/\+/g, 'plus ');
}

function makeNumbersSpeechFriendly(text: string) {
  return text
    .replace(/\bPreferred language:\s*nd\b/gi, 'Preferred language: Ndebele')
    .replace(/\bPreferred language:\s*sn\b/gi, 'Preferred language: Shona')
    .replace(/\bPreferred language:\s*en\b/gi, 'Preferred language: English')
    .replace(/\+?\d[\d\s-]{8,}\d/g, (match) => {
      const digits = match.replace(/\D/g, '');
      if (digits.length < 9) return match;
      return speakPhoneNumber(match);
    });
}

function makeNaturalSpokenText(text: string) {
  return makeNumbersSpeechFriendly(text)
    .replace(/\s+/g, ' ')
    .replace(/\bdo not\b/gi, "don't")
    .replace(/\bcannot\b/gi, "can't")
    .replace(/\bshould not\b/gi, "shouldn't")
    .trim();
}

export default function VoiceTestPage() {
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const keepListeningRef = useRef(false);
  const acceptingTranscriptRef = useRef(false);
  const recognitionSessionRef = useRef(0);
  const speechSessionRef = useRef(0);
  const restartListeningTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const [supported, setSupported] = useState(false);
  const [speechVoices, setSpeechVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [recognitionLang, setRecognitionLang] = useState('en-ZW');
  const [selectedVoiceURI, setSelectedVoiceURI] = useState('');
  const [naturalVoiceMode, setNaturalVoiceMode] = useState(true);
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [question, setQuestion] = useState('');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [response, setResponse] = useState<AssistantResponse | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const speechWindow = window as SpeechWindow;
    setSupported(
      Boolean(
        speechWindow.SpeechRecognition ||
          speechWindow.webkitSpeechRecognition,
      ),
    );

    function loadVoices() {
      const voices = window.speechSynthesis.getVoices();
      const availableVoices = getAvailableSpeechVoices(voices);
      setSpeechVoices(availableVoices);
      setSelectedVoiceURI((current) => {
        if (
          current &&
          availableVoices.some((voice) => voice.voiceURI === current)
        ) {
          return current;
        }
        return chooseNaturalVoice(availableVoices)?.voiceURI || '';
      });
    }

    loadVoices();
    window.speechSynthesis.onvoiceschanged = loadVoices;

    return () => {
      keepListeningRef.current = false;
      acceptingTranscriptRef.current = false;
      recognitionSessionRef.current += 1;
      if (restartListeningTimeoutRef.current) {
        clearTimeout(restartListeningTimeoutRef.current);
      }
      recognitionRef.current?.stop();
      speechSessionRef.current += 1;
      window.speechSynthesis.cancel();
      window.speechSynthesis.onvoiceschanged = null;
    };
  }, []);

  useEffect(() => {
    if (!naturalVoiceMode || speechVoices.length === 0) return;
    const naturalVoice = chooseNaturalVoice(speechVoices);
    if (naturalVoice) {
      setSelectedVoiceURI(naturalVoice.voiceURI);
    }
  }, [naturalVoiceMode, speechVoices]);

  function clearListeningRestart() {
    if (!restartListeningTimeoutRef.current) return;
    clearTimeout(restartListeningTimeoutRef.current);
    restartListeningTimeoutRef.current = null;
  }

  function startListening() {
    const speechWindow = window as SpeechWindow;
    const SpeechRecognition =
      speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setError('Speech recognition is not supported in this browser.');
      return;
    }

    setError('');
    setInterimTranscript('');
    recognitionSessionRef.current += 1;
    const sessionId = recognitionSessionRef.current;
    keepListeningRef.current = true;
    acceptingTranscriptRef.current = true;
    setListening(true);
    clearListeningRestart();

    const beginRecognition = () => {
      if (
        !keepListeningRef.current ||
        recognitionSessionRef.current !== sessionId
      ) {
        return;
      }

      const recognition = new SpeechRecognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = recognitionLang;

      recognition.onresult = (event) => {
        if (
          !keepListeningRef.current ||
          !acceptingTranscriptRef.current ||
          recognitionSessionRef.current !== sessionId
        ) {
          return;
        }

        let finalText = '';
        let interimText = '';

        for (
          let index = event.resultIndex;
          index < event.results.length;
          index += 1
        ) {
          const result = event.results[index];
          const transcript = result[0]?.transcript || '';
          if (result.isFinal) {
            finalText += transcript;
          } else {
            interimText += transcript;
          }
        }

        if (finalText.trim()) {
          setQuestion((current) =>
            `${current} ${finalText}`.trim().replace(/\s+/g, ' '),
          );
        }
        setInterimTranscript(interimText.trim());
      };

      recognition.onerror = (event) => {
        if (
          !keepListeningRef.current ||
          recognitionSessionRef.current !== sessionId ||
          event.error === 'aborted'
        ) {
          return;
        }

        if (
          ['audio-capture', 'not-allowed', 'service-not-allowed'].includes(
            event.error,
          )
        ) {
          keepListeningRef.current = false;
          acceptingTranscriptRef.current = false;
          recognitionSessionRef.current += 1;
          setListening(false);
          setError(`Voice input error: ${event.error}`);
          return;
        }

        if (event.error !== 'no-speech') {
          setError(`Voice input error: ${event.error}`);
        }
      };

      recognition.onend = () => {
        if (recognitionSessionRef.current !== sessionId) {
          return;
        }

        if (!keepListeningRef.current) {
          setListening(false);
          setInterimTranscript('');
          return;
        }

        restartListeningTimeoutRef.current = setTimeout(() => {
          restartListeningTimeoutRef.current = null;
          beginRecognition();
        }, 250);
      };

      recognitionRef.current = recognition;
      try {
        recognition.start();
      } catch {
        restartListeningTimeoutRef.current = setTimeout(() => {
          restartListeningTimeoutRef.current = null;
          beginRecognition();
        }, 500);
      }
    };

    try {
      recognitionRef.current?.stop();
    } catch {
      // Browser recognition can throw if it is not actively listening.
    }
    beginRecognition();
  }

  function stopListening() {
    keepListeningRef.current = false;
    acceptingTranscriptRef.current = false;
    recognitionSessionRef.current += 1;
    clearListeningRestart();
    const recognition = recognitionRef.current;
    recognitionRef.current = null;
    try {
      if (recognition?.abort) {
        recognition.abort();
      } else {
        recognition?.stop();
      }
    } catch {
      // Browser recognition can throw if it already stopped.
    }
    setListening(false);
    setInterimTranscript('');
  }

  function speak(text: string, voiceURIOverride?: string) {
    if (!('speechSynthesis' in window)) {
      setError('Speech output is not supported in this browser.');
      return;
    }

    stopListening();
    speechSessionRef.current += 1;
    const speechSessionId = speechSessionRef.current;
    window.speechSynthesis.cancel();
    window.speechSynthesis.resume();

    const voice =
      speechVoices.find(
        (item) => item.voiceURI === (voiceURIOverride || selectedVoiceURI),
      ) ||
      chooseNaturalVoice(speechVoices);

    setSpeaking(true);
    setError('');

    const spokenText = naturalVoiceMode ? makeNaturalSpokenText(text) : text;
    const chunks = speechUtteranceChunks(spokenText);
    const speakChunk = (index: number) => {
      if (speechSessionRef.current !== speechSessionId) return;
      if (index >= chunks.length) {
        setSpeaking(false);
        return;
      }

      const utterance = new SpeechSynthesisUtterance(chunks[index]);
      utterance.lang = voice?.lang || 'en-US';
      utterance.rate = naturalVoiceMode ? 0.92 : 0.88;
      utterance.pitch = naturalVoiceMode ? 1 : 1.04;
      utterance.volume = 0.96;
      if (voice) {
        utterance.voice = voice;
      }
      utterance.onend = () => {
        setTimeout(() => speakChunk(index + 1), 10);
      };
      utterance.onerror = () => {
        setSpeaking(false);
      };
      window.speechSynthesis.speak(utterance);
    };

    speakChunk(0);
  }

  function stopSpeaking() {
    speechSessionRef.current += 1;
    window.speechSynthesis.cancel();
    setSpeaking(false);
  }

  async function askAssistant(
    nextQuestion?: string,
    inputSource: 'typed' | 'voice' = 'typed',
  ) {
    const rawQuestion =
      nextQuestion ??
      `${question} ${interimTranscript}`.trim().replace(/\s+/g, ' ');
    const trimmed = rawQuestion.trim();
    if (!trimmed) {
      setError('Ask a question first.');
      return;
    }

    stopListening();
    stopSpeaking();
    setQuestion(trimmed);
    setLoading(true);
    setError('');
    setResponse(null);

    try {
      const result = await apiFetch<AssistantResponse>('/assistant/ask', {
        method: 'POST',
        body: JSON.stringify({
          question: trimmed,
          inputSource,
        }),
      });
      setResponse(result);
      speak(buildSpokenReply(result));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to ask assistant');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="grid" style={{ gap: 20 }}>
        <div className="card">
          <h2 style={{ marginTop: 0 }}>Voice AI test</h2>
          <p className="muted">
            Test local voice input and AI voice output for simple maternal and
            under-5 child health questions. This is triage guidance, not a
            diagnosis.
          </p>

          {!supported ? (
            <p className="error">
              Speech recognition is not supported in this browser. You can still
              type a question and play the spoken answer.
            </p>
          ) : null}

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 16 }}>
            <button
              className="btn"
              type="button"
              onClick={listening ? stopListening : startListening}
              disabled={!supported || loading || speaking}
            >
              {listening ? 'Stop listening' : 'Start voice question'}
            </button>
            <button
              className="btn secondary"
              type="button"
              onClick={() => askAssistant()}
              disabled={loading}
            >
              {loading ? 'Thinking…' : 'Ask AI'}
            </button>
            <button
              className="btn secondary"
              type="button"
              onClick={() => {
                stopListening();
                stopSpeaking();
                setQuestion('');
                setInterimTranscript('');
                setResponse(null);
                setError('');
              }}
            >
              Clear
            </button>
          </div>

          <div className="field" style={{ marginTop: 16 }}>
            <label className="label" htmlFor="recognition-lang">
              Voice recognition accent
            </label>
            <select
              id="recognition-lang"
              className="input"
              value={recognitionLang}
              onChange={(event) => setRecognitionLang(event.target.value)}
              disabled={listening || loading || speaking}
            >
              {RECOGNITION_LANGUAGE_OPTIONS.map((option) => (
                <option key={option.code} value={option.code}>
                  {option.label}
                </option>
              ))}
            </select>
            <p className="muted" style={{ marginTop: 8 }}>
              If names are heard incorrectly, try another accent, say the full
              name slowly, then check the transcript before asking.
            </p>
          </div>

          <div className="field" style={{ marginTop: 16 }}>
            <label className="label" htmlFor="voice-select">
              AI voice
            </label>
            <select
              id="voice-select"
              className="input"
              value={selectedVoiceURI}
              onChange={(event) => setSelectedVoiceURI(event.target.value)}
              disabled={speechVoices.length === 0}
            >
              <option value="" disabled>
                {speechVoices.length > 0
                  ? 'Select a voice'
                  : 'Using browser default voice'}
              </option>
              {speechVoices.map((voice) => (
                <option key={voice.voiceURI} value={voice.voiceURI}>
                  {voice.name} ({voice.lang})
                </option>
              ))}
            </select>
            <p className="muted" style={{ marginTop: 8 }}>
              Verified Google, Microsoft, and Apple/Siri English voices are
              preferred. If none are available, the browser default voice will
              still be used.
            </p>
          </div>

          <div className="card" style={{ marginTop: 16, padding: 18, boxShadow: 'none' }}>
            <label
              style={{
                alignItems: 'center',
                display: 'flex',
                gap: 10,
                fontWeight: 700,
              }}
            >
              <input
                type="checkbox"
                checked={naturalVoiceMode}
                onChange={(event) => setNaturalVoiceMode(event.target.checked)}
              />
              Natural voice mode
            </label>
            <p className="muted" style={{ marginTop: 8 }}>
              Uses shorter spoken sentences, slightly slower pacing, normal pitch,
              and automatically prefers natural, neural, enhanced, Google, or
              Microsoft voices when available.
            </p>
            <button
              className="btn secondary"
              type="button"
              onClick={() => {
                const naturalVoice = chooseNaturalVoice(speechVoices);
                if (naturalVoice) {
                  setSelectedVoiceURI(naturalVoice.voiceURI);
                  speak(
                    'This is the natural voice mode. I will speak more slowly and clearly.',
                    naturalVoice.voiceURI,
                  );
                }
              }}
              disabled={speechVoices.length === 0 || speaking}
            >
              Auto-select and preview best voice
            </button>
          </div>

          <div className="field" style={{ marginTop: 18 }}>
            <label className="label" htmlFor="voice-question">
              Question transcript
            </label>
            <textarea
              id="voice-question"
              className="input"
              rows={4}
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              placeholder="Example: my child is breathing fast"
            />
            {interimTranscript ? (
              <p className="muted">Listening: {interimTranscript}</p>
            ) : null}
          </div>

          <div>
            <p className="label">Try an example</p>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {EXAMPLES.map((example) => (
                <button
                  key={example}
                  className="btn secondary"
                  type="button"
                  onClick={() => {
                    setQuestion(example);
                    askAssistant(example);
                  }}
                >
                  {example}
                </button>
              ))}
            </div>
          </div>

          {error ? <p className="error">{error}</p> : null}
        </div>

        {response ? (
          <div className="card">
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                gap: 12,
                alignItems: 'flex-start',
              }}
            >
              <div>
                <h2 style={{ marginTop: 0 }}>AI response</h2>
                <p className="muted" style={{ marginTop: 0 }}>
                  Matched: {response.matchedId || 'fallback'} · Score:{' '}
                  {typeof response.score === 'number'
                    ? Number(response.score).toFixed(3)
                    : response.score}
                  {response.retrieval ? ` · via ${response.retrieval}` : ''}
                </p>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  className="btn secondary"
                  type="button"
                  onClick={() =>
                    speak(buildSpokenReply(response))
                  }
                >
                  Replay voice
                </button>
                <button
                  className="btn secondary"
                  type="button"
                  onClick={stopSpeaking}
                  disabled={!speaking}
                >
                  Stop voice
                </button>
              </div>
            </div>

            <p style={{ fontSize: '1.05rem', lineHeight: 1.6 }}>{response.answer}</p>

            <div className="stat" style={{ marginTop: 16 }}>
              <h3>Next action</h3>
              <p style={{ fontSize: '1rem', lineHeight: 1.5 }}>
                {response.nextAction}
              </p>
            </div>

            {response.redFlags.length > 0 ? (
              <div style={{ marginTop: 16 }}>
                <p className="label">Red flags</p>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {response.redFlags.map((flag) => (
                    <span key={flag} className="badge high">
                      {flag}
                    </span>
                  ))}
                </div>
              </div>
            ) : null}

            {response.extractedSymptoms &&
            Object.values(response.extractedSymptoms).some(Boolean) ? (
              <div style={{ marginTop: 16 }}>
                <p className="label">Extracted symptoms (NLP)</p>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {Object.entries(response.extractedSymptoms)
                    .filter(([, on]) => on)
                    .map(([key]) => (
                      <span key={key} className="badge medium">
                        {key}
                      </span>
                    ))}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
  );
}
