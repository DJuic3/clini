import { Router, type Request, type Response } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { z } from 'zod';
import { isRoleCode } from '@clini_voice_ai/shared';
import { pool } from '../config/db';
import { authenticate, requireAnyPermissions, requirePermissions } from '../middleware/auth';
import {
  assignRole,
  createPatientLabResult,
  createPatientPhysicalFinding,
  createUser,
  getPatientLabResults,
  getPatientPhysicalFindings,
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
import { createNotification } from '../services/notificationService';
import { buildResetUrl, deliverPasswordReset } from '../services/resetDeliveryService';

const router = Router();
const DEFAULT_INITIAL_PASSWORD = 'password';

function hasUserManage(req: Request) {
  return req.user!.permissions.includes('user:manage');
}

function isMotherAccount(roles: string | null | undefined) {
  return roles?.split(',').includes('mother') ?? false;
}

async function assertMotherAccess(req: Request, res: Response, userId: number) {
  if (hasUserManage(req)) {
    return true;
  }

  const user = await getUserForAdmin(userId);
  if (!user || !isMotherAccount(user.roles)) {
    res.status(403).json({ error: 'You can only access mother profiles' });
    return false;
  }

  return true;
}

function hashToken(token: string) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

router.use(authenticate);

router.get('/', requireAnyPermissions('user:manage', 'patient:create'), async (req, res) => {
  const users = await listUsers();
  const visibleUsers = hasUserManage(req)
    ? users
    : users.filter((user) => isMotherAccount(user.roles));

  return res.json({
    users: visibleUsers.map((u) => ({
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

router.get('/:id', requireAnyPermissions('user:manage', 'patient:create'), async (req, res) => {
  const userId = Number(req.params.id);
  if (!(await assertMotherAccess(req, res, userId))) {
    return;
  }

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

router.get(
  '/:id/health-summary',
  requireAnyPermissions('user:manage', 'patient:create'),
  async (req, res) => {
  const userId = Number(req.params.id);
  if (!(await assertMotherAccess(req, res, userId))) {
    return;
  }

  const user = await getUserForAdmin(userId);

  if (!user) {
    return res.status(404).json({ error: 'User not found' });
  }

  const [
    records,
    childProfiles,
    childEncounterCases,
    labResults,
    physicalFindings,
  ] = await Promise.all([
    getUserHealthRecords(userId),
    getChildProfilesForGuardian(userId),
    getChildEncounterCasesForUser(userId),
    getPatientLabResults(userId),
    getPatientPhysicalFindings(userId),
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
      labResults,
      physicalFindings,
    },
  });
  },
);

router.post('/:id/lab-results', requirePermissions('user:manage'), async (req, res) => {
  const schema = z.record(z.unknown());
  const parsed = schema.safeParse(req.body);
  if (!parsed.success || !parsed.data.test_name) {
    return res.status(400).json({ error: 'Test name is required' });
  }

  const userId = Number(req.params.id);
  const user = await getUserForAdmin(userId);
  if (!user) {
    return res.status(404).json({ error: 'User not found' });
  }

  const recordId = await createPatientLabResult(userId, req.user!.id, parsed.data);
  await writeAudit({
    userId: req.user!.id,
    action: 'patient_lab_result.create',
    resourceType: 'user',
    resourceId: userId,
    metadata: { recordId },
  });
  return res.status(201).json({ recordId });
});

router.post(
  '/:id/physical-findings',
  requirePermissions('user:manage'),
  async (req, res) => {
    const schema = z.record(z.unknown());
    const parsed = schema.safeParse(req.body);
    if (!parsed.success || !parsed.data.finding_name) {
      return res.status(400).json({ error: 'Finding name is required' });
    }

    const userId = Number(req.params.id);
    const user = await getUserForAdmin(userId);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    const recordId = await createPatientPhysicalFinding(
      userId,
      req.user!.id,
      parsed.data,
    );
    await writeAudit({
      userId: req.user!.id,
      action: 'patient_physical_finding.create',
      resourceType: 'user',
      resourceId: userId,
      metadata: { recordId },
    });
    return res.status(201).json({ recordId });
  },
);

router.post('/', requireAnyPermissions('user:manage', 'patient:create'), async (req, res) => {
  const schema = z.object({
    fullName: z.string().min(2),
    phone: z.string().optional(),
    email: z.string().email().optional(),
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

  if (!hasUserManage(req) && parsed.data.roleCode !== 'mother') {
    return res.status(403).json({
      error: 'Caregivers can only create mother profiles',
    });
  }

  const created = await createUser({
    fullName: parsed.data.fullName,
    phone: parsed.data.phone,
    email: parsed.data.email,
    passwordHash: await bcrypt.hash(DEFAULT_INITIAL_PASSWORD, 10),
    facilityId: parsed.data.facilityId ?? req.user!.facilityId ?? undefined,
    roleCode: parsed.data.roleCode,
    languagePref: parsed.data.languagePref,
    mustChangePassword: true,
  });

  if (
    created &&
    parsed.data.roleCode === 'mother' &&
    req.user!.permissions.includes('patient:create') &&
    !hasUserManage(req)
  ) {
    await pool.query(
      `INSERT IGNORE INTO patient_links (patient_user_id, linked_user_id, relationship, status)
       VALUES (?, ?, 'caregiver', 'active')`,
      [created.id, req.user!.id],
    );
  }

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

router.post('/:id/password-reset', requirePermissions('user:manage'), async (req, res) => {
  const userId = Number(req.params.id);
  const user = await getUserForAdmin(userId);
  if (!user) {
    return res.status(404).json({ error: 'User not found' });
  }

  const token = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(token);
  await pool.query(
    `INSERT INTO password_reset_tokens (
       user_id, token_hash, requested_by_user_id, expires_at
     )
     VALUES (?, ?, ?, DATE_ADD(NOW(), INTERVAL 2 HOUR))`,
    [userId, tokenHash, req.user!.id],
  );
  const resetUrl = buildResetUrl(token);
  const delivery = await deliverPasswordReset({
    user,
    resetUrl,
    requestedByUserId: req.user!.id,
  });
  await pool.query(
    `UPDATE password_reset_tokens
     SET delivery_channel = ?, delivery_status = ?,
         delivered_at = IF(? = 'delivered', NOW(), delivered_at),
         delivery_error = ?
     WHERE token_hash = ?`,
    [delivery.channel, delivery.status, delivery.status, delivery.error || null, tokenHash],
  );

  await writeAudit({
    userId: req.user!.id,
    action: 'user.password_reset_created',
    resourceType: 'user',
    resourceId: userId,
  });

  await createNotification({
    userId,
    type: 'password_reset',
    title: 'Password reset created',
    message: 'An administrator created a password reset link for your account.',
    resourceType: 'user',
    resourceId: userId,
    severity: 'warning',
  });

  return res.json({
    resetToken: token,
    resetUrl,
    deliveryStatus: delivery.status,
    expiresInHours: 2,
  });
});

export default router;
