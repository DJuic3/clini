import fs from 'fs';
import path from 'path';
import { randomUUID } from 'crypto';
import multer, { type FileFilterCallback } from 'multer';
import { Router, type Request } from 'express';
import { z } from 'zod';
import { authenticate, requirePermissions } from '../middleware/auth';
import {
  clearCareTipImage,
  createCareTip,
  deleteCareTip,
  getCareTip,
  listActiveCareTipsForUser,
  listCareTips,
  notifyCareTipAudience,
  serializeCareTip,
  setCareTipImage,
  updateCareTip,
  type CareTipAudience,
  type CareTipCategory,
} from '../services/careTipService';
import { writeAudit } from '../utils/audit';

const router = Router();

router.use(authenticate);

const imagesRoot = path.resolve(__dirname, '../../uploads/care-tips');
fs.mkdirSync(imagesRoot, { recursive: true });

const imageUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, imagesRoot),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase();
      const safeExt = ['.jpg', '.jpeg', '.png', '.webp', '.gif'].includes(ext)
        ? ext
        : '.jpg';
      cb(null, `${randomUUID()}${safeExt}`);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb: FileFilterCallback) => {
    const mime = (file.mimetype || '').toLowerCase();
    const ext = path.extname(file.originalname || '').toLowerCase();
    const imageExts = new Set([
      '.jpg',
      '.jpeg',
      '.png',
      '.webp',
      '.gif',
      '.heic',
      '.heif',
    ]);
    if (
      mime.startsWith('image/') ||
      imageExts.has(ext) ||
      mime === 'application/octet-stream' ||
      mime === 'binary/octet-stream' ||
      mime === ''
    ) {
      cb(null, true);
      return;
    }
    cb(new Error('Only image uploads are allowed'));
  },
});

function unlinkQuiet(filename: string | null | undefined) {
  if (!filename || /^https?:\/\//i.test(filename)) return;
  const absolute = path.resolve(imagesRoot, path.basename(filename));
  if (!absolute.startsWith(imagesRoot)) return;
  try {
    if (fs.existsSync(absolute)) fs.unlinkSync(absolute);
  } catch {
    // ignore cleanup errors
  }
}

function canViewTipImage(
  tip: NonNullable<Awaited<ReturnType<typeof getCareTip>>>,
  roles: string[],
  permissions: string[],
) {
  if (permissions.includes('care_tip:manage') || permissions.includes('care_tip:create')) {
    return true;
  }
  if (!tip.is_active) return false;
  return (
    tip.audience === 'all' ||
    (tip.audience === 'mother' &&
      (roles.includes('mother') || roles.includes('caregiver'))) ||
    (tip.audience === 'caregiver' && roles.includes('caregiver'))
  );
}

function canCreateCareTips(user: {
  roles: string[];
  permissions: string[];
}) {
  return (
    user.permissions.includes('care_tip:manage') ||
    user.permissions.includes('care_tip:create') ||
    user.roles.includes('caregiver')
  );
}

function canUploadCareTipImage(
  tip: NonNullable<Awaited<ReturnType<typeof getCareTip>>>,
  user: { id: number; roles: string[]; permissions: string[] },
) {
  if (user.permissions.includes('care_tip:manage')) return true;
  if (
    (user.permissions.includes('care_tip:create') ||
      user.roles.includes('caregiver')) &&
    Number(tip.created_by_user_id) === Number(user.id)
  ) {
    return true;
  }
  return false;
}

const categorySchema = z.enum([
  'nutrition',
  'hygiene',
  'growth',
  'immunization',
  'breastfeeding',
  'safety',
  'fitness',
  'other',
]);
const audienceSchema = z.enum(['mother', 'caregiver', 'all']);

const tipBodySchema = z.object({
  title: z.string().trim().min(2).max(160),
  summary: z.string().trim().max(2000).nullable().optional(),
  body: z.string().trim().min(10).max(20000),
  category: categorySchema.optional(),
  audience: audienceSchema.optional(),
  sortOrder: z.number().int().min(0).max(9999).optional(),
  isActive: z.boolean().optional(),
  publishedAt: z.string().trim().max(40).nullable().optional(),
  notifyAudience: z.boolean().optional(),
});

router.get('/active', async (req, res) => {
  const tips = await listActiveCareTipsForUser(req.user!.roles);
  return res.json({ tips: tips.map(serializeCareTip) });
});

router.get('/active/:id', async (req, res) => {
  const tip = await getCareTip(Number(req.params.id));
  if (!tip || !tip.is_active) {
    return res.status(404).json({ error: 'Care tip not found' });
  }
  const roles = req.user!.roles;
  const allowed =
    tip.audience === 'all' ||
    (tip.audience === 'mother' &&
      (roles.includes('mother') || roles.includes('caregiver'))) ||
    (tip.audience === 'caregiver' && roles.includes('caregiver')) ||
    req.user!.permissions.includes('care_tip:manage') ||
    req.user!.permissions.includes('care_tip:create');
  if (!allowed) {
    return res.status(404).json({ error: 'Care tip not found' });
  }
  return res.json({ tip: serializeCareTip(tip) });
});

router.get('/', requirePermissions('care_tip:manage'), async (req, res) => {
  const includeInactive =
    req.query.includeInactive === '1' || req.query.includeInactive === 'true';
  const tips = await listCareTips({ includeInactive });
  return res.json({ tips: tips.map(serializeCareTip) });
});

router.get('/:id/image', async (req, res) => {
  const tipId = Number(req.params.id);
  const tip = await getCareTip(tipId);
  if (!tip?.image_url) {
    return res.status(404).json({ error: 'Image not found' });
  }
  if (
    !canViewTipImage(tip, req.user!.roles, req.user!.permissions)
  ) {
    return res.status(404).json({ error: 'Image not found' });
  }

  if (/^https?:\/\//i.test(tip.image_url)) {
    return res.redirect(tip.image_url);
  }

  const absolute = path.resolve(imagesRoot, path.basename(tip.image_url));
  if (!absolute.startsWith(imagesRoot) || !fs.existsSync(absolute)) {
    return res.status(404).json({ error: 'Image not found' });
  }

  const ext = path.extname(absolute).toLowerCase();
  const type =
    ext === '.png'
      ? 'image/png'
      : ext === '.webp'
        ? 'image/webp'
        : ext === '.gif'
          ? 'image/gif'
          : 'image/jpeg';
  res.setHeader('Cache-Control', 'private, max-age=3600');
  return res.sendFile(absolute, { headers: { 'Content-Type': type } });
});

router.get('/:id', requirePermissions('care_tip:manage'), async (req, res) => {
  const tip = await getCareTip(Number(req.params.id));
  if (!tip) return res.status(404).json({ error: 'Care tip not found' });
  return res.json({ tip: serializeCareTip(tip) });
});

router.post('/', async (req, res) => {
  if (!canCreateCareTips(req.user!)) {
    return res.status(403).json({
      error: 'Insufficient permissions',
      missing: ['care_tip:create'],
    });
  }

  const parsed = tipBodySchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  const isManager = req.user!.permissions.includes('care_tip:manage');
  const { notifyAudience, ...data } = parsed.data;

  // Caregivers publish tips for mothers only.
  const audience = isManager
    ? ((data.audience as CareTipAudience | undefined) ?? 'mother')
    : 'mother';

  const tipId = await createCareTip(req.user!.id, {
    ...data,
    category: data.category as CareTipCategory | undefined,
    audience,
    isActive: data.isActive !== false,
  });

  await writeAudit({
    userId: req.user!.id,
    action: 'care_tip.create',
    resourceType: 'care_tip',
    resourceId: tipId,
  });

  let notified = 0;
  if (notifyAudience && data.isActive !== false) {
    const result = await notifyCareTipAudience({
      tipId,
      createdByUserId: req.user!.id,
      facilityId: req.user!.facilityId ?? null,
    });
    notified = result.sent;
  }

  return res.status(201).json({ tipId, notified });
});

router.post(
  '/:id/image',
  (req, res, next) => {
    imageUpload.single('image')(req, res, (err: unknown) => {
      if (err) {
        return res.status(400).json({
          error: err instanceof Error ? err.message : 'Image upload failed',
        });
      }
      return next();
    });
  },
  async (req, res) => {
    const tipId = Number(req.params.id);
    const tip = await getCareTip(tipId);
    if (!tip) {
      return res.status(404).json({ error: 'Care tip not found' });
    }
    if (!canUploadCareTipImage(tip, req.user!)) {
      return res.status(403).json({
        error: 'Insufficient permissions',
        missing: ['care_tip:create'],
      });
    }

    const file = (req as Request & { file?: Express.Multer.File }).file;
    if (!file) {
      return res.status(400).json({ error: 'Image file is required' });
    }

    const previous = await setCareTipImage(tipId, req.user!.id, file.filename);
    if (previous === null) {
      unlinkQuiet(file.filename);
      return res.status(404).json({ error: 'Care tip not found' });
    }

    unlinkQuiet(previous);

    await writeAudit({
      userId: req.user!.id,
      action: 'care_tip.image_upload',
      resourceType: 'care_tip',
      resourceId: tipId,
    });

    const updated = await getCareTip(tipId);
    return res.json({
      ok: true,
      tip: updated ? serializeCareTip(updated) : null,
    });
  },
);

router.delete(
  '/:id/image',
  requirePermissions('care_tip:manage'),
  async (req, res) => {
    const tipId = Number(req.params.id);
    const previous = await clearCareTipImage(tipId, req.user!.id);
    if (previous === null) {
      return res.status(404).json({ error: 'Care tip not found' });
    }
    unlinkQuiet(previous);

    await writeAudit({
      userId: req.user!.id,
      action: 'care_tip.image_delete',
      resourceType: 'care_tip',
      resourceId: tipId,
    });

    const tip = await getCareTip(tipId);
    return res.json({
      ok: true,
      tip: tip ? serializeCareTip(tip) : null,
    });
  },
);

router.patch('/:id', requirePermissions('care_tip:manage'), async (req, res) => {
  const parsed = tipBodySchema.partial().safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  const { notifyAudience, ...data } = parsed.data;
  const tipId = Number(req.params.id);
  const updated = await updateCareTip(tipId, req.user!.id, {
    ...data,
    category: data.category as CareTipCategory | undefined,
    audience: data.audience as CareTipAudience | undefined,
  });
  if (!updated) return res.status(404).json({ error: 'Care tip not found' });

  await writeAudit({
    userId: req.user!.id,
    action: 'care_tip.update',
    resourceType: 'care_tip',
    resourceId: tipId,
  });

  let notified = 0;
  if (notifyAudience) {
    const result = await notifyCareTipAudience({
      tipId,
      createdByUserId: req.user!.id,
      facilityId: req.user!.facilityId ?? null,
    });
    notified = result.sent;
  }

  return res.json({ ok: true, notified });
});

router.post(
  '/:id/notify',
  requirePermissions('care_tip:manage'),
  async (req, res) => {
    const tipId = Number(req.params.id);
    const tip = await getCareTip(tipId);
    if (!tip) return res.status(404).json({ error: 'Care tip not found' });
    if (!tip.is_active) {
      return res.status(400).json({ error: 'Activate the tip before notifying' });
    }

    const result = await notifyCareTipAudience({
      tipId,
      createdByUserId: req.user!.id,
      facilityId: req.user!.facilityId ?? null,
    });

    await writeAudit({
      userId: req.user!.id,
      action: 'care_tip.notify',
      resourceType: 'care_tip',
      resourceId: tipId,
      metadata: { sent: result.sent },
    });

    return res.json({ ok: true, sent: result.sent });
  },
);

router.delete('/:id', requirePermissions('care_tip:manage'), async (req, res) => {
  const tipId = Number(req.params.id);
  const existing = await getCareTip(tipId);
  const deleted = await deleteCareTip(tipId);
  if (!deleted) return res.status(404).json({ error: 'Care tip not found' });

  unlinkQuiet(existing?.image_url);

  await writeAudit({
    userId: req.user!.id,
    action: 'care_tip.delete',
    resourceType: 'care_tip',
    resourceId: tipId,
  });
  return res.json({ ok: true });
});

export default router;
