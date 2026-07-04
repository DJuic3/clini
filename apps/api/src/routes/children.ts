import { Router } from 'express';
import { authenticate, requirePermissions } from '../middleware/auth';
import {
  getChildEncounterCaseById,
  getChildProfileById,
  getChildProfileRelatedRecords,
  getGuardiansForChildProfile,
  getGuardiansForPatientUser,
  getUserHealthRecords,
  parseSymptoms,
  summarizeSymptoms,
} from '../services/childRecordService';

const router = Router();

router.use(authenticate);

router.get('/:id', requirePermissions('user:manage'), async (req, res) => {
  const childRef = String(req.params.id);

  if (childRef.startsWith('profile-')) {
    const childId = Number(childRef.replace('profile-', ''));
    const child = await getChildProfileById(childId);

    if (!child) {
      return res.status(404).json({ error: 'Child not found' });
    }

    const [guardians, relatedRecords] = await Promise.all([
      getGuardiansForChildProfile(child.id),
      getChildProfileRelatedRecords(child.id),
    ]);

    return res.json({
      child: {
        id: childRef,
        sourceType: 'profile',
        profile: child,
        guardians,
        ...relatedRecords,
        visits: relatedRecords.healthRecords,
      },
    });
  }

  if (childRef.startsWith('encounter-')) {
    const encounterId = Number(childRef.replace('encounter-', ''));
    const encounter = await getChildEncounterCaseById(encounterId);

    if (!encounter) {
      return res.status(404).json({ error: 'Child case not found' });
    }

    const [guardians, visits] = await Promise.all([
      getGuardiansForPatientUser(encounter.patient_user_id),
      getUserHealthRecords(encounter.patient_user_id),
    ]);

    return res.json({
      child: {
        id: childRef,
        sourceType: 'encounter',
        profile: {
          id: encounter.patient_user_id,
          system_child_id: childRef,
          full_name: `${encounter.patient_name}'s child case`,
          mother_or_patient_name: encounter.patient_name,
          date_of_birth: null,
          sex: null,
          birth_weight_kg: null,
          birth_height_cm: null,
          place_of_birth: 'unknown',
          place_of_birth_name: null,
          multiple_birth_type: 'unknown',
          current_location: null,
          facility_name: encounter.facility_name,
          active_risk_flags:
            encounter.risk_level === 'high' ? 'Latest child encounter high risk' : null,
        },
        guardians,
        birthHistory: null,
        feeding: [],
        growth: [],
        immunizations: [],
        allergies: [],
        conditions: [],
        medications: [],
        illnesses: [],
        riskFlags:
          encounter.risk_level === 'high'
            ? [
                {
                  flag_label: 'Latest child encounter high risk',
                  severity: 'high',
                  status: 'active',
                },
              ]
            : [],
        healthRecords: visits.map((visit) => ({
          id: visit.id,
          record_type: visit.encounter_type,
          record_date: visit.started_at,
          summary: summarizeSymptoms(visit.symptoms_json),
          clinical_notes: visit.notes,
          metadata_json: {
            status: visit.status,
            inputMode: visit.input_mode,
            riskLevel: visit.risk_level,
            recommendedAction: visit.recommended_action,
            score: visit.score,
            rationale: visit.rationale,
            symptoms: parseSymptoms(visit.symptoms_json),
          },
        })),
        visits,
        latestEncounter: {
          id: encounter.id,
          encounterType: encounter.encounter_type,
          status: encounter.status,
          startedAt: encounter.started_at,
          symptoms: parseSymptoms(encounter.symptoms_json),
          symptomSummary: summarizeSymptoms(encounter.symptoms_json),
          notes: encounter.notes,
          riskLevel: encounter.risk_level,
          recommendedAction: encounter.recommended_action,
          score: encounter.score,
          rationale: encounter.rationale,
        },
      },
    });
  }

  return res.status(400).json({ error: 'Invalid child record reference' });
});

export default router;
