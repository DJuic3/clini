/**
 * Demo clinical incidents for /incidents.
 *
 * Safe to re-run: removes rows tagged [incident-dataset] first.
 *
 * Usage:
 *   npm run db:seed:incidents
 */
import type { ResultSetHeader } from 'mysql2';
import { pool, query } from '../config/db';

const TAG = '[incident-dataset]';

type Category =
  | 'pregnancy_complication'
  | 'sickness'
  | 'prediction'
  | 'child_health'
  | 'other';
type Severity = 'low' | 'medium' | 'high' | 'critical';
type Status = 'open' | 'monitoring' | 'resolved' | 'closed';

interface IncidentSeed {
  category: Category;
  severity: Severity;
  status: Status;
  title: string;
  description: string;
  daysAgo: number;
  motherEmail?: string;
  /** Prefer linking a child when category is child_health / sickness. */
  preferChild?: boolean;
  dispatchCaregiver?: boolean;
  requestAmbulance?: boolean;
  responseNotes?: string;
}

const seeds: IncidentSeed[] = [
  {
    category: 'pregnancy_complication',
    severity: 'critical',
    status: 'open',
    title: 'Severe headache and blurred vision at 34 weeks',
    description: `${TAG} Mother reports danger signs suggestive of pre-eclampsia. Urgent BP and proteinuria check.`,
    daysAgo: 0,
    motherEmail: 'mother@clinivoice.local',
    dispatchCaregiver: true,
    requestAmbulance: true,
    responseNotes: 'Caregiver dispatched; ambulance on standby for Senga Clinic.',
  },
  {
    category: 'pregnancy_complication',
    severity: 'high',
    status: 'monitoring',
    title: 'Reduced fetal movements overnight',
    description: `${TAG} Primigravida reports fewer kicks since yesterday evening. Monitoring until clinic review.`,
    daysAgo: 1,
    motherEmail: 'mother.senga-n@clinivoice.local',
    dispatchCaregiver: true,
    responseNotes: 'Home visit arranged for fetal movement chart review.',
  },
  {
    category: 'sickness',
    severity: 'high',
    status: 'open',
    title: 'Mother reported child with fever and chest indrawing',
    description: `${TAG} Under-5 with fever, fast breathing, and chest indrawing. Possible pneumonia.`,
    daysAgo: 0,
    motherEmail: 'mother.mkoba-14a@clinivoice.local',
    preferChild: true,
    dispatchCaregiver: true,
    requestAmbulance: false,
    responseNotes: 'Caregiver en route to assess and escort to Mkoba Polyclinic.',
  },
  {
    category: 'sickness',
    severity: 'medium',
    status: 'monitoring',
    title: 'Diarrhoea with mild dehydration signs',
    description: `${TAG} Loose stools since morning, thirsty, still drinking. ORS started at home.`,
    daysAgo: 2,
    motherEmail: 'mother.senga-s@clinivoice.local',
    preferChild: true,
    dispatchCaregiver: true,
    responseNotes: 'ORS and zinc advice given; follow-up call tomorrow.',
  },
  {
    category: 'child_health',
    severity: 'critical',
    status: 'open',
    title: 'Suspected measles cluster — child with fever and rash',
    description: `${TAG} Fever, cough, conjunctivitis, and maculopapular rash. Isolate and notify EPI.`,
    daysAgo: 1,
    motherEmail: 'mother.mkoba-14a@clinivoice.local',
    preferChild: true,
    dispatchCaregiver: true,
    requestAmbulance: true,
    responseNotes: 'Isolation advice given; ambulance requested for transfer if needed.',
  },
  {
    category: 'child_health',
    severity: 'medium',
    status: 'resolved',
    title: 'Missed immunization follow-up completed',
    description: `${TAG} Child overdue for measles dose; caught up at outreach clinic.`,
    daysAgo: 5,
    motherEmail: 'mother.gph-e@clinivoice.local',
    preferChild: true,
    responseNotes: 'Vaccine given; next dose scheduled.',
  },
  {
    category: 'prediction',
    severity: 'high',
    status: 'monitoring',
    title: 'Model flagged high maternal risk from triage',
    description: `${TAG} Risk engine recommended referral after form triage with danger signs.`,
    daysAgo: 3,
    motherEmail: 'mother.gph-w@clinivoice.local',
    dispatchCaregiver: true,
    responseNotes: 'Nurse reviewing risk score against clinical notes.',
  },
  {
    category: 'prediction',
    severity: 'medium',
    status: 'open',
    title: 'Rising under-5 pneumonia pattern in ward',
    description: `${TAG} Outbreak early-warning linked to recent pneumonia assessments in Mkoba 14 A.`,
    daysAgo: 2,
    motherEmail: 'mother.mkoba-14b@clinivoice.local',
    preferChild: true,
  },
  {
    category: 'other',
    severity: 'low',
    status: 'closed',
    title: 'Transport delay to antenatal clinic',
    description: `${TAG} Mother missed ANC due to no transport; rescheduled with caregiver support.`,
    daysAgo: 8,
    motherEmail: 'mother@clinivoice.local',
    dispatchCaregiver: true,
    responseNotes: 'Transport arranged for next ANC visit.',
  },
  {
    category: 'pregnancy_complication',
    severity: 'critical',
    status: 'resolved',
    title: 'Postpartum bleeding — stabilized at facility',
    description: `${TAG} Heavy bleeding day 2 postpartum. Referred urgently; bleeding controlled.`,
    daysAgo: 6,
    motherEmail: 'mother.senga-s@clinivoice.local',
    requestAmbulance: true,
    dispatchCaregiver: true,
    responseNotes: 'Ambulance used; mother stable after facility care.',
  },
  {
    category: 'sickness',
    severity: 'low',
    status: 'closed',
    title: 'Mild upper respiratory symptoms — home care',
    description: `${TAG} Runny nose and mild cough; no danger signs. Home-care advice given.`,
    daysAgo: 4,
    motherEmail: 'mother.gph-e@clinivoice.local',
    preferChild: true,
    responseNotes: 'Advice leaflet shared; return if breathing worsens.',
  },
  {
    category: 'child_health',
    severity: 'high',
    status: 'monitoring',
    title: 'Severe acute malnutrition follow-up',
    description: `${TAG} Low MUAC on outreach; enrolled in feeding programme and weekly review.`,
    daysAgo: 3,
    motherEmail: 'mother.gph-w@clinivoice.local',
    preferChild: true,
    dispatchCaregiver: true,
    responseNotes: 'Caregiver supporting feeding schedule visits.',
  },
];

function occurredAt(daysAgo: number, hour = 10) {
  const d = new Date();
  d.setHours(hour, 30, 0, 0);
  d.setDate(d.getDate() - daysAgo);
  return d;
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

  const caregiverRows = await query<Array<{ id: number; full_name: string }>>(
    `SELECT u.id, u.full_name
     FROM users u
     JOIN user_roles ur ON ur.user_id = u.id
     JOIN roles r ON r.id = ur.role_id
     WHERE r.code = 'caregiver' AND u.is_active = 1
     ORDER BY (u.email = 'caregiver@clinivoice.local') DESC, u.id ASC
     LIMIT 1`,
  );
  const caregiver = caregiverRows[0];

  const nurseRows = await query<Array<{ id: number }>>(
    `SELECT u.id
     FROM users u
     JOIN user_roles ur ON ur.user_id = u.id
     JOIN roles r ON r.id = ur.role_id
     WHERE r.code IN ('nurse_doctor', 'employee_staff', 'admin') AND u.is_active = 1
     ORDER BY FIELD(r.code, 'nurse_doctor', 'employee_staff', 'admin'), u.id
     LIMIT 1`,
  );
  const nurseId = nurseRows[0]?.id ?? adminId;

  const mothers = await query<
    Array<{ id: number; email: string | null; facility_id: number | null; full_name: string }>
  >(
    `SELECT u.id, u.email, u.facility_id, u.full_name
     FROM users u
     JOIN user_roles ur ON ur.user_id = u.id
     JOIN roles r ON r.id = ur.role_id
     WHERE r.code = 'mother' AND u.is_active = 1
     ORDER BY u.id ASC`,
  );
  if (mothers.length === 0) {
    throw new Error('No mother users found. Run npm run db:seed first.');
  }
  const motherByEmail = new Map(
    mothers
      .filter((row) => row.email)
      .map((row) => [String(row.email).toLowerCase(), row]),
  );

  const children = await query<
    Array<{ id: number; facility_id: number | null; full_name: string }>
  >(
    `SELECT id, facility_id, full_name
     FROM child_profiles
     WHERE is_active = 1
     ORDER BY id ASC`,
  );

  const [removed] = await pool.query<ResultSetHeader>(
    `DELETE FROM incidents WHERE description LIKE ?`,
    [`%${TAG}%`],
  );

  let inserted = 0;
  let childIndex = 0;

  for (const seed of seeds) {
    const mother =
      (seed.motherEmail
        ? motherByEmail.get(seed.motherEmail.toLowerCase())
        : null) || mothers[inserted % mothers.length];

    let childId: number | null = null;
    if (seed.preferChild && children.length > 0) {
      const sameFacility = children.filter(
        (child) =>
          mother.facility_id != null &&
          Number(child.facility_id) === Number(mother.facility_id),
      );
      const poolKids = sameFacility.length > 0 ? sameFacility : children;
      childId = Number(poolKids[childIndex % poolKids.length].id);
      childIndex += 1;
    }

    const when = occurredAt(seed.daysAgo, 9 + (inserted % 8));
    const resolved =
      seed.status === 'resolved' || seed.status === 'closed' ? when : null;

    const [result] = await pool.query<ResultSetHeader>(
      `INSERT INTO incidents (
         category, severity, status, title, description,
         mother_user_id, child_id, facility_id,
         assigned_caregiver_user_id, caregiver_dispatched_at,
         ambulance_requested_at, ambulance_requested_by, ambulance_notes,
         response_notes, occurred_at, resolved_at, created_by, updated_by
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        seed.category,
        seed.severity,
        seed.status,
        seed.title,
        seed.description,
        mother.id,
        childId,
        mother.facility_id,
        seed.dispatchCaregiver && caregiver ? caregiver.id : null,
        seed.dispatchCaregiver && caregiver ? when : null,
        seed.requestAmbulance ? when : null,
        seed.requestAmbulance ? nurseId : null,
        seed.requestAmbulance
          ? 'Ambulance requested for urgent transfer / standby.'
          : null,
        seed.responseNotes || null,
        when,
        resolved,
        adminId,
        adminId,
      ],
    );
    inserted += 1;
    console.log(
      `  #${result.insertId} ${seed.severity.padEnd(8)} ${seed.status.padEnd(10)} ${mother.full_name} — ${seed.title}`,
    );
  }

  console.log(`\nRemoved earlier incident-dataset rows: ${removed.affectedRows}`);
  console.log(`Inserted incidents: ${inserted}`);
  console.log('Open http://localhost:3000/incidents and refresh.');
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
