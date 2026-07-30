import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requirePermissions } from '../middleware/auth';
import { writeAudit } from '../utils/audit';
import {
  createAnnouncement,
  deleteAllNotifications,
  deleteNotification,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  markNotificationsForResource,
  type AnnouncementAudience,
} from '../services/notificationService';

const router = Router();
router.use(authenticate);

function notificationUser(req: {
  user?: {
    id: number;
    roles: string[];
    permissions: string[];
    facilityId: number | null;
  };
}) {
  return {
    id: req.user!.id,
    roles: req.user!.roles,
    permissions: req.user!.permissions,
    facilityId: req.user!.facilityId,
  };
}

router.get('/', async (req, res) => {
  const status = String(req.query.status || 'all');
  const notifications = await listNotifications(notificationUser(req), {
    status: status === 'read' || status === 'unread' ? status : 'all',
    severity: String(req.query.severity || 'all'),
    type: String(req.query.type || 'all'),
  });
  return res.json({ notifications });
});

router.get('/summary', async (req, res) => {
  const notifications = await listNotifications(notificationUser(req));
  return res.json({
    unread: notifications.filter((notification) => !notification.readAt).length,
  });
});

router.post(
  '/announce',
  requirePermissions('user:manage'),
  async (req, res) => {
    const schema = z.object({
      title: z.string().trim().min(3).max(150),
      message: z.string().trim().max(4000).optional().nullable(),
      severity: z.enum(['info', 'warning', 'critical']).optional(),
      audience: z.enum(['all', 'mother', 'caregiver', 'staff']),
      facilityId: z.number().int().positive().optional().nullable(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.flatten() });
    }

    const audience = parsed.data.audience as AnnouncementAudience;
    const result = await createAnnouncement({
      title: parsed.data.title,
      message: parsed.data.message,
      severity: parsed.data.severity,
      audience,
      facilityId: parsed.data.facilityId ?? null,
      createdByUserId: req.user!.id,
    });

    await writeAudit({
      userId: req.user!.id,
      action: 'notification.announce',
      resourceType: 'notification',
      metadata: {
        audience,
        facilityId: parsed.data.facilityId ?? null,
        severity: parsed.data.severity || 'info',
        title: parsed.data.title,
        sent: result.sent,
      },
    });

    return res.status(201).json({
      success: true,
      sent: result.sent,
      audience,
      facilityId: parsed.data.facilityId ?? null,
    });
  },
);

router.patch('/resource/read', async (req, res) => {
  const resourceType = String(req.body?.resourceType || '');
  const resourceId = Number(req.body?.resourceId);
  if (!resourceType || !Number.isFinite(resourceId) || resourceId <= 0) {
    return res.status(400).json({ error: 'resourceType and resourceId are required' });
  }
  const updated = await markNotificationsForResource(
    req.user!.id,
    resourceType,
    resourceId,
  );
  return res.json({ success: true, updated });
});

router.patch('/:id/read', async (req, res) => {
  const ok = await markNotificationRead(String(req.params.id), req.user!.id);
  return res.json({ success: ok });
});

router.delete('/:id', async (req, res) => {
  const ok = await deleteNotification(String(req.params.id), req.user!.id);
  return res.json({ success: ok });
});

router.delete('/', async (req, res) => {
  const deleted = await deleteAllNotifications(notificationUser(req));
  return res.json({ success: true, deleted });
});

router.patch('/read-all', async (req, res) => {
  const updated = await markAllNotificationsRead(notificationUser(req));
  return res.json({ success: true, updated });
});

export default router;
