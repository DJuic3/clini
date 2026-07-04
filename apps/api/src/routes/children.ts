import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requirePermissions } from '../middleware/auth';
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
  getGuardiansForChildProfile,
  getGuardiansForPatientUser,
  getUserHealthRecords,
  ensureChildProfileForEncounter,
  listChildEncounterCases,
  listChildProfiles,
  parseSymptoms,
  summarizeSymptoms,
  updateChildAlertRecord,
  updateChildProfile,
  updateChildRelatedRecord,
  updateGuardianForChild,
  upsertBirthHistory,
} from '../services/childRecordService';
import { writeAudit } from '../utils/audit';
import { createNotification } from '../services/notificationService';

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

router.get('/profiles', requirePermissions('user:manage'), async (_req, res) => {
  const [profiles, childEncounterCases] = await Promise.all([
    listChildProfiles(),
    listChildEncounterCases(),
  ]);

  return res.json({
    children: [
      ...profiles.map((child) => ({
        id: `profile-${child.id}`,
        numericId: child.id,
        sourceType: 'profile',
        displayName: child.full_name,
        systemChildId: child.system_child_id,
        sex: child.sex,
        dateOfBirth: child.date_of_birth,
        ageYears: null,
        facilityName: child.facility_name,
        guardianNames: child.guardian_names,
        activeRiskFlags: child.active_risk_flags,
        latestEncounterAt: null,
        riskLevel: null,
        symptomSummary: null,
      })),
      ...childEncounterCases.map((record) => ({
        id: `encounter-${record.id}`,
        numericId: record.id,
        sourceType: 'encounter',
        displayName: `${record.patient_name}'s child case`,
        systemChildId: `encounter-${record.id}`,
        sex: null,
        dateOfBirth: null,
        ageYears: parseSymptoms(record.symptoms_json).ageYears,
        facilityName: record.facility_name,
        guardianNames: record.patient_name,
        activeRiskFlags:
          record.risk_level === 'high' ? 'Latest child encounter high risk' : null,
        latestEncounterAt: record.started_at,
        riskLevel: record.risk_level,
        symptomSummary: summarizeSymptoms(record.symptoms_json),
      })),
    ],
  });
});

router.post('/profiles', requirePermissions('user:manage'), async (req, res) => {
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

router.patch('/profiles/:childId', requirePermissions('user:manage'), async (req, res) => {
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
  requirePermissions('user:manage'),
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
  requirePermissions('user:manage'),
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
  requirePermissions('user:manage'),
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
  requirePermissions('user:manage'),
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
  requirePermissions('user:manage'),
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
  requirePermissions('user:manage'),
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
  requirePermissions('user:manage'),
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
  requirePermissions('user:manage'),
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

router.post('/:id/ensure-profile', requirePermissions('user:manage'), async (req, res) => {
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

router.get('/:id', requirePermissions('user:manage'), async (req, res) => {
  const childRef = String(req.params.id);

  if (childRef.startsWith('profile-')) {
    const childId = Number(childRef.replace('profile-', ''));
    const child = await getChildProfileById(childId);

    if (!child) {
      return res.status(404).json({ error: 'Child not found' });
    }

    const [guardians, relatedRecords] = await Promise.all([
      getGuardiansForChildProfile(child.id),
      getChildProfileRelatedRecords(child.id),
    ]);

    return res.json({
      child: {
        id: childRef,
        sourceType: 'profile',
        profile: child,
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

    const [guardians, visits] = await Promise.all([
      getGuardiansForPatientUser(encounter.patient_user_id),
      getUserHealthRecords(encounter.patient_user_id),
    ]);

    return res.json({
      child: {
        id: childRef,
        sourceType: 'encounter',
        profile: {
          id: encounter.patient_user_id,
          system_child_id: childRef,
          full_name: `${encounter.patient_name}'s child case`,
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
