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

function sortVoicesByQuality(voices: SpeechSynthesisVoice[]) {
  return [...voices].sort((first, second) => {
    const qualityDifference =
      getNaturalVoiceScore(second) - getNaturalVoiceScore(first);
    if (qualityDifference !== 0) return qualityDifference;
    return first.name.localeCompare(second.name);
  });
}

function getVerifiedSpeechVoices(voices: SpeechSynthesisVoice[]) {
  return sortVoicesByQuality(voices.filter(isVerifiedSpeechVoice));
}

function getEnglishSpeechVoices(voices: SpeechSynthesisVoice[]) {
  return sortVoicesByQuality(
    voices.filter((voice) => voice.lang.toLowerCase().startsWith('en')),
  );
}

export function chooseNaturalVoice(
  voices: SpeechSynthesisVoice[],
  lang = 'en-ZW',
) {
  const verifiedVoices = getVerifiedSpeechVoices(voices);
  const englishVoices = getEnglishSpeechVoices(voices);
  const langPrefix = lang.slice(0, 2).toLowerCase();
  const langMatches = (verifiedVoices.length > 0 ? verifiedVoices : englishVoices).filter(
    (voice) => voice.lang.toLowerCase().startsWith(langPrefix),
  );
  const availableVoices =
    langMatches.length > 0
      ? langMatches
      : verifiedVoices.length > 0
        ? verifiedVoices
        : englishVoices;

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

export async function loadSpeechVoices() {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return [] as SpeechSynthesisVoice[];
  }

  const existing = window.speechSynthesis.getVoices();
  if (existing.length > 0) return existing;

  return new Promise<SpeechSynthesisVoice[]>((resolve) => {
    let settled = false;
    const finish = (voices: SpeechSynthesisVoice[]) => {
      if (settled) return;
      settled = true;
      window.speechSynthesis.onvoiceschanged = null;
      resolve(voices);
    };

    window.speechSynthesis.onvoiceschanged = () => {
      finish(window.speechSynthesis.getVoices());
    };

    window.setTimeout(() => {
      finish(window.speechSynthesis.getVoices());
    }, 500);
  });
}
