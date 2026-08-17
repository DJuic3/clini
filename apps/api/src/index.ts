import cors from 'cors';
import express from 'express';
import { env } from './config/env';
import { pool } from './config/db';
import authRoutes from './routes/auth';
import encounterRoutes from './routes/encounters';
import referralRoutes from './routes/referrals';
import userRoutes from './routes/users';
import roleRoutes from './routes/roles';
import protocolRoutes from './routes/protocols';
import dashboardRoutes from './routes/dashboard';
import facilityRoutes from './routes/facilities';
import modelRoutes from './routes/models';
import auditRoutes from './routes/audit';
import assistantRoutes from './routes/assistant';
import childRoutes from './routes/children';
import reportRoutes from './routes/reports';
import settingsRoutes from './routes/settings';
import notificationRoutes from './routes/notifications';
import aiAdminRoutes from './routes/aiAdmin';
import monitoringRoutes from './routes/monitoring';
import incidentRoutes from './routes/incidents';
import diseaseRoutes from './routes/diseases';
import wardRoutes from './routes/wards';
import careMessageRoutes from './routes/careMessages';
import bannerRoutes from './routes/banners';
import campaignRoutes from './routes/campaigns';
import outbreakRoutes from './routes/outbreaks';
import playgroundRoutes from './routes/playground';
import suggestionRoutes from './routes/suggestions';
import careTipRoutes from './routes/careTips';
import maternalRiskRoutes from './routes/maternalRisk';

const app = express();

app.use(cors());
app.use(express.json({ limit: '1mb' }));

app.get('/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    return res.json({
      status: 'ok',
      service: 'clini_voice_ai_api',
      database: 'connected',
    });
  } catch {
    return res.status(503).json({
      status: 'degraded',
      service: 'clini_voice_ai_api',
      database: 'disconnected',
    });
  }
});

app.use('/auth', authRoutes);
app.use('/encounters', encounterRoutes);
app.use('/referrals', referralRoutes);
app.use('/incidents', incidentRoutes);
app.use('/diseases', diseaseRoutes);
app.use('/wards', wardRoutes);
app.use('/care', careMessageRoutes);
app.use('/banners', bannerRoutes);
app.use('/campaigns', campaignRoutes);
app.use('/users', userRoutes);
app.use('/roles', roleRoutes);
app.use('/protocols', protocolRoutes);
app.use('/dashboard', dashboardRoutes);
app.use('/facilities', facilityRoutes);
app.use('/models', modelRoutes);
app.use('/maternal-risk', maternalRiskRoutes);
app.use('/audit', auditRoutes);
app.use('/assistant', assistantRoutes);
app.use('/children', childRoutes);
app.use('/reports', reportRoutes);
app.use('/monitoring', monitoringRoutes);
app.use('/outbreaks', outbreakRoutes);
app.use('/playground', playgroundRoutes);
app.use('/suggestions', suggestionRoutes);
app.use('/care-tips', careTipRoutes);
app.use('/settings', settingsRoutes);
app.use('/notifications', notificationRoutes);
app.use('/ai-admin', aiAdminRoutes);

app.use(
  (
    err: Error,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction,
  ) => {
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  },
);

app.listen(env.port, () => {
  console.log(`CliniVoice AI API listening on http://localhost:${env.port}`);
});
