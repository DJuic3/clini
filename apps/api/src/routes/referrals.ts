import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requirePermissions } from '../middleware/auth';
import {
  createManualReferral,
  getReferralById,
  listReferrals,
  reviewReferral,
} from '../services/referralService';
import { writeAudit } from '../utils/audit';

const router = Router();

router.use(authenticate);

router.get('/', requirePermissions('referral:create'), async (req, res) => {
  const referrals = await listReferrals({
    id: req.user!.id,
    facilityId: req.user!.facilityId,
    permissions: req.user!.permissions,
  });
  return res.json({ referrals });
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

router.patch(
  '/:id/review',
  requirePermissions('referral:review'),
  async (req, res) => {
    const schema = z.object({
      status: z.enum(['accepted', 'completed', 'cancelled']),
      outcomeNotes: z.string().optional(),
    });

    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.flatten() });
    }

    const ok = await reviewReferral({
      referralId: Number(req.params.id),
      reviewerId: req.user!.id,
      status: parsed.data.status,
      outcomeNotes: parsed.data.outcomeNotes,
    });

    if (!ok) {
      return res.status(404).json({ error: 'Referral not found' });
    }

    await writeAudit({
      userId: req.user!.id,
      action: 'referral.review',
      resourceType: 'referral',
      resourceId: Number(req.params.id),
      metadata: { status: parsed.data.status },
    });

    return res.json({ success: true });
  },
);

export default router;
