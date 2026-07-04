import { Router, type Request } from 'express';
import { authenticate, requirePermissions } from '../middleware/auth';
import {
  getChildReport,
  getEncounterReport,
  getFacilityReport,
  getMotherReport,
  getReferralReport,
  getReportSummary,
  type ReportScope,
} from '../services/reportService';

const router = Router();

router.use(authenticate);

function scopeFromRequest(req: Request): ReportScope {
  return {
    isAdmin: req.user!.permissions.includes('patient:read_all'),
    facilityId: req.user!.facilityId,
    from: typeof req.query.from === 'string' ? req.query.from : undefined,
    to: typeof req.query.to === 'string' ? req.query.to : undefined,
  };
}

router.get('/summary', requirePermissions('pilot:read'), async (req, res) => {
  const summary = await getReportSummary(scopeFromRequest(req));
  return res.json({ summary });
});

router.get('/encounters', requirePermissions('pilot:read'), async (req, res) => {
  const rows = await getEncounterReport(scopeFromRequest(req));
  return res.json({ rows });
});

router.get('/children', requirePermissions('pilot:read'), async (req, res) => {
  const rows = await getChildReport(scopeFromRequest(req));
  return res.json({ rows });
});

router.get('/mothers', requirePermissions('pilot:read'), async (req, res) => {
  const rows = await getMotherReport(scopeFromRequest(req));
  return res.json({ rows });
});

router.get('/referrals', requirePermissions('pilot:read'), async (req, res) => {
  const rows = await getReferralReport(scopeFromRequest(req));
  return res.json({ rows });
});

router.get('/facilities', requirePermissions('pilot:read'), async (req, res) => {
  const rows = await getFacilityReport(scopeFromRequest(req));
  return res.json({ rows });
});

export default router;
