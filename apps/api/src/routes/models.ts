import { Router } from 'express';
import { z } from 'zod';
import type { ResultSetHeader } from 'mysql2';
import { pool, query } from '../config/db';
import { authenticate, requirePermissions } from '../middleware/auth';
import { writeAudit } from '../utils/audit';

const router = Router();

router.use(authenticate);

router.get('/', requirePermissions('model:read'), async (_req, res) => {
  const models = await query(
    `SELECT id, name, version_label, model_type, artifact_path, is_active, notes, created_at
     FROM model_versions
     ORDER BY created_at DESC, id DESC`,
  );

  const flRounds = await query(
    `SELECT fr.id, fr.model_version_id, fr.round_number, fr.participants,
            fr.status, fr.metrics_json, fr.created_at, fr.completed_at,
            mv.name AS model_name, mv.version_label
     FROM fl_rounds fr
     LEFT JOIN model_versions mv ON mv.id = fr.model_version_id
     ORDER BY fr.created_at DESC, fr.id DESC
     LIMIT 50`,
  );

  return res.json({ models, flRounds });
});

router.get('/:id', requirePermissions('model:read'), async (req, res) => {
  const rows = await query(
    `SELECT id, name, version_label, model_type, artifact_path, is_active, notes, created_at
     FROM model_versions
     WHERE id = :id
     LIMIT 1`,
    { id: Number(req.params.id) },
  );
  const model = (rows as Array<Record<string, unknown>>)[0];
  if (!model) return res.status(404).json({ error: 'Model version not found' });
  return res.json({ model });
});

router.post('/', requirePermissions('model:manage'), async (req, res) => {
  const schema = z.object({
    name: z.string().min(2),
    versionLabel: z.string().min(1),
    modelType: z.enum(['risk', 'nlp', 'embedding']).default('risk'),
    artifactPath: z.string().optional(),
    isActive: z.boolean().default(false),
    notes: z.string().optional(),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  const [result] = await pool.query<ResultSetHeader>(
    `INSERT INTO model_versions
       (name, version_label, model_type, artifact_path, is_active, notes)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      parsed.data.name,
      parsed.data.versionLabel,
      parsed.data.modelType,
      parsed.data.artifactPath || null,
      parsed.data.isActive ? 1 : 0,
      parsed.data.notes || null,
    ],
  );

  await writeAudit({
    userId: req.user!.id,
    action: 'model.create',
    resourceType: 'model_version',
    resourceId: result.insertId,
    metadata: {
      name: parsed.data.name,
      versionLabel: parsed.data.versionLabel,
    },
  });

  return res.status(201).json({ modelVersionId: result.insertId });
});

router.patch('/:id', requirePermissions('model:manage'), async (req, res) => {
  const schema = z.object({
    name: z.string().min(2),
    versionLabel: z.string().min(1),
    modelType: z.enum(['risk', 'nlp', 'embedding']),
    artifactPath: z.string().nullable().optional(),
    isActive: z.boolean(),
    notes: z.string().nullable().optional(),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  const [result] = await pool.query<ResultSetHeader>(
    `UPDATE model_versions
     SET name = ?, version_label = ?, model_type = ?, artifact_path = ?,
         is_active = ?, notes = ?
     WHERE id = ?`,
    [
      parsed.data.name,
      parsed.data.versionLabel,
      parsed.data.modelType,
      parsed.data.artifactPath || null,
      parsed.data.isActive ? 1 : 0,
      parsed.data.notes || null,
      Number(req.params.id),
    ],
  );

  if (result.affectedRows === 0) {
    return res.status(404).json({ error: 'Model version not found' });
  }

  await writeAudit({
    userId: req.user!.id,
    action: 'model.update',
    resourceType: 'model_version',
    resourceId: Number(req.params.id),
    metadata: {
      name: parsed.data.name,
      versionLabel: parsed.data.versionLabel,
      modelType: parsed.data.modelType,
    },
  });

  return res.json({ success: true });
});

export default router;
