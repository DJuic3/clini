import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { isRoleCode } from '@clini_voice_ai/shared';
import { authenticate, requirePermissions } from '../middleware/auth';
import {
  assignRole,
  createUser,
  getUserForAdmin,
  listUsers,
  updateUser,
  updateUserStatus,
} from '../services/userService';
import {
  getChildEncounterCasesForUser,
  getChildProfilesForGuardian,
  getUserHealthRecords,
  parseSymptoms,
  summarizeSymptoms,
} from '../services/childRecordService';
import { writeAudit } from '../utils/audit';

const router = Router();

router.use(authenticate);

router.get('/', requirePermissions('user:manage'), async (_req, res) => {
  const users = await listUsers();
  return res.json({
    users: users.map((u) => ({
      id: u.id,
      fullName: u.full_name,
      phone: u.phone,
      email: u.email,
      facilityId: u.facility_id,
      facilityName: u.facility_name,
      languagePref: u.language_pref,
      isActive: !!u.is_active,
      roles: u.roles ? u.roles.split(',') : [],
    })),
  });
});

router.get('/:id', requirePermissions('user:manage'), async (req, res) => {
  const userId = Number(req.params.id);
  const user = await getUserForAdmin(userId);

  if (!user) {
    return res.status(404).json({ error: 'User not found' });
  }

  return res.json({
    user: {
      id: user.id,
      fullName: user.full_name,
      phone: user.phone,
      email: user.email,
      facilityId: user.facility_id,
      facilityName: user.facility_name,
      languagePref: user.language_pref,
      isActive: !!user.is_active,
      roles: user.roles ? user.roles.split(',') : [],
      createdAt: user.created_at,
      updatedAt: user.updated_at,
    },
  });
});

router.get('/:id/health-summary', requirePermissions('user:manage'), async (req, res) => {
  const userId = Number(req.params.id);
  const user = await getUserForAdmin(userId);

  if (!user) {
    return res.status(404).json({ error: 'User not found' });
  }

  const [records, childProfiles, childEncounterCases] = await Promise.all([
    getUserHealthRecords(userId),
    getChildProfilesForGuardian(userId),
    getChildEncounterCasesForUser(userId),
  ]);

  return res.json({
    summary: {
      healthRecords: records.map((record) => ({
        id: record.id,
        encounterType: record.encounter_type,
        inputMode: record.input_mode,
        status: record.status,
        symptoms: record.symptoms_json,
        symptomSummary: summarizeSymptoms(record.symptoms_json),
        notes: record.notes,
        startedAt: record.started_at,
        completedAt: record.completed_at,
        riskLevel: record.risk_level,
        recommendedAction: record.recommended_action,
        score: record.score,
        rationale: record.rationale,
      })),
      children: [
        ...childProfiles.map((child) => ({
          id: `profile-${child.id}`,
          sourceType: 'profile',
          displayName: child.full_name,
          sex: child.sex,
          dateOfBirth: child.date_of_birth,
          facilityName: child.facility_name,
          guardianNames: child.guardian_names,
          activeRiskFlags: child.active_risk_flags,
        })),
        ...childEncounterCases.map((record) => ({
          id: `encounter-${record.id}`,
          sourceType: 'encounter',
          displayName: `${record.patient_name}'s child case`,
          sex: null,
          dateOfBirth: null,
          ageYears: parseSymptoms(record.symptoms_json).ageYears,
          facilityName: record.facility_name,
          latestEncounterAt: record.started_at,
          riskLevel: record.risk_level,
          symptomSummary: summarizeSymptoms(record.symptoms_json),
        })),
      ],
    },
  });
});

router.post('/', requirePermissions('user:manage'), async (req, res) => {
  const schema = z.object({
    fullName: z.string().min(2),
    phone: z.string().optional(),
    email: z.string().email().optional(),
    password: z.string().min(6).optional(),
    pin: z.string().min(4).max(6).optional(),
    roleCode: z.string(),
    facilityId: z.number().optional(),
    languagePref: z.enum(['en', 'sn', 'nd']).optional(),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  if (!isRoleCode(parsed.data.roleCode)) {
    return res.status(400).json({ error: 'Invalid role' });
  }

  if (!parsed.data.password && !parsed.data.pin) {
    return res.status(400).json({ error: 'Password or PIN is required' });
  }

  const passwordHash = parsed.data.password
    ? await bcrypt.hash(parsed.data.password, 10)
    : undefined;
  const pinHash = parsed.data.pin
    ? await bcrypt.hash(parsed.data.pin, 10)
    : undefined;

  const created = await createUser({
    fullName: parsed.data.fullName,
    phone: parsed.data.phone,
    email: parsed.data.email,
    passwordHash,
    pinHash,
    facilityId: parsed.data.facilityId,
    roleCode: parsed.data.roleCode,
    languagePref: parsed.data.languagePref,
  });

  await writeAudit({
    userId: req.user!.id,
    action: 'user.create',
    resourceType: 'user',
    resourceId: created?.id,
    metadata: { roleCode: parsed.data.roleCode },
  });

  return res.status(201).json({
    user: created
      ? {
          id: created.id,
          fullName: created.full_name,
          phone: created.phone,
          email: created.email,
        }
      : null,
  });
});

router.patch('/:id', requirePermissions('user:manage'), async (req, res) => {
  const schema = z.object({
    fullName: z.string().min(2),
    phone: z.string().optional().nullable(),
    email: z.string().email().optional().nullable(),
    facilityId: z.number().optional().nullable(),
    languagePref: z.enum(['en', 'sn', 'nd']),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  const userId = Number(req.params.id);
  const updated = await updateUser({
    userId,
    fullName: parsed.data.fullName,
    phone: parsed.data.phone,
    email: parsed.data.email,
    facilityId: parsed.data.facilityId,
    languagePref: parsed.data.languagePref,
  });

  if (!updated) {
    return res.status(404).json({ error: 'User not found' });
  }

  await writeAudit({
    userId: req.user!.id,
    action: 'user.update',
    resourceType: 'user',
    resourceId: userId,
    metadata: {
      facilityId: parsed.data.facilityId,
      languagePref: parsed.data.languagePref,
    },
  });

  const user = await getUserForAdmin(userId);
  return res.json({
    user: user
      ? {
          id: user.id,
          fullName: user.full_name,
          phone: user.phone,
          email: user.email,
          facilityId: user.facility_id,
          facilityName: user.facility_name,
          languagePref: user.language_pref,
          isActive: !!user.is_active,
          roles: user.roles ? user.roles.split(',') : [],
          createdAt: user.created_at,
          updatedAt: user.updated_at,
        }
      : null,
  });
});

router.patch('/:id/status', requirePermissions('user:manage'), async (req, res) => {
  const schema = z.object({
    isActive: z.boolean(),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  const userId = Number(req.params.id);
  if (userId === req.user!.id && !parsed.data.isActive) {
    return res.status(400).json({ error: 'You cannot deactivate your own account' });
  }

  const updated = await updateUserStatus(userId, parsed.data.isActive);
  if (!updated) {
    return res.status(404).json({ error: 'User not found' });
  }

  await writeAudit({
    userId: req.user!.id,
    action: 'user.update_status',
    resourceType: 'user',
    resourceId: userId,
    metadata: { isActive: parsed.data.isActive },
  });

  return res.json({ success: true });
});

router.post(
  '/:id/roles',
  requirePermissions('role:manage'),
  async (req, res) => {
    const schema = z.object({ roleCode: z.string() });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.flatten() });
    }
    if (!isRoleCode(parsed.data.roleCode)) {
      return res.status(400).json({ error: 'Invalid role' });
    }

    await assignRole(Number(req.params.id), parsed.data.roleCode);

    await writeAudit({
      userId: req.user!.id,
      action: 'user.assign_role',
      resourceType: 'user',
      resourceId: Number(req.params.id),
      metadata: { roleCode: parsed.data.roleCode },
    });

    return res.json({ success: true });
  },
);

export default router;
