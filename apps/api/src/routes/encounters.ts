import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requireAnyPermissions, requirePermissions } from '../middleware/auth';
import {
  createEncounter,
  getEncounterById,
  listEncounterPatientOptions,
  listEncountersForUser,
  userCanAccessEncounter,
} from '../services/encounterService';
import {
  extractSymptomsFromTranscript,
  mergeSymptoms,
} from '../services/nlpService';
import { writeAudit } from '../utils/audit';

const router = Router();

const symptomSchema = z.object({
  ageYears: z.number().optional(),
  isPregnant: z.boolean().optional(),
  gestationalWeeks: z.number().optional(),
  gravida: z.number().optional(),
  para: z.number().optional(),
  severeHeadache: z.boolean().optional(),
  blurredVision: z.boolean().optional(),
  convulsions: z.boolean().optional(),
  vaginalBleeding: z.boolean().optional(),
  severeAbdominalPain: z.boolean().optional(),
  fever: z.boolean().optional(),
  reducedFetalMovement: z.boolean().optional(),
  unableToFeed: z.boolean().optional(),
  vomitingEverything: z.boolean().optional(),
  lethargy: z.boolean().optional(),
  chestIndrawing: z.boolean().optional(),
  rapidBreathing: z.boolean().optional(),
  diarrhea: z.boolean().optional(),
  otherSymptoms: z.array(z.string()).optional(),
});

const createSchema = z.object({
  patientUserId: z.number().int().positive().optional(),
  encounterType: z.enum(['maternal', 'child', 'general']).default('maternal'),
  inputMode: z.enum(['voice', 'form', 'mixed']).default('form'),
  symptoms: symptomSchema.default({}),
  notes: z.string().optional(),
  transcriptText: z.string().max(4000).optional().nullable(),
  applyNlpFromTranscript: z.boolean().optional(),
}).superRefine((data, ctx) => {
  if (data.encounterType !== 'child') return;

  if (typeof data.symptoms.ageYears !== 'number') {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['symptoms', 'ageYears'],
      message: 'Child encounters require age in years',
    });
    return;
  }

  if (data.symptoms.ageYears < 0 || data.symptoms.ageYears > 5) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['symptoms', 'ageYears'],
      message: 'Child encounters are limited to children up to 5 years old',
    });
  }
});

router.use(authenticate);

router.get(
  '/patient-options',
  requirePermissions('encounter:create'),
  async (req, res) => {
    const patients = await listEncounterPatientOptions({
      id: req.user!.id,
      fullName: req.user!.fullName,
      facilityId: req.user!.facilityId,
      permissions: req.user!.permissions,
    });
    return res.json({
      patients: patients.map((patient) => ({
        id: patient.id,
        fullName: patient.full_name,
      })),
    });
  },
);

router.get(
  '/',
  requireAnyPermissions(
    'encounter:read_own',
    'encounter:read_linked',
    'encounter:read_facility',
  ),
  async (req, res) => {
    const encounters = await listEncountersForUser({
      id: req.user!.id,
      facilityId: req.user!.facilityId,
      permissions: req.user!.permissions,
    });
    return res.json({ encounters });
  },
);

router.get(
  '/:id',
  requireAnyPermissions(
    'encounter:read_own',
    'encounter:read_linked',
    'encounter:read_facility',
  ),
  async (req, res) => {
    const encounter = await getEncounterById(Number(req.params.id));
    if (!encounter) {
      return res.status(404).json({ error: 'Encounter not found' });
    }

    const allowed = await userCanAccessEncounter(
      {
        id: req.user!.id,
        facilityId: req.user!.facilityId,
        permissions: req.user!.permissions,
      },
      encounter,
    );
    if (!allowed) {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }

    return res.json({ encounter });
  },
);

router.post(
  '/',
  requirePermissions('encounter:create', 'risk:run'),
  async (req, res) => {
    const parsed = createSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.flatten() });
    }

    const data = parsed.data;
    const patientUserId = data.patientUserId || req.user!.id;
    const transcript = data.transcriptText?.trim() || null;
    const nlpPredicted = transcript
      ? extractSymptomsFromTranscript(transcript)
      : null;
    const symptoms =
      nlpPredicted && data.applyNlpFromTranscript
        ? mergeSymptoms(data.symptoms, nlpPredicted)
        : data.symptoms;

    const result = await createEncounter({
      patientUserId,
      createdBy: req.user!.id,
      facilityId: req.user!.facilityId,
      encounterType: data.encounterType,
      inputMode: data.inputMode,
      symptoms,
      notes: data.notes,
      transcriptText: transcript,
      nlpPredictedSymptoms: nlpPredicted,
    });

    await writeAudit({
      userId: req.user!.id,
      action: 'encounter.create',
      resourceType: 'encounter',
      resourceId: result.encounterId,
      metadata: {
        riskLevel: result.risk.riskLevel,
        recommendedAction: result.risk.recommendedAction,
        hasTranscript: Boolean(transcript),
        nlpPredictedCount: nlpPredicted
          ? Object.values(nlpPredicted).filter((v) => v === true).length
          : 0,
      },
    });

    return res.status(201).json({
      ...result,
      nlpPredictedSymptoms: nlpPredicted,
      symptoms,
    });
  },
);

export default router;
