import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requirePermissions } from '../middleware/auth';
import {
  createAdBanner,
  deleteAdBanner,
  getAdBanner,
  listActiveAdBannersForUser,
  listAdBanners,
  serializeAdBanner,
  updateAdBanner,
  type BannerAudience,
  type BannerPlacement,
} from '../services/bannerService';
import { writeAudit } from '../utils/audit';

const router = Router();

router.use(authenticate);

const placementSchema = z.enum(['home', 'care', 'all']);
const audienceSchema = z.enum(['all', 'mother', 'caregiver', 'staff']);

const bannerBodySchema = z.object({
  title: z.string().trim().min(2).max(150),
  body: z.string().trim().max(2000).nullable().optional(),
  imageUrl: z
    .string()
    .trim()
    .max(500)
    .nullable()
    .optional()
    .refine((v) => v == null || v === '' || /^https?:\/\//i.test(v), {
      message: 'imageUrl must be an http(s) URL',
    }),
  linkUrl: z
    .string()
    .trim()
    .max(500)
    .nullable()
    .optional()
    .refine((v) => v == null || v === '' || /^https?:\/\//i.test(v), {
      message: 'linkUrl must be an http(s) URL',
    }),
  ctaLabel: z.string().trim().max(80).nullable().optional(),
  placement: placementSchema.optional(),
  audience: audienceSchema.optional(),
  sortOrder: z.number().int().min(0).max(9999).optional(),
  isActive: z.boolean().optional(),
  startsAt: z.string().trim().max(40).nullable().optional(),
  endsAt: z.string().trim().max(40).nullable().optional(),
});

/** Active banners for the signed-in mobile/web user. */
router.get('/active', async (req, res) => {
  const placementRaw = String(req.query.placement || 'home');
  const placement = placementSchema.safeParse(placementRaw);
  const banners = await listActiveAdBannersForUser({
    roles: req.user!.roles,
    placement: (placement.success ? placement.data : 'home') as BannerPlacement,
  });
  return res.json({ banners: banners.map(serializeAdBanner) });
});

/** Admin list (includes inactive). */
router.get('/', requirePermissions('banner:manage'), async (req, res) => {
  const includeInactive =
    req.query.includeInactive === '1' || req.query.includeInactive === 'true';
  const banners = await listAdBanners({ includeInactive });
  return res.json({ banners: banners.map(serializeAdBanner) });
});

router.get('/:id', requirePermissions('banner:manage'), async (req, res) => {
  const banner = await getAdBanner(Number(req.params.id));
  if (!banner) return res.status(404).json({ error: 'Banner not found' });
  return res.json({ banner: serializeAdBanner(banner) });
});

router.post('/', requirePermissions('banner:manage'), async (req, res) => {
  const parsed = bannerBodySchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  const bannerId = await createAdBanner(req.user!.id, {
    ...parsed.data,
    placement: parsed.data.placement as BannerPlacement | undefined,
    audience: parsed.data.audience as BannerAudience | undefined,
  });
  await writeAudit({
    userId: req.user!.id,
    action: 'banner.create',
    resourceType: 'ad_banner',
    resourceId: bannerId,
  });
  return res.status(201).json({ bannerId });
});

router.patch('/:id', requirePermissions('banner:manage'), async (req, res) => {
  const schema = bannerBodySchema.partial();
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  const updated = await updateAdBanner(Number(req.params.id), req.user!.id, {
    ...parsed.data,
    placement: parsed.data.placement as BannerPlacement | undefined,
    audience: parsed.data.audience as BannerAudience | undefined,
  });
  if (!updated) return res.status(404).json({ error: 'Banner not found' });

  await writeAudit({
    userId: req.user!.id,
    action: 'banner.update',
    resourceType: 'ad_banner',
    resourceId: Number(req.params.id),
  });
  return res.json({ ok: true });
});

router.delete('/:id', requirePermissions('banner:manage'), async (req, res) => {
  const deleted = await deleteAdBanner(Number(req.params.id));
  if (!deleted) return res.status(404).json({ error: 'Banner not found' });

  await writeAudit({
    userId: req.user!.id,
    action: 'banner.delete',
    resourceType: 'ad_banner',
    resourceId: Number(req.params.id),
  });
  return res.json({ ok: true });
});

export default router;
