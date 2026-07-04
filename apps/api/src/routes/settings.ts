import { Router } from 'express';
import { z } from 'zod';
import { pool, query } from '../config/db';
import { authenticate, requirePermissions } from '../middleware/auth';
import { writeAudit } from '../utils/audit';

const router = Router();
router.use(authenticate);

router.get('/', requirePermissions('user:manage'), async (_req, res) => {
  const settings = await query<Record<string, unknown>[]>(
    `SELECT setting_key AS settingKey, setting_value AS settingValue,
            description, updated_at AS updatedAt
     FROM app_settings
     ORDER BY setting_key`,
  );
  return res.json({ settings });
});

router.patch('/', requirePermissions('user:manage'), async (req, res) => {
  const schema = z.object({
    settings: z.record(z.string().nullable()),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  for (const [key, value] of Object.entries(parsed.data.settings)) {
    await pool.query(
      `INSERT INTO app_settings (setting_key, setting_value, updated_by_user_id)
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value),
         updated_by_user_id = VALUES(updated_by_user_id)`,
      [key, value, req.user!.id],
    );
  }

  await writeAudit({
    userId: req.user!.id,
    action: 'settings.update',
    resourceType: 'settings',
    metadata: { keys: Object.keys(parsed.data.settings) },
  });

  return res.json({ success: true });
});

export default router;
