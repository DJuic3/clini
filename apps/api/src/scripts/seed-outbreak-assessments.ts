/**
 * Seed child sick assessments for outbreak early-warning testing.
 *
 * Creates clustered disease patterns (relative to today) that should surface as
 * Watch / Rising / Urgent on /outbreaks.
 *
 * Usage:
 *   npm run seed:outbreaks --workspace=@clini_voice_ai/api
 *   npm run db:seed:outbreaks
 *
 * Safe to re-run: removes previous rows tagged [outbreak-seed].
 */
import type { ResultSetHeader } from 'mysql2';
import { pool, query } from '../config/db';

const SEED_TAG = '[outbreak-seed]';

type Severity = 'low' | 'medium' | 'high' | 'critical';

interface AssessmentSeed {
  childId: number;
  facilityId: number;
  diseaseCode: string;
  daysAgo: number;
  hour?: number;
  severity: Severity;
  symptoms: string;
  classification: string;
  action: string;
  referralNeeded?: boolean;
}

function assessedAt(daysAgo: number, hour = 10) {
  const d = new Date();
  d.setHours(hour, 20, 0, 0);
  d.setDate(d.getDate() - daysAgo);
  return d;
}

function mysqlDateTime(value: Date) {
  const y = value.getFullYear();
  const m = String(value.getMonth() + 1).padStart(2, '0');
  const d = String(value.getDate()).padStart(2, '0');
  const hh = String(value.getHours()).padStart(2, '0');
  const mm = String(value.getMinutes()).padStart(2, '0');
  const ss = String(value.getSeconds()).padStart(2, '0');
  return `${y}-${m}-${d} ${hh}:${mm}:${ss}`;
}

async function main() {
  const adminRows = await query<Array<{ id: number }>>(
    `SELECT id FROM users ORDER BY id ASC LIMIT 1`,
  );
  const adminId = adminRows[0]?.id;
  if (!adminId) {
    throw new Error('No users found. Run main seeds first.');
  }

  const diseaseRows = await query<Array<{ id: number; code: string; name: string }>>(
    `SELECT id, code, name FROM childhood_diseases WHERE is_active = 1`,
  );
  const diseaseByCode = new Map(diseaseRows.map((row) => [row.code, row]));

  const children = await query<
    Array<{
      id: number;
      full_name: string;
      facility_id: number | null;
      ward_id: number | null;
    }>
  >(
    `SELECT id, full_name, facility_id, ward_id
     FROM child_profiles
     WHERE is_active = 1
     ORDER BY id ASC`,
  );

  if (children.length < 4) {
    throw new Error(
      `Need at least 4 child profiles to seed outbreak clusters (found ${children.length}).`,
    );
  }

  const byFacilityWard = (facilityId: number, wardId: number | null) =>
    children.filter(
      (child) =>
        Number(child.facility_id) === facilityId &&
        (wardId == null
          ? child.ward_id == null
          : Number(child.ward_id) === wardId),
    );

  const sengaNorth = byFacilityWard(1, 4);
  const sengaSouth = byFacilityWard(1, 5);
  const mkobaA = byFacilityWard(2, 6);
  const mkobaB = byFacilityWard(2, 7);
  const gweruWest = byFacilityWard(3, 9);
  const gweruEast = byFacilityWard(3, 8);

  const pick = <T,>(rows: T[], index: number, fallback: T[]) =>
    rows[index % Math.max(rows.length, 1)] || fallback[index % fallback.length];

  const poolChildren = [...children];

  const assessments: AssessmentSeed[] = [];

  // --- Critical: diarrhoea cluster at Senga North (many cases in 7 days) ---
  const diarrhoeaKids = sengaNorth.length
    ? sengaNorth
    : poolChildren.filter((c) => Number(c.facility_id) === 1);
  for (const [i, day] of [0, 0, 1, 1, 2, 3, 4, 5].entries()) {
    const child = pick(diarrhoeaKids, i, poolChildren);
    assessments.push({
      childId: child.id,
      facilityId: Number(child.facility_id || 1),
      diseaseCode: 'DIARRHOEA',
      daysAgo: day,
      hour: 9 + (i % 6),
      severity: i < 2 ? 'high' : 'medium',
      symptoms: 'Watery stools, some vomiting, drinking poorly',
      classification: 'Acute diarrhoea — dehydration risk',
      action: 'ORS, zinc, danger-sign counselling',
      referralNeeded: i === 0,
    });
  }
  // Quiet baseline earlier (keeps ratio elevated)
  for (const [i, day] of [18, 25, 32].entries()) {
    const child = pick(diarrhoeaKids, i, poolChildren);
    assessments.push({
      childId: child.id,
      facilityId: Number(child.facility_id || 1),
      diseaseCode: 'DIARRHOEA',
      daysAgo: day,
      severity: 'low',
      symptoms: 'Loose stools for 1 day, drinking well',
      classification: 'Diarrhoea — no dehydration',
      action: 'ORS demo; home care advice',
    });
  }

  // --- Critical: measles at Mkoba 14 A (3+ in last 3 days) ---
  const measlesKids = mkobaA.length
    ? mkobaA
    : poolChildren.filter((c) => Number(c.facility_id) === 2);
  for (const [i, day] of [0, 1, 2].entries()) {
    const child = pick(measlesKids, i, poolChildren);
    assessments.push({
      childId: child.id,
      facilityId: Number(child.facility_id || 2),
      diseaseCode: 'MEASLES',
      daysAgo: day,
      hour: 11 + i,
      severity: 'high',
      symptoms: 'Fever, rash, cough, red eyes',
      classification: 'Suspected measles',
      action: 'Isolation advice; notify district; vitamin A',
      referralNeeded: true,
    });
  }

  // --- Alert/watch: malaria rising at Gweru West ---
  const malariaKids = gweruWest.length
    ? gweruWest
    : poolChildren.filter((c) => Number(c.facility_id) === 3);
  for (const [i, day] of [0, 2, 3, 5].entries()) {
    const child = pick(malariaKids, i, poolChildren);
    assessments.push({
      childId: child.id,
      facilityId: Number(child.facility_id || 3),
      diseaseCode: 'MALARIA',
      daysAgo: day,
      hour: 14,
      severity: 'medium',
      symptoms: 'Fever, chills, lethargy',
      classification: 'Suspected malaria',
      action: 'RDT and antimalarial per protocol',
    });
  }
  for (const day of [20, 28]) {
    const child = pick(malariaKids, 0, poolChildren);
    assessments.push({
      childId: child.id,
      facilityId: Number(child.facility_id || 3),
      diseaseCode: 'MALARIA',
      daysAgo: day,
      severity: 'low',
      symptoms: 'Mild fever',
      classification: 'Fever — malaria negative previously',
      action: 'Symptomatic care',
    });
  }

  // --- Watch: pneumonia bump at Senga South ---
  const pneumoniaKids = sengaSouth.length ? sengaSouth : diarrhoeaKids;
  for (const [i, day] of [1, 2, 4].entries()) {
    const child = pick(pneumoniaKids, i, poolChildren);
    assessments.push({
      childId: child.id,
      facilityId: Number(child.facility_id || 1),
      diseaseCode: 'PNEUMONIA',
      daysAgo: day,
      severity: 'high',
      symptoms: 'Fast breathing, cough, fever',
      classification: 'Pneumonia',
      action: 'Oral antibiotic; review in 48 hours',
      referralNeeded: i === 0,
    });
  }

  // --- Normal background noise ---
  const quietKids = [...mkobaB, ...gweruEast, ...poolChildren];
  for (const [i, day] of [3, 10, 22].entries()) {
    const child = pick(quietKids, i, poolChildren);
    assessments.push({
      childId: child.id,
      facilityId: Number(child.facility_id || 2),
      diseaseCode: 'URI',
      daysAgo: day,
      severity: 'low',
      symptoms: 'Runny nose, mild cough',
      classification: 'Upper respiratory infection',
      action: 'Supportive care',
    });
  }

  const [deleted] = await pool.query<ResultSetHeader>(
    `DELETE FROM child_sick_assessments WHERE notes LIKE ?`,
    [`%${SEED_TAG}%`],
  );

  let inserted = 0;
  const missingDiseases = new Set<string>();

  for (const row of assessments) {
    const disease = diseaseByCode.get(row.diseaseCode);
    if (!disease) {
      missingDiseases.add(row.diseaseCode);
      continue;
    }

    await pool.query(
      `INSERT INTO child_sick_assessments (
         child_id, facility_id, disease_id, assessed_at,
         symptoms_summary, danger_signs, classification, severity,
         action_taken, referral_needed, notes, recorded_by_user_id
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        row.childId,
        row.facilityId,
        disease.id,
        mysqlDateTime(assessedAt(row.daysAgo, row.hour)),
        row.symptoms,
        row.referralNeeded ? 'Danger signs reviewed' : 'None reported',
        row.classification,
        row.severity,
        row.action,
        row.referralNeeded ? 1 : 0,
        `${SEED_TAG} Demo ${disease.code} cluster for outbreak testing.`,
        adminId,
      ],
    );
    inserted += 1;
  }

  const totals = await query<
    Array<{ code: string; n: number; recent7: number }>
  >(
    `SELECT cd.code,
            COUNT(*) AS n,
            SUM(CASE WHEN csa.assessed_at >= DATE_SUB(NOW(), INTERVAL 7 DAY) THEN 1 ELSE 0 END) AS recent7
     FROM child_sick_assessments csa
     JOIN childhood_diseases cd ON cd.id = csa.disease_id
     WHERE csa.notes LIKE :tag
     GROUP BY cd.code
     ORDER BY recent7 DESC, n DESC`,
    { tag: `%${SEED_TAG}%` },
  );

  console.log(`Removed previous outbreak seed rows: ${deleted.affectedRows}`);
  console.log(`Inserted sick assessments: ${inserted}`);
  if (missingDiseases.size) {
    console.warn(
      `Skipped missing disease codes: ${Array.from(missingDiseases).join(', ')}`,
    );
  }
  console.log('Seeded disease totals (all / last 7 days):');
  for (const row of totals) {
    console.log(`  - ${row.code}: ${row.n} total, ${row.recent7} in last 7 days`);
  }
  console.log('\nOpen http://localhost:3000/outbreaks and click Refresh.');
  console.log(
    'Expect Urgent (measles / diarrhoea), Rising (malaria), and Keep watching (pneumonia).',
  );
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
