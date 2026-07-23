export interface SpeechRecognitionResultItem {
  transcript: string;
}

export interface SpeechRecognitionResult {
  readonly length: number;
  isFinal: boolean;
  [index: number]: SpeechRecognitionResultItem;
}

export interface SpeechRecognitionEvent {
  resultIndex: number;
  results: {
    readonly length: number;
    [index: number]: SpeechRecognitionResult;
  };
}

export interface SpeechRecognitionInstance {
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

export interface SpeechRecognitionConstructor {
  new (): SpeechRecognitionInstance;
}

export type SpeechWindow = Window & {
  SpeechRecognition?: SpeechRecognitionConstructor;
  webkitSpeechRecognition?: SpeechRecognitionConstructor;
};

export const RECOGNITION_LANGUAGE_OPTIONS = [
  { code: 'en-ZW', label: 'English (Zimbabwe)' },
  { code: 'en-GB', label: 'English (UK)' },
  { code: 'en-US', label: 'English (US)' },
  { code: 'en-ZA', label: 'English (South Africa)' },
];

export function isSpeechRecognitionSupported() {
  if (typeof window === 'undefined') return false;
  const speechWindow = window as SpeechWindow;
  return Boolean(
    speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition,
  );
}

export function getSpeechRecognitionConstructor() {
  if (typeof window === 'undefined') return null;
  const speechWindow = window as SpeechWindow;
  return speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition || null;
}

export function isSecureVoiceContext() {
  if (typeof window === 'undefined') return false;
  return window.isSecureContext;
}

export function getVoiceInputBlockedReason(): string | null {
  if (typeof window === 'undefined') return null;
  if (!isSpeechRecognitionSupported()) {
    return 'Voice input is not supported in this browser. Use Chrome or Edge.';
  }
  if (!isSecureVoiceContext()) {
    return 'Microphone access requires HTTPS (or localhost). This site is on HTTP, so the browser blocks voice before you speak.';
  }
  return null;
}

export function formatSpeechRecognitionError(error: string): string {
  if (error === 'not-allowed') {
    return (
      getVoiceInputBlockedReason() ||
      'Microphone access was blocked. Allow the mic in your browser site settings, then reload.'
    );
  }
  if (error === 'audio-capture') {
    return 'No microphone was found, or it is already in use by another app.';
  }
  if (error === 'service-not-allowed') {
    return 'Speech recognition is blocked in this browser context. Use HTTPS or localhost.';
  }
  if (error === 'network') {
    return 'Speech recognition needs an internet connection in this browser.';
  }
  return `Voice input error: ${error}`;
}
