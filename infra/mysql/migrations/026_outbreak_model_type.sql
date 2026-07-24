SET NAMES utf8mb4;

-- Allow registering outbreak early-warning models alongside risk/nlp/embedding.
ALTER TABLE model_versions
  MODIFY COLUMN model_type ENUM('risk', 'nlp', 'embedding', 'outbreak') NOT NULL DEFAULT 'risk';

INSERT INTO model_versions (name, version_label, model_type, is_active, notes)
SELECT
  'child_disease_outbreak',
  'v0.1-rules',
  'outbreak',
  1,
  'Rules-based early warning from child sick assessments by disease, clinic, and week. Alerts when recent cases rise above the usual baseline.'
WHERE NOT EXISTS (
  SELECT 1 FROM model_versions
  WHERE name = 'child_disease_outbreak' AND version_label = 'v0.1-rules'
);
