'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  formatSpeechRecognitionError,
  getSpeechRecognitionConstructor,
  isSpeechRecognitionSupported,
  type SpeechRecognitionEvent,
  type SpeechRecognitionInstance,
} from '@/lib/speech-recognition';

export type TranscriptChangeHandler = (payload: {
  finalChunk: string;
  interimChunk: string;
  fullTranscript: string;
  combinedText: string;
}) => void;

export function useSpeechRecognition(defaultLang = 'en-ZW') {
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const keepListeningRef = useRef(false);
  const acceptingTranscriptRef = useRef(false);
  const recognitionSessionRef = useRef(0);
  const restartListeningTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const onTranscriptChangeRef = useRef<TranscriptChangeHandler | null>(null);
  const transcriptRef = useRef('');

  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [lang, setLang] = useState(defaultLang);
  const [transcript, setTranscript] = useState('');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [error, setError] = useState('');

  const setOnTranscriptChange = useCallback((handler: TranscriptChangeHandler | null) => {
    onTranscriptChangeRef.current = handler;
  }, []);

  useEffect(() => {
    transcriptRef.current = transcript;
  }, [transcript]);

  useEffect(() => {
    setSupported(isSpeechRecognitionSupported());
    return () => {
      keepListeningRef.current = false;
      acceptingTranscriptRef.current = false;
      recognitionSessionRef.current += 1;
      if (restartListeningTimeoutRef.current) {
        clearTimeout(restartListeningTimeoutRef.current);
      }
      recognitionRef.current?.stop();
    };
  }, []);

  const clearListeningRestart = useCallback(() => {
    if (!restartListeningTimeoutRef.current) return;
    clearTimeout(restartListeningTimeoutRef.current);
    restartListeningTimeoutRef.current = null;
  }, []);

  const stopListening = useCallback(() => {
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
  }, [clearListeningRestart]);

  const resetTranscript = useCallback(() => {
    transcriptRef.current = '';
    setTranscript('');
    setInterimTranscript('');
    setError('');
  }, []);

  const startListening = useCallback(
    (options?: { reset?: boolean }) => {
      const SpeechRecognition = getSpeechRecognitionConstructor();
      if (!SpeechRecognition) {
        setError('Speech recognition is not supported in this browser.');
        return;
      }

      if (typeof window !== 'undefined' && !window.isSecureContext) {
        setError(formatSpeechRecognitionError('not-allowed'));
        return;
      }

      if (options?.reset !== false) {
        transcriptRef.current = '';
        setTranscript('');
      }
      setInterimTranscript('');
      setError('');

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
        recognition.lang = lang;

        recognition.onresult = (event: SpeechRecognitionEvent) => {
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
            const piece = result[0]?.transcript || '';
            if (result.isFinal) {
              finalText += piece;
            } else {
              interimText += piece;
            }
          }

          if (finalText.trim()) {
            setTranscript((current) => {
              const next = `${current} ${finalText}`.trim().replace(/\s+/g, ' ');
              transcriptRef.current = next;
              return next;
            });
          }
          const nextInterim = interimText.trim();
          setInterimTranscript(nextInterim);

          const fullTranscript = `${transcriptRef.current} ${finalText}`
            .trim()
            .replace(/\s+/g, ' ');
          const combinedText = [fullTranscript, nextInterim]
            .filter(Boolean)
            .join(' ')
            .trim()
            .replace(/\s+/g, ' ');

          onTranscriptChangeRef.current?.({
            finalChunk: finalText.trim(),
            interimChunk: nextInterim,
            fullTranscript,
            combinedText,
          });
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
            setError(formatSpeechRecognitionError(event.error));
            return;
          }

          if (event.error !== 'no-speech') {
            setError(formatSpeechRecognitionError(event.error));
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
    },
    [clearListeningRestart, lang],
  );

  return {
    supported,
    listening,
    lang,
    setLang,
    transcript,
    interimTranscript,
    error,
    startListening,
    stopListening,
    resetTranscript,
    setTranscript,
    setError,
    setOnTranscriptChange,
  };
}
