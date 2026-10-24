/**
 * Outbreak warning demo data set.
 *
 * Creates its own clinics, wards and demo children if they are missing, then adds
 * sick-child assessments dated relative to today so /outbreaks shows Urgent,
 * Rising and Keep watching warnings, plus one place at the usual level.
 *
 * Usage:
 *   npm run db:seed:outbreak-dataset
 *
 * Safe to re-run. Rerun it to move the cases forward to the current date.
 */
import type { ResultSetHeader } from 'mysql2';
import { pool, query } from '../config/db';
import { scoreOutbreak } from '../services/outbreakService';

const TAG = '[outbreak-dataset]';
const CHILDREN_PER_WARD = 8;

type Severity = 'low' | 'medium' | 'high' | 'critical';

interface FacilitySeed {
  code: string;
  name: string;
  ward: string;
  address: string;
}

interface WardSeed {
  facilityCode: string;
  code: string;
  name: string;
}

interface ClusterSeed {
  label: string;
  wardCode: string;
  diseaseCode: string;
  /** Days before today. Repeat a day for more than one case that day. */
  recentDays: number[];
  /** Days 7 to 34 before today: the usual level for this place. */
  baselineDays: number[];
  severity: Severity;
  symptoms: string;
  classification: string;
  action: string;
}

const facilities: FacilitySeed[] = [
  { code: 'SENGA-01', name: 'Senga Clinic', ward: 'Senga', address: 'Senga, Gweru, Zimbabwe' },
  { code: 'MKOBA-01', name: 'Mkoba Polyclinic', ward: 'Mkoba 14', address: 'Mkoba, Gweru, Zimbabwe' },
  {
    code: 'GPH-01',
    name: 'Gweru Provincial Hospital',
    ward: 'Central',
    address: 'Hospital Road, Gweru, Zimbabwe',
  },
];

const wards: WardSeed[] = [
  { facilityCode: 'SENGA-01', code: 'SENGA-N', name: 'Senga North' },
  { facilityCode: 'SENGA-01', code: 'SENGA-S', name: 'Senga South' },
  { facilityCode: 'MKOBA-01', code: 'MKOBA-14A', name: 'Mkoba 14 A' },
  { facilityCode: 'MKOBA-01', code: 'MKOBA-14B', name: 'Mkoba 14 B' },
  { facilityCode: 'GPH-01', code: 'GPH-E', name: 'Central East' },
  { facilityCode: 'GPH-01', code: 'GPH-W', name: 'Central West' },
];

/**
 * Every cluster fills recent (0–6) and baseline (8–34) so the UI never shows
 * 0 for recent3 / recent7 / baselineWeekly / ratio. Levels are tuned via counts.
 */
const clusters: ClusterSeed[] = [
  {
    label: 'Cholera, 5 cases in 3 days',
    wardCode: 'SENGA-N',
    diseaseCode: 'CHOLERA',
    recentDays: [0, 0, 1, 1, 2],
    baselineDays: [10, 14, 18, 22, 28, 32],
    severity: 'critical',
    symptoms: 'Profuse watery stools, vomiting, sunken eyes',
    classification: 'Suspected cholera with dehydration',
    action: 'ORS, IV fluids if severe, notify district same day',
  },
  {
    label: 'Skin infection, 9 cases in 7 days',
    wardCode: 'GPH-E',
    diseaseCode: 'SKIN_INF',
    recentDays: [0, 1, 2, 3, 3, 4, 5, 6, 6],
    baselineDays: [9, 12, 16, 20, 24, 28],
    severity: 'medium',
    symptoms: 'Crusted sores on face and arms, mild fever',
    classification: 'Impetigo',
    action: 'Wash sores, topical antibiotic, review in 3 days',
  },
  {
    label: 'Malaria, about double the usual level',
    wardCode: 'GPH-W',
    diseaseCode: 'MALARIA',
    recentDays: [0, 1, 3, 5],
    baselineDays: [10, 24],
    severity: 'medium',
    symptoms: 'Fever, chills, vomiting',
    classification: 'Suspected malaria',
    action: 'RDT and antimalarial per protocol',
  },
  {
    label: 'Pneumonia, 5 cases in 7 days',
    wardCode: 'MKOBA-14A',
    diseaseCode: 'PNEUMONIA',
    // recent3 kept at 1 so this scores Rising (not Urgent via 3-day rule)
    recentDays: [0, 3, 4, 5, 6],
    baselineDays: [11, 15, 19, 25, 30],
    severity: 'high',
    symptoms: 'Cough, fast breathing, fever',
    classification: 'Pneumonia',
    action: 'Oral amoxicillin; review in 48 hours',
  },
  {
    label: 'Ear infection, 3 cases in 7 days',
    wardCode: 'SENGA-S',
    diseaseCode: 'OTITIS',
    recentDays: [1, 3, 5],
    baselineDays: [9, 13, 17, 21, 27, 33],
    severity: 'low',
    symptoms: 'Ear pain, pulling at ear, fever',
    classification: 'Acute otitis media',
    action: 'Pain relief; antibiotic if discharge',
  },
  {
    label: 'Cold and cough, above the usual level',
    wardCode: 'MKOBA-14B',
    diseaseCode: 'URI',
    recentDays: [0, 2, 5],
    baselineDays: [10, 14, 18, 22, 26, 30],
    severity: 'low',
    symptoms: 'Runny nose, mild cough',
    classification: 'Upper respiratory infection',
    action: 'Supportive care',
  },
  {
    label: 'Diarrhoea, rising this week',
    wardCode: 'SENGA-S',
    diseaseCode: 'DIARRHOEA',
    recentDays: [0, 1, 2, 4, 6],
    baselineDays: [11, 15, 20, 27],
    severity: 'medium',
    symptoms: 'Loose stools, vomiting, thirsty',
    classification: 'Acute watery diarrhoea',
    action: 'ORS, zinc, watch for dehydration',
  },
  {
    label: 'Measles, cluster of cases',
    wardCode: 'MKOBA-14A',
    diseaseCode: 'MEASLES',
    recentDays: [0, 1, 2, 3, 4, 5],
    baselineDays: [12, 19, 26, 33],
    severity: 'high',
    symptoms: 'Fever, rash, cough, red eyes',
    classification: 'Suspected measles',
    action: 'Isolate, vitamin A, notify EPI team',
  },
  {
    label: 'Anaemia, at the usual level',
    wardCode: 'GPH-E',
    diseaseCode: 'ANAEMIA',
    recentDays: [2, 5],
    baselineDays: [9, 10, 11, 16, 17, 18, 23, 24, 25, 30, 31],
    severity: 'low',
    symptoms: 'Pallor, tiredness',
    classification: 'Anaemia',
    action: 'Iron, deworming, diet advice',
  },
];

const childNames = [
  'Tanaka', 'Rudo', 'Tinashe', 'Chipo', 'Farai', 'Nyasha', 'Tatenda', 'Rumbi', 'Kuda', 'Vimbai',
  'Takudzwa', 'Ruvimbo', 'Panashe', 'Anesu', 'Munashe', 'Tariro', 'Ropafadzo', 'Tadiwa',
];
const surnames = ['Moyo', 'Ncube', 'Sibanda', 'Dube', 'Ndlovu', 'Mpofu', 'Chuma', 'Gumbo', 'Nyoni'];

function caseDate(daysAgo: number, slot: number) {
  const d = new Date();
  d.setHours(9 + (slot % 6), 15, 0, 0);
  d.setDate(d.getDate() - daysAgo);
  return d;
}

function mysqlDateTime(value: Date) {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())} ${pad(
    value.getHours(),
  )}:${pad(value.getMinutes())}:${pad(value.getSeconds())}`;
}

function dateOfBirth(index: number) {
  const d = new Date();
  d.setMonth(d.getMonth() - (8 + ((index * 7) % 48)));
  return d.toISOString().slice(0, 10);
}

function expectedMetrics(cluster: ClusterSeed) {
  const recent3 = cluster.recentDays.filter((day) => day <= 2).length;
  const recent7 = cluster.recentDays.filter((day) => day <= 6).length;
  const baselineCases = cluster.baselineDays.length;
  const distinctDays = new Set(cluster.baselineDays).size;
  const weeks = Math.max(1, distinctDays / 7);
  const baselineWeekly = Number((baselineCases / weeks).toFixed(2));
  const scored = scoreOutbreak({
    diseaseCode: cluster.diseaseCode,
    recent3,
    recent7,
    baselineWeekly,
  });
  return {
    level: scored.level,
    recent3,
    recent7,
    baselineWeekly,
    ratio: scored.ratio,
  };
}

async function ensureFacilities() {
  const byCode = new Map<string, number>();
  for (const facility of facilities) {
    const rows = await query<Array<{ id: number }>>(
      `SELECT id FROM facilities WHERE code = :code LIMIT 1`,
      { code: facility.code },
    );
    if (rows[0]) {
      byCode.set(facility.code, Number(rows[0].id));
      continue;
    }
    const [result] = await pool.query<ResultSetHeader>(
      `INSERT INTO facilities (name, code, district, ward, address) VALUES (?, ?, 'Gweru', ?, ?)`,
      [facility.name, facility.code, facility.ward, facility.address],
    );
    byCode.set(facility.code, result.insertId);
    console.log(`Created clinic ${facility.name}`);
  }
  return byCode;
}

async function ensureWards(facilityIds: Map<string, number>) {
  const byCode = new Map<string, { id: number; facilityId: number }>();
  for (const ward of wards) {
    const facilityId = facilityIds.get(ward.facilityCode);
    if (!facilityId) continue;
    const rows = await query<Array<{ id: number }>>(
      `SELECT id FROM wards WHERE facility_id = :facilityId AND (code = :code OR name = :name) LIMIT 1`,
      { facilityId, code: ward.code, name: ward.name },
    );
    if (rows[0]) {
      await pool.query(`UPDATE wards SET is_active = 1 WHERE id = ?`, [rows[0].id]);
      byCode.set(ward.code, { id: Number(rows[0].id), facilityId });
      continue;
    }
    const [result] = await pool.query<ResultSetHeader>(
      `INSERT INTO wards (facility_id, name, code, is_active) VALUES (?, ?, ?, 1)`,
      [facilityId, ward.name, ward.code],
    );
    byCode.set(ward.code, { id: result.insertId, facilityId });
    console.log(`Created ward ${ward.name}`);
  }
  return byCode;
}

async function ensureChildren(
  wardIds: Map<string, { id: number; facilityId: number }>,
  adminId: number,
) {
  const byWard = new Map<string, number[]>();
  let nameIndex = 0;

  for (const ward of wards) {
    const place = wardIds.get(ward.code);
    if (!place) continue;
    const ids: number[] = [];

    for (let i = 0; i < CHILDREN_PER_WARD; i += 1) {
      const fullName = `${childNames[nameIndex % childNames.length]} ${
        surnames[(nameIndex + i) % surnames.length]
      }`;
      const note = `${TAG} ${ward.code} child ${i + 1}`;
      nameIndex += 1;

      const existing = await query<Array<{ id: number }>>(
        `SELECT id FROM child_profiles WHERE notes = :note LIMIT 1`,
        { note },
      );
      if (existing[0]) {
        await pool.query(
          `UPDATE child_profiles SET facility_id = ?, ward_id = ?, is_active = 1 WHERE id = ?`,
          [place.facilityId, place.id, existing[0].id],
        );
        ids.push(Number(existing[0].id));
        continue;
      }

      const [result] = await pool.query<ResultSetHeader>(
        `INSERT INTO child_profiles (
           facility_id, ward_id, full_name, date_of_birth, sex, place_of_birth,
           notes, created_by_user_id, profile_confirmed_at
         ) VALUES (?, ?, ?, ?, ?, 'clinic', ?, ?, NOW())`,
        [
          place.facilityId,
          place.id,
          fullName,
          dateOfBirth(nameIndex),
          nameIndex % 2 === 0 ? 'female' : 'male',
          note,
          adminId,
        ],
      );
      ids.push(result.insertId);
    }

    byWard.set(ward.code, ids);
  }
  return byWard;
}

async function ensureCholera() {
  await pool.query(
    `INSERT INTO childhood_diseases (code, name, category, description, common_symptoms, is_active)
     VALUES ('CHOLERA', 'Cholera', 'gastrointestinal', 'Acute watery diarrhoea from Vibrio cholerae.',
             'Profuse watery stools, vomiting, rapid dehydration', 1)
     ON DUPLICATE KEY UPDATE is_active = 1`,
  );
}

async function main() {
  const adminRows = await query<Array<{ id: number }>>(
    `SELECT id FROM users
     ORDER BY (email = 'admin@clinivoice.local') DESC, id ASC
     LIMIT 1`,
  );
  const adminId = adminRows[0]?.id;
  if (!adminId) {
    throw new Error('No users found. Run npm run db:seed first.');
  }

  await ensureCholera();
  const facilityIds = await ensureFacilities();
  const wardIds = await ensureWards(facilityIds);
  const childrenByWard = await ensureChildren(wardIds, adminId);

  const diseases = await query<Array<{ id: number; code: string }>>(
    `SELECT id, code FROM childhood_diseases WHERE is_active = 1`,
  );
  const diseaseIds = new Map(diseases.map((row) => [row.code, Number(row.id)]));

  const [removed] = await pool.query<ResultSetHeader>(
    `DELETE FROM child_sick_assessments WHERE notes LIKE ?`,
    [`%${TAG}%`],
  );

  let inserted = 0;
  for (const cluster of clusters) {
    const diseaseId = diseaseIds.get(cluster.diseaseCode);
    const place = wardIds.get(cluster.wardCode);
    const kids = childrenByWard.get(cluster.wardCode) || [];
    if (!diseaseId || !place || kids.length === 0) {
      console.warn(`Skipped ${cluster.label}: missing disease, ward or children`);
      continue;
    }

    const cases = [
      ...cluster.recentDays.map((day) => ({ day, recent: true })),
      ...cluster.baselineDays.map((day) => ({ day, recent: false })),
    ];

    for (const [i, entry] of cases.entries()) {
      await pool.query(
        `INSERT INTO child_sick_assessments (
           child_id, facility_id, disease_id, assessed_at, symptoms_summary, danger_signs,
           classification, severity, action_taken, referral_needed, notes, recorded_by_user_id
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          kids[i % kids.length],
          place.facilityId,
          diseaseId,
          mysqlDateTime(caseDate(entry.day, i)),
          cluster.symptoms,
          entry.recent && cluster.severity === 'critical' ? 'Signs of severe dehydration' : 'None reported',
          cluster.classification,
          entry.recent ? cluster.severity : 'low',
          cluster.action,
          entry.recent && (cluster.severity === 'critical' || cluster.severity === 'high') ? 1 : 0,
          `${TAG} ${cluster.label}`,
          adminId,
        ],
      );
      inserted += 1;
    }
  }

  const labels: Record<string, string> = {
    critical: 'Urgent attention',
    alert: 'Rising cases',
    watch: 'Keep watching',
    normal: 'Usual level',
  };

  console.log(`Removed earlier rows from this data set: ${removed.affectedRows}`);
  console.log(`Inserted sick-child assessments: ${inserted}`);
  console.log('\nExpected on /outbreaks (3d / 7d / baselineWk / ratio):');
  for (const cluster of clusters) {
    const ward = wards.find((w) => w.code === cluster.wardCode);
    const m = expectedMetrics(cluster);
    const ratio = m.ratio == null ? 'n/a' : `${m.ratio}×`;
    console.log(
      `  ${labels[m.level].padEnd(17)} ${cluster.label} (${ward?.name})` +
        ` — ${m.recent3}/${m.recent7}/${m.baselineWeekly}/${ratio}`,
    );
  }
  console.log('\nOpen /outbreaks and click Refresh.');
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
