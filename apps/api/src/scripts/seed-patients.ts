import bcrypt from 'bcryptjs';
import type { ResultSetHeader } from 'mysql2';
import type { RoleCode, SymptomPayload } from '@clini_voice_ai/shared';
import { pool, query } from '../config/db';
import { createEncounter } from '../services/encounterService';
import { createUser } from '../services/userService';

const DEMO_PASSWORD = 'Password123!';
const DEMO_PIN = '1234';
const CREATED_BY_EMAIL = 'chw@clinivoice.local';
const REVIEWER_EMAIL = 'nurse@clinivoice.local';

interface SeedUser {
  fullName: string;
  email: string;
  phone: string;
  roleCode: RoleCode;
  facilityCode: string;
  languagePref: 'en' | 'sn' | 'nd';
}

interface PatientSeed extends SeedUser {
  caregiver?: SeedUser & { relationship: string };
  encounter: {
    scenarioKey: string;
    encounterType: 'maternal' | 'child' | 'general';
    inputMode: 'voice' | 'form' | 'mixed';
    symptoms: SymptomPayload;
    notes: string;
    referralStatus?: 'accepted' | 'completed' | 'cancelled';
    outcomeNotes?: string;
    pilotMetrics?: Array<{
      metricType:
        | 'triage_time_sec'
        | 'referral_accuracy'
        | 'satisfaction'
        | 'voice_success';
      metricValue: number;
      notes?: string;
    }>;
  };
}

const facilities = [
  {
    name: 'Mkoba Polyclinic',
    code: 'MKOBA-01',
    district: 'Gweru',
    ward: 'Mkoba 14',
    address: 'Mkoba, Gweru, Zimbabwe',
  },
  {
    name: 'Gweru Provincial Hospital',
    code: 'GPH-01',
    district: 'Gweru',
    ward: 'Central',
    address: 'Hospital Road, Gweru, Zimbabwe',
  },
];

const patients: PatientSeed[] = [
  {
    fullName: 'Rudo Nyoni',
    email: 'patient.rudo@clinivoice.local',
    phone: '+263771100101',
    roleCode: 'mother',
    facilityCode: 'SENGA-01',
    languagePref: 'sn',
    caregiver: {
      fullName: 'Tendai Nyoni',
      email: 'caregiver.tendai@clinivoice.local',
      phone: '+263771100102',
      roleCode: 'caregiver',
      facilityCode: 'SENGA-01',
      languagePref: 'sn',
      relationship: 'spouse',
    },
    encounter: {
      scenarioKey: 'rudo-high-risk-preeclampsia',
      encounterType: 'maternal',
      inputMode: 'mixed',
      symptoms: {
        ageYears: 29,
        isPregnant: true,
        gestationalWeeks: 34,
        gravida: 2,
        para: 1,
        severeHeadache: true,
        blurredVision: true,
        reducedFetalMovement: true,
        otherSymptoms: ['ankle swelling', 'dizziness'],
      },
      notes:
        'Patient seed scenario: rudo-high-risk-preeclampsia. 29y G2P1 at 34 weeks from Senga. Reports severe headache, blurred vision, swelling, dizziness, and reduced fetal movements. Needs urgent BP/proteinuria assessment and referral readiness.',
      referralStatus: 'accepted',
      outcomeNotes:
        'Accepted for same-day nurse review and transport coordination to Gweru Provincial Hospital.',
      pilotMetrics: [
        { metricType: 'triage_time_sec', metricValue: 265, notes: 'Voice + form triage' },
        { metricType: 'voice_success', metricValue: 0.92, notes: 'Shona voice capture' },
      ],
    },
  },
  {
    fullName: 'Memory Dube',
    email: 'patient.memory@clinivoice.local',
    phone: '+263771100103',
    roleCode: 'mother',
    facilityCode: 'MKOBA-01',
    languagePref: 'nd',
    caregiver: {
      fullName: 'Sibusiso Dube',
      email: 'caregiver.sibusiso@clinivoice.local',
      phone: '+263771100104',
      roleCode: 'caregiver',
      facilityCode: 'MKOBA-01',
      languagePref: 'nd',
      relationship: 'sister',
    },
    encounter: {
      scenarioKey: 'memory-medium-risk-preterm-fever',
      encounterType: 'maternal',
      inputMode: 'form',
      symptoms: {
        ageYears: 22,
        isPregnant: true,
        gestationalWeeks: 31,
        gravida: 1,
        para: 0,
        fever: true,
        otherSymptoms: ['lower back pain', 'burning urine'],
      },
      notes:
        'Patient seed scenario: memory-medium-risk-preterm-fever. 22y primigravida at 31 weeks in Mkoba. Fever, lower back pain, and dysuria. Needs close observation, hydration advice, and same-day clinic review if worsening.',
      pilotMetrics: [
        { metricType: 'triage_time_sec', metricValue: 190, notes: 'Structured form triage' },
        { metricType: 'satisfaction', metricValue: 4.4, notes: 'Post-triage feedback' },
      ],
    },
  },
  {
    fullName: 'Nokutenda Moyo',
    email: 'patient.nokutenda@clinivoice.local',
    phone: '+263771100105',
    roleCode: 'mother',
    facilityCode: 'SENGA-01',
    languagePref: 'en',
    caregiver: {
      fullName: 'Farai Moyo',
      email: 'caregiver.farai@clinivoice.local',
      phone: '+263771100106',
      roleCode: 'caregiver',
      facilityCode: 'SENGA-01',
      languagePref: 'en',
      relationship: 'grandmother',
    },
    encounter: {
      scenarioKey: 'nokutenda-child-danger-signs',
      encounterType: 'child',
      inputMode: 'voice',
      symptoms: {
        ageYears: 1,
        unableToFeed: true,
        chestIndrawing: true,
        fever: true,
        rapidBreathing: true,
        otherSymptoms: ['cough', 'poor feeding since morning'],
      },
      notes:
        'Patient seed scenario: nokutenda-child-danger-signs. Mother reports 14-month child with fever, cough, chest indrawing, fast breathing, and unable to feed. IMNCI danger signs present; urgent referral required.',
      referralStatus: 'completed',
      outcomeNotes:
        'Child reviewed, oxygen saturation checked, antibiotics started, and referral completed.',
      pilotMetrics: [
        { metricType: 'triage_time_sec', metricValue: 155, notes: 'Rapid voice triage' },
        { metricType: 'referral_accuracy', metricValue: 1, notes: 'Danger signs confirmed' },
      ],
    },
  },
  {
    fullName: 'Anesu Sibanda',
    email: 'patient.anesu@clinivoice.local',
    phone: '+263771100110',
    roleCode: 'mother',
    facilityCode: 'MKOBA-01',
    languagePref: 'sn',
    caregiver: {
      fullName: 'Mai Sibanda',
      email: 'caregiver.mai.sibanda@clinivoice.local',
      phone: '+263771100111',
      roleCode: 'caregiver',
      facilityCode: 'MKOBA-01',
      languagePref: 'sn',
      relationship: 'grandmother',
    },
    encounter: {
      scenarioKey: 'anesu-under5-pneumonia-danger-signs',
      encounterType: 'child',
      inputMode: 'mixed',
      symptoms: {
        ageYears: 2,
        fever: true,
        rapidBreathing: true,
        chestIndrawing: true,
        unableToFeed: true,
        otherSymptoms: ['cough for three days', 'tired', 'poor sleep'],
      },
      notes:
        'Patient seed scenario: anesu-under5-pneumonia-danger-signs. Under-5 child age 2 with cough, fever, fast breathing, chest indrawing, tiredness, and poor feeding. Suspected severe pneumonia or very severe disease; urgent IMNCI referral required.',
      referralStatus: 'accepted',
      outcomeNotes:
        'Accepted for urgent respiratory assessment, pulse oximetry, antibiotics, and referral transport if needed.',
      pilotMetrics: [
        { metricType: 'triage_time_sec', metricValue: 175, notes: 'Under-5 pneumonia scenario' },
        { metricType: 'referral_accuracy', metricValue: 1, notes: 'Chest indrawing confirmed' },
      ],
    },
  },
  {
    fullName: 'Tafadzwa Chari',
    email: 'patient.tafadzwa@clinivoice.local',
    phone: '+263771100112',
    roleCode: 'mother',
    facilityCode: 'SENGA-01',
    languagePref: 'sn',
    encounter: {
      scenarioKey: 'tafadzwa-under5-diarrhoea-dehydration',
      encounterType: 'child',
      inputMode: 'form',
      symptoms: {
        ageYears: 4,
        diarrhea: true,
        vomitingEverything: true,
        lethargy: true,
        fever: true,
        otherSymptoms: [
          'watery diarrhoea since yesterday',
          'sunken eyes reported',
          'drinking poorly',
        ],
      },
      notes:
        'Patient seed scenario: tafadzwa-under5-diarrhoea-dehydration. Under-5 child age 4 with watery diarrhoea, repeated vomiting, fever, lethargy, sunken eyes, and drinking poorly. Severe dehydration danger signs; urgent rehydration assessment and referral.',
      referralStatus: 'completed',
      outcomeNotes:
        'Rehydration plan started, dehydration signs reviewed, and referral completed for continued care.',
      pilotMetrics: [
        { metricType: 'triage_time_sec', metricValue: 145, notes: 'Under-5 diarrhoea scenario' },
        { metricType: 'referral_accuracy', metricValue: 1, notes: 'Severe dehydration suspected' },
      ],
    },
  },
  {
    fullName: 'Makanaka Chuma',
    email: 'patient.makanaka@clinivoice.local',
    phone: '+263771100113',
    roleCode: 'mother',
    facilityCode: 'GPH-01',
    languagePref: 'en',
    caregiver: {
      fullName: 'Joseph Chuma',
      email: 'caregiver.joseph.chuma@clinivoice.local',
      phone: '+263771100114',
      roleCode: 'caregiver',
      facilityCode: 'GPH-01',
      languagePref: 'en',
      relationship: 'father',
    },
    encounter: {
      scenarioKey: 'makanaka-under5-febrile-convulsions',
      encounterType: 'child',
      inputMode: 'voice',
      symptoms: {
        ageYears: 0,
        fever: true,
        convulsions: true,
        unableToFeed: true,
        lethargy: true,
        otherSymptoms: ['9 months old', 'hot body overnight', 'not breastfeeding well'],
      },
      notes:
        'Patient seed scenario: makanaka-under5-febrile-convulsions. Under-5 infant age 9 months with fever, convulsions, lethargy, and poor breastfeeding. Possible severe malaria, meningitis, or very severe febrile illness; urgent referral required.',
      referralStatus: 'accepted',
      outcomeNotes:
        'Accepted for urgent fever workup, glucose check, malaria testing, and emergency stabilization.',
      pilotMetrics: [
        { metricType: 'triage_time_sec', metricValue: 130, notes: 'Under-5 febrile convulsion scenario' },
        { metricType: 'voice_success', metricValue: 0.88, notes: 'Caregiver voice capture' },
      ],
    },
  },
  {
    fullName: 'Lindiwe Ndlovu',
    email: 'patient.lindiwe@clinivoice.local',
    phone: '+263771100107',
    roleCode: 'mother',
    facilityCode: 'SENGA-01',
    languagePref: 'nd',
    encounter: {
      scenarioKey: 'lindiwe-routine-antenatal',
      encounterType: 'maternal',
      inputMode: 'form',
      symptoms: {
        ageYears: 35,
        isPregnant: true,
        gestationalWeeks: 20,
        gravida: 3,
        para: 2,
        otherSymptoms: ['mild nausea', 'routine antenatal check-in'],
      },
      notes:
        'Patient seed scenario: lindiwe-routine-antenatal. 35y G3P2 at 20 weeks. Mild nausea only, no reported danger signs. Routine antenatal education and follow-up schedule.',
      pilotMetrics: [
        { metricType: 'triage_time_sec', metricValue: 120, notes: 'Routine check-in' },
        { metricType: 'satisfaction', metricValue: 4.8, notes: 'Understood home-care advice' },
      ],
    },
  },
  {
    fullName: 'Ethel Zhou',
    email: 'patient.ethel@clinivoice.local',
    phone: '+263771100108',
    roleCode: 'mother',
    facilityCode: 'GPH-01',
    languagePref: 'en',
    caregiver: {
      fullName: 'Kuda Zhou',
      email: 'caregiver.kuda@clinivoice.local',
      phone: '+263771100109',
      roleCode: 'caregiver',
      facilityCode: 'GPH-01',
      languagePref: 'en',
      relationship: 'spouse',
    },
    encounter: {
      scenarioKey: 'ethel-postpartum-bleeding',
      encounterType: 'general',
      inputMode: 'mixed',
      symptoms: {
        ageYears: 31,
        isPregnant: false,
        vaginalBleeding: true,
        severeAbdominalPain: true,
        fever: true,
        otherSymptoms: ['delivered 5 days ago', 'weakness', 'dizziness'],
      },
      notes:
        'Patient seed scenario: ethel-postpartum-bleeding. 31y postpartum day 5 with heavy bleeding, abdominal pain, fever, weakness, and dizziness. Treat as urgent postpartum danger signs.',
      referralStatus: 'accepted',
      outcomeNotes:
        'Accepted for urgent postpartum assessment and haemorrhage/infection workup.',
      pilotMetrics: [
        { metricType: 'triage_time_sec', metricValue: 210, notes: 'Postpartum mixed input' },
        { metricType: 'referral_accuracy', metricValue: 1, notes: 'Urgent case confirmed' },
      ],
    },
  },
];

async function findUserByEmail(email: string) {
  const rows = await query<Array<{ id: number; facility_id: number | null }>>(
    `SELECT id, facility_id FROM users WHERE email = :email LIMIT 1`,
    { email },
  );
  return rows[0] || null;
}

async function findFacilityId(code: string) {
  const rows = await query<Array<{ id: number }>>(
    `SELECT id FROM facilities WHERE code = :code LIMIT 1`,
    { code },
  );
  return rows[0]?.id;
}

async function ensureFacility(facility: (typeof facilities)[number]) {
  const existingId = await findFacilityId(facility.code);
  if (existingId) return existingId;

  const [result] = await pool.query<ResultSetHeader>(
    `INSERT INTO facilities (name, code, district, ward, address)
     VALUES (?, ?, ?, ?, ?)`,
    [
      facility.name,
      facility.code,
      facility.district,
      facility.ward,
      facility.address,
    ],
  );
  console.log(`Created facility: ${facility.name}`);
  return result.insertId;
}

async function ensureSeedUser(user: SeedUser) {
  const existing = await findUserByEmail(user.email);
  if (existing) {
    console.log(`Skip existing ${user.roleCode}: ${user.email}`);
    return existing;
  }

  const facilityId = await findFacilityId(user.facilityCode);
  if (!facilityId) {
    throw new Error(`Facility not found for ${user.email}: ${user.facilityCode}`);
  }

  const created = await createUser({
    fullName: user.fullName,
    email: user.email,
    phone: user.phone,
    passwordHash: await bcrypt.hash(DEMO_PASSWORD, 10),
    pinHash: await bcrypt.hash(DEMO_PIN, 10),
    facilityId,
    roleCode: user.roleCode,
    languagePref: user.languagePref,
  });

  if (!created) {
    throw new Error(`Failed to create user: ${user.email}`);
  }

  console.log(`Created ${user.roleCode}: ${user.email}`);
  return { id: created.id, facility_id: created.facility_id };
}

async function ensurePatientLink(
  patientUserId: number,
  linkedUserId: number,
  relationship: string,
) {
  await pool.query(
    `INSERT IGNORE INTO patient_links
       (patient_user_id, linked_user_id, relationship, status)
     VALUES (?, ?, ?, 'active')`,
    [patientUserId, linkedUserId, relationship],
  );
}

async function encounterExists(scenarioKey: string) {
  const rows = await query<Array<{ id: number }>>(
    `SELECT id FROM encounters WHERE notes LIKE :notes LIMIT 1`,
    { notes: `%Patient seed scenario: ${scenarioKey}.%` },
  );
  return rows[0]?.id;
}

async function ensureEncounter(patient: PatientSeed, patientUserId: number) {
  const existingId = await encounterExists(patient.encounter.scenarioKey);
  if (existingId) {
    console.log(`Skip existing encounter: ${patient.encounter.scenarioKey}`);
    return existingId;
  }

  const creator = await findUserByEmail(CREATED_BY_EMAIL);
  if (!creator) {
    throw new Error(`Creator not found: ${CREATED_BY_EMAIL}. Run npm run db:seed first.`);
  }

  const patientFacilityId = await findFacilityId(patient.facilityCode);
  const result = await createEncounter({
    patientUserId,
    createdBy: creator.id,
    facilityId: patientFacilityId || creator.facility_id,
    encounterType: patient.encounter.encounterType,
    inputMode: patient.encounter.inputMode,
    symptoms: patient.encounter.symptoms,
    notes: patient.encounter.notes,
  });

  if (result.referralId && patient.encounter.referralStatus) {
    await reviewReferralIfNeeded(
      result.referralId,
      patient.encounter.referralStatus,
      patient.encounter.outcomeNotes,
    );
  }

  if (patient.encounter.pilotMetrics) {
    for (const metric of patient.encounter.pilotMetrics) {
      await seedPilotMetric(patientUserId, result.encounterId, metric);
    }
  }

  console.log(
    `Created encounter: ${patient.encounter.scenarioKey} (${result.risk.riskLevel})`,
  );
  return result.encounterId;
}

async function reviewReferralIfNeeded(
  referralId: number,
  status: 'accepted' | 'completed' | 'cancelled',
  outcomeNotes?: string,
) {
  const reviewer = await findUserByEmail(REVIEWER_EMAIL);
  if (!reviewer) return;

  await pool.query(
    `UPDATE referrals
     SET status = ?, reviewed_by = ?, outcome_notes = ?,
         reviewed_at = NOW(),
         closed_at = CASE WHEN ? IN ('completed', 'cancelled') THEN NOW() ELSE closed_at END
     WHERE id = ?`,
    [status, reviewer.id, outcomeNotes || null, status, referralId],
  );

  const rows = await query<
    Array<{ encounter_id: number; risk_level: string | null; recommended_action: string | null }>
  >(
    `SELECT r.encounter_id, rs.risk_level, rs.recommended_action
     FROM referrals r
     LEFT JOIN risk_scores rs ON rs.encounter_id = r.encounter_id
     WHERE r.id = :referralId
     LIMIT 1`,
    { referralId },
  );
  const row = rows[0];
  if (!row?.risk_level) return;

  const disposition =
    status === 'cancelled'
      ? 'other'
      : row.recommended_action === 'home_care'
        ? 'home_care'
        : row.recommended_action === 'observe'
          ? 'observe'
          : status === 'completed'
            ? 'admit'
            : 'refer';

  await pool.query(
    `INSERT INTO encounter_outcomes
       (encounter_id, referral_id, model_risk_level, clinician_risk_level,
        final_disposition, outcome_source, recorded_by, notes)
     VALUES (?, ?, ?, ?, ?, 'clinician', ?, ?)
     ON DUPLICATE KEY UPDATE
       referral_id = VALUES(referral_id),
       clinician_risk_level = VALUES(clinician_risk_level),
       final_disposition = VALUES(final_disposition),
       notes = VALUES(notes),
       updated_at = CURRENT_TIMESTAMP`,
    [
      row.encounter_id,
      referralId,
      row.risk_level,
      row.risk_level,
      disposition,
      reviewer.id,
      outcomeNotes || null,
    ],
  );
}

async function seedPilotMetric(
  userId: number,
  encounterId: number,
  metric: NonNullable<PatientSeed['encounter']['pilotMetrics']>[number],
) {
  const rows = await query<Array<{ id: number }>>(
    `SELECT id FROM pilot_metrics
     WHERE user_id = :userId
       AND encounter_id = :encounterId
       AND metric_type = :metricType
     LIMIT 1`,
    {
      userId,
      encounterId,
      metricType: metric.metricType,
    },
  );

  if (rows[0]) return;

  await pool.query(
    `INSERT INTO pilot_metrics
       (user_id, encounter_id, metric_type, metric_value, notes)
     VALUES (?, ?, ?, ?, ?)`,
    [
      userId,
      encounterId,
      metric.metricType,
      metric.metricValue,
      metric.notes || null,
    ],
  );
}

async function seedPatients() {
  for (const facility of facilities) {
    await ensureFacility(facility);
  }

  for (const patient of patients) {
    const patientUser = await ensureSeedUser(patient);

    if (patient.caregiver) {
      const caregiverUser = await ensureSeedUser(patient.caregiver);
      await ensurePatientLink(
        patientUser.id,
        caregiverUser.id,
        patient.caregiver.relationship,
      );
      console.log(`Linked caregiver to patient: ${patient.caregiver.email}`);
    }

    await ensureEncounter(patient, patientUser.id);
  }

  await pool.end();
  console.log('Patient seed complete.');
  console.log(`Demo password for seeded users: ${DEMO_PASSWORD} (PIN: ${DEMO_PIN})`);
}

seedPatients().catch(async (err) => {
  console.error(err);
  await pool.end();
  process.exit(1);
});
