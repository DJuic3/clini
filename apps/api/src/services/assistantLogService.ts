import { pool } from '../config/db';

export async function logAssistantInteraction(input: {
  userId?: number | null;
  question: string;
  matchedId?: string | null;
  score?: number | null;
  answer?: string | null;
  nextAction?: string | null;
  redFlags?: string[];
  extractedSymptoms?: object | null;
  inputSource?: 'typed' | 'voice' | 'api';
}) {
  await pool.query(
    `INSERT INTO assistant_interactions
       (user_id, question, matched_id, score, answer_preview, next_action,
        red_flags_json, extracted_symptoms_json, input_source)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      input.userId ?? null,
      input.question,
      input.matchedId ?? null,
      input.score ?? null,
      input.answer ? input.answer.slice(0, 500) : null,
      input.nextAction ? input.nextAction.slice(0, 500) : null,
      JSON.stringify(input.redFlags || []),
      input.extractedSymptoms
        ? JSON.stringify(input.extractedSymptoms)
        : null,
      input.inputSource || 'typed',
    ],
  );
}
