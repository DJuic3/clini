-- Demo seed for baby clinic child profile id=3 (Ashley Gina / profile-3).
-- Safe to re-run: clears existing section rows for this child first.

SET NAMES utf8mb4;

SET @child_id := 3;
SET @facility_id := (SELECT facility_id FROM child_profiles WHERE id = @child_id LIMIT 1);
SET @admin_id := (SELECT id FROM users WHERE email = 'admin@clinivoice.local' LIMIT 1);
SET @mother_user_id := (SELECT id FROM users WHERE email = 'mother@clinivoice.local' LIMIT 1);

-- Enrich personal details
UPDATE child_profiles
SET
  birth_weight_kg = COALESCE(birth_weight_kg, 3.20),
  birth_height_cm = COALESCE(birth_height_cm, 49.50),
  place_of_birth = IF(place_of_birth = 'unknown' OR place_of_birth IS NULL, 'clinic', place_of_birth),
  place_of_birth_name = COALESCE(NULLIF(place_of_birth_name, ''), 'Senga Clinic'),
  current_address = COALESCE(NULLIF(current_address, ''), '12 Mkoba Extension, Gweru'),
  current_location = COALESCE(NULLIF(current_location, ''), 'Mkoba'),
  notes = COALESCE(NULLIF(notes, ''), 'Baby clinic demo profile with full section sample data.'),
  facility_id = COALESCE(facility_id, 1),
  updated_by_user_id = @admin_id
WHERE id = @child_id;

-- Clear existing section data for clean re-seed
DELETE FROM child_guardian_links WHERE child_id = @child_id;
DELETE FROM child_birth_histories WHERE child_id = @child_id;
DELETE FROM child_growth_measurements WHERE child_id = @child_id;
DELETE FROM child_immunization_records WHERE child_id = @child_id;
DELETE FROM child_developmental_milestones WHERE child_id = @child_id;
DELETE FROM child_nutrition_assessments WHERE child_id = @child_id;
DELETE FROM child_clinic_visits WHERE child_id = @child_id;
DELETE FROM child_sick_assessments WHERE child_id = @child_id;
DELETE FROM child_medications WHERE child_id = @child_id;
DELETE FROM child_lab_requests WHERE child_id = @child_id;
DELETE FROM child_appointments WHERE child_id = @child_id;
DELETE FROM child_health_education WHERE child_id = @child_id;

-- Mother / guardian
INSERT INTO child_guardians (
  linked_user_id, full_name, identity_type, identity_number, phone, secondary_phone,
  address, location, emergency_contact_name, emergency_contact_phone,
  emergency_contact_relationship, preferred_language, created_by_user_id, updated_by_user_id
) VALUES (
  @mother_user_id,
  'Chipo Moyo',
  'national_id',
  '63-123456A12',
  '+263770000002',
  '+263771112233',
  '12 Mkoba Extension, Gweru',
  'Mkoba',
  'Tariro Moyo',
  '+263770000003',
  'caregiver',
  'Shona',
  @admin_id,
  @admin_id
)
ON DUPLICATE KEY UPDATE
  full_name = VALUES(full_name),
  phone = VALUES(phone),
  address = VALUES(address),
  updated_by_user_id = VALUES(updated_by_user_id);

SET @guardian_id := (
  SELECT id FROM child_guardians
  WHERE linked_user_id = @mother_user_id
     OR (identity_type = 'national_id' AND identity_number = '63-123456A12')
  ORDER BY id DESC
  LIMIT 1
);

INSERT INTO child_guardian_links (
  child_id, guardian_id, relationship, is_primary, lives_with_child,
  has_medical_decision_authority, start_date, notes, created_by_user_id
) VALUES (
  @child_id, @guardian_id, 'mother', 1, 1, 1, '2024-01-15',
  'Primary mother contact for baby clinic visits.', @admin_id
);

-- Birth information
INSERT INTO child_birth_histories (
  child_id, gestational_age_weeks, delivery_method,
  apgar_score_1_min, apgar_score_5_min, apgar_score_10_min,
  complications_during_birth, nicu_admission, nicu_days,
  congenital_conditions, birth_attendant, source,
  recorded_by_user_id, updated_by_user_id
) VALUES (
  @child_id, 39.0, 'normal', 8, 9, 10,
  'None reported', 0, NULL,
  'None', 'Midwife N. Dube', 'clinic_record',
  @admin_id, @admin_id
);

-- Growth monitoring
INSERT INTO child_growth_measurements (
  child_id, facility_id, measured_at, age_months, weight_kg, length_height_cm,
  head_circumference_cm, muac_cm, growth_percentile, weight_for_age_z_score,
  nutrition_status, notes, measured_by_user_id
) VALUES
(
  @child_id, @facility_id, '2025-11-12 09:30:00', 9.0, 8.40, 71.0,
  44.2, 14.0, 45.0, -0.40, 'normal', 'Well-child growth check.', @admin_id
),
(
  @child_id, @facility_id, '2026-02-18 10:15:00', 12.0, 9.10, 74.5,
  45.0, 14.5, 50.0, -0.20, 'normal', 'Steady weight gain.', @admin_id
),
(
  @child_id, @facility_id, '2026-06-20 11:00:00', 16.0, 10.20, 78.0,
  46.1, 15.0, 55.0, 0.10, 'normal', 'Latest baby clinic measurement.', @admin_id
);

-- Immunizations
INSERT INTO child_immunization_records (
  child_id, facility_id, vaccine_type, dose_label, status, date_given,
  next_scheduled_date, batch_number, clinic_name, notes,
  administered_by_user_id, recorded_by_user_id
) VALUES
(
  @child_id, @facility_id, 'BCG', 'Birth', 'given', '2024-07-30',
  NULL, 'BCG-2024-091', 'Senga Clinic', 'Given at birth clinic.', @admin_id, @admin_id
),
(
  @child_id, @facility_id, 'Pentavalent', '1st dose', 'given', '2024-09-28',
  '2024-11-28', 'PENTA-4412', 'Senga Clinic', NULL, @admin_id, @admin_id
),
(
  @child_id, @facility_id, 'Measles', '1st dose', 'given', '2025-07-29',
  '2026-07-29', 'MR-7781', 'Senga Clinic', 'No adverse reaction.', @admin_id, @admin_id
),
(
  @child_id, @facility_id, 'Measles', '2nd dose', 'scheduled', NULL,
  '2026-07-29', NULL, 'Senga Clinic', 'Due at next well-child visit.', NULL, @admin_id
);

-- Developmental milestones
INSERT INTO child_developmental_milestones (
  child_id, facility_id, assessed_at, age_months, domain, milestone_name,
  status, notes, recorded_by_user_id
) VALUES
(
  @child_id, @facility_id, '2025-10-01 09:00:00', 9, 'motor', 'Sits unsupported',
  'achieved', 'Sits steadily without support.', @admin_id
),
(
  @child_id, @facility_id, '2026-01-15 10:00:00', 12, 'language', 'Says mama/dada',
  'achieved', 'Uses mama meaningfully.', @admin_id
),
(
  @child_id, @facility_id, '2026-04-10 11:20:00', 15, 'social', 'Points to share interest',
  'achieved', 'Points to objects and looks to caregiver.', @admin_id
),
(
  @child_id, @facility_id, '2026-06-20 11:30:00', 16, 'cognitive', 'Stacks 2 blocks',
  'not_yet', 'Trying but not consistent yet.', @admin_id
);

-- Nutrition assessment
INSERT INTO child_nutrition_assessments (
  child_id, facility_id, assessed_at, age_months, feeding_type, meals_per_day,
  appetite, nutrition_status, muac_cm, counseling_given, notes, recorded_by_user_id
) VALUES
(
  @child_id, @facility_id, '2026-03-05 09:45:00', 13, 'complementary + breastfeeding', 3,
  'good', 'normal', 14.8, 1, 'Continue diversified complementary foods.', @admin_id
),
(
  @child_id, @facility_id, '2026-06-20 11:10:00', 16, 'family foods + breastfeeding', 4,
  'good', 'normal', 15.0, 1, 'Mother advised on iron-rich foods.', @admin_id
);

-- Clinic visits
INSERT INTO child_clinic_visits (
  child_id, facility_id, visit_at, visit_type, chief_complaint, findings,
  plan, next_visit_date, notes, recorded_by_user_id
) VALUES
(
  @child_id, @facility_id, '2026-02-18 10:00:00', 'well_child', 'Routine under-5 visit',
  'Alert, afebrile, good hydration.', 'Growth plotted; next immunizations reviewed.',
  '2026-06-20', NULL, @admin_id
),
(
  @child_id, @facility_id, '2026-05-02 14:20:00', 'sick_child', 'Cough for 3 days',
  'Mild rhinitis, no chest indrawing, SpO2 normal.',
  'Supportive care; return if danger signs.', '2026-05-09', 'Mother given danger-sign card.', @admin_id
),
(
  @child_id, @facility_id, '2026-06-20 10:45:00', 'growth', 'Growth and nutrition review',
  'Weight and MUAC within normal range.', 'Continue feeding plan; measles booster due July.',
  '2026-07-29', NULL, @admin_id
);

-- Sick child assessment
INSERT INTO child_sick_assessments (
  child_id, facility_id, assessed_at, symptoms_summary, danger_signs,
  classification, severity, action_taken, referral_needed, notes, recorded_by_user_id
) VALUES
(
  @child_id, @facility_id, '2026-05-02 14:30:00',
  'Cough, runny nose, low-grade fever',
  'None',
  'Cough/cold (no pneumonia)',
  'low',
  'Paracetamol for fever; fluids; review in 7 days',
  0,
  'Caregiver understands danger signs.',
  @admin_id
),
(
  @child_id, @facility_id, '2026-01-08 16:10:00',
  'Diarrhoea for 1 day, drinking well',
  'None',
  'Some dehydration risk — supervised ORS',
  'medium',
  'ORS demonstrated; zinc prescribed',
  0,
  'Improved by next-day phone check.',
  @admin_id
);

-- Medications
INSERT INTO child_medications (
  child_id, medication_name, indication, dose_text, frequency_text,
  start_date, end_date, status, prescribed_by, notes, recorded_by_user_id
) VALUES
(
  @child_id, 'Paracetamol syrup', 'Fever', '5 ml', 'Every 6 hours as needed',
  '2026-05-02', '2026-05-05', 'completed', 'Dr. Nyasha Dube', NULL, @admin_id
),
(
  @child_id, 'Zinc sulphate', 'Diarrhoea', '20 mg', 'Once daily for 10 days',
  '2026-01-08', '2026-01-18', 'completed', 'Senga Clinic nurse', NULL, @admin_id
),
(
  @child_id, 'Vitamin A', 'Routine supplementation', '100000 IU', 'Single dose',
  '2026-02-18', '2026-02-18', 'completed', 'EPI nurse', 'Given with measles schedule review.', @admin_id
);

-- Laboratory requests
INSERT INTO child_lab_requests (
  child_id, facility_id, requested_at, test_name, reason, priority, status,
  result_summary, notes, recorded_by_user_id
) VALUES
(
  @child_id, @facility_id, '2026-01-08 16:20:00', 'Stool microscopy',
  'Persistent diarrhoea workup', 'routine', 'completed',
  'No ova or parasites seen', NULL, @admin_id
),
(
  @child_id, @facility_id, '2026-06-20 11:40:00', 'Malaria RDT',
  'Fever history in catchment area', 'urgent', 'completed',
  'Negative', NULL, @admin_id
),
(
  @child_id, @facility_id, '2026-07-10 09:00:00', 'Hb / anaemia screen',
  'Nutrition clinic follow-up', 'routine', 'requested',
  NULL, 'Awaiting phlebotomy slot.', @admin_id
);

-- Appointments
INSERT INTO child_appointments (
  child_id, facility_id, scheduled_at, appointment_type, status, purpose, notes, recorded_by_user_id
) VALUES
(
  @child_id, @facility_id, '2026-07-29 09:30:00', 'immunization', 'scheduled',
  'Measles 2nd dose', 'Bring child health card.', @admin_id
),
(
  @child_id, @facility_id, '2026-08-20 10:00:00', 'growth', 'scheduled',
  'Quarterly growth monitoring', NULL, @admin_id
),
(
  @child_id, @facility_id, '2026-05-09 11:00:00', 'follow_up', 'completed',
  'Post cough review', 'Recovered; no further action.', @admin_id
);

-- Health education
INSERT INTO child_health_education (
  child_id, facility_id, provided_at, topic, audience, method, summary,
  follow_up_needed, notes, recorded_by_user_id
) VALUES
(
  @child_id, @facility_id, '2026-02-18 10:40:00', 'Complementary feeding',
  'mother', 'demo', 'Demonstrated soft porridge enrichment with peanut butter and greens.',
  0, NULL, @admin_id
),
(
  @child_id, @facility_id, '2026-05-02 14:50:00', 'Danger signs in under-5s',
  'mother', 'verbal', 'Reviewed fast breathing, unable to drink, convulsions, lethargy.',
  0, 'Leaflet given.', @admin_id
),
(
  @child_id, @facility_id, '2026-06-20 11:50:00', 'Hand hygiene and diarrhoea prevention',
  'caregiver', 'leaflet', 'Emphasised handwashing before feeding and after toilet.',
  1, 'Check practice at next visit.', @admin_id
);
