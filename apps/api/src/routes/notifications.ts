import { Router } from 'express';
import { authenticate } from '../middleware/auth';
import {
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../services/notificationService';

const router = Router();
router.use(authenticate);

router.get('/', async (req, res) => {
  const status = String(req.query.status || 'all');
  const notifications = await listNotifications(
    {
      id: req.user!.id,
      roles: req.user!.roles,
      permissions: req.user!.permissions,
      facilityId: req.user!.facilityId,
    },
    {
      status: status === 'read' || status === 'unread' ? status : 'all',
      severity: String(req.query.severity || 'all'),
      type: String(req.query.type || 'all'),
    },
  );
  return res.json({ notifications });
});

router.get('/summary', async (req, res) => {
  const notifications = await listNotifications({
    id: req.user!.id,
    roles: req.user!.roles,
    permissions: req.user!.permissions,
    facilityId: req.user!.facilityId,
  });
  return res.json({
    unread: notifications.filter((notification) => !notification.readAt).length,
  });
});

router.patch('/:id/read', async (req, res) => {
  const ok = await markNotificationRead(Number(req.params.id), req.user!.id);
  return res.json({ success: ok });
});

router.patch('/read-all', async (req, res) => {
  const updated = await markAllNotificationsRead(req.user!.id);
  return res.json({ success: true, updated });
});

export default router;
