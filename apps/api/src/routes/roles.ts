import { Router } from 'express';
import { query } from '../config/db';
import { authenticate, requirePermissions } from '../middleware/auth';

const router = Router();

router.use(authenticate);

router.get('/', requirePermissions('role:manage'), async (_req, res) => {
  const roles = await query<
    { id: number; code: string; name: string; description: string | null }[]
  >(`SELECT id, code, name, description FROM roles ORDER BY id`);

  const permissions = await query<
    { role_code: string; permission_code: string }[]
  >(
    `SELECT r.code AS role_code, p.code AS permission_code
     FROM role_permissions rp
     JOIN roles r ON r.id = rp.role_id
     JOIN permissions p ON p.id = rp.permission_id
     ORDER BY r.id, p.id`,
  );

  const matrix = roles.map((role) => ({
    ...role,
    permissions: permissions
      .filter((p) => p.role_code === role.code)
      .map((p) => p.permission_code),
  }));

  return res.json({ roles: matrix });
});

router.get('/permissions', requirePermissions('role:manage'), async (_req, res) => {
  const permissions = await query(
    `SELECT id, code, name, description FROM permissions ORDER BY id`,
  );
  return res.json({ permissions });
});

export default router;
