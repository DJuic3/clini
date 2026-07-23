import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requireAnyPermissions, requirePermissions } from '../middleware/auth';
import {
  createChildhoodDisease,
  getChildhoodDisease,
  listChildhoodDiseases,
  updateChildhoodDisease,
} from '../services/diseaseService';
import { writeAudit } from '../utils/audit';

const router = Router();

router.use(authenticate);

const categorySchema = z.enum([
  'respiratory',
  'gastrointestinal',
  'infectious',
  'nutritional',
  'neurological',
  'skin',
  'other',
]);

router.get(
  '/',
  requireAnyPermissions('disease:read', 'disease:manage', 'baby_clinic:read', 'baby_clinic:manage'),
  async (req, res) => {
    const activeOnly = req.query.activeOnly !== '0' && req.query.activeOnly !== 'false';
    const includeInactive =
      req.query.includeInactive === '1' || req.query.includeInactive === 'true';
    const diseases = await listChildhoodDiseases({
      activeOnly: includeInactive ? false : activeOnly,
    });
    return res.json({ diseases });
  },
);

router.get(
  '/:id',
  requireAnyPermissions('disease:read', 'disease:manage'),
  async (req, res) => {
    const disease = await getChildhoodDisease(Number(req.params.id));
    if (!disease) return res.status(404).json({ error: 'Disease not found' });
    return res.json({ disease });
  },
);

router.post('/', requirePermissions('disease:manage'), async (req, res) => {
  const schema = z.object({
    code: z.string().min(2).max(40),
    name: z.string().min(2).max(150),
    category: categorySchema.default('other'),
    description: z.string().max(2000).nullable().optional(),
    commonSymptoms: z.string().max(2000).nullable().optional(),
    isActive: z.boolean().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  try {
    const diseaseId = await createChildhoodDisease(req.user!.id, parsed.data);
    await writeAudit({
      userId: req.user!.id,
      action: 'disease.create',
      resourceType: 'childhood_disease',
      resourceId: diseaseId,
    });
    return res.status(201).json({ diseaseId });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to create disease';
    if (message.includes('Duplicate')) {
      return res.status(409).json({ error: 'Disease code or name already exists' });
    }
    throw err;
  }
});

router.patch('/:id', requirePermissions('disease:manage'), async (req, res) => {
  const schema = z.object({
    code: z.string().min(2).max(40).optional(),
    name: z.string().min(2).max(150).optional(),
    category: categorySchema.optional(),
    description: z.string().max(2000).nullable().optional(),
    commonSymptoms: z.string().max(2000).nullable().optional(),
    isActive: z.boolean().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  try {
    const updated = await updateChildhoodDisease(
      Number(req.params.id),
      req.user!.id,
      parsed.data,
    );
    if (!updated) return res.status(404).json({ error: 'Disease not found' });
    await writeAudit({
      userId: req.user!.id,
      action: 'disease.update',
      resourceType: 'childhood_disease',
      resourceId: Number(req.params.id),
    });
    return res.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to update disease';
    if (message.includes('Duplicate')) {
      return res.status(409).json({ error: 'Disease code or name already exists' });
    }
    throw err;
  }
});

export default router;
