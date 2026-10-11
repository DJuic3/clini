import { Router, type Request, type Response, type NextFunction } from 'express';
import { authenticate } from '../middleware/auth';
import {
  getOutbreakEntries,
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

function optionalId(value: unknown) {
  if (typeof value !== 'string' || value.trim() === '' || value === 'none') return null;
  const id = Number(value);
  return Number.isFinite(id) && id > 0 ? id : undefined;
}

const OUTBREAK_ENTRY_PERMISSIONS = [
  'user:manage',
  'patient:create',
  'baby_clinic:manage',
  'baby_clinic:read',
] as const;

function canViewOutbreakEntries(req: Request, res: Response, next: NextFunction) {
  const permissions = req.user?.permissions ?? [];
  if (!OUTBREAK_ENTRY_PERMISSIONS.some((permission) => permissions.includes(permission))) {
    return res.status(403).json({
      error: 'Missing permissions',
      missing: OUTBREAK_ENTRY_PERMISSIONS,
    });
  }
  return next();
}

router.get('/entries', canViewOutbreaks, canViewOutbreakEntries, async (req, res) => {
  const diseaseCode =
    typeof req.query.diseaseCode === 'string' ? req.query.diseaseCode.trim() : '';
  const facilityId = optionalId(req.query.facilityId);
  const wardId = optionalId(req.query.wardId);
  if (!diseaseCode || facilityId === undefined || wardId === undefined) {
    return res.status(400).json({ error: 'diseaseCode, facilityId and wardId are required' });
  }
  const entries = await getOutbreakEntries(scopeFromRequest(req), {
    diseaseCode,
    facilityId,
    wardId,
  });
  return res.json({ entries });
});

export default router;
