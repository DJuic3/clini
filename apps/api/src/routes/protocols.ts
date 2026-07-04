import { Router } from 'express';
import { z } from 'zod';
import type { ResultSetHeader } from 'mysql2';
import { pool, query } from '../config/db';
import { authenticate, requirePermissions } from '../middleware/auth';
import { writeAudit } from '../utils/audit';

const router = Router();

router.use(authenticate);

router.get('/', requirePermissions('protocol:read'), async (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';

  if (q) {
    const protocols = await query(
      `SELECT id, title, source, version_label, category, content_text, is_active
       FROM protocol_documents
       WHERE is_active = 1
         AND (title LIKE :like OR content_text LIKE :like OR category LIKE :like)
       ORDER BY id
       LIMIT 20`,
      { like: `%${q}%` },
    );
    return res.json({ protocols });
  }

  const protocols = await query(
    `SELECT id, title, source, version_label, category, content_text, is_active
     FROM protocol_documents
     WHERE is_active = 1
     ORDER BY id`,
  );
  return res.json({ protocols });
});

router.get('/:id', requirePermissions('protocol:read'), async (req, res) => {
  const rows = await query(
    `SELECT id, title, source, version_label, category, file_path,
            content_text, is_active, created_at
     FROM protocol_documents
     WHERE id = :id
     LIMIT 1`,
    { id: Number(req.params.id) },
  );
  const protocol = (rows as Array<Record<string, unknown>>)[0];
  if (!protocol) return res.status(404).json({ error: 'Protocol not found' });
  return res.json({ protocol });
});

router.post('/', requirePermissions('protocol:manage'), async (req, res) => {
  const schema = z.object({
    title: z.string().min(3),
    source: z.enum(['WHO', 'MOHCC', 'OTHER']).default('MOHCC'),
    versionLabel: z.string().min(1),
    category: z.string().optional(),
    filePath: z.string().optional(),
    contentText: z.string().min(10),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  const [result] = await pool.query<ResultSetHeader>(
    `INSERT INTO protocol_documents
       (title, source, version_label, category, file_path, content_text)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      parsed.data.title,
      parsed.data.source,
      parsed.data.versionLabel,
      parsed.data.category || null,
      parsed.data.filePath || null,
      parsed.data.contentText,
    ],
  );

  await writeAudit({
    userId: req.user!.id,
    action: 'protocol.create',
    resourceType: 'protocol_document',
    resourceId: result.insertId,
  });

  return res.status(201).json({ protocolId: result.insertId });
});

router.patch('/:id', requirePermissions('protocol:manage'), async (req, res) => {
  const schema = z.object({
    title: z.string().min(3).optional(),
    source: z.enum(['WHO', 'MOHCC', 'OTHER']).optional(),
    versionLabel: z.string().min(1).optional(),
    category: z.string().nullable().optional(),
    filePath: z.string().nullable().optional(),
    contentText: z.string().min(10).optional(),
    isActive: z.boolean().optional(),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  const fields: string[] = [];
  const values: unknown[] = [];
  const data = parsed.data;

  if (data.title !== undefined) {
    fields.push('title = ?');
    values.push(data.title);
  }
  if (data.source !== undefined) {
    fields.push('source = ?');
    values.push(data.source);
  }
  if (data.versionLabel !== undefined) {
    fields.push('version_label = ?');
    values.push(data.versionLabel);
  }
  if (data.category !== undefined) {
    fields.push('category = ?');
    values.push(data.category);
  }
  if (data.filePath !== undefined) {
    fields.push('file_path = ?');
    values.push(data.filePath);
  }
  if (data.contentText !== undefined) {
    fields.push('content_text = ?');
    values.push(data.contentText);
  }
  if (data.isActive !== undefined) {
    fields.push('is_active = ?');
    values.push(data.isActive ? 1 : 0);
  }

  if (fields.length === 0) {
    return res.status(400).json({ error: 'No changes provided' });
  }

  values.push(Number(req.params.id));
  const [result] = await pool.query<ResultSetHeader>(
    `UPDATE protocol_documents SET ${fields.join(', ')} WHERE id = ?`,
    values,
  );

  if (result.affectedRows === 0) {
    return res.status(404).json({ error: 'Protocol not found' });
  }

  await writeAudit({
    userId: req.user!.id,
    action: 'protocol.update',
    resourceType: 'protocol_document',
    resourceId: Number(req.params.id),
    metadata: parsed.data,
  });

  return res.json({ success: true });
});

export default router;
