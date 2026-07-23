import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requirePermissions } from '../middleware/auth';
import {
  createCampaign,
  deleteCampaign,
  getCampaign,
  listActiveCampaignsForUser,
  listCampaigns,
  serializeCampaign,
  updateCampaign,
  type CampaignAudience,
  type CampaignCategory,
} from '../services/campaignService';
import { writeAudit } from '../utils/audit';

const router = Router();

router.use(authenticate);

const categorySchema = z.enum([
  'cleanup',
  'conference',
  'health_outreach',
  'community',
  'other',
]);
const audienceSchema = z.enum(['all', 'mother', 'caregiver', 'staff']);

const httpUrl = z
  .string()
  .trim()
  .max(500)
  .nullable()
  .optional()
  .refine((v) => v == null || v === '' || /^https?:\/\//i.test(v), {
    message: 'Must be an http(s) URL',
  });

const campaignBodySchema = z.object({
  title: z.string().trim().min(2).max(150),
  summary: z.string().trim().max(2000).nullable().optional(),
  category: categorySchema.optional(),
  imageUrl: httpUrl,
  location: z.string().trim().max(200).nullable().optional(),
  linkUrl: httpUrl,
  ctaLabel: z.string().trim().max(80).nullable().optional(),
  audience: audienceSchema.optional(),
  sortOrder: z.number().int().min(0).max(9999).optional(),
  isActive: z.boolean().optional(),
  startsAt: z.string().trim().max(40).nullable().optional(),
  endsAt: z.string().trim().max(40).nullable().optional(),
});

router.get('/active', async (req, res) => {
  const campaigns = await listActiveCampaignsForUser(req.user!.roles);
  return res.json({ campaigns: campaigns.map(serializeCampaign) });
});

router.get('/', requirePermissions('campaign:manage'), async (req, res) => {
  const includeInactive =
    req.query.includeInactive === '1' || req.query.includeInactive === 'true';
  const campaigns = await listCampaigns({ includeInactive });
  return res.json({ campaigns: campaigns.map(serializeCampaign) });
});

router.get('/:id', requirePermissions('campaign:manage'), async (req, res) => {
  const campaign = await getCampaign(Number(req.params.id));
  if (!campaign) return res.status(404).json({ error: 'Campaign not found' });
  return res.json({ campaign: serializeCampaign(campaign) });
});

router.post('/', requirePermissions('campaign:manage'), async (req, res) => {
  const parsed = campaignBodySchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  const campaignId = await createCampaign(req.user!.id, {
    ...parsed.data,
    category: parsed.data.category as CampaignCategory | undefined,
    audience: parsed.data.audience as CampaignAudience | undefined,
  });
  await writeAudit({
    userId: req.user!.id,
    action: 'campaign.create',
    resourceType: 'campaign',
    resourceId: campaignId,
  });
  return res.status(201).json({ campaignId });
});

router.patch('/:id', requirePermissions('campaign:manage'), async (req, res) => {
  const parsed = campaignBodySchema.partial().safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  const updated = await updateCampaign(Number(req.params.id), req.user!.id, {
    ...parsed.data,
    category: parsed.data.category as CampaignCategory | undefined,
    audience: parsed.data.audience as CampaignAudience | undefined,
  });
  if (!updated) return res.status(404).json({ error: 'Campaign not found' });

  await writeAudit({
    userId: req.user!.id,
    action: 'campaign.update',
    resourceType: 'campaign',
    resourceId: Number(req.params.id),
  });
  return res.json({ ok: true });
});

router.delete('/:id', requirePermissions('campaign:manage'), async (req, res) => {
  const deleted = await deleteCampaign(Number(req.params.id));
  if (!deleted) return res.status(404).json({ error: 'Campaign not found' });

  await writeAudit({
    userId: req.user!.id,
    action: 'campaign.delete',
    resourceType: 'campaign',
    resourceId: Number(req.params.id),
  });
  return res.json({ ok: true });
});

export default router;
