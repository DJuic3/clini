import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requireAnyPermissions, requirePermissions } from '../middleware/auth';
import {
  createWard,
  getWardDetail,
  listWards,
  updateWard,
} from '../services/wardService';
import { writeAudit } from '../utils/audit';

const router = Router();

router.use(authenticate);

/** Mother / caregiver: details for their assigned ward. */
router.get('/mine', async (req, res) => {
  const wardId = req.user!.wardIds?.[0];
  if (!wardId) {
    return res.status(404).json({ error: 'No ward assigned to your account' });
  }

  const detail = await getWardDetail(wardId);
  if (!detail) return res.status(404).json({ error: 'Ward not found' });

  return res.json({
    ward: {
      id: detail.ward.id,
      name: detail.ward.name,
      code: detail.ward.code,
      description: detail.ward.description,
      facilityId: detail.ward.facility_id,
      facilityName: detail.ward.facility_name,
      isActive: Boolean(detail.ward.is_active),
      caregiverCount: Number(detail.ward.caregiver_count || detail.caregivers.length),
      patientCount: Number(detail.ward.patient_count || detail.patients.length),
    },
    caregivers: detail.caregivers.map((u) => ({
      id: u.id,
      fullName: u.full_name,
      phone: u.phone,
      email: u.email,
      roles: (u.roles || 'caregiver').split(',').filter(Boolean),
      roleLabel: 'Caregiver',
    })),
    staff: detail.staff.map((u) => ({
      id: u.id,
      fullName: u.full_name,
      phone: u.phone,
      email: u.email,
      roles: (u.roles || '').split(',').filter(Boolean),
      roleLabel: 'Clinic staff',
    })),
    mothers: detail.patients.map((u) => ({
      id: u.id,
      fullName: u.full_name,
      phone: u.phone,
      email: u.email,
      roles: ['mother'],
      roleLabel: 'Mother',
    })),
    activities: detail.activities,
  });
});

router.get(
  '/',
  requireAnyPermissions(
    'ward:read',
    'ward:manage',
    'facility:manage',
    'user:manage',
    'patient:create',
    'baby_clinic:manage',
  ),
  async (req, res) => {
    const facilityId = req.query.facilityId
      ? Number(req.query.facilityId)
      : null;
    const includeInactive =
      req.query.includeInactive === '1' || req.query.includeInactive === 'true';
    const wards = await listWards({
      facilityId: Number.isFinite(facilityId) && facilityId! > 0 ? facilityId : null,
      activeOnly: !includeInactive,
    });
    return res.json({ wards });
  },
);

router.get(
  '/:id',
  requireAnyPermissions(
    'ward:read',
    'ward:manage',
    'facility:manage',
    'user:manage',
    'patient:create',
  ),
  async (req, res) => {
    const detail = await getWardDetail(Number(req.params.id));
    if (!detail) return res.status(404).json({ error: 'Ward not found' });
    return res.json(detail);
  },
);

router.post('/', requirePermissions('ward:manage'), async (req, res) => {
  const schema = z.object({
    facilityId: z.number().int().positive(),
    name: z.string().min(2).max(120),
    code: z.string().max(50).nullable().optional(),
    description: z.string().max(255).nullable().optional(),
    isActive: z.boolean().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  try {
    const wardId = await createWard(parsed.data);
    await writeAudit({
      userId: req.user!.id,
      action: 'ward.create',
      resourceType: 'ward',
      resourceId: wardId,
    });
    return res.status(201).json({ wardId });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to create ward';
    if (message.includes('Duplicate')) {
      return res.status(409).json({ error: 'Ward name or code already exists for this facility' });
    }
    throw err;
  }
});

router.patch('/:id', requirePermissions('ward:manage'), async (req, res) => {
  const schema = z.object({
    facilityId: z.number().int().positive().optional(),
    name: z.string().min(2).max(120).optional(),
    code: z.string().max(50).nullable().optional(),
    description: z.string().max(255).nullable().optional(),
    isActive: z.boolean().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  try {
    const updated = await updateWard(Number(req.params.id), parsed.data);
    if (!updated) return res.status(404).json({ error: 'Ward not found' });
    await writeAudit({
      userId: req.user!.id,
      action: 'ward.update',
      resourceType: 'ward',
      resourceId: Number(req.params.id),
    });
    return res.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to update ward';
    if (message.includes('Duplicate')) {
      return res.status(409).json({ error: 'Ward name or code already exists for this facility' });
    }
    throw err;
  }
});

export default router;
