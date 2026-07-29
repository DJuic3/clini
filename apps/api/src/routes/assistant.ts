import fs from 'fs';
import path from 'path';
import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../middleware/auth';
import { query } from '../config/db';
import { logAssistantInteraction } from '../services/assistantLogService';
import {
  countPredictedSymptoms,
  extractSymptomsFromTranscript,
} from '../services/nlpService';
import { answerFromRag } from '../services/ragService';
import { assessFeeling } from '../services/feelingAssessmentService';

interface QaRecord {
  id: string;
  domain: string;
  intent: string;
  questions: string[];
  answer: string;
  next_action: string;
  red_flags: string[];
  tags: string[];
}

interface AssistantAnswer {
  answer: string;
  nextAction: string;
  redFlags: string[];
  matchedId: string | null;
  score: number;
  retrieval?: 'rag' | 'keyword' | 'system';
}

interface UserRecordSummary {
  id: number;
  full_name: string;
  phone: string | null;
  email: string | null;
  facility_id: number | null;
  facility_name: string | null;
  language_pref: string;
  is_active: number;
  roles: string | null;
  encounter_count: number;
  latest_encounter_at: Date | null;
}

interface EncounterSummary {
  id: number;
  encounter_type: 'maternal' | 'child' | 'general';
  status: string;
  symptoms_json: Record<string, unknown> | string | null;
  notes: string | null;
  started_at: Date;
  risk_level: string | null;
  recommended_action: string | null;
  score: string | null;
  rationale: string | null;
}

interface ChildProfileSummary {
  id: number;
  system_child_id: string;
  full_name: string;
  date_of_birth: Date;
  sex: 'male' | 'female';
  birth_weight_kg: string | null;
  birth_height_cm: string | null;
  place_of_birth: string;
  place_of_birth_name: string | null;
  multiple_birth_type: string;
  current_location: string | null;
  facility_id: number | null;
  facility_name: string | null;
  guardian_names: string | null;
  active_risk_flags: string | null;
}

interface CountRow {
  total: number | string | null;
}

interface UserStatusCountRow extends CountRow {
  active: number | string | null;
  inactive: number | string | null;
}

interface RoleStatsRow {
  code: string;
  name: string;
  user_count: number | string | null;
}

interface EncounterStatsRow extends CountRow {
  maternal: number | string | null;
  child: number | string | null;
  general: number | string | null;
}

interface MotherChildStatsRow {
  total_mothers: number | string | null;
  mothers_with_children: number | string | null;
}

interface LinkedChildProfileRow {
  id: number;
  full_name: string;
  date_of_birth: Date | null;
  sex: 'male' | 'female' | null;
}

interface LinkedChildEncounterRow {
  id: number;
  started_at: Date;
  status: string;
  risk_level: string | null;
  symptoms_json: Record<string, unknown> | string | null;
}

const router = Router();
const stopwords = new Set([
  'a',
  'and',
  'are',
  'baby',
  'can',
  'child',
  'children',
  'could',
  'do',
  'for',
  'have',
  'hello',
  'hey',
  'hi',
  'how',
  'i',
  'in',
  'is',
  'it',
  'me',
  'my',
  'of',
  'or',
  'please',
  'possible',
  'sign',
  'signs',
  'should',
  'thanks',
  'the',
  'to',
  'warning',
  'what',
  'when',
  'with',
  'you',
  'your',
]);

let qaCache: QaRecord[] | null = null;

const recordLookupWords = new Set([
  'about',
  'address',
  'allergies',
  'allergy',
  'birth',
  'child',
  'condition',
  'details',
  'encounter',
  'feeding',
  'find',
  'growth',
  'guardian',
  'health',
  'history',
  'immunization',
  'immunisation',
  'information',
  'latest',
  'medicine',
  'medication',
  'mother',
  'patient',
  'person',
  'phone',
  'profile',
  'record',
  'records',
  'show',
  'someone',
  'tell',
  'user',
  'vaccination',
  'vaccine',
  'weight',
]);

const explicitRecordLookupWords = new Set([
  'about',
  'details',
  'find',
  'information',
  'latest',
  'profile',
  'record',
  'records',
  'show',
  'someone',
  'tell',
  'user',
]);

function hasExistenceLookupPhrase(question: string) {
  const tokens = tokenizePhrase(question);
  const normalized = tokens.join(' ');
  const personWords = ['person', 'someone', 'user', 'mother', 'child', 'guardian', 'patient'];
  const nameWords = ['called', 'named'];

  if (
    personWords.some((personWord) =>
      nameWords.some((nameWord) =>
        normalized.includes(`${personWord} ${nameWord}`),
      ),
    )
  ) {
    return true;
  }

  if (
    (normalized.includes('do we have') || normalized.includes('is there')) &&
    tokens.some((token) => personWords.includes(token))
  ) {
    return true;
  }

  return (
    normalized.includes('exist') &&
    tokens.some((token) => personWords.includes(token))
  );
}

function hasChildRelationshipQuestion(question: string) {
  const tokens = tokenizePhrase(question);
  const normalized = tokens.join(' ');
  const childWords = ['baby', 'babies', 'child', 'children', 'kid', 'kids'];
  const hasChildWord = tokens.some((token) => childWords.includes(token));
  if (!hasChildWord) return false;

  if (
    (normalized.includes('how many child') ||
      normalized.includes('how many children')) &&
    !tokens.some((token) => ['does', 'for', 'has', 'have', 'linked'].includes(token))
  ) {
    return false;
  }

  const hasRelationshipPhrase =
    normalized.includes('have a child') ||
    normalized.includes('has a child') ||
    normalized.includes('have any child') ||
    normalized.includes('has any child') ||
    normalized.includes('have children') ||
    normalized.includes('has children') ||
    normalized.includes('have kids') ||
    normalized.includes('has kids') ||
    normalized.includes('linked child') ||
    normalized.includes('linked children') ||
    normalized.includes('registered child') ||
    normalized.includes('registered children') ||
    normalized.includes('child in the system') ||
    normalized.includes('children in the system') ||
    normalized.includes('children does') ||
    normalized.includes('child does') ||
    normalized.includes('which child') ||
    normalized.includes('which children') ||
    normalized.includes('how many children') ||
    normalized.includes('how many child');

  if (!hasRelationshipPhrase) return false;

  const systemContextWords = [
    'linked',
    'profile',
    'profiles',
    'record',
    'records',
    'registered',
    'system',
  ];
  const questionWords = ['does', 'has', 'have', 'which'];
  return (
    tokens.some((token) => systemContextWords.includes(token)) ||
    tokens.some((token) => questionWords.includes(token)) &&
      !normalized.includes('my child')
  );
}

function hasSystemStatsIntent(question: string) {
  if (hasChildRelationshipQuestion(question)) return false;

  const tokens = tokenizePhrase(question);
  const normalized = tokens.join(' ');
  const statsWords = [
    'count',
    'counts',
    'many',
    'number',
    'numbers',
    'stat',
    'stats',
    'statistics',
    'total',
    'totals',
  ];
  const subjectWords = [
    'caregiver',
    'caregivers',
    'child',
    'children',
    'encounter',
    'encounters',
    'facilities',
    'facility',
    'guardian',
    'guardians',
    'mother',
    'mothers',
    'patient',
    'patients',
    'role',
    'roles',
    'staff',
    'user',
    'users',
  ];

  return (
    tokens.some((token) => ['stat', 'stats', 'statistics'].includes(token)) &&
      (tokens.length <= 5 ||
        ['dashboard', 'overview', 'system'].some((token) =>
          tokens.includes(token),
        )) ||
    normalized.includes('how many') && tokens.some((token) => subjectWords.includes(token)) ||
    tokens.some((token) => statsWords.includes(token)) &&
      tokens.some((token) => subjectWords.includes(token)) ||
    normalized.includes('role types') ||
    normalized.includes('types of roles')
  );
}

function tokenize(text: string): Set<string> {
  const tokens = text.toLowerCase().match(/[a-z0-9]+/g) || [];
  return new Set(
    tokens.filter((token) => token.length > 1 && !stopwords.has(token)),
  );
}

function tokenizePhrase(text: string): string[] {
  return text.toLowerCase().match(/[a-z0-9]+/g) || [];
}

function includesTokenPhrase(tokens: string[], phrase: string[]) {
  if (phrase.length === 0 || phrase.length > tokens.length) return false;

  for (let start = 0; start <= tokens.length - phrase.length; start += 1) {
    const matches = phrase.every(
      (token, offset) => tokens[start + offset] === token,
    );
    if (matches) return true;
  }

  return false;
}

function getQaDir() {
  return path.resolve(
    __dirname,
    '../../../../data/qa',
  );
}

function loadQaRecords() {
  if (qaCache) return qaCache;

  const qaDir = getQaDir();
  qaCache = fs
    .readdirSync(qaDir)
    .filter((file) => file.endsWith('.jsonl'))
    .flatMap((file) => {
      const raw = fs.readFileSync(path.join(qaDir, file), 'utf8');
      return raw
        .split('\n')
        .filter((line) => line.trim().length > 0)
        .map((line) => JSON.parse(line) as QaRecord);
    });

  return qaCache;
}

function hasRecordLookupIntent(question: string) {
  const tokens = tokenizePhrase(question);
  return (
    tokens.some((token) => recordLookupWords.has(token)) ||
    hasExistenceLookupPhrase(question) ||
    hasChildRelationshipQuestion(question)
  );
}

function hasExplicitRecordLookupIntent(question: string) {
  const tokens = tokenizePhrase(question);
  const normalized = tokens.join(' ');
  return (
    tokens.some((token) => explicitRecordLookupWords.has(token)) ||
    hasExistenceLookupPhrase(question) ||
    hasChildRelationshipQuestion(question) ||
    normalized.includes('who is') ||
    normalized.includes('what is') && tokens.includes('encounter')
  );
}

function isExistenceQuestion(question: string) {
  const normalized = tokenizePhrase(question).join(' ');
  return (
    hasExistenceLookupPhrase(question) ||
    normalized.includes('called') ||
    normalized.includes('named')
  );
}

function canReadRecords(user: Express.Request['user']) {
  return Boolean(
    user?.permissions.some((permission) =>
      [
        'user:manage',
        'patient:read_all',
        'patient:read_facility',
        'patient:read_linked',
        'encounter:read_facility',
        'encounter:read_linked',
      ].includes(permission),
    ),
  );
}

function canReadSystemStats(user: Express.Request['user']) {
  return Boolean(
    user?.permissions.some((permission) =>
      ['user:manage', 'role:manage', 'pilot:read', 'patient:read_all'].includes(
        permission,
      ),
    ),
  );
}

function canReadRecordForFacility(
  user: Express.Request['user'],
  facilityId: number | null,
) {
  if (!user) return false;
  if (
    user.permissions.includes('user:manage') ||
    user.permissions.includes('patient:read_all')
  ) {
    return true;
  }
  if (facilityId && user.facilityId === facilityId) {
    return (
      user.permissions.includes('patient:read_facility') ||
      user.permissions.includes('encounter:read_facility')
    );
  }
  return false;
}

function soundex(value: string) {
  const token = value.toLowerCase().replace(/[^a-z]/g, '');
  if (!token) return '';

  const first = token[0].toUpperCase();
  const codes: Record<string, string> = {
    b: '1',
    f: '1',
    p: '1',
    v: '1',
    c: '2',
    g: '2',
    j: '2',
    k: '2',
    q: '2',
    s: '2',
    x: '2',
    z: '2',
    d: '3',
    t: '3',
    l: '4',
    m: '5',
    n: '5',
    r: '6',
  };
  let output = first;
  let previousCode = codes[token[0]] || '';

  for (const char of token.slice(1)) {
    const code = codes[char] || '';
    if (code && code !== previousCode) output += code;
    previousCode = code;
  }

  return `${output}000`.slice(0, 4);
}

function editDistance(first: string, second: string) {
  const previous = Array.from({ length: second.length + 1 }, (_, index) => index);

  for (let firstIndex = 1; firstIndex <= first.length; firstIndex += 1) {
    const current = [firstIndex];
    for (let secondIndex = 1; secondIndex <= second.length; secondIndex += 1) {
      const cost = first[firstIndex - 1] === second[secondIndex - 1] ? 0 : 1;
      current[secondIndex] = Math.min(
        current[secondIndex - 1] + 1,
        previous[secondIndex] + 1,
        previous[secondIndex - 1] + cost,
      );
    }
    previous.splice(0, previous.length, ...current);
  }

  return previous[second.length];
}

function nameTokenVariants(token: string) {
  const variants = new Set([token]);
  if (token.startsWith('n') && token.length > 3) variants.add(token.slice(1));
  if (token.endsWith('e') && token.length > 4) variants.add(token.slice(0, -1));
  return variants;
}

function nameTokenScore(nameToken: string, spokenCandidate: string) {
  if (nameToken === spokenCandidate) return 8;

  const nameVariants = nameTokenVariants(nameToken);
  const spokenVariants = nameTokenVariants(spokenCandidate);
  for (const variant of nameVariants) {
    if (spokenVariants.has(variant)) return 6;
  }

  if (
    nameToken.length >= 4 &&
    spokenCandidate.length >= 4 &&
    (nameToken.startsWith(spokenCandidate) ||
      nameToken.endsWith(spokenCandidate) ||
      spokenCandidate.startsWith(nameToken) ||
      spokenCandidate.endsWith(nameToken))
  ) {
    return 5;
  }

  const maxLength = Math.max(nameToken.length, spokenCandidate.length);
  if (maxLength >= 4) {
    const similarity = 1 - editDistance(nameToken, spokenCandidate) / maxLength;
    if (similarity >= 0.86) return 7;
    if (similarity >= 0.75) return 5;
  }

  const nameSounds = [...nameVariants].map(soundex);
  const spokenSounds = [...spokenVariants].map(soundex);
  if (
    nameToken.length >= 4 &&
    spokenCandidate.length >= 4 &&
    nameSounds.some((nameSound) => spokenSounds.includes(nameSound))
  ) {
    return 5;
  }

  return 0;
}

function spokenNameCandidates(questionTokens: string[]) {
  const candidates = new Set(questionTokens.filter((token) => token.length > 1));

  for (let index = 0; index < questionTokens.length - 1; index += 1) {
    const joined = `${questionTokens[index]}${questionTokens[index + 1]}`;
    if (joined.length > 3) candidates.add(joined);
  }

  return [...candidates];
}

function nameMatchScore(questionTokens: string[], name: string) {
  const normalizedQuestion = questionTokens.join(' ');
  const nameTokens = tokenizePhrase(name).filter((token) => token.length > 1);
  const normalizedName = nameTokens.join(' ');
  const candidates = spokenNameCandidates(questionTokens);
  let score = normalizedQuestion.includes(normalizedName) ? 24 : 0;
  let strongTokenMatches = 0;

  for (const token of nameTokens) {
    const bestTokenScore = Math.max(
      0,
      ...candidates.map((candidate) => nameTokenScore(token, candidate)),
    );
    if (bestTokenScore >= 5) strongTokenMatches += 1;
    score += bestTokenScore;
  }

  if (nameTokens.length > 1 && strongTokenMatches === nameTokens.length) {
    score += 6;
  }

  return score;
}

function formatDate(value: Date | string | null | undefined) {
  if (!value) return null;
  return new Date(value).toISOString().slice(0, 10);
}

function formatLanguage(value: string | null | undefined) {
  const labels: Record<string, string> = {
    en: 'English',
    sn: 'Shona',
    nd: 'Ndebele',
  };
  return labels[String(value || '').toLowerCase()] || value || 'not recorded';
}

function formatPhoneForSpeech(value: string | null | undefined) {
  if (!value) return 'phone not recorded';
  const digits = value.replace(/\D/g, '');
  if (!digits) return value;
  if (digits.startsWith('263') && digits.length === 12) {
    return `+263 ${digits.slice(3, 5)} ${digits.slice(5, 8)} ${digits.slice(8)}`;
  }
  if (digits.length === 10) {
    return `${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}`;
  }
  return digits.replace(/(\d{3})(?=\d)/g, '$1 ').trim();
}

function toCount(value: number | string | null | undefined) {
  return Number(value || 0);
}

function summarizeSymptoms(symptoms: Record<string, unknown> | string | null) {
  if (!symptoms) return 'no symptoms recorded';
  const parsed =
    typeof symptoms === 'string'
      ? (() => {
          try {
            return JSON.parse(symptoms) as Record<string, unknown>;
          } catch {
            return {};
          }
        })()
      : symptoms;
  const active = Object.entries(parsed)
    .filter(([, value]) => {
      if (Array.isArray(value)) return value.length > 0;
      return Boolean(value);
    })
    .map(([key, value]) => {
      if (Array.isArray(value)) return `${key}: ${value.join(', ')}`;
      return value === true ? key : `${key}: ${value}`;
    });

  return active.length > 0 ? active.join('; ') : 'no symptoms recorded';
}

async function findBestUserRecord(question: string) {
  const questionTokens = tokenizePhrase(question);
  const rows = await query<UserRecordSummary[]>(
    `SELECT u.id, u.full_name, u.phone, u.email, u.facility_id,
            f.name AS facility_name, u.language_pref, u.is_active,
            GROUP_CONCAT(DISTINCT r.code) AS roles,
            COUNT(DISTINCT e.id) AS encounter_count,
            MAX(e.started_at) AS latest_encounter_at
     FROM users u
     LEFT JOIN facilities f ON f.id = u.facility_id
     LEFT JOIN user_roles ur ON ur.user_id = u.id
     LEFT JOIN roles r ON r.id = ur.role_id
     LEFT JOIN encounters e ON e.patient_user_id = u.id
     GROUP BY u.id
     LIMIT 500`,
  );

  const ranked = rows
    .map((row) => {
      const roles = (row.roles || '').split(',').filter(Boolean);
      let score = nameMatchScore(questionTokens, row.full_name);
      if (questionTokens.includes('mother') && roles.includes('mother')) score += 2;
      if (questionTokens.includes('guardian') && roles.includes('caregiver')) {
        score += 2;
      }
      if (questionTokens.includes('child') && row.encounter_count > 0) score += 1;
      return { row, score };
    })
    .sort((a, b) => b.score - a.score);

  return ranked[0]?.score >= 8 ? ranked[0] : null;
}

async function findBestChildProfile(question: string) {
  const questionTokens = tokenizePhrase(question);
  const rows = await query<ChildProfileSummary[]>(
    `SELECT cp.id, cp.system_child_id, cp.full_name, cp.date_of_birth, cp.sex,
            cp.birth_weight_kg, cp.birth_height_cm, cp.place_of_birth,
            cp.place_of_birth_name, cp.multiple_birth_type, cp.current_location,
            cp.facility_id, f.name AS facility_name,
            GROUP_CONCAT(DISTINCT cg.full_name) AS guardian_names,
            GROUP_CONCAT(DISTINCT crf.flag_label) AS active_risk_flags
     FROM child_profiles cp
     LEFT JOIN facilities f ON f.id = cp.facility_id
     LEFT JOIN child_guardian_links cgl ON cgl.child_id = cp.id
     LEFT JOIN child_guardians cg ON cg.id = cgl.guardian_id
     LEFT JOIN child_risk_flags crf ON crf.child_id = cp.id AND crf.status = 'active'
     GROUP BY cp.id
     LIMIT 500`,
  ).catch(() => []);

  const ranked = rows
    .map((row) => ({
      row,
      score: nameMatchScore(questionTokens, row.full_name),
    }))
    .sort((a, b) => b.score - a.score);

  return ranked[0]?.score >= 8 ? ranked[0] : null;
}

async function getLatestEncounters(userId: number) {
  return query<EncounterSummary[]>(
    `SELECT e.id, e.encounter_type, e.status, e.symptoms_json, e.notes,
            e.started_at, rs.risk_level, rs.recommended_action, rs.score,
            rs.rationale
     FROM encounters e
     LEFT JOIN risk_scores rs ON rs.encounter_id = e.id
     WHERE e.patient_user_id = :userId
     ORDER BY e.started_at DESC
     LIMIT 3`,
    { userId },
  );
}

async function getChildProfileDetails(childId: number) {
  const [growth, feeding, immunizations, allergies, medications] =
    await Promise.all([
      query<
        {
          measured_at: Date;
          weight_kg: string | null;
          length_height_cm: string | null;
          head_circumference_cm: string | null;
          nutrition_status: string;
        }[]
      >(
        `SELECT measured_at, weight_kg, length_height_cm,
                head_circumference_cm, nutrition_status
         FROM child_growth_measurements
         WHERE child_id = :childId
         ORDER BY measured_at DESC
         LIMIT 1`,
        { childId },
      ),
      query<
        {
          recorded_at: Date;
          breastfeeding_status: string;
          feeding_frequency: string | null;
          feeding_issues: string | null;
        }[]
      >(
        `SELECT recorded_at, breastfeeding_status, feeding_frequency, feeding_issues
         FROM child_feeding_records
         WHERE child_id = :childId
         ORDER BY recorded_at DESC
         LIMIT 1`,
        { childId },
      ),
      query<
        {
          vaccine_type: string;
          date_given: Date | null;
          next_scheduled_date: Date | null;
          status: string;
        }[]
      >(
        `SELECT vaccine_type, date_given, next_scheduled_date, status
         FROM child_immunization_records
         WHERE child_id = :childId
         ORDER BY COALESCE(date_given, next_scheduled_date) DESC
         LIMIT 5`,
        { childId },
      ),
      query<{ allergen_name: string; severity: string }[]>(
        `SELECT allergen_name, severity
         FROM child_allergies
         WHERE child_id = :childId AND is_active = 1
         ORDER BY created_at DESC
         LIMIT 5`,
        { childId },
      ),
      query<{ medication_name: string; status: string }[]>(
        `SELECT medication_name, status
         FROM child_medications
         WHERE child_id = :childId
         ORDER BY created_at DESC
         LIMIT 5`,
        { childId },
      ),
    ]);

  return {
    growth: growth[0] || null,
    feeding: feeding[0] || null,
    immunizations,
    allergies,
    medications,
  };
}

async function getLinkedChildrenForUser(userId: number) {
  const [profiles, encounterCases] = await Promise.all([
    query<LinkedChildProfileRow[]>(
      `SELECT DISTINCT cp.id, cp.full_name, cp.date_of_birth, cp.sex
       FROM child_profiles cp
       LEFT JOIN child_guardian_links cgl ON cgl.child_id = cp.id
       LEFT JOIN child_guardians cg ON cg.id = cgl.guardian_id
       WHERE cp.patient_user_id = :userId
          OR cg.linked_user_id = :userId
       ORDER BY cp.full_name`,
      { userId },
    ).catch(() => []),
    query<LinkedChildEncounterRow[]>(
      `SELECT e.id, e.started_at, e.status, e.symptoms_json, rs.risk_level
       FROM encounters e
       LEFT JOIN risk_scores rs ON rs.encounter_id = e.id
       WHERE e.patient_user_id = :userId
         AND e.encounter_type = 'child'
       ORDER BY e.started_at DESC`,
      { userId },
    ),
  ]);

  return { profiles, encounterCases };
}

async function answerSystemStatsQuestion(
  question: string,
  user: Express.Request['user'],
): Promise<AssistantAnswer | null> {
  if (!hasSystemStatsIntent(question)) return null;

  if (!canReadSystemStats(user)) {
    return {
      answer:
        'You are signed in, but your role does not allow me to read system statistics.',
      nextAction: 'Ask an administrator to assign a role with reporting access.',
      redFlags: [],
      matchedId: 'system_stats_forbidden',
      score: 1,
    };
  }

  const tokens = tokenizePhrase(question);
  const asksUsers = tokens.some((token) =>
    ['caregiver', 'caregivers', 'mother', 'mothers', 'patient', 'patients', 'staff', 'user', 'users'].includes(token),
  );
  const asksMothers = tokens.some((token) => ['mother', 'mothers'].includes(token));
  const asksRoles = tokens.some((token) => ['role', 'roles'].includes(token));
  const asksChildren = tokens.some((token) => ['child', 'children'].includes(token));
  const asksFacilities = tokens.some((token) =>
    ['facilities', 'facility'].includes(token),
  );
  const asksEncounters = tokens.some((token) =>
    ['encounter', 'encounters'].includes(token),
  );
  const asksOverview = tokens.some((token) =>
    ['dashboard', 'overview', 'stat', 'stats', 'statistics'].includes(token),
  );
  const includeAll =
    asksOverview ||
    ![asksUsers, asksRoles, asksChildren, asksFacilities, asksEncounters].some(
      Boolean,
    );

  const [
    userCounts,
    roleStats,
    facilityCounts,
    childProfileCounts,
    childEncounterCounts,
    motherChildCounts,
    encounterCounts,
  ] = await Promise.all([
      query<UserStatusCountRow[]>(
        `SELECT COUNT(*) AS total,
                SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END) AS active,
                SUM(CASE WHEN is_active = 0 THEN 1 ELSE 0 END) AS inactive
         FROM users`,
      ),
      query<RoleStatsRow[]>(
        `SELECT r.code, r.name, COUNT(DISTINCT ur.user_id) AS user_count
         FROM roles r
         LEFT JOIN user_roles ur ON ur.role_id = r.id
         GROUP BY r.id
         ORDER BY r.name`,
      ),
      query<CountRow[]>(`SELECT COUNT(*) AS total FROM facilities`),
      query<CountRow[]>(`SELECT COUNT(*) AS total FROM child_profiles`).catch(
        () => [{ total: 0 }],
      ),
      query<CountRow[]>(
        `SELECT COUNT(*) AS total
         FROM encounters
         WHERE encounter_type = 'child'`,
      ),
      query<MotherChildStatsRow[]>(
        `SELECT
           COUNT(DISTINCT u.id) AS total_mothers,
           COUNT(DISTINCT CASE
             WHEN cp.id IS NOT NULL OR linked_cp.id IS NOT NULL OR child_e.id IS NOT NULL
             THEN u.id
           END) AS mothers_with_children
         FROM users u
         JOIN user_roles ur ON ur.user_id = u.id
         JOIN roles r ON r.id = ur.role_id AND r.code = 'mother'
         LEFT JOIN child_profiles cp ON cp.patient_user_id = u.id
         LEFT JOIN child_guardians cg ON cg.linked_user_id = u.id
         LEFT JOIN child_guardian_links cgl ON cgl.guardian_id = cg.id
         LEFT JOIN child_profiles linked_cp ON linked_cp.id = cgl.child_id
         LEFT JOIN encounters child_e
           ON child_e.patient_user_id = u.id
          AND child_e.encounter_type = 'child'`,
      ).catch(() => [{ total_mothers: 0, mothers_with_children: 0 }]),
      query<EncounterStatsRow[]>(
        `SELECT COUNT(*) AS total,
                SUM(CASE WHEN encounter_type = 'maternal' THEN 1 ELSE 0 END) AS maternal,
                SUM(CASE WHEN encounter_type = 'child' THEN 1 ELSE 0 END) AS child,
                SUM(CASE WHEN encounter_type = 'general' THEN 1 ELSE 0 END) AS general
         FROM encounters`,
      ),
    ]);

  const userCount = userCounts[0];
  const encounterCount = encounterCounts[0];
  const childProfileCount = toCount(childProfileCounts[0]?.total);
  const childEncounterCount = toCount(childEncounterCounts[0]?.total);
  const motherChildCount = motherChildCounts[0];
  const motherRoleCount = toCount(
    roleStats.find((role) => role.code === 'mother')?.user_count,
  );
  const roleSummary =
    roleStats.length > 0
      ? roleStats
          .map((role) => `${role.name} (${role.code}): ${toCount(role.user_count)}`)
          .join(', ')
      : 'no roles recorded';
  const parts: string[] = [];

  if (asksMothers) {
    parts.push(`There are ${motherRoleCount} mothers in the system.`);
  } else if (includeAll || asksUsers) {
    parts.push(
      `There are ${toCount(userCount?.total)} users in the system: ${toCount(
        userCount?.active,
      )} active and ${toCount(userCount?.inactive)} inactive.`,
    );
  }

  if (asksMothers && asksChildren) {
    parts.push(
      `${toCount(
        motherChildCount?.mothers_with_children,
      )} of ${toCount(
        motherChildCount?.total_mothers,
      )} mothers have child records linked to their profiles. This includes child profiles and child encounter cases.`,
    );
  }

  if (includeAll || asksRoles) {
    parts.push(
      `There are ${roleStats.length} role types: ${
        roleStats.map((role) => role.name).join(', ') || 'none recorded'
      }. Users by role: ${roleSummary}.`,
    );
  }

  if (includeAll || asksFacilities) {
    parts.push(
      `There are ${toCount(facilityCounts[0]?.total)} facilities recorded.`,
    );
  }

  if (includeAll || asksChildren) {
    parts.push(
      `There are ${
        childProfileCount + childEncounterCount
      } child records in total: ${childProfileCount} child profiles and ${childEncounterCount} child encounter cases.`,
    );
  }

  if (includeAll || asksEncounters) {
    parts.push(
      `There are ${toCount(encounterCount?.total)} encounters: ${toCount(
        encounterCount?.maternal,
      )} maternal, ${toCount(encounterCount?.child)} child, and ${toCount(
        encounterCount?.general,
      )} general.`,
    );
  }

  return {
    answer: parts.join(' '),
    nextAction:
      'Ask for a specific count, such as how many users, role types, child records, facilities, or encounters are in the system.',
    redFlags: [],
    matchedId: 'system_stats',
    score: 1,
  };
}

function systemRecordFallback(question: string): AssistantAnswer | null {
  if (!hasRecordLookupIntent(question)) return null;
  return {
    answer:
      'I can look up a mother, child, guardian, or user record, but I need the person’s name. For example, ask: tell me about Anesu Sibanda, or show me Rudo Nyoni’s latest encounter.',
    nextAction:
      'Ask again with the person’s full name or enough of the name to find the record.',
    redFlags: [],
    matchedId: 'system_record_missing_name',
    score: 1,
  };
}

async function answerSystemRecordQuestion(
  question: string,
  user: Express.Request['user'],
): Promise<AssistantAnswer | null> {
  if (!hasRecordLookupIntent(question)) return null;
  const explicitRecordLookup = hasExplicitRecordLookupIntent(question);
  if (!explicitRecordLookup) return null;

  if (!canReadRecords(user)) {
    return {
      answer:
        'You are signed in, but your role does not allow me to read patient or user records.',
      nextAction: 'Ask an administrator to assign the correct record access role.',
      redFlags: [],
      matchedId: 'system_record_forbidden',
      score: 1,
    };
  }

  const [matchedUser, matchedChild] = await Promise.all([
    findBestUserRecord(question),
    findBestChildProfile(question),
  ]);
  const existenceQuestion = isExistenceQuestion(question);
  const childRelationshipQuestion = hasChildRelationshipQuestion(question);

  if (childRelationshipQuestion) {
    if (!matchedUser) {
      return {
        answer:
          'I could not find a matching person or mother record in the system from that name, so I cannot confirm whether they have a child record.',
        nextAction:
          'Ask again with the full name, for example: does Makanaka Chuma have a child in the system?',
        redFlags: [],
        matchedId: 'system_record_not_found',
        score: 1,
      };
    }

    if (!canReadRecordForFacility(user, matchedUser.row.facility_id)) {
      return {
        answer:
          'I found a possible person record, but your role or facility access does not allow me to read linked child records.',
        nextAction:
          'Ask an administrator or clinician with the right facility access to view the record.',
        redFlags: [],
        matchedId: 'system_record_forbidden',
        score: matchedUser.score,
      };
    }

    const linkedChildren = await getLinkedChildrenForUser(matchedUser.row.id);
    const childRecordCount =
      linkedChildren.profiles.length + linkedChildren.encounterCases.length;
    const profileSummary =
      linkedChildren.profiles.length > 0
        ? `Child profiles: ${linkedChildren.profiles
            .map((child) => {
              const dob = formatDate(child.date_of_birth);
              return `${child.full_name}${dob ? `, born ${dob}` : ''}`;
            })
            .join('; ')}.`
        : 'No child profile records are linked.';
    const encounterSummary =
      linkedChildren.encounterCases.length > 0
        ? `Child encounter cases: ${linkedChildren.encounterCases
            .slice(0, 3)
            .map(
              (encounter) =>
                `case ${encounter.id} on ${
                  formatDate(encounter.started_at) || 'unknown date'
                }, status ${encounter.status}`,
            )
            .join('; ')}.`
        : 'No child encounter cases are linked.';

    return {
      answer:
        childRecordCount > 0
          ? `Yes, ${matchedUser.row.full_name} has ${childRecordCount} child record${childRecordCount === 1 ? '' : 's'} linked in the system. ${profileSummary} ${encounterSummary}`
          : `No, I found ${matchedUser.row.full_name}, but I could not find any child records linked to this profile. I checked child profiles, guardian links, and child encounter cases.`,
      nextAction:
        childRecordCount > 0
          ? 'Open the user view to see linked children, or ask for the child case details by name or record.'
          : 'If this person should have a child record, add a child profile or record a child encounter for the mother/person.',
      redFlags: [],
      matchedId: `system_user_children_${matchedUser.row.id}`,
      score: matchedUser.score,
    };
  }

  if (
    matchedChild &&
    matchedChild.score >= (matchedUser?.score || 0) &&
    canReadRecordForFacility(user, matchedChild.row.facility_id)
  ) {
    const details = await getChildProfileDetails(matchedChild.row.id);
    const parts = [
      existenceQuestion
        ? `Yes, I found ${matchedChild.row.full_name} in the system.`
        : `${matchedChild.row.full_name} is a ${matchedChild.row.sex} child with system ID ${matchedChild.row.system_child_id}.`,
      existenceQuestion
        ? `This is a ${matchedChild.row.sex} child record with system ID ${matchedChild.row.system_child_id}.`
        : null,
      `Date of birth: ${formatDate(matchedChild.row.date_of_birth) || 'not recorded'}.`,
      `Birth weight: ${matchedChild.row.birth_weight_kg || 'not recorded'} kg. Birth height: ${matchedChild.row.birth_height_cm || 'not recorded'} cm.`,
      `Place of birth: ${matchedChild.row.place_of_birth_name || matchedChild.row.place_of_birth}.`,
      `Guardians: ${matchedChild.row.guardian_names || 'not recorded'}.`,
      details.growth
        ? `Latest growth: ${details.growth.weight_kg || 'no'} kg, ${details.growth.length_height_cm || 'no'} cm, nutrition status ${details.growth.nutrition_status}.`
        : 'No growth measurement is recorded yet.',
      details.feeding
        ? `Latest feeding: ${details.feeding.breastfeeding_status}, ${details.feeding.feeding_frequency || 'frequency not recorded'}. ${details.feeding.feeding_issues || ''}`.trim()
        : 'No feeding record is recorded yet.',
      details.immunizations.length > 0
        ? `Recent immunizations: ${details.immunizations
            .map((item) => `${item.vaccine_type} ${item.status}`)
            .join(', ')}.`
        : 'No immunization records are recorded yet.',
      details.allergies.length > 0
        ? `Active allergies: ${details.allergies
            .map((item) => `${item.allergen_name} (${item.severity})`)
            .join(', ')}.`
        : 'No active allergies are recorded.',
      details.medications.length > 0
        ? `Medications: ${details.medications
            .map((item) => `${item.medication_name} (${item.status})`)
            .join(', ')}.`
        : 'No current medication records are recorded.',
      matchedChild.row.active_risk_flags
        ? `Active risk flags: ${matchedChild.row.active_risk_flags}.`
        : 'No active risk flags are recorded.',
    ].filter(Boolean) as string[];

    return {
      answer: parts.join(' '),
      nextAction:
        'Open the child record page when available, or ask about growth, feeding, immunizations, allergies, medicines, or risk flags by name.',
      redFlags: matchedChild.row.active_risk_flags
        ? matchedChild.row.active_risk_flags.split(',')
        : [],
      matchedId: `system_child_${matchedChild.row.id}`,
      score: matchedChild.score,
    };
  }

  if (!matchedUser) {
    if (existenceQuestion) {
      return {
        answer:
          'I could not find a matching person or child record in the system from that name. Try the full name, phone number, or a more specific spelling.',
        nextAction:
          'Ask again with the person’s full name, for example: do we have someone called Anesu Sibanda?',
        redFlags: [],
        matchedId: 'system_record_not_found',
        score: 1,
      };
    }
    return systemRecordFallback(question);
  }

  if (!canReadRecordForFacility(user, matchedUser.row.facility_id)) {
    return {
      answer:
        'I found a possible record, but your role or facility access does not allow me to read it.',
      nextAction:
        'Ask an administrator or clinician with the right facility access to view the record.',
      redFlags: [],
      matchedId: 'system_record_forbidden',
      score: matchedUser.score,
    };
  }

  const roles = (matchedUser.row.roles || '').split(',').filter(Boolean);
  const encounters = await getLatestEncounters(matchedUser.row.id);
  const latest = encounters[0];
  const answerParts = [
    existenceQuestion
      ? `Yes, I found ${matchedUser.row.full_name} in the system.`
      : `${matchedUser.row.full_name} is ${matchedUser.row.is_active ? 'an active' : 'an inactive'} user.`,
    existenceQuestion
      ? `The account is ${matchedUser.row.is_active ? 'active' : 'inactive'}.`
      : null,
    `Roles: ${roles.length > 0 ? roles.join(', ') : 'none recorded'}.`,
    `Facility: ${matchedUser.row.facility_name || 'not assigned'}.`,
    `Preferred language: ${formatLanguage(matchedUser.row.language_pref)}.`,
    `Contact: ${formatPhoneForSpeech(matchedUser.row.phone)}; ${matchedUser.row.email || 'email not recorded'}.`,
    `Encounters recorded: ${matchedUser.row.encounter_count || 0}.`,
  ].filter(Boolean) as string[];

  if (latest) {
    answerParts.push(
      `Latest encounter was ${latest.encounter_type} on ${formatDate(
        latest.started_at,
      )}, status ${latest.status}.`,
      `Risk level: ${latest.risk_level || 'not recorded'}, recommended action: ${latest.recommended_action || 'not recorded'}.`,
      `Symptoms: ${summarizeSymptoms(latest.symptoms_json)}.`,
    );
    if (latest.notes) answerParts.push(`Notes: ${latest.notes}`);
  } else {
    answerParts.push('No encounter history is recorded yet.');
  }

  return {
    answer: answerParts.join(' '),
    nextAction:
      'Ask for latest encounter, contact details, roles, facility, or health summary by the person’s name.',
    redFlags: latest?.risk_level === 'high' ? ['latest encounter high risk'] : [],
    matchedId: `system_user_${matchedUser.row.id}`,
    score: matchedUser.score,
  };
}

function answerQuestion(question: string): AssistantAnswer {
  const questionTokens = tokenize(question);
  const questionPhraseTokens = tokenizePhrase(question);
  let bestScore = 0;
  let bestRecord: QaRecord | null = null;

  for (const record of loadQaRecords()) {
    const questionBank = record.questions.join(' ');
    const questionBankTokens = tokenize(questionBank);
    const intentTokens = tokenize(record.intent);
    const tagTokens = tokenize(record.tags.join(' '));
    let score = 0;
    let matchedImportantTerms = 0;

    for (const token of questionTokens) {
      if (questionBankTokens.has(token)) {
        score += 3;
        matchedImportantTerms += 1;
      }
      if (intentTokens.has(token)) {
        score += 2;
        matchedImportantTerms += 1;
      }
      if (tagTokens.has(token)) {
        score += 1;
        matchedImportantTerms += 1;
      }
    }

    let phraseBonus = 0;
    for (const example of record.questions) {
      const exampleTokens = tokenizePhrase(example);
      if (includesTokenPhrase(questionPhraseTokens, exampleTokens)) {
        phraseBonus = Math.max(
          phraseBonus,
          5 + exampleTokens.length * 2,
        );
      }
    }
    score += phraseBonus;

    if (score > 0 && matchedImportantTerms === 0 && phraseBonus === 0) {
      score = 0;
    }

    if (score > bestScore) {
      bestScore = score;
      bestRecord = record;
    }
  }

  if (!bestRecord || bestScore < 6) {
    return {
      answer:
        'I do not have enough information to answer that safely. Please tell me the child age, the main symptom, how long it has been happening, and whether there is fever, poor feeding, vomiting, diarrhoea, breathing difficulty, or unusual sleepiness.',
      nextAction:
        'Ask again with the main symptom and age, or seek help from a health worker if symptoms are worrying or worsening.',
      redFlags: [
        'unable to drink or breastfeed',
        'breathing difficulty',
        'convulsions',
        'lethargy',
        'worsening symptoms',
      ],
      matchedId: null,
      score: bestScore,
      retrieval: 'keyword',
    };
  }

  return {
    answer: bestRecord.answer,
    nextAction: bestRecord.next_action,
    redFlags: bestRecord.red_flags,
    matchedId: bestRecord.id,
    score: bestScore,
    retrieval: 'keyword',
  };
}

router.use(authenticate);

router.post('/extract-symptoms', async (req, res) => {
  const schema = z.object({
    transcript: z.string().min(2).max(2000),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  const symptoms = extractSymptomsFromTranscript(parsed.data.transcript);
  return res.json({
    transcript: parsed.data.transcript,
    symptoms,
    predictedCount: countPredictedSymptoms(symptoms),
  });
});

router.post('/ask', async (req, res) => {
  const schema = z.object({
    question: z.string().min(2).max(500),
    inputSource: z.enum(['typed', 'voice', 'api']).optional(),
  });
  const parsed = schema.safeParse(req.body);

  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  const statsAnswer = await answerSystemStatsQuestion(
    parsed.data.question,
    req.user,
  );
  const recordAnswer =
    statsAnswer ||
    (await answerSystemRecordQuestion(parsed.data.question, req.user));

  let qaAnswer: AssistantAnswer;
  if (recordAnswer) {
    qaAnswer = { ...recordAnswer, retrieval: 'system' };
  } else {
    const keywordAnswer = answerQuestion(parsed.data.question);
    const ragAnswer = answerFromRag(parsed.data.question);
    const keywordConfident =
      Boolean(keywordAnswer.matchedId) && keywordAnswer.score >= 6;

    if (keywordConfident && ragAnswer?.matchedId) {
      // Prefer keyword when both fire; keep RAG if it agrees on answer text.
      qaAnswer =
        ragAnswer.answer === keywordAnswer.answer
          ? {
              answer: ragAnswer.answer,
              nextAction: ragAnswer.nextAction,
              redFlags: ragAnswer.redFlags,
              matchedId: ragAnswer.matchedId,
              score: ragAnswer.score,
              retrieval: 'rag',
            }
          : keywordAnswer;
    } else if (keywordConfident) {
      qaAnswer = keywordAnswer;
    } else if (ragAnswer) {
      qaAnswer = {
        answer: ragAnswer.answer,
        nextAction: ragAnswer.nextAction,
        redFlags: ragAnswer.redFlags,
        matchedId: ragAnswer.matchedId,
        score: ragAnswer.score,
        retrieval: 'rag',
      };
    } else {
      qaAnswer = keywordAnswer;
    }
  }

  const extractedSymptoms = extractSymptomsFromTranscript(parsed.data.question);

  const payload = {
    question: parsed.data.question,
    ...qaAnswer,
    extractedSymptoms,
  };

  try {
    await logAssistantInteraction({
      userId: req.user?.id,
      question: parsed.data.question,
      matchedId: qaAnswer.matchedId,
      score: qaAnswer.score,
      answer: qaAnswer.answer,
      nextAction: qaAnswer.nextAction,
      redFlags: qaAnswer.redFlags,
      extractedSymptoms: { ...extractedSymptoms },
      inputSource: parsed.data.inputSource || 'typed',
    });
  } catch (err) {
    console.error('Failed to log assistant interaction', err);
  }

  return res.json(payload);
});

router.post('/assess', async (req, res) => {
  const schema = z.object({
    description: z.string().trim().min(2).max(1000),
    inputSource: z.enum(['typed', 'voice', 'api']).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  const assessment = assessFeeling(parsed.data.description);

  try {
    await logAssistantInteraction({
      userId: req.user?.id,
      question: parsed.data.description,
      matchedId: assessment.matchedId,
      score: assessment.score,
      answer: `${assessment.possibleProblem}\n${assessment.guidance}`,
      nextAction: assessment.whatToDo,
      redFlags: assessment.redFlags,
      extractedSymptoms: Object.fromEntries(
        assessment.detectedSymptoms.map((symptom) => [symptom, true]),
      ),
      inputSource: parsed.data.inputSource || 'typed',
    });
  } catch (err) {
    console.error('Failed to log feeling assessment', err);
  }

  return res.json(assessment);
});

export default router;
