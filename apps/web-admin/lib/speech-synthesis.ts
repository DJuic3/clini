import { chooseNaturalVoice, loadSpeechVoices } from '@/lib/speech-voices';

export function isSpeechSynthesisSupported() {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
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

function makeNaturalSpokenText(text: string) {
  return text
    .replace(/\s+/g, ' ')
    .replace(/\bdo not\b/gi, "don't")
    .replace(/\bcannot\b/gi, "can't")
    .replace(/\bshould not\b/gi, "shouldn't")
    .replace(/\bI am\b/g, "I'm")
    .replace(/\bwe are\b/gi, "we're")
    .replace(/\byou are\b/gi, "you're")
    .replace(/\bit is\b/gi, "it's")
    .trim();
}

export async function speakText(
  text: string,
  options?: { lang?: string; rate?: number; natural?: boolean },
): Promise<void> {
  if (!isSpeechSynthesisSupported()) {
    throw new Error('Speech output is not supported in this browser.');
  }

  const voices = await loadSpeechVoices();
  const lang = options?.lang || 'en-ZW';
  const voice = chooseNaturalVoice(voices, lang);
  const useNatural = options?.natural !== false;
  const spokenText = useNatural ? makeNaturalSpokenText(text) : text;
  const chunks = speechUtteranceChunks(spokenText);

  window.speechSynthesis.cancel();
  window.speechSynthesis.resume();

  await new Promise<void>((resolve, reject) => {
    let chunkIndex = 0;

    const speakChunk = () => {
      if (chunkIndex >= chunks.length) {
        resolve();
        return;
      }

      const utterance = new SpeechSynthesisUtterance(chunks[chunkIndex]);
      utterance.lang = voice?.lang || lang;
      utterance.rate = options?.rate ?? (useNatural ? 0.9 : 0.88);
      utterance.pitch = useNatural ? 1.02 : 1.04;
      utterance.volume = 0.96;
      if (voice) {
        utterance.voice = voice;
      }

      utterance.onend = () => {
        chunkIndex += 1;
        window.setTimeout(speakChunk, 40);
      };
      utterance.onerror = () => reject(new Error('Speech output failed.'));
      window.speechSynthesis.speak(utterance);
    };

    speakChunk();
  });
}

export function stopSpeaking() {
  if (!isSpeechSynthesisSupported()) return;
  window.speechSynthesis.cancel();
}
