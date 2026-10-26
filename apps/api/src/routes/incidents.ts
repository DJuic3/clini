import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requireAnyPermissions, requirePermissions } from '../middleware/auth';
import {
  buildPredictionSuggestions,
  createClinicalEntry,
  createIncident,
  createPregnancyEpisode,
  dispatchCaregiver,
  getIncidentById,
  getPregnancyEpisodeById,
  listCaregiverOptions,
  listClinicalEntries,
  listIncidents,
  listMotherOptions,
  listNurseUserIds,
  listPregnancyEpisodes,
  markPregnancyDelivered,
  requestAmbulance,
  updateIncident,
} from '../services/incidentService';
import { findUserById } from '../services/userService';
import { listLinkedCaregiversForMother } from '../services/careMessageService';
import { writeAudit } from '../utils/audit';
import { createNotification } from '../services/notificationService';

const router = Router();

router.use(authenticate);

const categorySchema = z.enum([
  'pregnancy_complication',
  'sickness',
  'prediction',
  'child_health',
  'other',
  'domestic_abuse',
  'assistance_request',
]);
const severitySchema = z.enum(['low', 'medium', 'high', 'critical']);
const statusSchema = z.enum(['open', 'monitoring', 'resolved', 'closed']);
const phaseSchema = z.enum(['antenatal', 'intrapartum', 'postnatal', 'general']);
const entryTypeSchema = z.enum([
  'antenatal_visit',
  'vitals',
  'sickness',
  'lab',
  'fetal_note',
  'birth_outcome',
  'newborn_check',
  'growth',
  'immunization',
  'other',
]);

router.get(
  '/mother-options',
  requireAnyPermissions('incident:create', 'incident:read'),
  async (req, res) => {
    const mothers = await listMotherOptions({
      id: req.user!.id,
      facilityId: req.user!.facilityId,
      permissions: req.user!.permissions,
    });
    return res.json({
      mothers: mothers.map((mother) => ({
        id: mother.id,
        fullName: mother.full_name,
        facilityId: mother.facility_id,
      })),
    });
  },
);

router.get(
  '/caregiver-options',
  requireAnyPermissions('incident:respond', 'incident:update', 'incident:create'),
  async (req, res) => {
    const caregivers = await listCaregiverOptions({
      id: req.user!.id,
      facilityId: req.user!.facilityId,
      permissions: req.user!.permissions,
    });
    return res.json({
      caregivers: caregivers.map((caregiver) => ({
        id: caregiver.id,
        fullName: caregiver.full_name,
        facilityId: caregiver.facility_id,
      })),
    });
  },
);

router.get(
  '/predictions/:motherUserId',
  requireAnyPermissions('incident:create', 'incident:read'),
  async (req, res) => {
    const motherUserId = Number(req.params.motherUserId);
    if (!Number.isFinite(motherUserId)) {
      return res.status(400).json({ error: 'Invalid mother id' });
    }
    const mother = await findUserById(motherUserId);
    if (!mother) {
      return res.status(404).json({ error: 'Mother not found' });
    }
    const result = await buildPredictionSuggestions(motherUserId);
    return res.json(result);
  },
);

router.get(
  '/pregnancy-episodes/by-mother/:motherUserId',
  requireAnyPermissions('incident:read', 'incident:create'),
  async (req, res) => {
    const motherUserId = Number(req.params.motherUserId);
    const episodes = await listPregnancyEpisodes(motherUserId);
    return res.json({ episodes });
  },
);

router.post(
  '/pregnancy-episodes',
  requirePermissions('incident:create'),
  async (req, res) => {
    const schema = z.object({
      motherUserId: z.number().int().positive(),
      facilityId: z.number().int().positive().optional().nullable(),
      lmpDate: z.string().optional().nullable(),
      eddDate: z.string().optional().nullable(),
      gestationalWeeks: z.number().int().min(0).max(45).optional().nullable(),
      gravida: z.number().int().min(0).max(30).optional().nullable(),
      para: z.number().int().min(0).max(30).optional().nullable(),
      notes: z.string().trim().max(4000).optional().nullable(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.flatten() });
    }

    const mother = await findUserById(parsed.data.motherUserId);
    if (!mother) {
      return res.status(404).json({ error: 'Mother not found' });
    }

    const episodeId = await createPregnancyEpisode({
      ...parsed.data,
      facilityId: parsed.data.facilityId ?? mother.facility_id ?? req.user!.facilityId,
      createdBy: req.user!.id,
    });

    await writeAudit({
    userId: req.user!.id,
    action: 'pregnancy_episode.create',
    resourceType: 'pregnancy_episode',
    resourceId: episodeId,
    metadata: { motherUserId: parsed.data.motherUserId },
  });

    return res.status(201).json({ episodeId });
  },
);

router.post(
  '/pregnancy-episodes/:id/deliver',
  requirePermissions('incident:update'),
  async (req, res) => {
    const schema = z.object({
      childId: z.number().int().positive().optional().nullable(),
      deliveredAt: z.string().optional().nullable(),
      notes: z.string().trim().max(4000).optional().nullable(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.flatten() });
    }

    const episode = await getPregnancyEpisodeById(Number(req.params.id));
    if (!episode) {
      return res.status(404).json({ error: 'Pregnancy episode not found' });
    }

    const ok = await markPregnancyDelivered({
      id: Number(req.params.id),
      ...parsed.data,
      updatedBy: req.user!.id,
    });
    if (!ok) {
      return res.status(404).json({ error: 'Pregnancy episode not found' });
    }

    if (parsed.data.childId || episode.child_id) {
      await createClinicalEntry({
        motherUserId: Number(episode.mother_user_id),
        pregnancyEpisodeId: Number(req.params.id),
        childId: parsed.data.childId || Number(episode.child_id) || null,
        phase: 'postnatal',
        entryType: 'birth_outcome',
        title: 'Birth recorded',
        notes:
          parsed.data.notes ||
          'Pregnancy marked delivered. Continue postnatal and newborn records on the linked child.',
        facilityId: episode.facility_id ? Number(episode.facility_id) : req.user!.facilityId,
        createdBy: req.user!.id,
      });
    }

    await writeAudit({
      userId: req.user!.id,
      action: 'pregnancy_episode.deliver',
      resourceType: 'pregnancy_episode',
      resourceId: Number(req.params.id),
      metadata: parsed.data,
    });

    return res.json({ ok: true });
  },
);

router.get(
  '/clinical-entries',
  requireAnyPermissions('incident:read', 'incident:create'),
  async (req, res) => {
    const motherUserId = req.query.motherUserId
      ? Number(req.query.motherUserId)
      : undefined;
    const pregnancyEpisodeId = req.query.pregnancyEpisodeId
      ? Number(req.query.pregnancyEpisodeId)
      : undefined;
    const childId = req.query.childId ? Number(req.query.childId) : undefined;
    const incidentId = req.query.incidentId ? Number(req.query.incidentId) : undefined;

    if (!motherUserId && !pregnancyEpisodeId && !childId && !incidentId) {
      return res.status(400).json({
        error: 'Provide motherUserId, pregnancyEpisodeId, childId, or incidentId',
      });
    }

    const entries = await listClinicalEntries({
      motherUserId,
      pregnancyEpisodeId,
      childId,
      incidentId,
    });
    return res.json({ entries });
  },
);

router.post(
  '/clinical-entries',
  requirePermissions('incident:create'),
  async (req, res) => {
    const schema = z.object({
      motherUserId: z.number().int().positive(),
      pregnancyEpisodeId: z.number().int().positive().optional().nullable(),
      childId: z.number().int().positive().optional().nullable(),
      incidentId: z.number().int().positive().optional().nullable(),
      phase: phaseSchema.default('antenatal'),
      entryType: entryTypeSchema.default('other'),
      title: z.string().trim().min(2).max(200),
      notes: z.string().trim().max(4000).optional().nullable(),
      findings: z.record(z.unknown()).optional().nullable(),
      recordedAt: z.string().optional().nullable(),
      facilityId: z.number().int().positive().optional().nullable(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.flatten() });
    }

    const mother = await findUserById(parsed.data.motherUserId);
    if (!mother) {
      return res.status(404).json({ error: 'Mother not found' });
    }

    const entryId = await createClinicalEntry({
      ...parsed.data,
      facilityId: parsed.data.facilityId ?? mother.facility_id ?? req.user!.facilityId,
      createdBy: req.user!.id,
    });

    await writeAudit({
      userId: req.user!.id,
      action: 'clinical_entry.create',
      resourceType: 'clinical_entry',
      resourceId: entryId,
      metadata: {
        motherUserId: parsed.data.motherUserId,
        phase: parsed.data.phase,
        entryType: parsed.data.entryType,
      },
    });

    return res.status(201).json({ entryId });
  },
);

router.get('/', requireAnyPermissions('incident:read', 'incident:create'), async (req, res) => {
  const incidents = await listIncidents({
    id: req.user!.id,
    facilityId: req.user!.facilityId,
    permissions: req.user!.permissions,
  });
  return res.json({ incidents });
});

router.get(
  '/:id',
  requireAnyPermissions('incident:read', 'incident:create'),
  async (req, res) => {
  const incident = await getIncidentById(Number(req.params.id));
  if (!incident) {
    return res.status(404).json({ error: 'Incident not found' });
  }
  const entries = incident.mother_user_id
    ? await listClinicalEntries({
        motherUserId: Number(incident.mother_user_id),
        incidentId: Number(req.params.id),
      })
    : await listClinicalEntries({ incidentId: Number(req.params.id) });

  return res.json({
    incident,
    clinicalEntries: entries,
  });
});

/** Mother emergency SOS — creates critical incident and alerts caregivers + clinic staff/admins. */
router.post('/sos', requirePermissions('incident:create'), async (req, res) => {
  if (!req.user!.roles.includes('mother')) {
    return res.status(403).json({ error: 'SOS is available for mother accounts' });
  }

  const schema = z.object({
    note: z.string().trim().max(1000).optional().nullable(),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  const motherUserId = req.user!.id;
  const mother = await findUserById(motherUserId);
  const facilityId = req.user!.facilityId ?? mother?.facility_id ?? null;
  const note = parsed.data.note?.trim() || null;

  const incidentId = await createIncident({
    category: 'assistance_request',
    severity: 'critical',
    title: 'SOS — mother needs urgent help',
    description:
      note ||
      'Emergency SOS pressed in CliniVoice mobile app. Please contact the mother immediately.',
    motherUserId,
    facilityId,
    createdBy: motherUserId,
  });

  const caregivers = await listLinkedCaregiversForMother(motherUserId);
  const nurseIds = await listNurseUserIds(facilityId);
  const motherName = mother?.full_name || req.user!.fullName || 'A mother';

  let dispatchedCaregiverId: number | null = null;
  if (caregivers[0]) {
    dispatchedCaregiverId = caregivers[0].id;
    await dispatchCaregiver({
      incidentId,
      caregiverUserId: caregivers[0].id,
      responseNotes: 'Auto-dispatched from mother SOS button',
      updatedBy: motherUserId,
    });
  }

  await Promise.all([
    ...caregivers.map((caregiver) =>
      createNotification({
        userId: caregiver.id,
        type: 'sos_alert',
        title: `SOS from ${motherName}`,
        message:
          note ||
          'Your linked mother pressed SOS. Contact her now and prepare to respond.',
        resourceType: 'incident',
        resourceId: incidentId,
        severity: 'critical',
      }),
    ),
    ...nurseIds.map((nurseId) =>
      createNotification({
        userId: nurseId,
        type: 'sos_alert',
        title: `SOS: ${motherName}`,
        message: dispatchedCaregiverId
          ? `${motherName} pressed SOS. Caregiver has been auto-dispatched.`
          : `${motherName} pressed SOS. No linked caregiver found — clinic response needed.`,
        resourceType: 'incident',
        resourceId: incidentId,
        severity: 'critical',
      }),
    ),
  ]);

  await writeAudit({
    userId: motherUserId,
    action: 'incident.sos',
    resourceType: 'incident',
    resourceId: incidentId,
    metadata: {
      caregiverCount: caregivers.length,
      dispatchedCaregiverId,
      nurseCount: nurseIds.length,
    },
  });

  return res.status(201).json({
    incidentId,
    caregiverAlerted: caregivers.length,
    nurseAlerted: nurseIds.length,
    dispatchedCaregiverId,
  });
});

router.post('/', requirePermissions('incident:create'), async (req, res) => {
  const schema = z.object({
    category: categorySchema,
    severity: severitySchema.default('medium'),
    title: z.string().trim().min(2).max(200),
    description: z.string().trim().max(4000).optional().nullable(),
    motherUserId: z.number().int().positive().optional().nullable(),
    childId: z.number().int().positive().optional().nullable(),
    pregnancyEpisodeId: z.number().int().positive().optional().nullable(),
    encounterId: z.number().int().positive().optional().nullable(),
    facilityId: z.number().int().positive().optional().nullable(),
    predictedFrom: z.record(z.unknown()).optional().nullable(),
    occurredAt: z.string().optional().nullable(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  const isMother = req.user!.roles.includes('mother');
  const motherUserId = isMother
    ? req.user!.id
    : parsed.data.motherUserId ?? null;

  const facilityId =
    parsed.data.facilityId ??
    req.user!.facilityId ??
    (motherUserId
      ? (await findUserById(motherUserId))?.facility_id || null
      : null);

  const incidentId = await createIncident({
    ...parsed.data,
    motherUserId,
    facilityId,
    createdBy: req.user!.id,
  });

  await writeAudit({
    userId: req.user!.id,
    action: 'incident.create',
    resourceType: 'incident',
    resourceId: incidentId,
    metadata: {
      category: parsed.data.category,
      title: parsed.data.title,
      motherUserId,
    },
  });

  if (
    parsed.data.category === 'pregnancy_complication' ||
    parsed.data.category === 'sickness' ||
    parsed.data.category === 'domestic_abuse' ||
    parsed.data.category === 'assistance_request'
  ) {
    const mother = motherUserId ? await findUserById(motherUserId) : null;
    const motherName = mother?.full_name || 'A mother';
    const nurseIds = await listNurseUserIds(facilityId);
    const severity =
      parsed.data.severity === 'critical' || parsed.data.severity === 'high'
        ? 'critical'
        : 'warning';

    const titlePrefix =
      parsed.data.category === 'domestic_abuse'
        ? 'Safety report'
        : parsed.data.category === 'assistance_request'
          ? 'Assistance requested'
          : 'Complication raised';

    await Promise.all(
      nurseIds.map((nurseId) =>
        createNotification({
          userId: nurseId,
          type: 'incident_complication_raised',
          title: `${titlePrefix}: ${parsed.data.title}`,
          message:
            parsed.data.category === 'domestic_abuse'
              ? `${motherName} submitted a confidential safety report. Review urgently and support discreetly.`
              : `${motherName} needs support. Prepare for caregiver dispatch if help is requested.`,
          resourceType: 'incident',
          resourceId: incidentId,
          severity,
        }),
      ),
    );

    if (
      motherUserId &&
      (parsed.data.category === 'assistance_request' ||
        parsed.data.category === 'domestic_abuse' ||
        parsed.data.category === 'sickness')
    ) {
      const { listLinkedCaregiversForMother } = await import(
        '../services/careMessageService'
      );
      const caregivers = await listLinkedCaregiversForMother(motherUserId);
      await Promise.all(
        caregivers.map((caregiver) =>
          createNotification({
            userId: caregiver.id,
            type:
              parsed.data.category === 'domestic_abuse'
                ? 'safety_alert'
                : 'assistance_request',
            title:
              parsed.data.category === 'domestic_abuse'
                ? 'Safety alert from linked mother'
                : `${motherName} requested assistance`,
            message: parsed.data.description || parsed.data.title,
            resourceType: 'incident',
            resourceId: incidentId,
            severity,
          }),
        ),
      );
    }
  }

  return res.status(201).json({ incidentId });
});

router.post(
  '/:id/dispatch-caregiver',
  requireAnyPermissions('incident:respond', 'incident:update', 'incident:create'),
  async (req, res) => {
    const schema = z.object({
      caregiverUserId: z.number().int().positive().optional(),
      responseNotes: z.string().trim().max(4000).optional().nullable(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.flatten() });
    }

    const incidentId = Number(req.params.id);
    const incident = await getIncidentById(incidentId);
    if (!incident) {
      return res.status(404).json({ error: 'Incident not found' });
    }

    const caregiverUserId = parsed.data.caregiverUserId || req.user!.id;
    const caregiver = await findUserById(caregiverUserId);
    if (!caregiver) {
      return res.status(404).json({ error: 'Caregiver not found' });
    }

    const ok = await dispatchCaregiver({
      incidentId,
      caregiverUserId,
      responseNotes: parsed.data.responseNotes,
      updatedBy: req.user!.id,
    });
    if (!ok) {
      return res.status(404).json({ error: 'Incident not found' });
    }

    const motherName = String(incident.mother_name || 'the mother');
    const title = String(incident.title || 'Incident');
    const facilityId = incident.facility_id ? Number(incident.facility_id) : null;
    const nurseIds = await listNurseUserIds(facilityId);

    await createNotification({
      userId: caregiverUserId,
      type: 'incident_caregiver_dispatched',
      title: `Go help: ${title}`,
      message: `You are dispatched to help ${motherName}. Nurse/clinic staff have been alerted that you are on the way.`,
      resourceType: 'incident',
      resourceId: incidentId,
      severity: 'warning',
    });

    await Promise.all(
      nurseIds
        .filter((nurseId) => nurseId !== caregiverUserId)
        .map((nurseId) =>
          createNotification({
            userId: nurseId,
            type: 'incident_caregiver_en_route',
            title: `Caregiver en route: ${title}`,
            message: `${caregiver.full_name} is going to help ${motherName}. Stay ready if ambulance support is needed.`,
            resourceType: 'incident',
            resourceId: incidentId,
            severity: 'critical',
          }),
        ),
    );

    await writeAudit({
      userId: req.user!.id,
      action: 'incident.dispatch_caregiver',
      resourceType: 'incident',
      resourceId: incidentId,
      metadata: {
        caregiverUserId,
        responseNotes: parsed.data.responseNotes,
      },
    });

    return res.json({ ok: true, caregiverUserId, nurseAlerted: nurseIds.length });
  },
);

router.post(
  '/:id/request-ambulance',
  requireAnyPermissions('incident:respond', 'incident:update', 'incident:create'),
  async (req, res) => {
    const schema = z.object({
      ambulanceNotes: z.string().trim().max(4000).optional().nullable(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.flatten() });
    }

    const incidentId = Number(req.params.id);
    const incident = await getIncidentById(incidentId);
    if (!incident) {
      return res.status(404).json({ error: 'Incident not found' });
    }

    const ok = await requestAmbulance({
      incidentId,
      ambulanceNotes: parsed.data.ambulanceNotes,
      requestedBy: req.user!.id,
    });
    if (!ok) {
      return res.status(404).json({ error: 'Incident not found' });
    }

    const motherName = String(incident.mother_name || 'the mother');
    const title = String(incident.title || 'Incident');
    const facilityId = incident.facility_id ? Number(incident.facility_id) : null;
    const nurseIds = await listNurseUserIds(facilityId);
    const requester = await findUserById(req.user!.id);

    await Promise.all(
      nurseIds.map((nurseId) =>
        createNotification({
          userId: nurseId,
          type: 'incident_ambulance_requested',
          title: `Ambulance needed: ${title}`,
          message: `${requester?.full_name || 'Caregiver'} requested an ambulance for ${motherName}. ${
            parsed.data.ambulanceNotes || 'Respond immediately.'
          }`,
          resourceType: 'incident',
          resourceId: incidentId,
          severity: 'critical',
        }),
      ),
    );

    await writeAudit({
      userId: req.user!.id,
      action: 'incident.request_ambulance',
      resourceType: 'incident',
      resourceId: incidentId,
      metadata: { ambulanceNotes: parsed.data.ambulanceNotes },
    });

    return res.json({ ok: true, nurseAlerted: nurseIds.length });
  },
);

router.patch(
  '/:id',
  requireAnyPermissions('incident:update', 'incident:create'),
  async (req, res) => {
  const schema = z.object({
    category: categorySchema.optional(),
    status: statusSchema.optional(),
    severity: severitySchema.optional(),
    title: z.string().trim().min(2).max(200).optional(),
    description: z.string().trim().max(4000).optional().nullable(),
    motherUserId: z.number().int().positive().optional().nullable(),
    childId: z.number().int().positive().optional().nullable(),
    pregnancyEpisodeId: z.number().int().positive().optional().nullable(),
    encounterId: z.number().int().positive().optional().nullable(),
    facilityId: z.number().int().positive().optional().nullable(),
    occurredAt: z.string().optional().nullable(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  const ok = await updateIncident({
    id: Number(req.params.id),
    ...parsed.data,
    updatedBy: req.user!.id,
  });
  if (!ok) {
    return res.status(404).json({ error: 'Incident not found' });
  }

  await writeAudit({
    userId: req.user!.id,
    action: 'incident.update',
    resourceType: 'incident',
    resourceId: Number(req.params.id),
    metadata: parsed.data,
  });

  return res.json({ ok: true });
});

export default router;
