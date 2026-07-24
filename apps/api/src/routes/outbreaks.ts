import { Router, type Request } from 'express';
import { authenticate, requirePermissions } from '../middleware/auth';
import {
  getOutbreakSummary,
  type OutbreakScope,
} from '../services/outbreakService';

const router = Router();

router.use(authenticate);

function scopeFromRequest(req: Request): OutbreakScope {
  const diseaseRaw = req.query.diseaseId;
  const diseaseId =
    typeof diseaseRaw === 'string' && diseaseRaw.trim()
      ? Number(diseaseRaw)
      : undefined;

  return {
    isAdmin: req.user!.permissions.includes('patient:read_all'),
    facilityId: req.user!.facilityId,
    from: typeof req.query.from === 'string' ? req.query.from : undefined,
    to: typeof req.query.to === 'string' ? req.query.to : undefined,
    diseaseId:
      diseaseId != null && Number.isFinite(diseaseId) && diseaseId > 0
        ? diseaseId
        : undefined,
  };
}

router.get('/summary', requirePermissions('pilot:read'), async (req, res) => {
  const summary = await getOutbreakSummary(scopeFromRequest(req));
  return res.json({ summary });
});

export default router;
