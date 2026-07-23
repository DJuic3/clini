SET NAMES utf8mb4;

-- Clinician-labeled outcomes for supervised risk-model training / evaluation.
CREATE TABLE IF NOT EXISTS encounter_outcomes (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  encounter_id BIGINT NOT NULL,
  referral_id BIGINT NULL,
  model_risk_level ENUM('low', 'medium', 'high') NOT NULL,
  clinician_risk_level ENUM('low', 'medium', 'high') NOT NULL,
  final_disposition ENUM(
    'home_care',
    'observe',
    'refer',
    'admit',
    'discharged_home',
    'other'
  ) NOT NULL,
  outcome_source ENUM('clinician', 'facility', 'followup') NOT NULL DEFAULT 'clinician',
  recorded_by BIGINT NOT NULL,
  notes TEXT NULL,
  recorded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_encounter_outcome (encounter_id),
  KEY idx_outcome_referral (referral_id),
  KEY idx_outcome_clinician_risk (clinician_risk_level),
  CONSTRAINT fk_eo_encounter FOREIGN KEY (encounter_id) REFERENCES encounters(id) ON DELETE CASCADE,
  CONSTRAINT fk_eo_referral FOREIGN KEY (referral_id) REFERENCES referrals(id) ON DELETE SET NULL,
  CONSTRAINT fk_eo_recorder FOREIGN KEY (recorded_by) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

SET @column_exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'risk_scores'
    AND COLUMN_NAME = 'override_risk_level'
);
SET @statement := IF(
  @column_exists = 0,
  'ALTER TABLE risk_scores ADD COLUMN override_risk_level ENUM(''low'', ''medium'', ''high'') NULL AFTER override_reason',
  'SELECT 1'
);
PREPARE stmt FROM @statement;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- Backfill labels for already-reviewed referrals that have a risk score.
INSERT INTO encounter_outcomes
  (encounter_id, referral_id, model_risk_level, clinician_risk_level,
   final_disposition, outcome_source, recorded_by, notes)
SELECT
  r.encounter_id,
  r.id,
  rs.risk_level,
  COALESCE(rs.override_risk_level, rs.risk_level),
  CASE
    WHEN r.status = 'cancelled' THEN 'other'
    WHEN rs.recommended_action = 'home_care' THEN 'home_care'
    WHEN rs.recommended_action = 'observe' THEN 'observe'
    WHEN r.status = 'completed' THEN 'admit'
    ELSE 'refer'
  END,
  'clinician',
  COALESCE(r.reviewed_by, r.created_by),
  r.outcome_notes
FROM referrals r
JOIN risk_scores rs ON rs.encounter_id = r.encounter_id
WHERE r.reviewed_at IS NOT NULL
ON DUPLICATE KEY UPDATE notes = VALUES(notes);
