const WAKE_PHRASE =
  /\b(hey|hi|hie|hai|high)\s+(bravo\s*ai|bravoai|bravo\s*a\s*i|brovo\s*ai|brovoai|brava\s*ai)\b/i;

const WAKE_PHRASE_ALT = /\b(hey|hi|hie|hai)\s+bravo\b/i;

function normalizeForWake(text: string) {
  return text
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^\w\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function detectBravoAiWakeWord(text: string) {
  const normalized = normalizeForWake(text);
  if (!normalized) {
    return { detected: false, remainder: '' };
  }

  const match = normalized.match(WAKE_PHRASE) || normalized.match(WAKE_PHRASE_ALT);
  if (!match || match.index === undefined) {
    return { detected: false, remainder: text.trim() };
  }

  const afterWake = normalized.slice(match.index + match[0].length).trim();
  return {
    detected: true,
    remainder: afterWake,
  };
}

export const BRAVO_AI_WAKE_HINT =
  'Say "Hey Bravo Ai" or "Hie Bravo Ai" to start.';
