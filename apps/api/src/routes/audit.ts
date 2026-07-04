import { Router } from 'express';
import { query } from '../config/db';
import { authenticate, requirePermissions } from '../middleware/auth';

const router = Router();

router.use(authenticate);

router.get('/', requirePermissions('audit:read'), async (_req, res) => {
  const logs = await query(
    `SELECT al.id, al.user_id, u.full_name AS user_name, al.action,
            al.resource_type, al.resource_id, al.metadata_json, al.created_at
     FROM audit_logs al
     LEFT JOIN users u ON u.id = al.user_id
     ORDER BY al.created_at DESC, al.id DESC
     LIMIT 100`,
  );

  return res.json({ logs });
});

router.get('/:id', requirePermissions('audit:read'), async (req, res) => {
  const rows = await query<Record<string, unknown>[]>(
    `SELECT al.id, al.user_id, u.full_name AS user_name, al.action,
            al.resource_type, al.resource_id, al.metadata_json, al.created_at
     FROM audit_logs al
     LEFT JOIN users u ON u.id = al.user_id
     WHERE al.id = :id
     LIMIT 1`,
    { id: Number(req.params.id) },
  );

  if (!rows[0]) {
    return res.status(404).json({ error: 'Audit log not found' });
  }

  return res.json({ log: rows[0] });
});

export default router;
