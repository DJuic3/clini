export type VoiceNavCommand = 'next' | 'previous' | 'skip' | 'apply' | 'cancel';

const NEXT_ONLY =
  /^(next(\s+step|\s+page)?|continue|proceed|go\s+(on|ahead)|move\s+on)(\s+please)?[.!]?$/i;
const SKIP_ONLY =
  /^(skip(\s+this(\s+step)?)?|skip\s+it)(\s+please)?[.!]?$/i;
const PREVIOUS_ONLY =
  /^(previous(\s+step|\s+page)?|go\s+back|back)(\s+please)?[.!]?$/i;
const APPLY_ONLY =
  /^(apply(\s+to\s+form)?|done|finish|submit|save)(\s+please)?[.!]?$/i;
const CANCEL_ONLY = /^(cancel|back\s+to\s+form)(\s+please)?[.!]?$/i;

const NEXT_SUFFIX =
  /\s+(next(\s+step|\s+page)?|continue|proceed|go\s+(on|ahead)|move\s+on)[.!]?$/i;
const SKIP_SUFFIX = /\s+(skip(\s+this(\s+step)?)?|skip\s+it)[.!]?$/i;
const PREVIOUS_SUFFIX =
  /\s+(previous(\s+step|\s+page)?|go\s+back|back)[.!]?$/i;
const APPLY_SUFFIX = /\s+(apply(\s+to\s+form)?|done|finish|submit|save)[.!]?$/i;

function matchOnly(text: string) {
  if (NEXT_ONLY.test(text)) return { command: 'next' as const, content: '' };
  if (SKIP_ONLY.test(text)) return { command: 'skip' as const, content: '' };
  if (PREVIOUS_ONLY.test(text)) return { command: 'previous' as const, content: '' };
  if (APPLY_ONLY.test(text)) return { command: 'apply' as const, content: '' };
  if (CANCEL_ONLY.test(text)) return { command: 'cancel' as const, content: '' };
  return null;
}

function matchSuffix(text: string) {
  const suffixMatchers: Array<{
    command: VoiceNavCommand;
    pattern: RegExp;
  }> = [
    { command: 'next', pattern: NEXT_SUFFIX },
    { command: 'skip', pattern: SKIP_SUFFIX },
    { command: 'previous', pattern: PREVIOUS_SUFFIX },
    { command: 'apply', pattern: APPLY_SUFFIX },
  ];

  for (const { command, pattern } of suffixMatchers) {
    const match = text.match(pattern);
    if (!match || match.index === undefined) continue;
    const content = text.slice(0, match.index).trim();
    if (content) {
      return { command, content };
    }
  }

  return null;
}

export function extractVoiceNavigation(text: string) {
  const trimmed = text.trim().replace(/\s+/g, ' ');
  if (!trimmed) {
    return { command: null as VoiceNavCommand | null, content: '' };
  }

  const only = matchOnly(trimmed);
  if (only) return only;

  const suffix = matchSuffix(trimmed);
  if (suffix) return suffix;

  return { command: null, content: trimmed };
}

export const VOICE_NAV_HINT =
  'Say "next" or "next page" to continue, "back" to go back, or "skip" on optional steps.';

export const VOICE_NAV_ACK: Record<VoiceNavCommand, string> = {
  next: 'Alright, moving on.',
  previous: 'Sure, going back.',
  skip: 'No problem, skipping that.',
  apply: "Great, I'll add those details to the form.",
  cancel: 'Okay, returning to the form.',
};
