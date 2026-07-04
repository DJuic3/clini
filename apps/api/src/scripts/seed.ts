import bcrypt from 'bcryptjs';
import { pool } from '../config/db';
import { createUser, findUserByPhoneOrEmail } from '../services/userService';

const demoUsers = [
  {
    fullName: 'System Admin',
    email: 'admin@clinivoice.local',
    phone: '+263770000001',
    password: 'Password123!',
    pin: '1234',
    roleCode: 'admin' as const,
    facilityId: 1,
  },
  {
    fullName: 'Chipo Moyo',
    email: 'mother@clinivoice.local',
    phone: '+263770000002',
    password: 'Password123!',
    pin: '1234',
    roleCode: 'mother' as const,
    facilityId: 1,
  },
  {
    fullName: 'Tariro Moyo',
    email: 'caregiver@clinivoice.local',
    phone: '+263770000003',
    password: 'Password123!',
    pin: '1234',
    roleCode: 'caregiver' as const,
    facilityId: 1,
  },
  {
    fullName: 'Blessing Ncube',
    email: 'chw@clinivoice.local',
    phone: '+263770000004',
    password: 'Password123!',
    pin: '1234',
    roleCode: 'employee_staff' as const,
    facilityId: 1,
  },
  {
    fullName: 'Dr. Nyasha Dube',
    email: 'nurse@clinivoice.local',
    phone: '+263770000005',
    password: 'Password123!',
    pin: '1234',
    roleCode: 'nurse_doctor' as const,
    facilityId: 1,
  },
];

async function seed() {
  for (const user of demoUsers) {
    const existing = await findUserByPhoneOrEmail(user.email);
    if (existing) {
      console.log(`Skip existing user: ${user.email}`);
      continue;
    }

    await createUser({
      fullName: user.fullName,
      email: user.email,
      phone: user.phone,
      passwordHash: await bcrypt.hash(user.password, 10),
      pinHash: await bcrypt.hash(user.pin, 10),
      facilityId: user.facilityId,
      roleCode: user.roleCode,
    });

    console.log(`Created ${user.roleCode}: ${user.email}`);
  }

  // Link caregiver to mother
  const [motherRows] = await pool.query(
    `SELECT id FROM users WHERE email = 'mother@clinivoice.local' LIMIT 1`,
  );
  const [caregiverRows] = await pool.query(
    `SELECT id FROM users WHERE email = 'caregiver@clinivoice.local' LIMIT 1`,
  );

  const mother = (motherRows as Array<{ id: number }>)[0];
  const caregiver = (caregiverRows as Array<{ id: number }>)[0];

  if (mother && caregiver) {
    await pool.query(
      `INSERT IGNORE INTO patient_links (patient_user_id, linked_user_id, relationship, status)
       VALUES (?, ?, 'spouse', 'active')`,
      [mother.id, caregiver.id],
    );
    console.log('Linked caregiver to mother');
  }

  await pool.end();
  console.log('Seed complete.');
  console.log('Demo password for all users: Password123! (PIN: 1234)');
}

seed().catch((err) => {
  console.error(err);
  process.exit(1);
});
