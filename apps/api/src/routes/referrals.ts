import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requirePermissions } from '../middleware/auth';
import {
  getEncounterById,
  listEncounterReferralOptions,
  userCanAccessEncounter,
} from '../services/encounterService';
import {
  backfillReferralWorkflowDefaults,
  createManualReferral,
  getReferralById,
  listReferrals,
  reviewReferral,
  updateReferralWorkflow,
} from '../services/referralService';
import { writeAudit } from '../utils/audit';
import { createNotification } from '../services/notificationService';

const router = Router();

router.use(authenticate);

router.get('/', requirePermissions('referral:create'), async (req, res) => {
  // Ensure list rows show assignee / follow-up / transfer when still empty.
  await backfillReferralWorkflowDefaults();
  const referrals = await listReferrals({
    id: req.user!.id,
    facilityId: req.user!.facilityId,
    permissions: req.user!.permissions,
  });
  return res.json({ referrals });
});

router.get('/encounter-options', requirePermissions('referral:create'), async (req, res) => {
  const encounters = await listEncounterReferralOptions({
    id: req.user!.id,
    facilityId: req.user!.facilityId,
    permissions: req.user!.permissions,
  });

  return res.json({
    encounters: encounters.map((encounter) => ({
      id: encounter.id,
      patientName: encounter.patient_name,
      encounterType: encounter.encounter_type,
      status: encounter.status,
      startedAt: encounter.started_at,
      riskLevel: encounter.risk_level,
      recommendedAction: encounter.recommended_action,
      facilityName: encounter.facility_name,
    })),
  });
});

router.get('/:id', requirePermissions('referral:create'), async (req, res) => {
  const referral = await getReferralById(Number(req.params.id));
  if (!referral) {
    return res.status(404).json({ error: 'Referral not found' });
  }
  return res.json({ referral });
});

router.post('/', requirePermissions('referral:create'), async (req, res) => {
  const schema = z.object({
    encounterId: z.number().int().positive(),
    priority: z.enum(['routine', 'urgent', 'emergency']).default('urgent'),
    reason: z.string().min(3),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  const encounter = await getEncounterById(parsed.data.encounterId);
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

  const id = await createManualReferral({
    encounterId: parsed.data.encounterId,
    createdBy: req.user!.id,
    facilityId: req.user!.facilityId,
    priority: parsed.data.priority,
    reason: parsed.data.reason,
  });

  await writeAudit({
    userId: req.user!.id,
    action: 'referral.create',
    resourceType: 'referral',
    resourceId: id,
  });

  return res.status(201).json({ referralId: id });
});

const clinicalOutcomeSchema = z
  .object({
    clinicianRiskLevel: z.enum(['low', 'medium', 'high']).optional().nullable(),
    finalDisposition: z
      .enum(['home_care', 'observe', 'refer', 'admit', 'discharged_home', 'other'])
      .optional()
      .nullable(),
    outcomeSource: z.enum(['clinician', 'facility', 'followup']).optional(),
    overrideReason: z.string().optional().nullable(),
    outcomeNotes: z.string().optional().nullable(),
  })
  .superRefine((value, ctx) => {
    const hasRisk = Boolean(value.clinicianRiskLevel);
    const hasDisposition = Boolean(value.finalDisposition);
    if (hasRisk !== hasDisposition) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          'clinicianRiskLevel and finalDisposition must be provided together',
      });
    }
  });

router.patch(
  '/:id/review',
  requirePermissions('referral:review'),
  async (req, res) => {
    const schema = z.object({
      status: z.enum(['accepted', 'completed', 'cancelled', 'in_transit']),
      outcomeNotes: z.string().optional(),
      clinicianRiskLevel: z.enum(['low', 'medium', 'high']).optional().nullable(),
      finalDisposition: z
        .enum(['home_care', 'observe', 'refer', 'admit', 'discharged_home', 'other'])
        .optional()
        .nullable(),
      outcomeSource: z.enum(['clinician', 'facility', 'followup']).optional(),
      overrideReason: z.string().optional().nullable(),
    });

    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.flatten() });
    }

    const clinicalOutcome = clinicalOutcomeSchema.safeParse({
      clinicianRiskLevel: parsed.data.clinicianRiskLevel,
      finalDisposition: parsed.data.finalDisposition,
      outcomeSource: parsed.data.outcomeSource,
      overrideReason: parsed.data.overrideReason,
      outcomeNotes: parsed.data.outcomeNotes,
    });
    if (!clinicalOutcome.success) {
      return res.status(400).json({ error: clinicalOutcome.error.flatten() });
    }

    const ok = await reviewReferral({
      referralId: Number(req.params.id),
      reviewerId: req.user!.id,
      status: parsed.data.status,
      outcomeNotes: parsed.data.outcomeNotes,
      clinicalOutcome: clinicalOutcome.data,
    });

    if (!ok) {
      return res.status(404).json({ error: 'Referral not found' });
    }

    await writeAudit({
      userId: req.user!.id,
      action: 'referral.review',
      resourceType: 'referral',
      resourceId: Number(req.params.id),
      metadata: {
        status: parsed.data.status,
        clinicianRiskLevel: parsed.data.clinicianRiskLevel,
        finalDisposition: parsed.data.finalDisposition,
      },
    });

    return res.json({ success: true });
  },
);

router.patch(
  '/:id/workflow',
  requirePermissions('referral:review'),
  async (req, res) => {
    const schema = z.object({
      status: z.enum(['pending', 'accepted', 'in_transit', 'completed', 'cancelled']),
      priority: z.enum(['routine', 'urgent', 'emergency']),
      assignedToUserId: z.number().int().positive().nullable().optional(),
      transferFacilityId: z.number().int().positive().nullable().optional(),
      followUpAt: z.string().nullable().optional(),
      escalationReason: z.string().nullable().optional(),
      workflowNotes: z.string().nullable().optional(),
      outcomeNotes: z.string().nullable().optional(),
      clinicianRiskLevel: z.enum(['low', 'medium', 'high']).optional().nullable(),
      finalDisposition: z
        .enum(['home_care', 'observe', 'refer', 'admit', 'discharged_home', 'other'])
        .optional()
        .nullable(),
      outcomeSource: z.enum(['clinician', 'facility', 'followup']).optional(),
      overrideReason: z.string().nullable().optional(),
    });

    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.flatten() });
    }

    const clinicalOutcome = clinicalOutcomeSchema.safeParse({
      clinicianRiskLevel: parsed.data.clinicianRiskLevel,
      finalDisposition: parsed.data.finalDisposition,
      outcomeSource: parsed.data.outcomeSource,
      overrideReason: parsed.data.overrideReason,
      outcomeNotes: parsed.data.outcomeNotes,
    });
    if (!clinicalOutcome.success) {
      return res.status(400).json({ error: clinicalOutcome.error.flatten() });
    }

    const referralId = Number(req.params.id);
    const ok = await updateReferralWorkflow({
      referralId,
      reviewerId: req.user!.id,
      status: parsed.data.status,
      priority: parsed.data.priority,
      assignedToUserId: parsed.data.assignedToUserId,
      transferFacilityId: parsed.data.transferFacilityId,
      followUpAt: parsed.data.followUpAt,
      escalationReason: parsed.data.escalationReason,
      workflowNotes: parsed.data.workflowNotes,
      outcomeNotes: parsed.data.outcomeNotes,
      clinicalOutcome: clinicalOutcome.data,
    });

    if (!ok) {
      return res.status(404).json({ error: 'Referral not found' });
    }

    await writeAudit({
      userId: req.user!.id,
      action: 'referral.workflow_update',
      resourceType: 'referral',
      resourceId: referralId,
      metadata: {
        status: parsed.data.status,
        priority: parsed.data.priority,
        assignedToUserId: parsed.data.assignedToUserId,
        transferFacilityId: parsed.data.transferFacilityId,
        escalated: Boolean(parsed.data.escalationReason),
        clinicianRiskLevel: parsed.data.clinicianRiskLevel,
        finalDisposition: parsed.data.finalDisposition,
      },
    });

    if (parsed.data.escalationReason) {
      await createNotification({
        userId: parsed.data.assignedToUserId || null,
        type: 'referral_escalated',
        title: `Referral #${referralId} escalated`,
        message: parsed.data.escalationReason,
        resourceType: 'referral',
        resourceId: referralId,
        severity: 'critical',
      });
    }

    if (parsed.data.followUpAt) {
      const followUpTime = new Date(parsed.data.followUpAt).getTime();
      if (Number.isFinite(followUpTime) && followUpTime <= Date.now()) {
        await createNotification({
          userId: parsed.data.assignedToUserId || null,
          type: 'referral_follow_up_overdue',
          title: `Referral #${referralId} follow-up due`,
          message: 'This referral has a due or overdue follow-up date.',
          resourceType: 'referral',
          resourceId: referralId,
          severity: 'warning',
        });
      }
    }

    return res.json({ success: true });
  },
);

export default router;
