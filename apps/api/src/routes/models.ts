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
    modelType: z.enum(['risk', 'nlp', 'embedding', 'outbreak']).default('risk'),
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
    modelType: z.enum(['risk', 'nlp', 'embedding', 'outbreak']),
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

router.post('/fl-rounds', requirePermissions('model:manage'), async (req, res) => {
  const schema = z.object({
    modelVersionId: z.number().int().positive().nullable().optional(),
    roundNumber: z.number().int().positive(),
    participants: z.number().int().nonnegative().default(0),
    status: z
      .enum(['pending', 'aggregating', 'completed', 'failed'])
      .default('completed'),
    metrics: z.record(z.unknown()).optional(),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  const [result] = await pool.query<ResultSetHeader>(
    `INSERT INTO fl_rounds
       (model_version_id, round_number, participants, status, metrics_json, completed_at)
     VALUES (?, ?, ?, ?, ?, CASE WHEN ? = 'completed' THEN NOW() ELSE NULL END)`,
    [
      parsed.data.modelVersionId ?? null,
      parsed.data.roundNumber,
      parsed.data.participants,
      parsed.data.status,
      JSON.stringify(parsed.data.metrics || {}),
      parsed.data.status,
    ],
  );

  await writeAudit({
    userId: req.user!.id,
    action: 'fl_round.create',
    resourceType: 'fl_round',
    resourceId: result.insertId,
    metadata: {
      roundNumber: parsed.data.roundNumber,
      participants: parsed.data.participants,
      status: parsed.data.status,
    },
  });

  return res.status(201).json({ flRoundId: result.insertId });
});

router.post(
  '/fl-rounds/register-latest',
  requirePermissions('model:manage'),
  async (req, res) => {
    const fs = await import('fs');
    const path = await import('path');
    const latestPath = path.resolve(
      __dirname,
      '../../../../ml/federated/rounds/latest_round.json',
    );
    if (!fs.existsSync(latestPath)) {
      return res.status(404).json({
        error:
          'No latest FL round found. Run: python ml/federated/run_round.py',
      });
    }

    const round = JSON.parse(fs.readFileSync(latestPath, 'utf8')) as {
      round_number: number;
      participants?: number;
      facility_ids?: string[];
      algorithm?: string;
      n_samples_total?: number;
      metrics?: Record<string, unknown>;
    };

    const versionLabel = `v0.3-fedavg-r${String(round.round_number).padStart(3, '0')}`;
    const artifactPath = path.resolve(
      path.dirname(latestPath),
      `round_${String(round.round_number).padStart(3, '0')}_model.joblib`,
    );
    const notes = JSON.stringify(
      {
        algorithm: round.algorithm,
        facilities: round.facility_ids,
        n_samples_total: round.n_samples_total,
        metrics: round.metrics,
        registered_from: 'api:/models/fl-rounds/register-latest',
      },
      null,
      2,
    );

    const existingModels = await query<Array<{ id: number }>>(
      `SELECT id FROM model_versions
       WHERE name = 'maternal_child_risk' AND version_label = :versionLabel
       LIMIT 1`,
      { versionLabel },
    );

    let modelVersionId: number;
    if (existingModels[0]?.id) {
      modelVersionId = existingModels[0].id;
      await pool.query(
        `UPDATE model_versions SET artifact_path = ?, notes = ? WHERE id = ?`,
        [artifactPath, notes, modelVersionId],
      );
    } else {
      const [inserted] = await pool.query<ResultSetHeader>(
        `INSERT INTO model_versions
           (name, version_label, model_type, artifact_path, is_active, notes)
         VALUES ('maternal_child_risk', ?, 'risk', ?, 0, ?)`,
        [versionLabel, artifactPath, notes],
      );
      modelVersionId = inserted.insertId;
    }

    const existingRounds = await query<Array<{ id: number }>>(
      `SELECT id FROM fl_rounds
       WHERE model_version_id = :modelVersionId AND round_number = :roundNumber
       LIMIT 1`,
      { modelVersionId, roundNumber: round.round_number },
    );

    let flRoundId: number;
    if (existingRounds[0]?.id) {
      flRoundId = existingRounds[0].id;
      await pool.query(
        `UPDATE fl_rounds
         SET participants = ?, status = 'completed', metrics_json = ?, completed_at = NOW()
         WHERE id = ?`,
        [
          round.participants || 0,
          JSON.stringify(round.metrics || {}),
          flRoundId,
        ],
      );
    } else {
      const [inserted] = await pool.query<ResultSetHeader>(
        `INSERT INTO fl_rounds
           (model_version_id, round_number, participants, status, metrics_json, completed_at)
         VALUES (?, ?, ?, 'completed', ?, NOW())`,
        [
          modelVersionId,
          round.round_number,
          round.participants || 0,
          JSON.stringify(round.metrics || {}),
        ],
      );
      flRoundId = inserted.insertId;
    }

    await writeAudit({
      userId: req.user!.id,
      action: 'fl_round.register_latest',
      resourceType: 'fl_round',
      resourceId: flRoundId,
      metadata: {
        roundNumber: round.round_number,
        modelVersionId,
        versionLabel,
      },
    });

    return res.status(201).json({
      flRoundId,
      modelVersionId,
      versionLabel,
      roundNumber: round.round_number,
      participants: round.participants || 0,
    });
  },
);

export default router;
