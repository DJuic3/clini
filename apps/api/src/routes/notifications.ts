import { Router } from 'express';
import { authenticate } from '../middleware/auth';
import {
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  markNotificationsForResource,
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

router.patch('/read-all', async (req, res) => {
  const updated = await markAllNotificationsRead(notificationUser(req));
  return res.json({ success: true, updated });
});

export default router;
