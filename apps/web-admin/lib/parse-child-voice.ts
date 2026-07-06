const MONTHS: Record<string, number> = {
  january: 1,
  jan: 1,
  february: 2,
  feb: 2,
  march: 3,
  mar: 3,
  april: 4,
  apr: 4,
  may: 5,
  june: 6,
  jun: 6,
  july: 7,
  jul: 7,
  august: 8,
  aug: 8,
  september: 9,
  sep: 9,
  sept: 9,
  october: 10,
  oct: 10,
  november: 11,
  nov: 11,
  december: 12,
  dec: 12,
};

const WORD_ONES: Record<string, number> = {
  zero: 0,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
};

const WORD_TENS: Record<string, number> = {
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  sixty: 60,
  seventy: 70,
  eighty: 80,
  ninety: 90,
};

function pad2(value: number) {
  return String(value).padStart(2, '0');
}

function toIsoDate(year: number, month: number, day: number) {
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  const iso = `${year}-${pad2(month)}-${pad2(day)}`;
  const parsed = new Date(`${iso}T12:00:00`);
  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() + 1 !== month ||
    parsed.getUTCDate() !== day
  ) {
    return null;
  }
  return iso;
}

function parseSpokenYear(tokens: string[], startIndex: number) {
  const first = tokens[startIndex];
  const second = tokens[startIndex + 1];
  if (!first) return null;

  if (/^\d{4}$/.test(first)) {
    return Number(first);
  }

  if (/^\d{2}$/.test(first)) {
    const twoDigit = Number(first);
    return twoDigit >= 50 ? 1900 + twoDigit : 2000 + twoDigit;
  }

  if (first === 'twenty' && second) {
    if (WORD_ONES[second] !== undefined) {
      return 2000 + WORD_ONES[second];
    }
    if (second === 'ten') return 2010;
    if (second === 'twenty') return 2020;
    if (second === 'thirty') return 2030;
  }

  return null;
}

function parseSpokenDay(token: string) {
  if (/^\d{1,2}(st|nd|rd|th)?$/.test(token)) {
    return Number(token.replace(/\D/g, ''));
  }
  if (WORD_ONES[token] !== undefined) return WORD_ONES[token];
  if (token === 'thirty' || token === 'thirtyfirst') return 30;
  if (token === 'twenty' || token === 'twentieth') return 20;
  const match = token.match(/^(twenty|thirty)(one|two|three|four|five|six|seven|eight|nine)$/);
  if (match) {
    return WORD_TENS[match[1]] + (WORD_ONES[match[2]] || 0);
  }
  return null;
}

export function parseNameFromSpeech(transcript: string) {
  let text = transcript.trim().replace(/\s+/g, ' ');
  if (!text) return '';

  text = text
    .replace(/\b(hey|hi|hie|hai|high)\s+bravo\s*ai\b/gi, '')
    .replace(
      /^(the\s+)?(child(?:'s)?\s+|baby(?:'s)?\s+)?(full\s+)?name\s+is\s+/i,
      '',
    )
    .replace(/^(her|his|their)\s+name\s+is\s+/i, '')
    .replace(/^(called|named)\s+/i, '')
    .replace(/^(it\s+is|she\s+is|he\s+is|they\s+are)\s+/i, '')
    .replace(
      /^(could you tell me( the)?|what is( the)?|tell me( the)?)\s*/i,
      '',
    )
    .replace(/\bchild(?:'s)?\s+full\s+name\b/gi, '')
    .replace(/[.,!?]+$/g, '')
    .trim();

  if (!text) return '';

  return text
    .split(/\s+/)
    .filter((part) => part.length > 0)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(' ');
}

function normalizeEchoText(text: string) {
  return text
    .toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isLikelyAssistantEcho(
  heardText: string,
  lastSpokenText: string,
) {
  const heard = normalizeEchoText(heardText);
  const spoken = normalizeEchoText(lastSpokenText);
  if (!heard || !spoken) return false;
  if (heard === spoken) return true;
  if (spoken.includes(heard) && heard.length > 12) return true;
  if (heard.includes(spoken) && spoken.length > 12) return true;

  const spokenWords = spoken.split(' ').filter((word) => word.length > 3);
  if (spokenWords.length < 4) return false;
  const matched = spokenWords.filter((word) => heard.includes(word)).length;
  return matched / spokenWords.length >= 0.65;
}

export function parseSexFromSpeech(transcript: string): 'male' | 'female' | null {
  const text = transcript.toLowerCase();
  if (/\b(girl|female|she|her|daughter)\b/.test(text)) return 'female';
  if (/\b(boy|male|he|him|son)\b/.test(text)) return 'male';
  return null;
}

export function parseDateOfBirthFromSpeech(transcript: string): string | null {
  const text = transcript.trim().replace(/,/g, ' ').replace(/\s+/g, ' ');
  if (!text) return null;

  const isoMatch = text.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  if (isoMatch) {
    return toIsoDate(Number(isoMatch[1]), Number(isoMatch[2]), Number(isoMatch[3]));
  }

  const slashMatch = text.match(/\b(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})\b/);
  if (slashMatch) {
    const first = Number(slashMatch[1]);
    const second = Number(slashMatch[2]);
    let year = Number(slashMatch[3]);
    if (year < 100) year = year >= 50 ? 1900 + year : 2000 + year;
    const dayFirst = toIsoDate(year, second, first);
    const monthFirst = toIsoDate(year, first, second);
    return dayFirst || monthFirst;
  }

  const tokens = text
    .toLowerCase()
    .replace(/\bof\b/g, ' ')
    .replace(/\bthe\b/g, ' ')
    .replace(/-/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  for (let index = 0; index < tokens.length; index += 1) {
    const month = MONTHS[tokens[index]];
    if (!month) continue;

    const dayToken = tokens[index - 1] || tokens[index + 1];
    const yearTokenIndex =
      tokens[index + 1] && MONTHS[tokens[index + 1]] ? index + 2 : index + 1;
    const day = dayToken ? parseSpokenDay(dayToken.replace(/(st|nd|rd|th)$/i, '')) : null;
    const year = parseSpokenYear(tokens, yearTokenIndex);
    if (day && year) {
      const iso = toIsoDate(year, month, day);
      if (iso) return iso;
    }
  }

  const numericDayMonth = text.match(/\b(\d{1,2})\s+([a-z]+)\s+(\d{2,4}|\w+(?:\s+\w+)?)\b/i);
  if (numericDayMonth) {
    const month = MONTHS[numericDayMonth[2].toLowerCase()];
    const day = Number(numericDayMonth[1]);
    const yearText = numericDayMonth[3].toLowerCase().split(/\s+/);
    const year = parseSpokenYear(yearText, 0) || Number(yearText.join(''));
    if (month && day && year) {
      return toIsoDate(year, month, day);
    }
  }

  return null;
}

export function parseBirthWeightFromSpeech(transcript: string): string | null {
  const text = transcript.toLowerCase().replace(/,/g, '.');
  const numericMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:kg|kilograms?|kgs)?/);
  if (numericMatch) {
    const value = Number(numericMatch[1]);
    if (value > 0 && value < 20) return String(value);
  }

  const pointMatch = text.match(/(\d+)\s*point\s*(\d+)/);
  if (pointMatch) {
    const value = Number(`${pointMatch[1]}.${pointMatch[2]}`);
    if (value > 0 && value < 20) return String(value);
  }

  return null;
}

export interface ParsedChildProfileSpeech {
  full_name?: string;
  date_of_birth?: string;
  sex?: 'male' | 'female';
  birth_weight_kg?: string;
}

export function parseChildProfileFromSpeech(
  transcript: string,
): ParsedChildProfileSpeech {
  const text = transcript.trim();
  if (!text) return {};

  const result: ParsedChildProfileSpeech = {};
  const name =
    text.match(
      /(?:child(?:'s)?\s+name\s+is|named|called|name\s+is)\s+([^,.;]+?)(?:\s+born|\s+date|\s+on\b|,|\.|$)/i,
    )?.[1] || text.match(/^([A-Z][a-z]+(?:\s+[A-Z][a-z]+)+)/)?.[1];

  if (name) {
    const parsedName = parseNameFromSpeech(name);
    if (parsedName.length >= 2) {
      result.full_name = parsedName;
    }
  }

  if (!result.full_name) {
    const fallbackName = parseNameFromSpeech(text.split(/\bborn\b/i)[0] || '');
    if (fallbackName.length >= 2 && !/\b(january|february|march|april|may|june|july|august|september|october|november|december|\d{4})\b/i.test(fallbackName)) {
      result.full_name = fallbackName;
    }
  }

  const dob = parseDateOfBirthFromSpeech(text);
  if (dob) {
    result.date_of_birth = dob;
  }

  const sex = parseSexFromSpeech(text);
  if (sex) {
    result.sex = sex;
  }

  const weight = parseBirthWeightFromSpeech(text);
  if (weight) {
    result.birth_weight_kg = weight;
  }

  return result;
}
