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
import {
  assertWardBelongsToFacility,
  caregiverCanAccessPatientWard,
  getCaregiverWardIds,
  setCaregiverWards,
} from '../services/wardService';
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

function isCaregiverAccount(roles: string | null | undefined) {
  return roles?.split(',').includes('caregiver') ?? false;
}

function parseIdList(value: string | null | undefined) {
  if (!value) return [] as number[];
  return value
    .split(',')
    .map((part) => Number(part.trim()))
    .filter((id) => Number.isFinite(id) && id > 0);
}

function mapAdminUser(
  user:
    | Awaited<ReturnType<typeof getUserForAdmin>>
    | Awaited<ReturnType<typeof listUsers>>[number]
    | null
    | undefined,
) {
  if (!user) return null;
  return {
    id: user.id,
    fullName: user.full_name,
    phone: user.phone,
    email: user.email,
    facilityId: user.facility_id,
    facilityName: user.facility_name,
    wardId: user.ward_id,
    wardName: user.ward_name,
    caregiverWardIds: parseIdList(user.caregiver_ward_ids),
    caregiverWardNames: user.caregiver_ward_names
      ? user.caregiver_ward_names.split(', ').filter(Boolean)
      : [],
    languagePref: user.language_pref,
    isActive: !!user.is_active,
    roles: user.roles ? user.roles.split(',') : [],
    createdAt: user.created_at,
    updatedAt: user.updated_at,
  };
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

  const roles = req.user!.roles || [];
  if (roles.includes('caregiver')) {
    const allowed = await caregiverCanAccessPatientWard(req.user!.id, userId);
    if (!allowed) {
      res.status(403).json({
        error: 'You can only access mothers in your assigned wards',
      });
      return false;
    }
  }

  return true;
}

function hashToken(token: string) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

router.use(authenticate);

router.get('/', requireAnyPermissions('user:manage', 'patient:create'), async (req, res) => {
  const users = await listUsers();
  let visibleUsers = hasUserManage(req)
    ? users
    : users.filter((user) => isMotherAccount(user.roles));

  if (!hasUserManage(req) && req.user!.roles.includes('caregiver')) {
    const wardIds = await getCaregiverWardIds(req.user!.id);
    visibleUsers = visibleUsers.filter(
      (user) => user.ward_id != null && wardIds.includes(Number(user.ward_id)),
    );
  }

  return res.json({
    users: visibleUsers.map((u) => mapAdminUser(u)!),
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
    user: mapAdminUser(user),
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
    wardId: z.number().int().positive().nullable().optional(),
    caregiverWardIds: z.array(z.number().int().positive()).optional(),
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

  let wardId = parsed.data.wardId ?? null;
  if (
    parsed.data.roleCode === 'mother' &&
    !wardId &&
    req.user!.roles.includes('caregiver')
  ) {
    const caregiverWards = await getCaregiverWardIds(req.user!.id);
    wardId = caregiverWards[0] || null;
  }

  if (wardId) {
    const ok = await assertWardBelongsToFacility(
      wardId,
      parsed.data.facilityId ?? req.user!.facilityId,
    );
    if (!ok) {
      return res.status(400).json({
        error: 'Ward must belong to the selected facility',
      });
    }
  }

  const created = await createUser({
    fullName: parsed.data.fullName,
    phone: parsed.data.phone,
    email: parsed.data.email,
    passwordHash: await bcrypt.hash(DEFAULT_INITIAL_PASSWORD, 10),
    facilityId: parsed.data.facilityId ?? req.user!.facilityId ?? undefined,
    wardId,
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

  if (
    created &&
    parsed.data.roleCode === 'caregiver' &&
    parsed.data.caregiverWardIds?.length
  ) {
    await setCaregiverWards(
      created.id,
      parsed.data.caregiverWardIds,
      req.user!.id,
    );
  }

  await writeAudit({
    userId: req.user!.id,
    action: 'user.create',
    resourceType: 'user',
    resourceId: created?.id,
    metadata: { roleCode: parsed.data.roleCode, wardId },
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
    wardId: z.number().int().positive().nullable().optional(),
    caregiverWardIds: z.array(z.number().int().positive()).optional(),
    languagePref: z.enum(['en', 'sn', 'nd']),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  const userId = Number(req.params.id);
  const existing = await getUserForAdmin(userId);
  if (!existing) {
    return res.status(404).json({ error: 'User not found' });
  }

  if (parsed.data.wardId) {
    const ok = await assertWardBelongsToFacility(
      parsed.data.wardId,
      parsed.data.facilityId ?? existing.facility_id,
    );
    if (!ok) {
      return res.status(400).json({
        error: 'Ward must belong to the selected facility',
      });
    }
  }

  const updated = await updateUser({
    userId,
    fullName: parsed.data.fullName,
    phone: parsed.data.phone,
    email: parsed.data.email,
    facilityId: parsed.data.facilityId,
    wardId: parsed.data.wardId ?? null,
    languagePref: parsed.data.languagePref,
  });

  if (!updated) {
    return res.status(404).json({ error: 'User not found' });
  }

  if (
    parsed.data.caregiverWardIds &&
    isCaregiverAccount(existing.roles)
  ) {
    await setCaregiverWards(userId, parsed.data.caregiverWardIds, req.user!.id);
  }

  // Keep linked children aligned with mother's ward
  if (isMotherAccount(existing.roles) && parsed.data.wardId !== undefined) {
    await pool.query(
      `UPDATE child_profiles
       SET ward_id = ?, facility_id = COALESCE(facility_id, ?)
       WHERE patient_user_id = ?`,
      [parsed.data.wardId, parsed.data.facilityId ?? existing.facility_id, userId],
    );
  }

  await writeAudit({
    userId: req.user!.id,
    action: 'user.update',
    resourceType: 'user',
    resourceId: userId,
    metadata: {
      facilityId: parsed.data.facilityId,
      wardId: parsed.data.wardId,
      languagePref: parsed.data.languagePref,
    },
  });

  const user = await getUserForAdmin(userId);
  return res.json({
    user: mapAdminUser(user),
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
