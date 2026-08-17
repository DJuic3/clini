import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requirePermissions } from '../middleware/auth';
import {
  getMaternalModelInfo,
  predictMaternalRisk,
} from '../services/maternalRiskModelService';

const router = Router();

router.use(authenticate);

const vitalsSchema = z.object({
  age_years: z.number().min(10).max(70),
  systolic_bp_mmhg: z.number().min(70).max(200),
  diastolic_bp_mmhg: z.number().min(40).max(130),
  blood_glucose_mmol_l: z.number().min(3).max(25),
  body_temp_f: z.number().min(95).max(105),
  heart_rate_bpm: z.number().min(40).max(150),
  include_shap: z.boolean().optional(),
});

router.get('/info', requirePermissions('model:read'), (_req, res) => {
  return res.json({ info: getMaternalModelInfo() });
});

router.post('/predict', requirePermissions('model:read'), async (req, res) => {
  const parsed = vitalsSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  try {
    const prediction = await predictMaternalRisk(parsed.data);
    return res.json({ prediction });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Prediction failed';
    return res.status(503).json({ error: message });
  }
});

export default router;
