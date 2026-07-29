import { Router, type Request, type Response, type NextFunction } from 'express';
import { authenticate } from '../middleware/auth';
import {
  getOutbreakSummary,
  type OutbreakAudience,
  type OutbreakScope,
} from '../services/outbreakService';

const router = Router();

router.use(authenticate);

function canViewOutbreaks(req: Request, res: Response, next: NextFunction) {
  const roles = req.user?.roles ?? [];
  const permissions = req.user?.permissions ?? [];
  const allowed =
    permissions.includes('pilot:read') ||
    roles.includes('mother') ||
    roles.includes('caregiver');
  if (!allowed) {
    return res.status(403).json({
      error: 'Missing permissions',
      missing: ['pilot:read'],
    });
  }
  return next();
}

function scopeFromRequest(req: Request): OutbreakScope {
  const diseaseRaw = req.query.diseaseId;
  const diseaseId =
    typeof diseaseRaw === 'string' && diseaseRaw.trim()
      ? Number(diseaseRaw)
      : undefined;

  const roles = req.user!.roles ?? [];
  const permissions = req.user!.permissions ?? [];
  const isAdmin = permissions.includes('patient:read_all');
  const isMother = roles.includes('mother');
  const isCaregiver = roles.includes('caregiver');
  const isCommunity = isMother || isCaregiver;
  const wardIds = (req.user!.wardIds || [])
    .map(Number)
    .filter((id) => Number.isFinite(id) && id > 0);

  // Mothers/caregivers: ward-scoped when assigned; otherwise facility.
  // Clinical staff: facility-wide. Admins: system-wide.
  const scopedWardIds =
    !isAdmin && isCommunity && wardIds.length > 0 ? wardIds : undefined;

  const audience: OutbreakAudience = isCommunity ? 'community' : 'clinical';

  return {
    isAdmin,
    facilityId: req.user!.facilityId,
    facilityName: req.user!.facilityName,
    wardIds: scopedWardIds,
    wardNames: scopedWardIds ? req.user!.wardNames || [] : undefined,
    audience,
    from: typeof req.query.from === 'string' ? req.query.from : undefined,
    to: typeof req.query.to === 'string' ? req.query.to : undefined,
    diseaseId:
      diseaseId != null && Number.isFinite(diseaseId) && diseaseId > 0
        ? diseaseId
        : undefined,
  };
}

router.get('/summary', canViewOutbreaks, async (req, res) => {
  const summary = await getOutbreakSummary(scopeFromRequest(req));
  return res.json({ summary });
});

export default router;
