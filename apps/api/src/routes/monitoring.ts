import { Router } from 'express';
import { authenticate, requirePermissions } from '../middleware/auth';
import { getMonitoringSummary } from '../services/monitoringService';

const router = Router();

router.use(authenticate);

router.get('/summary', requirePermissions('pilot:read'), async (req, res) => {
  const summary = await getMonitoringSummary({
    isAdmin: req.user!.permissions.includes('patient:read_all'),
    facilityId: req.user!.facilityId,
  });
  return res.json({ summary });
});

export default router;
