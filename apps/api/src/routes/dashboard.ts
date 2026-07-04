import { Router } from 'express';
import { query } from '../config/db';
import { authenticate, requirePermissions } from '../middleware/auth';

const router = Router();

router.use(authenticate);

router.get('/summary', requirePermissions('pilot:read'), async (req, res) => {
  const isAdmin = req.user!.permissions.includes('patient:read_all');
  const facilityId = req.user!.facilityId;
  const params = { facilityId };

  const encounterFilter = isAdmin ? '' : ' AND facility_id = :facilityId';
  const referralFilter = isAdmin ? '' : ' AND facility_id = :facilityId';
  const highRiskFilter = isAdmin ? '' : ' AND e.facility_id = :facilityId';

  const [encounters] = await query<{ total: number }[]>(
    `SELECT COUNT(*) AS total FROM encounters WHERE 1=1${encounterFilter}`,
    params,
  );

  const [referrals] = await query<{ total: number }[]>(
    `SELECT COUNT(*) AS total FROM referrals WHERE status = 'pending'${referralFilter}`,
    params,
  );

  const [highRisk] = await query<{ total: number }[]>(
    `SELECT COUNT(*) AS total
     FROM risk_scores rs
     JOIN encounters e ON e.id = rs.encounter_id
     WHERE rs.risk_level = 'high'${highRiskFilter}`,
    params,
  );

  const [users] = await query<{ total: number }[]>(
    `SELECT COUNT(*) AS total FROM users WHERE is_active = 1`,
  );

  return res.json({
    summary: {
      encounters: encounters?.total || 0,
      pendingReferrals: referrals?.total || 0,
      highRiskCases: highRisk?.total || 0,
      activeUsers: users?.total || 0,
    },
  });
});

export default router;
