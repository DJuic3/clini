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

export default router;
