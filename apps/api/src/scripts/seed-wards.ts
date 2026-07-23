/**
 * Seed wards with caregivers and patients (mothers) across facilities.
 *
 * Usage:
 *   npm run seed:wards --workspace=@clini_voice_ai/api
 *   npm run db:seed:wards
 *
 * Demo password for all seeded users: Password123! (PIN: 1234)
 */
import bcrypt from 'bcryptjs';
import type { ResultSetHeader } from 'mysql2';
import { pool, query } from '../config/db';
import { createUser, findUserByPhoneOrEmail } from '../services/userService';
import { setCaregiverWards } from '../services/wardService';

const DEMO_PASSWORD = 'Password123!';
const DEMO_PIN = '1234';

interface WardSeed {
  facilityCode: string;
  name: string;
  code: string;
  description: string;
}

interface CaregiverSeed {
  fullName: string;
  email: string;
  phone: string;
  facilityCode: string;
  /** Ward codes this caregiver covers (can be multiple). */
  wardCodes: string[];
}

interface PatientSeed {
  fullName: string;
  email: string;
  phone: string;
  facilityCode: string;
  wardCode: string;
  caregiverEmail: string;
  childName?: string;
  childSex?: 'male' | 'female';
}

const wardSeeds: WardSeed[] = [
  {
    facilityCode: 'SENGA-01',
    name: 'Senga North',
    code: 'SENGA-N',
    description: 'Northern coverage area for Senga Clinic',
  },
  {
    facilityCode: 'SENGA-01',
    name: 'Senga South',
    code: 'SENGA-S',
    description: 'Southern coverage area for Senga Clinic',
  },
  {
    facilityCode: 'MKOBA-01',
    name: 'Mkoba 14 A',
    code: 'MKOBA-14A',
    description: 'Mkoba section A under-5 and ANC coverage',
  },
  {
    facilityCode: 'MKOBA-01',
    name: 'Mkoba 14 B',
    code: 'MKOBA-14B',
    description: 'Mkoba section B under-5 and ANC coverage',
  },
  {
    facilityCode: 'GPH-01',
    name: 'Central East',
    code: 'GPH-E',
    description: 'Eastern catchment around Gweru Provincial Hospital',
  },
  {
    facilityCode: 'GPH-01',
    name: 'Central West',
    code: 'GPH-W',
    description: 'Western catchment around Gweru Provincial Hospital',
  },
];

const caregiverSeeds: CaregiverSeed[] = [
  {
    fullName: 'Tariro Moyo',
    email: 'caregiver@clinivoice.local',
    phone: '+263770000003',
    facilityCode: 'SENGA-01',
    wardCodes: ['SENGA-N', 'SENGA-S'],
  },
  {
    fullName: 'Rutendo Phiri',
    email: 'caregiver.rutendo@clinivoice.local',
    phone: '+263772200101',
    facilityCode: 'SENGA-01',
    wardCodes: ['SENGA-N'],
  },
  {
    fullName: 'Blessing Gumbo',
    email: 'caregiver.blessing.gumbo@clinivoice.local',
    phone: '+263772200102',
    facilityCode: 'SENGA-01',
    wardCodes: ['SENGA-S'],
  },
  {
    fullName: 'Tendai Nyoni',
    email: 'caregiver.tendai@clinivoice.local',
    phone: '+263771100102',
    facilityCode: 'MKOBA-01',
    wardCodes: ['MKOBA-14A', 'MKOBA-14B'],
  },
  {
    fullName: 'Patricia Ncube',
    email: 'caregiver.patricia@clinivoice.local',
    phone: '+263772200201',
    facilityCode: 'MKOBA-01',
    wardCodes: ['MKOBA-14A'],
  },
  {
    fullName: 'Sibusiso Dube',
    email: 'caregiver.sibusiso@clinivoice.local',
    phone: '+263771100202',
    facilityCode: 'MKOBA-01',
    wardCodes: ['MKOBA-14B'],
  },
  {
    fullName: 'Mai Sibanda',
    email: 'caregiver.mai.sibanda@clinivoice.local',
    phone: '+263771100302',
    facilityCode: 'GPH-01',
    wardCodes: ['GPH-E'],
  },
  {
    fullName: 'Joseph Chuma',
    email: 'caregiver.joseph.chuma@clinivoice.local',
    phone: '+263771100402',
    facilityCode: 'GPH-01',
    wardCodes: ['GPH-W', 'GPH-E'],
  },
  {
    fullName: 'Grace Mpofu',
    email: 'caregiver.grace@clinivoice.local',
    phone: '+263772200301',
    facilityCode: 'GPH-01',
    wardCodes: ['GPH-W'],
  },
];

const patientSeeds: PatientSeed[] = [
  {
    fullName: 'Chipo Moyo',
    email: 'mother@clinivoice.local',
    phone: '+263770000002',
    facilityCode: 'SENGA-01',
    wardCode: 'SENGA-N',
    caregiverEmail: 'caregiver@clinivoice.local',
    childName: 'Ashley Gina',
    childSex: 'female',
  },
  {
    fullName: 'Tsitsi Chirwa',
    email: 'patient.tsitsi@clinivoice.local',
    phone: '+263773300101',
    facilityCode: 'SENGA-01',
    wardCode: 'SENGA-N',
    caregiverEmail: 'caregiver.rutendo@clinivoice.local',
    childName: 'Tanaka Chirwa',
    childSex: 'male',
  },
  {
    fullName: 'Vimbai Dube',
    email: 'patient.vimbai@clinivoice.local',
    phone: '+263773300102',
    facilityCode: 'SENGA-01',
    wardCode: 'SENGA-S',
    caregiverEmail: 'caregiver.blessing.gumbo@clinivoice.local',
    childName: 'Rutendo Dube',
    childSex: 'female',
  },
  {
    fullName: 'Nyasha Mutasa',
    email: 'patient.nyasha.mutasa@clinivoice.local',
    phone: '+263773300103',
    facilityCode: 'SENGA-01',
    wardCode: 'SENGA-S',
    caregiverEmail: 'caregiver@clinivoice.local',
    childName: 'Tawananyasha Mutasa',
    childSex: 'male',
  },
  {
    fullName: 'Rudo Nyoni',
    email: 'patient.rudo@clinivoice.local',
    phone: '+263771100101',
    facilityCode: 'MKOBA-01',
    wardCode: 'MKOBA-14A',
    caregiverEmail: 'caregiver.tendai@clinivoice.local',
    childName: 'Anesu Nyoni',
    childSex: 'female',
  },
  {
    fullName: 'Memory Dube',
    email: 'patient.memory@clinivoice.local',
    phone: '+263771100201',
    facilityCode: 'MKOBA-01',
    wardCode: 'MKOBA-14A',
    caregiverEmail: 'caregiver.patricia@clinivoice.local',
    childName: 'Lisa Ngwerume',
    childSex: 'female',
  },
  {
    fullName: 'Nokutenda Moyo',
    email: 'patient.nokutenda@clinivoice.local',
    phone: '+263771100301',
    facilityCode: 'MKOBA-01',
    wardCode: 'MKOBA-14B',
    caregiverEmail: 'caregiver.sibusiso@clinivoice.local',
    childName: 'Tadiwa Moyo',
    childSex: 'male',
  },
  {
    fullName: 'Lindiwe Ndlovu',
    email: 'patient.lindiwe@clinivoice.local',
    phone: '+263771100401',
    facilityCode: 'MKOBA-01',
    wardCode: 'MKOBA-14B',
    caregiverEmail: 'caregiver.tendai@clinivoice.local',
  },
  {
    fullName: 'Anesu Sibanda',
    email: 'patient.anesu@clinivoice.local',
    phone: '+263771100501',
    facilityCode: 'GPH-01',
    wardCode: 'GPH-E',
    caregiverEmail: 'caregiver.mai.sibanda@clinivoice.local',
    childName: 'Makanaka Sibanda',
    childSex: 'female',
  },
  {
    fullName: 'Ethel Zhou',
    email: 'patient.ethel@clinivoice.local',
    phone: '+263771100601',
    facilityCode: 'GPH-01',
    wardCode: 'GPH-E',
    caregiverEmail: 'caregiver.joseph.chuma@clinivoice.local',
  },
  {
    fullName: 'Tafadzwa Chari',
    email: 'patient.tafadzwa@clinivoice.local',
    phone: '+263771100701',
    facilityCode: 'GPH-01',
    wardCode: 'GPH-W',
    caregiverEmail: 'caregiver.grace@clinivoice.local',
    childName: 'Loise Chuma',
    childSex: 'female',
  },
  {
    fullName: 'Makanaka Chuma',
    email: 'patient.makanaka@clinivoice.local',
    phone: '+263771100801',
    facilityCode: 'GPH-01',
    wardCode: 'GPH-W',
    caregiverEmail: 'caregiver.joseph.chuma@clinivoice.local',
    childName: "Loise Chuma's child",
    childSex: 'male',
  },
];

async function ensureFacilities() {
  const facilities = await query<Array<{ id: number; code: string; name: string }>>(
    `SELECT id, code, name FROM facilities ORDER BY id`,
  );
  const byCode = new Map(facilities.map((row) => [row.code, row]));

  const defaults = [
    {
      name: 'Senga Clinic',
      code: 'SENGA-01',
      district: 'Gweru',
      ward: 'Senga',
      address: 'Senga, Gweru, Zimbabwe',
    },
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

  for (const facility of defaults) {
    if (byCode.has(facility.code)) continue;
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
    byCode.set(facility.code, {
      id: result.insertId,
      code: facility.code,
      name: facility.name,
    });
    console.log(`Created facility ${facility.code}`);
  }

  return byCode;
}

async function ensureWards(
  facilitiesByCode: Map<string, { id: number; code: string; name: string }>,
) {
  const wardsByCode = new Map<string, { id: number; facilityId: number; name: string }>();

  for (const seed of wardSeeds) {
    const facility = facilitiesByCode.get(seed.facilityCode);
    if (!facility) {
      console.warn(`Skip ward ${seed.code}: facility ${seed.facilityCode} missing`);
      continue;
    }

    const existing = await query<Array<{ id: number; name: string }>>(
      `SELECT id, name FROM wards
       WHERE facility_id = :facilityId AND (code = :code OR name = :name)
       LIMIT 1`,
      { facilityId: facility.id, code: seed.code, name: seed.name },
    );

    if (existing[0]) {
      await pool.query(
        `UPDATE wards SET code = ?, description = ?, is_active = 1 WHERE id = ?`,
        [seed.code, seed.description, existing[0].id],
      );
      wardsByCode.set(seed.code, {
        id: existing[0].id,
        facilityId: facility.id,
        name: existing[0].name,
      });
      console.log(`Updated ward ${seed.code}`);
      continue;
    }

    const [result] = await pool.query<ResultSetHeader>(
      `INSERT INTO wards (facility_id, name, code, description, is_active)
       VALUES (?, ?, ?, ?, 1)`,
      [facility.id, seed.name, seed.code, seed.description],
    );
    wardsByCode.set(seed.code, {
      id: result.insertId,
      facilityId: facility.id,
      name: seed.name,
    });
    console.log(`Created ward ${seed.code}`);
  }

  return wardsByCode;
}

async function ensureUser(input: {
  fullName: string;
  email: string;
  phone: string;
  roleCode: 'mother' | 'caregiver';
  facilityId: number;
  wardId?: number | null;
}) {
  const existing = await findUserByPhoneOrEmail(input.email);
  if (existing) {
    await pool.query(
      `UPDATE users
       SET full_name = ?, phone = ?, facility_id = ?, ward_id = ?, is_active = 1
       WHERE id = ?`,
      [
        input.fullName,
        input.phone,
        input.facilityId,
        input.wardId ?? null,
        existing.id,
      ],
    );
    return existing.id;
  }

  const created = await createUser({
    fullName: input.fullName,
    email: input.email,
    phone: input.phone,
    passwordHash: await bcrypt.hash(DEMO_PASSWORD, 10),
    pinHash: await bcrypt.hash(DEMO_PIN, 10),
    facilityId: input.facilityId,
    wardId: input.wardId ?? null,
    roleCode: input.roleCode,
    mustChangePassword: false,
  });

  if (!created) {
    throw new Error(`Failed to create user ${input.email}`);
  }
  console.log(`Created ${input.roleCode}: ${input.email}`);
  return created.id;
}

async function ensureChildProfile(input: {
  motherUserId: number;
  facilityId: number;
  wardId: number;
  fullName: string;
  sex: 'male' | 'female';
  createdByUserId: number;
}) {
  const existing = await query<Array<{ id: number }>>(
    `SELECT id FROM child_profiles
     WHERE patient_user_id = :motherUserId AND full_name = :fullName
     LIMIT 1`,
    { motherUserId: input.motherUserId, fullName: input.fullName },
  );
  if (existing[0]) {
    await pool.query(
      `UPDATE child_profiles
       SET facility_id = ?, ward_id = ?, sex = ?, is_active = 1
       WHERE id = ?`,
      [input.facilityId, input.wardId, input.sex, existing[0].id],
    );
    return existing[0].id;
  }

  const dob = new Date();
  dob.setFullYear(dob.getFullYear() - 1);
  const [result] = await pool.query<ResultSetHeader>(
    `INSERT INTO child_profiles (
       patient_user_id, facility_id, ward_id, full_name, date_of_birth, sex,
       place_of_birth, created_by_user_id, profile_confirmed_at
     ) VALUES (?, ?, ?, ?, ?, ?, 'clinic', ?, NOW())`,
    [
      input.motherUserId,
      input.facilityId,
      input.wardId,
      input.fullName,
      dob.toISOString().slice(0, 10),
      input.sex,
      input.createdByUserId,
    ],
  );
  console.log(`Created child profile: ${input.fullName}`);
  return result.insertId;
}

async function seed() {
  const admin = await findUserByPhoneOrEmail('admin@clinivoice.local');
  const adminId = admin?.id || 1;

  const facilitiesByCode = await ensureFacilities();
  const wardsByCode = await ensureWards(facilitiesByCode);

  const caregiverIdsByEmail = new Map<string, number>();

  for (const seed of caregiverSeeds) {
    const facility = facilitiesByCode.get(seed.facilityCode);
    if (!facility) continue;
    const wardIds = seed.wardCodes
      .map((code) => wardsByCode.get(code)?.id)
      .filter((id): id is number => Boolean(id));

    const caregiverId = await ensureUser({
      fullName: seed.fullName,
      email: seed.email,
      phone: seed.phone,
      roleCode: 'caregiver',
      facilityId: facility.id,
      wardId: null,
    });
    await setCaregiverWards(caregiverId, wardIds, adminId);
    caregiverIdsByEmail.set(seed.email, caregiverId);
    console.log(
      `Assigned ${seed.email} → wards [${seed.wardCodes.join(', ')}]`,
    );
  }

  for (const seed of patientSeeds) {
    const facility = facilitiesByCode.get(seed.facilityCode);
    const ward = wardsByCode.get(seed.wardCode);
    if (!facility || !ward) {
      console.warn(`Skip patient ${seed.email}: missing facility/ward`);
      continue;
    }

    const motherId = await ensureUser({
      fullName: seed.fullName,
      email: seed.email,
      phone: seed.phone,
      roleCode: 'mother',
      facilityId: facility.id,
      wardId: ward.id,
    });

    const caregiverId = caregiverIdsByEmail.get(seed.caregiverEmail);
    if (caregiverId) {
      await pool.query(
        `INSERT IGNORE INTO patient_links (patient_user_id, linked_user_id, relationship, status)
         VALUES (?, ?, 'caregiver', 'active')`,
        [motherId, caregiverId],
      );
    }

    if (seed.childName && seed.childSex) {
      await ensureChildProfile({
        motherUserId: motherId,
        facilityId: facility.id,
        wardId: ward.id,
        fullName: seed.childName,
        sex: seed.childSex,
        createdByUserId: caregiverId || adminId,
      });
    }

    console.log(`Patient ${seed.email} → ward ${seed.wardCode}`);
  }

  const summary = await query<
    Array<{
      ward: string;
      facility: string;
      caregivers: number;
      patients: number;
    }>
  >(
    `SELECT w.name AS ward, f.name AS facility,
            (SELECT COUNT(*) FROM caregiver_wards cw WHERE cw.ward_id = w.id) AS caregivers,
            (SELECT COUNT(*) FROM users u
              JOIN user_roles ur ON ur.user_id = u.id
              JOIN roles r ON r.id = ur.role_id AND r.code = 'mother'
             WHERE u.ward_id = w.id AND u.is_active = 1) AS patients
     FROM wards w
     JOIN facilities f ON f.id = w.facility_id
     WHERE w.code IN (${wardSeeds.map((w) => `'${w.code}'`).join(',')})
     ORDER BY f.name, w.name`,
  );

  console.log('\nWard coverage summary:');
  for (const row of summary) {
    console.log(
      `  ${row.facility} / ${row.ward}: ${row.caregivers} caregivers, ${row.patients} patients`,
    );
  }

  await pool.end();
  console.log('\nWard seed complete.');
  console.log(`Demo password: ${DEMO_PASSWORD} (PIN: ${DEMO_PIN})`);
}

seed().catch(async (err) => {
  console.error(err);
  try {
    await pool.end();
  } catch {
    // ignore
  }
  process.exit(1);
});
