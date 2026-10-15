import { Router } from 'express';
import { z } from 'zod';
import { resolveChildDisplayName } from '@clini_voice_ai/shared';
import { authenticate, requireAnyPermissions, requirePermissions } from '../middleware/auth';
import {
  createChildAlertRecord,
  createChildProfile,
  createChildRelatedRecord,
  confirmChildProfile,
  createGuardianForChild,
  isChildAlertType,
  isChildRecordSection,
  getChildEncounterCaseById,
  getChildProfileById,
  getChildProfileRelatedRecords,
  getChildProfilesForGuardian,
  getChildProfilesForCaregiverScope,
  getGuardianChildSchedule,
  getGuardianScheduleItem,
  createChildScheduleItem,
  getGuardiansForChildEncounter,
  getGuardiansForChildProfile,
  getGuardiansForPatientUser,
  getLinkedChildProfileForEncounter,
  getLinkedChildNamesForEncounters,
  getLatestLinkedEncountersForProfiles,
  getUserFullName,
  getUserHealthRecords,
  ensureChildProfileForEncounter,
  listChildEncounterCases,
  listChildProfiles,
  parseSymptoms,
  childNameFromSymptoms,
  resolveEncounterChildIdentity,
  resolveProfileChildIdentity,
  summarizeSymptoms,
  updateChildAlertRecord,
  updateChildProfile,
  updateChildRelatedRecord,
  updateGuardianForChild,
  upsertBirthHistory,
} from '../services/childRecordService';
import { writeAudit } from '../utils/audit';
import { createNotification } from '../services/notificationService';
import {
  caregiverCanAccessChildWard,
} from '../services/wardService';

const router = Router();

router.use(authenticate);

const nullableNumber = z.number().nullable().optional();
const optionalText = z.string().trim().optional().nullable();

const childProfileSchema = z.object({
  patient_user_id: nullableNumber,
  facility_id: nullableNumber,
  full_name: z.string().trim().min(2),
  date_of_birth: z.string().min(4),
  sex: z.enum(['male', 'female']),
  birth_weight_kg: nullableNumber,
  birth_height_cm: nullableNumber,
  place_of_birth: z
    .enum(['hospital', 'clinic', 'home', 'other', 'unknown'])
    .default('unknown'),
  place_of_birth_name: optionalText,
  multiple_birth_type: z
    .enum(['singleton', 'twin', 'triplet', 'higher_order', 'unknown'])
    .default('singleton'),
  birth_order: nullableNumber,
  current_address: optionalText,
  current_location: optionalText,
  notes: optionalText,
});

const looseRecordSchema = z.record(z.unknown());

function ageYearsFromDob(dateOfBirth: string | Date | null | undefined) {
  if (!dateOfBirth) return null;
  const dob = new Date(dateOfBirth);
  if (Number.isNaN(dob.getTime())) return null;
  const now = new Date();
  let age = now.getFullYear() - dob.getFullYear();
  const m = now.getMonth() - dob.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < dob.getDate())) age -= 1;
  return age;
}

async function motherOwnsChild(userId: number, childId: number) {
  const children = await getChildProfilesForGuardian(userId);
  return children.some((child) => Number(child.id) === childId);
}

function mapMineChild(child: {
  id: number;
  full_name: string;
  sex: string | null;
  date_of_birth: Date | string | null;
  facility_name?: string | null;
  ward_name?: string | null;
  system_child_id?: string | null;
  guardian_names?: string | null;
  active_risk_flags?: string | null;
  profile_confirmed_at?: Date | string | null;
}) {
  return {
    id: Number(child.id),
    fullName: child.full_name,
    sex: child.sex,
    dateOfBirth: child.date_of_birth,
    ageYears: ageYearsFromDob(child.date_of_birth),
    facilityName: child.facility_name,
    wardName: child.ward_name ?? null,
    systemChildId: child.system_child_id,
    guardianNames: child.guardian_names,
    activeRiskFlags: child.active_risk_flags,
    profileConfirmed: !!child.profile_confirmed_at,
  };
}

/** Mother/guardian own children — caregivers see ward/facility children. */
router.get(
  '/mine',
  requireAnyPermissions(
    'baby_clinic:read',
    'profile:read_own',
    'patient:create',
    'user:manage',
  ),
  async (req, res) => {
    const isCaregiver = req.user!.roles.includes('caregiver');
    const children = isCaregiver
      ? await getChildProfilesForCaregiverScope({
          caregiverUserId: req.user!.id,
          facilityId: req.user!.facilityId,
        })
      : await getChildProfilesForGuardian(req.user!.id);

    return res.json({
      children: children.map(mapMineChild),
    });
  },
);

router.get(
  '/mine/schedule',
  requireAnyPermissions(
    'baby_clinic:read',
    'profile:read_own',
    'patient:create',
    'user:manage',
  ),
  async (req, res) => {
    const daysAhead = Number(req.query.daysAhead ?? 30);
    const isCaregiver = req.user!.roles.includes('caregiver');
    let childIds: number[] | undefined;
    if (isCaregiver) {
      const scoped = await getChildProfilesForCaregiverScope({
        caregiverUserId: req.user!.id,
        facilityId: req.user!.facilityId,
      });
      childIds = scoped.map((child) => Number(child.id));
    }
    const items = await getGuardianChildSchedule(req.user!.id, {
      daysAhead: Number.isFinite(daysAhead) ? Math.min(Math.max(daysAhead, 1), 90) : 30,
      childIds,
    });
    return res.json({ items });
  },
);

const scheduleCreateSchema = z.object({
  kind: z.enum(['immunization', 'appointment', 'clinic_visit']),
  childId: z.number().int().positive(),
  dueAt: z.string().trim().min(4).max(40),
  title: z.string().trim().min(2).max(160),
  doseLabel: z.string().trim().max(80).nullable().optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
  appointmentType: z.string().trim().max(40).nullable().optional(),
  visitType: z.string().trim().max(40).nullable().optional(),
});

async function caregiverOwnsChildInScope(
  user: { id: number; facilityId?: number | null; roles: string[] },
  childId: number,
) {
  if (await caregiverCanAccessChildWard(user.id, childId)) return true;
  const scoped = await getChildProfilesForCaregiverScope({
    caregiverUserId: user.id,
    facilityId: user.facilityId,
  });
  return scoped.some((child) => Number(child.id) === childId);
}

type ChildEditor = {
  id: number;
  facilityId?: number | null;
  roles: string[];
  permissions: string[];
};

/** Clinic staff may edit any child; caregivers only children in their wards/facility. */
async function canEditChild(user: ChildEditor, childId: number) {
  if (
    user.permissions.includes('user:manage') ||
    user.permissions.includes('patient:read_facility') ||
    user.permissions.includes('patient:read_all')
  ) {
    return true;
  }
  if (user.roles.includes('caregiver')) {
    return caregiverOwnsChildInScope(user, childId);
  }
  return false;
}

const CHILD_EDIT_DENIED =
  'You can only edit children in your assigned wards or facility';

const childProfilePatchSchema = childProfileSchema
  .pick({
    full_name: true,
    date_of_birth: true,
    sex: true,
    birth_weight_kg: true,
    birth_height_cm: true,
    place_of_birth_name: true,
    current_address: true,
    current_location: true,
    notes: true,
  })
  .extend({
    place_of_birth: z
      .enum(['hospital', 'clinic', 'home', 'other', 'unknown'])
      .optional(),
  })
  .partial()
  .strict();

const guardianSchema = z
  .object({
    full_name: z.string().trim().min(2),
    relationship: z
      .enum(['mother', 'father', 'grandparent', 'aunt_uncle', 'guardian', 'caregiver', 'other'])
      .default('guardian'),
    phone: optionalText,
    secondary_phone: optionalText,
    address: optionalText,
    location: optionalText,
    preferred_language: optionalText,
    is_primary: z.boolean().optional(),
    lives_with_child: z.boolean().optional(),
    notes: optionalText,
  })
  .strict();

/** Caregiver schedules a visit/vaccine for a child in their ward/facility. */
router.post(
  '/mine/schedule',
  requireAnyPermissions(
    'baby_clinic:read',
    'baby_clinic:manage',
    'patient:create',
    'user:manage',
  ),
  async (req, res) => {
    if (!req.user!.roles.includes('caregiver')) {
      return res.status(403).json({
        error: 'Only caregivers can schedule visits from this endpoint',
      });
    }

    const parsed = scheduleCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.flatten() });
    }

    const childId = parsed.data.childId;
    const allowed = await caregiverOwnsChildInScope(req.user!, childId);
    if (!allowed) {
      return res.status(403).json({
        error: 'You can only schedule visits for children in your wards or facility',
      });
    }

    const profile = await getChildProfileById(childId);
    if (!profile) {
      return res.status(404).json({ error: 'Child not found' });
    }

    try {
      const created = await createChildScheduleItem(req.user!.id, {
        ...parsed.data,
        facilityId: req.user!.facilityId ?? profile.facility_id ?? null,
      });

      await writeAudit({
        userId: req.user!.id,
        action: 'child_schedule.create',
        resourceType: 'child_profile',
        resourceId: childId,
        metadata: {
          itemId: created.itemId,
          kind: parsed.data.kind,
          recordId: created.recordId,
        },
      });

      return res.status(201).json({
        itemId: created.itemId,
        recordId: created.recordId,
        childId,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not create schedule item';
      return res.status(400).json({ error: message });
    }
  },
);

router.get(
  '/mine/schedule/:itemId',
  requireAnyPermissions(
    'baby_clinic:read',
    'profile:read_own',
    'patient:create',
    'user:manage',
  ),
  async (req, res) => {
    const itemId = decodeURIComponent(String(req.params.itemId || '').trim());
    if (!itemId) {
      return res.status(400).json({ error: 'Invalid schedule item id' });
    }
    const item = await getGuardianScheduleItem(req.user!.id, itemId, {
      caregiverScope: req.user!.roles.includes('caregiver'),
      facilityId: req.user!.facilityId,
    });
    if (!item) {
      return res.status(404).json({ error: 'Schedule item not found' });
    }
    return res.json({ item });
  },
);

router.get(
  '/mine/:childId',
  requireAnyPermissions(
    'baby_clinic:read',
    'profile:read_own',
    'patient:create',
    'user:manage',
  ),
  async (req, res) => {
    const childId = Number(req.params.childId);
    if (!Number.isFinite(childId)) {
      return res.status(400).json({ error: 'Invalid child id' });
    }

    const privileged = req.user!.permissions.includes('user:manage');
    const isCaregiver = req.user!.roles.includes('caregiver');
    let allowed =
      privileged || (await motherOwnsChild(req.user!.id, childId));

    if (!allowed && isCaregiver) {
      allowed =
        (await caregiverCanAccessChildWard(req.user!.id, childId)) ||
        (
          await getChildProfilesForCaregiverScope({
            caregiverUserId: req.user!.id,
            facilityId: req.user!.facilityId,
          })
        ).some((child) => Number(child.id) === childId);
    } else if (!allowed && req.user!.permissions.includes('patient:create')) {
      // Non-caregiver staff with patient:create (e.g. clinic tools)
      allowed = true;
    }

    if (!allowed) {
      return res.status(403).json({
        error: isCaregiver
          ? 'You can only view children in your wards or facility'
          : 'You can only view your own children',
      });
    }

    const profile = await getChildProfileById(childId);
    if (!profile) {
      return res.status(404).json({ error: 'Child not found' });
    }

    const [guardians, related] = await Promise.all([
      getGuardiansForChildProfile(childId),
      getChildProfileRelatedRecords(childId),
    ]);

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const horizon = new Date(today);
    horizon.setDate(horizon.getDate() + 30);

    const upcomingImmunizations = (related.immunizations ?? [])
      .filter((row) => {
        const status = String(row.status ?? '');
        const dueRaw = row.next_scheduled_date ?? row.nextScheduledDate;
        if (!dueRaw || !['scheduled', 'missed'].includes(status)) return false;
        const due = new Date(String(dueRaw));
        return !Number.isNaN(due.getTime()) && due <= horizon;
      })
      .map((row) => ({
        kind: 'immunization',
        id: Number(row.id),
        title: String(row.vaccine_type ?? row.vaccineType ?? 'Vaccine'),
        subtitle: row.dose_label ? String(row.dose_label) : 'Immunization',
        status: String(row.status ?? 'scheduled'),
        dueAt: String(row.next_scheduled_date ?? row.nextScheduledDate),
        overdue:
          new Date(String(row.next_scheduled_date ?? row.nextScheduledDate)) <
          today,
      }));

    const upcomingAppointments = (related.appointments ?? [])
      .filter((row) => {
        const status = String(row.status ?? '');
        const dueRaw = row.scheduled_at ?? row.scheduledAt;
        if (!dueRaw || !['scheduled', 'rescheduled'].includes(status)) return false;
        const due = new Date(String(dueRaw));
        return !Number.isNaN(due.getTime()) && due <= horizon;
      })
      .map((row) => ({
        kind: 'appointment',
        id: Number(row.id),
        title: String(
          row.purpose ??
            String(row.appointment_type ?? row.appointmentType ?? 'clinic').replace(
              /_/g,
              ' ',
            ),
        ),
        subtitle: 'Clinic appointment',
        status: String(row.status ?? 'scheduled'),
        dueAt: String(row.scheduled_at ?? row.scheduledAt),
        overdue: new Date(String(row.scheduled_at ?? row.scheduledAt)) < today,
      }));

    const upcomingClinicVisits = (related.clinicVisits ?? [])
      .filter((row) => {
        const dueRaw = row.next_visit_date ?? row.nextVisitDate;
        if (!dueRaw) return false;
        const due = new Date(String(dueRaw));
        return !Number.isNaN(due.getTime()) && due <= horizon;
      })
      .map((row) => ({
        kind: 'clinic_visit',
        id: Number(row.id),
        title: `${String(row.visit_type ?? row.visitType ?? 'clinic').replace(/_/g, ' ')} follow-up`,
        subtitle: 'Next clinic visit',
        status: 'scheduled',
        dueAt: String(row.next_visit_date ?? row.nextVisitDate),
        overdue:
          new Date(String(row.next_visit_date ?? row.nextVisitDate)) < today,
      }));

    const upcoming = [
      ...upcomingImmunizations,
      ...upcomingAppointments,
      ...upcomingClinicVisits,
    ].sort(
      (a, b) => new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime(),
    );

    return res.json({
      child: {
        id: Number(profile.id),
        fullName: profile.full_name,
        sex: profile.sex,
        dateOfBirth: profile.date_of_birth,
        ageYears: ageYearsFromDob(profile.date_of_birth),
        facilityName: profile.facility_name,
        systemChildId: profile.system_child_id,
        currentAddress: profile.current_address,
        notes: profile.notes,
        profileConfirmed: !!profile.profile_confirmed_at,
        guardians: guardians.map((g) => ({
          id: Number(g.id),
          fullName: g.full_name,
          relationship: g.relationship,
          phone: g.phone,
          isPrimary: !!g.is_primary,
        })),
        upcoming,
        immunizations: related.immunizations?.slice(0, 8) ?? [],
        growth: related.growth?.slice(0, 5) ?? [],
        milestones: related.milestones?.slice(0, 5) ?? [],
        appointments: related.appointments?.slice(0, 5) ?? [],
        clinicVisits: related.clinicVisits?.slice(0, 5) ?? [],
        riskFlags: related.riskFlags?.slice(0, 8) ?? [],
        sickAssessments: related.sickAssessments?.slice(0, 5) ?? [],
      },
    });
  },
);

const childEditPermissions = requireAnyPermissions(
  'baby_clinic:read',
  'baby_clinic:manage',
  'patient:create',
  'user:manage',
);

function parseId(value: string) {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

/** Caregiver edits a child's basic profile (only the fields sent are changed). */
router.patch('/mine/:childId', childEditPermissions, async (req, res) => {
  const childId = parseId(String(req.params.childId));
  if (!childId) {
    return res.status(400).json({ error: 'Invalid child id' });
  }
  const parsed = childProfilePatchSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }
  const changes = Object.fromEntries(
    Object.entries(parsed.data).filter(([, value]) => value !== undefined),
  );
  if (Object.keys(changes).length === 0) {
    return res.status(400).json({ error: 'No changes provided' });
  }
  if (!(await canEditChild(req.user!, childId))) {
    return res.status(403).json({ error: CHILD_EDIT_DENIED });
  }

  const existing = await getChildProfileById(childId);
  if (!existing) {
    return res.status(404).json({ error: 'Child not found' });
  }

  await updateChildProfile(childId, {
    ...(changes as Partial<Parameters<typeof updateChildProfile>[1]>),
    updated_by_user_id: req.user!.id,
  } as Parameters<typeof updateChildProfile>[1]);

  await writeAudit({
    userId: req.user!.id,
    action: 'child_profile.update',
    resourceType: 'child_profile',
    resourceId: childId,
    metadata: { fields: Object.keys(changes), via: 'mobile' },
  });

  return res.json({ success: true });
});

/** Caregiver adds a guardian to a child. */
router.post('/mine/:childId/guardians', childEditPermissions, async (req, res) => {
  const childId = parseId(String(req.params.childId));
  if (!childId) {
    return res.status(400).json({ error: 'Invalid child id' });
  }
  const parsed = guardianSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }
  if (!(await canEditChild(req.user!, childId))) {
    return res.status(403).json({ error: CHILD_EDIT_DENIED });
  }
  if (!(await getChildProfileById(childId))) {
    return res.status(404).json({ error: 'Child not found' });
  }

  const guardianId = await createGuardianForChild(childId, req.user!.id, parsed.data);

  await writeAudit({
    userId: req.user!.id,
    action: 'child_guardian.create',
    resourceType: 'child_profile',
    resourceId: childId,
    metadata: { guardianId, via: 'mobile' },
  });

  return res.status(201).json({ guardianId });
});

/** Caregiver edits one of the child's guardians (only the fields sent are changed). */
router.patch(
  '/mine/:childId/guardians/:guardianId',
  childEditPermissions,
  async (req, res) => {
    const childId = parseId(String(req.params.childId));
    const guardianId = parseId(String(req.params.guardianId));
    if (!childId || !guardianId) {
      return res.status(400).json({ error: 'Invalid id' });
    }
    const parsed = guardianSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.flatten() });
    }
    if (!(await canEditChild(req.user!, childId))) {
      return res.status(403).json({ error: CHILD_EDIT_DENIED });
    }

    const current = (await getGuardiansForChildProfile(childId)).find(
      (g) => Number(g.id) === guardianId,
    );
    if (!current) {
      return res.status(404).json({ error: 'Guardian not found for this child' });
    }

    // The service rewrites relationship/flags on every update, so start from
    // the stored values and apply only what was sent.
    const changes = Object.fromEntries(
      Object.entries(parsed.data).filter(([, value]) => value !== undefined),
    );
    await updateGuardianForChild(childId, guardianId, req.user!.id, {
      identity_type: current.identity_type,
      relationship: current.relationship,
      is_primary: Boolean(current.is_primary),
      lives_with_child: Boolean(current.lives_with_child),
      has_medical_decision_authority: Boolean(current.has_medical_decision_authority),
      ...changes,
    });

    await writeAudit({
      userId: req.user!.id,
      action: 'child_guardian.update',
      resourceType: 'child_profile',
      resourceId: childId,
      metadata: { guardianId, fields: Object.keys(changes), via: 'mobile' },
    });

    return res.json({ success: true });
  },
);

/** Caregiver adds a health record (growth, immunization, visit, …) to a child. */
router.post(
  '/mine/:childId/records/:section',
  childEditPermissions,
  async (req, res) => {
    const childId = parseId(String(req.params.childId));
    const section = String(req.params.section);
    if (!childId) {
      return res.status(400).json({ error: 'Invalid child id' });
    }
    if (!isChildRecordSection(section)) {
      return res.status(400).json({ error: 'Invalid child record section' });
    }
    const parsed = looseRecordSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.flatten() });
    }
    if (!(await canEditChild(req.user!, childId))) {
      return res.status(403).json({ error: CHILD_EDIT_DENIED });
    }
    if (!(await getChildProfileById(childId))) {
      return res.status(404).json({ error: 'Child not found' });
    }

    const recordId = await createChildRelatedRecord(
      childId,
      section,
      req.user!.id,
      parsed.data,
    );

    await writeAudit({
      userId: req.user!.id,
      action: `child_${section}.create`,
      resourceType: 'child_profile',
      resourceId: childId,
      metadata: { recordId, via: 'mobile' },
    });

    return res.status(201).json({ recordId });
  },
);

/** Caregiver edits an existing health record of a child. */
router.patch(
  '/mine/:childId/records/:section/:recordId',
  childEditPermissions,
  async (req, res) => {
    const childId = parseId(String(req.params.childId));
    const recordId = parseId(String(req.params.recordId));
    const section = String(req.params.section);
    if (!childId || !recordId) {
      return res.status(400).json({ error: 'Invalid id' });
    }
    if (!isChildRecordSection(section)) {
      return res.status(400).json({ error: 'Invalid child record section' });
    }
    const parsed = looseRecordSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.flatten() });
    }
    if (!(await canEditChild(req.user!, childId))) {
      return res.status(403).json({ error: CHILD_EDIT_DENIED });
    }

    let ok: boolean;
    try {
      ok = await updateChildRelatedRecord(childId, section, recordId, parsed.data);
    } catch {
      return res.status(400).json({ error: 'No valid fields to update' });
    }
    if (!ok) {
      return res.status(404).json({ error: 'Child record not found' });
    }

    await writeAudit({
      userId: req.user!.id,
      action: `child_${section}.update`,
      resourceType: 'child_profile',
      resourceId: childId,
      metadata: { recordId, via: 'mobile' },
    });

    return res.json({ success: true });
  },
);

router.get('/profiles', requireAnyPermissions('user:manage', 'patient:create', 'baby_clinic:manage', 'baby_clinic:read'), async (req, res) => {
  const isPrivileged =
    req.user!.permissions.includes('user:manage') ||
    req.user!.permissions.includes('patient:read_facility') ||
    req.user!.permissions.includes('patient:read_all');
  const isCaregiver = req.user!.roles.includes('caregiver');

  let profiles;
  if (!isPrivileged && isCaregiver) {
    profiles = await getChildProfilesForCaregiverScope({
      caregiverUserId: req.user!.id,
      facilityId: req.user!.facilityId,
    });
  } else {
    profiles = await listChildProfiles();
  }

  const [childEncounterCases] = await Promise.all([
    isPrivileged ? listChildEncounterCases() : Promise.resolve([]),
  ]);
  const linkedChildNames = await getLinkedChildNamesForEncounters(
    childEncounterCases.map((record) => record.id),
  );
  const linkedEncounterIds = new Set(linkedChildNames.keys());
  const linkedEncountersByProfile = await getLatestLinkedEncountersForProfiles(
    profiles.map((child) => child.id),
  );

  return res.json({
    children: [
      ...profiles.map((child) => {
        const childName =
          resolveChildDisplayName(child.full_name, {
            confirmedName: child.profile_confirmed_at ? child.full_name : null,
            pendingFallback: '',
          }) || null;
        const linkedEncounter = linkedEncountersByProfile.get(child.id);
        const linkedRisk = linkedEncounter?.riskLevel || null;
        return {
          id: `profile-${child.id}`,
          numericId: child.id,
          sourceType: 'profile',
          fullName: child.full_name,
          childName,
          displayName: childName || 'Name pending',
          nameConfirmed: Boolean(child.profile_confirmed_at),
          systemChildId: child.system_child_id,
          sex: child.sex,
          dateOfBirth: child.date_of_birth,
          ageYears: null,
          facilityName: child.facility_name,
          guardianNames: child.guardian_names,
          motherName: child.mother_name,
          activeRiskFlags:
            child.active_risk_flags ||
            (linkedRisk === 'high' ? 'Latest child encounter high risk' : null),
          latestEncounterAt: linkedEncounter?.startedAt || null,
          riskLevel: linkedRisk,
          symptomSummary: null,
        };
      }),
      ...childEncounterCases
        .filter((record) => !linkedEncounterIds.has(record.id))
        .map((record) => {
        const symptoms = parseSymptoms(record.symptoms_json);
        const linkedName = linkedChildNames.get(record.id);
        const symptomName = childNameFromSymptoms(symptoms);
        const childName =
          resolveChildDisplayName(linkedName || symptomName, {
            pendingFallback: '',
          }) || null;
        return {
          id: `encounter-${record.id}`,
          numericId: record.id,
          sourceType: 'encounter',
          fullName: linkedName || symptomName || null,
          childName,
          displayName: childName || 'Name pending',
          nameConfirmed: Boolean(childName),
          systemChildId: `encounter-${record.id}`,
          sex: null,
          dateOfBirth: null,
          ageYears: symptoms.ageYears,
          facilityName: record.facility_name,
          guardianNames: record.patient_name,
          motherName: record.patient_name,
          activeRiskFlags:
            record.risk_level === 'high' ? 'Latest child encounter high risk' : null,
          latestEncounterAt: record.started_at,
          riskLevel: record.risk_level,
          symptomSummary: summarizeSymptoms(record.symptoms_json),
        };
      }),
    ],
  });
});

router.post('/profiles', requireAnyPermissions('user:manage', 'patient:create', 'baby_clinic:manage', 'baby_clinic:read'), async (req, res) => {
  const parsed = childProfileSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  const childId = await createChildProfile({
    ...parsed.data,
    created_by_user_id: req.user!.id,
  });

  await writeAudit({
    userId: req.user!.id,
    action: 'child_profile.create',
    resourceType: 'child_profile',
    resourceId: childId,
  });

  await createNotification({
    type: 'child_profile_incomplete',
    title: `Confirm child profile: ${parsed.data.full_name}`,
    message: 'Confirm child name, sex, date of birth, and guardian link.',
    resourceType: 'child_profile',
    resourceId: childId,
    severity: 'warning',
  });

  return res.status(201).json({ childId });
});

router.patch('/profiles/:childId', requireAnyPermissions('user:manage', 'patient:create', 'baby_clinic:manage', 'baby_clinic:read'), async (req, res) => {
  const parsed = childProfileSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  const childId = Number(req.params.childId);
  const ok = await updateChildProfile(childId, {
    ...parsed.data,
    updated_by_user_id: req.user!.id,
  });

  if (!ok) {
    return res.status(404).json({ error: 'Child profile not found' });
  }

  await writeAudit({
    userId: req.user!.id,
    action: 'child_profile.update',
    resourceType: 'child_profile',
    resourceId: childId,
  });

  return res.json({ success: true });
});

router.post(
  '/profiles/:childId/confirm',
  requireAnyPermissions('user:manage', 'patient:create', 'baby_clinic:manage', 'baby_clinic:read'),
  async (req, res) => {
    const childId = Number(req.params.childId);
    const ok = await confirmChildProfile(childId, req.user!.id);
    if (!ok) {
      return res.status(404).json({ error: 'Child profile not found' });
    }

    await writeAudit({
      userId: req.user!.id,
      action: 'child_profile.confirm',
      resourceType: 'child_profile',
      resourceId: childId,
    });

    return res.json({ success: true });
  },
);

router.put(
  '/profiles/:childId/birth-history',
  requireAnyPermissions('user:manage', 'patient:create', 'baby_clinic:manage', 'baby_clinic:read'),
  async (req, res) => {
    const parsed = looseRecordSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.flatten() });
    }

    const childId = Number(req.params.childId);
    const recordId = await upsertBirthHistory(childId, req.user!.id, parsed.data);

    await writeAudit({
      userId: req.user!.id,
      action: 'child_birth_history.upsert',
      resourceType: 'child_profile',
      resourceId: childId,
      metadata: { recordId },
    });

    return res.json({ recordId });
  },
);

router.post(
  '/profiles/:childId/guardians',
  requireAnyPermissions('user:manage', 'patient:create', 'baby_clinic:manage', 'baby_clinic:read'),
  async (req, res) => {
    const parsed = looseRecordSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.flatten() });
    }

    const childId = Number(req.params.childId);
    const guardianId = await createGuardianForChild(childId, req.user!.id, parsed.data);

    await writeAudit({
      userId: req.user!.id,
      action: 'child_guardian.create',
      resourceType: 'child_profile',
      resourceId: childId,
      metadata: { guardianId },
    });

    return res.status(201).json({ recordId: guardianId });
  },
);

router.patch(
  '/profiles/:childId/guardians/:recordId',
  requireAnyPermissions('user:manage', 'patient:create', 'baby_clinic:manage', 'baby_clinic:read'),
  async (req, res) => {
    const parsed = looseRecordSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.flatten() });
    }

    const childId = Number(req.params.childId);
    const recordId = Number(req.params.recordId);
    const ok = await updateGuardianForChild(
      childId,
      recordId,
      req.user!.id,
      parsed.data,
    );

    if (!ok) {
      return res.status(404).json({ error: 'Guardian not found' });
    }

    await writeAudit({
      userId: req.user!.id,
      action: 'child_guardian.update',
      resourceType: 'child_profile',
      resourceId: childId,
      metadata: { guardianId: recordId },
    });

    return res.json({ success: true });
  },
);

router.post(
  '/profiles/:childId/alerts/:alertType',
  requireAnyPermissions('user:manage', 'patient:create', 'baby_clinic:manage', 'baby_clinic:read'),
  async (req, res) => {
    const alertType = String(req.params.alertType);
    if (!isChildAlertType(alertType)) {
      return res.status(400).json({ error: 'Invalid alert type' });
    }

    const parsed = looseRecordSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.flatten() });
    }

    const childId = Number(req.params.childId);
    const recordId = await createChildAlertRecord(
      childId,
      alertType,
      req.user!.id,
      parsed.data,
    );

    await writeAudit({
      userId: req.user!.id,
      action: `child_${alertType}.create`,
      resourceType: 'child_profile',
      resourceId: childId,
      metadata: { recordId },
    });

    return res.status(201).json({ recordId });
  },
);

router.patch(
  '/profiles/:childId/alerts/:alertType/:recordId',
  requireAnyPermissions('user:manage', 'patient:create', 'baby_clinic:manage', 'baby_clinic:read'),
  async (req, res) => {
    const alertType = String(req.params.alertType);
    if (!isChildAlertType(alertType)) {
      return res.status(400).json({ error: 'Invalid alert type' });
    }

    const parsed = looseRecordSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.flatten() });
    }

    const childId = Number(req.params.childId);
    const recordId = Number(req.params.recordId);
    const ok = await updateChildAlertRecord(childId, alertType, recordId, parsed.data);

    if (!ok) {
      return res.status(404).json({ error: 'Alert record not found' });
    }

    await writeAudit({
      userId: req.user!.id,
      action: `child_${alertType}.update`,
      resourceType: 'child_profile',
      resourceId: childId,
      metadata: { recordId },
    });

    return res.json({ success: true });
  },
);

router.post(
  '/profiles/:childId/:section',
  requireAnyPermissions('user:manage', 'patient:create', 'baby_clinic:manage', 'baby_clinic:read'),
  async (req, res) => {
    const section = String(req.params.section);
    if (!isChildRecordSection(section)) {
      return res.status(400).json({ error: 'Invalid child record section' });
    }

    const parsed = looseRecordSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.flatten() });
    }

    const childId = Number(req.params.childId);
    const isPrivileged =
      req.user!.permissions.includes('user:manage') ||
      req.user!.permissions.includes('patient:read_facility') ||
      req.user!.permissions.includes('patient:read_all');
    if (!isPrivileged && req.user!.roles.includes('caregiver')) {
      const allowed = await caregiverOwnsChildInScope(req.user!, childId);
      if (!allowed) {
        return res.status(403).json({
          error: 'You can only update children in your assigned wards or facility',
        });
      }
    }

    const recordId = await createChildRelatedRecord(
      childId,
      section,
      req.user!.id,
      parsed.data,
    );

    await writeAudit({
      userId: req.user!.id,
      action: `child_${section}.create`,
      resourceType: 'child_profile',
      resourceId: childId,
      metadata: { recordId },
    });

    return res.status(201).json({ recordId });
  },
);

router.patch(
  '/profiles/:childId/:section/:recordId',
  requireAnyPermissions('user:manage', 'patient:create', 'baby_clinic:manage', 'baby_clinic:read'),
  async (req, res) => {
    const section = String(req.params.section);
    if (!isChildRecordSection(section)) {
      return res.status(400).json({ error: 'Invalid child record section' });
    }

    const parsed = looseRecordSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.flatten() });
    }

    const childId = Number(req.params.childId);
    const recordId = Number(req.params.recordId);
    const ok = await updateChildRelatedRecord(
      childId,
      section,
      recordId,
      parsed.data,
    );

    if (!ok) {
      return res.status(404).json({ error: 'Child record not found' });
    }

    await writeAudit({
      userId: req.user!.id,
      action: `child_${section}.update`,
      resourceType: 'child_profile',
      resourceId: childId,
      metadata: { recordId },
    });

    return res.json({ success: true });
  },
);

router.post('/:id/ensure-profile', requireAnyPermissions('user:manage', 'patient:create', 'baby_clinic:manage', 'baby_clinic:read'), async (req, res) => {
  const childRef = String(req.params.id);
  if (childRef.startsWith('profile-')) {
    return res.json({ childId: Number(childRef.replace('profile-', '')) });
  }

  if (!childRef.startsWith('encounter-')) {
    return res.status(400).json({ error: 'Invalid child record reference' });
  }

  const encounterId = Number(childRef.replace('encounter-', ''));
  const childId = await ensureChildProfileForEncounter(encounterId, req.user!.id);

  if (!childId) {
    return res.status(404).json({ error: 'Child encounter case not found' });
  }

  await writeAudit({
    userId: req.user!.id,
    action: 'child_profile.ensure_from_encounter',
    resourceType: 'encounter',
    resourceId: encounterId,
    metadata: { childId },
  });

  await createNotification({
    type: 'child_profile_incomplete',
    title: `Confirm child profile #${childId}`,
    message: 'A child encounter was converted to a profile and needs confirmation.',
    resourceType: 'child_profile',
    resourceId: childId,
    severity: 'warning',
  });

  return res.json({ childId });
});

router.get('/:id', requireAnyPermissions('user:manage', 'patient:create', 'baby_clinic:manage', 'baby_clinic:read'), async (req, res) => {
  const childRef = String(req.params.id);

  if (childRef.startsWith('profile-')) {
    const childId = Number(childRef.replace('profile-', ''));
    const child = await getChildProfileById(childId);

    if (!child) {
      return res.status(404).json({ error: 'Child not found' });
    }

    const isPrivileged =
      req.user!.permissions.includes('user:manage') ||
      req.user!.permissions.includes('patient:read_facility') ||
      req.user!.permissions.includes('patient:read_all');
    if (!isPrivileged && req.user!.roles.includes('caregiver')) {
      const allowed = await caregiverCanAccessChildWard(req.user!.id, childId);
      if (!allowed) {
        return res.status(403).json({
          error: 'You can only access children in your assigned wards',
        });
      }
    }

    const [guardians, relatedRecords] = await Promise.all([
      getGuardiansForChildProfile(child.id),
      getChildProfileRelatedRecords(child.id),
    ]);
    const motherUserName = child.patient_user_id
      ? await getUserFullName(child.patient_user_id)
      : null;
    const identity = resolveProfileChildIdentity(child, guardians, motherUserName);

    return res.json({
      child: {
        id: childRef,
        sourceType: 'profile',
        identity,
        profile: {
          ...child,
          full_name: resolveChildDisplayName(child.full_name, {
            confirmedName: identity.childName,
          }),
          mother_name: identity.motherName,
          father_name: identity.fatherName,
          patient_user_name: motherUserName,
        },
        guardians,
        ...relatedRecords,
        visits: relatedRecords.healthRecords,
      },
    });
  }

  if (childRef.startsWith('encounter-')) {
    const encounterId = Number(childRef.replace('encounter-', ''));
    const encounter = await getChildEncounterCaseById(encounterId);

    if (!encounter) {
      return res.status(404).json({ error: 'Child case not found' });
    }

    const [guardians, visits, linkedProfile] = await Promise.all([
      getGuardiansForChildEncounter(encounter.patient_user_id),
      getUserHealthRecords(encounter.patient_user_id),
      getLinkedChildProfileForEncounter(encounterId),
    ]);
    const identity = resolveEncounterChildIdentity(encounter, guardians, linkedProfile);

    return res.json({
      child: {
        id: childRef,
        sourceType: 'encounter',
        identity,
        linkedProfileId: linkedProfile?.child_id ?? null,
        profile: {
          id: encounter.patient_user_id,
          system_child_id: childRef,
          full_name: identity.childName || 'Name pending confirmation',
          mother_name: identity.motherName,
          father_name: identity.fatherName,
          mother_or_patient_name: encounter.patient_name,
          date_of_birth: null,
          sex: null,
          birth_weight_kg: null,
          birth_height_cm: null,
          place_of_birth: 'unknown',
          place_of_birth_name: null,
          multiple_birth_type: 'unknown',
          current_location: null,
          facility_name: encounter.facility_name,
          active_risk_flags:
            encounter.risk_level === 'high' ? 'Latest child encounter high risk' : null,
        },
        guardians,
        birthHistory: null,
        feeding: [],
        growth: [],
        immunizations: [],
        allergies: [],
        conditions: [],
        medications: [],
        illnesses: [],
        labResults: [],
        physicalFindings: [],
        riskFlags:
          encounter.risk_level === 'high'
            ? [
                {
                  flag_label: 'Latest child encounter high risk',
                  severity: 'high',
                  status: 'active',
                },
              ]
            : [],
        healthRecords: visits.map((visit) => ({
          id: visit.id,
          record_type: visit.encounter_type,
          record_date: visit.started_at,
          summary: summarizeSymptoms(visit.symptoms_json),
          clinical_notes: visit.notes,
          metadata_json: {
            status: visit.status,
            inputMode: visit.input_mode,
            riskLevel: visit.risk_level,
            recommendedAction: visit.recommended_action,
            score: visit.score,
            rationale: visit.rationale,
            symptoms: parseSymptoms(visit.symptoms_json),
          },
        })),
        visits,
        latestEncounter: {
          id: encounter.id,
          encounterType: encounter.encounter_type,
          status: encounter.status,
          startedAt: encounter.started_at,
          symptoms: parseSymptoms(encounter.symptoms_json),
          symptomSummary: summarizeSymptoms(encounter.symptoms_json),
          notes: encounter.notes,
          riskLevel: encounter.risk_level,
          recommendedAction: encounter.recommended_action,
          score: encounter.score,
          rationale: encounter.rationale,
        },
      },
    });
  }

  return res.status(400).json({ error: 'Invalid child record reference' });
});

export default router;
