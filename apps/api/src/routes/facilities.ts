import { Router } from 'express';
import { z } from 'zod';
import type { ResultSetHeader } from 'mysql2';
import { pool, query } from '../config/db';
import { authenticate, requireAnyPermissions, requirePermissions } from '../middleware/auth';
import { writeAudit } from '../utils/audit';

const router = Router();

router.use(authenticate);

router.get('/', requireAnyPermissions('facility:manage', 'patient:create'), async (_req, res) => {
  const facilities = await query(
    `SELECT id, name, code, district, ward, address, created_at
     FROM facilities
     ORDER BY name`,
  );
  return res.json({ facilities });
});

router.get('/:id', requirePermissions('facility:manage'), async (req, res) => {
  const rows = await query(
    `SELECT id, name, code, district, ward, address, created_at
     FROM facilities
     WHERE id = :id
     LIMIT 1`,
    { id: Number(req.params.id) },
  );
  const facility = (rows as Array<Record<string, unknown>>)[0];
  if (!facility) return res.status(404).json({ error: 'Facility not found' });
  return res.json({ facility });
});

router.post('/', requirePermissions('facility:manage'), async (req, res) => {
  const schema = z.object({
    name: z.string().min(2),
    code: z.string().min(2),
    district: z.string().min(2).default('Gweru'),
    ward: z.string().optional(),
    address: z.string().optional(),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  const [result] = await pool.query<ResultSetHeader>(
    `INSERT INTO facilities (name, code, district, ward, address)
     VALUES (?, ?, ?, ?, ?)`,
    [
      parsed.data.name,
      parsed.data.code,
      parsed.data.district,
      parsed.data.ward || null,
      parsed.data.address || null,
    ],
  );

  await writeAudit({
    userId: req.user!.id,
    action: 'facility.create',
    resourceType: 'facility',
    resourceId: result.insertId,
  });

  return res.status(201).json({ facilityId: result.insertId });
});

router.patch('/:id', requirePermissions('facility:manage'), async (req, res) => {
  const schema = z.object({
    name: z.string().min(2),
    code: z.string().min(2),
    district: z.string().min(2),
    ward: z.string().nullable().optional(),
    address: z.string().nullable().optional(),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  const [result] = await pool.query<ResultSetHeader>(
    `UPDATE facilities
     SET name = ?, code = ?, district = ?, ward = ?, address = ?
     WHERE id = ?`,
    [
      parsed.data.name,
      parsed.data.code,
      parsed.data.district,
      parsed.data.ward || null,
      parsed.data.address || null,
      Number(req.params.id),
    ],
  );

  if (result.affectedRows === 0) {
    return res.status(404).json({ error: 'Facility not found' });
  }

  await writeAudit({
    userId: req.user!.id,
    action: 'facility.update',
    resourceType: 'facility',
    resourceId: Number(req.params.id),
    metadata: {
      name: parsed.data.name,
      code: parsed.data.code,
      district: parsed.data.district,
    },
  });

  return res.json({ success: true });
});

export default router;
