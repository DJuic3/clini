SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS pregnancy_episodes (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  mother_user_id BIGINT NOT NULL,
  facility_id BIGINT NULL,
  status ENUM('antenatal', 'delivered', 'lost', 'closed') NOT NULL DEFAULT 'antenatal',
  lmp_date DATE NULL,
  edd_date DATE NULL,
  gestational_weeks INT NULL,
  gravida INT NULL,
  para INT NULL,
  child_id BIGINT NULL,
  notes TEXT NULL,
  delivered_at DATETIME NULL,
  created_by BIGINT NULL,
  updated_by BIGINT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_pe_mother FOREIGN KEY (mother_user_id) REFERENCES users(id),
  CONSTRAINT fk_pe_facility FOREIGN KEY (facility_id) REFERENCES facilities(id),
  CONSTRAINT fk_pe_child FOREIGN KEY (child_id) REFERENCES child_profiles(id) ON DELETE SET NULL,
  CONSTRAINT fk_pe_created_by FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_pe_updated_by FOREIGN KEY (updated_by) REFERENCES users(id) ON DELETE SET NULL,
  KEY idx_pe_mother (mother_user_id),
  KEY idx_pe_status (status),
  KEY idx_pe_child (child_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS incidents (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  category ENUM(
    'pregnancy_complication',
    'sickness',
    'prediction',
    'child_health',
    'other'
  ) NOT NULL,
  severity ENUM('low', 'medium', 'high', 'critical') NOT NULL DEFAULT 'medium',
  status ENUM('open', 'monitoring', 'resolved', 'closed') NOT NULL DEFAULT 'open',
  title VARCHAR(200) NOT NULL,
  description TEXT NULL,
  mother_user_id BIGINT NULL,
  child_id BIGINT NULL,
  pregnancy_episode_id BIGINT NULL,
  encounter_id BIGINT NULL,
  facility_id BIGINT NULL,
  predicted_from_json JSON NULL,
  occurred_at DATETIME NOT NULL,
  resolved_at DATETIME NULL,
  created_by BIGINT NULL,
  updated_by BIGINT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_inc_mother FOREIGN KEY (mother_user_id) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_inc_child FOREIGN KEY (child_id) REFERENCES child_profiles(id) ON DELETE SET NULL,
  CONSTRAINT fk_inc_pregnancy FOREIGN KEY (pregnancy_episode_id) REFERENCES pregnancy_episodes(id) ON DELETE SET NULL,
  CONSTRAINT fk_inc_encounter FOREIGN KEY (encounter_id) REFERENCES encounters(id) ON DELETE SET NULL,
  CONSTRAINT fk_inc_facility FOREIGN KEY (facility_id) REFERENCES facilities(id) ON DELETE SET NULL,
  CONSTRAINT fk_inc_created_by FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_inc_updated_by FOREIGN KEY (updated_by) REFERENCES users(id) ON DELETE SET NULL,
  KEY idx_inc_mother (mother_user_id),
  KEY idx_inc_child (child_id),
  KEY idx_inc_status (status),
  KEY idx_inc_category (category),
  KEY idx_inc_occurred (occurred_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS clinical_entries (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  mother_user_id BIGINT NOT NULL,
  pregnancy_episode_id BIGINT NULL,
  child_id BIGINT NULL,
  incident_id BIGINT NULL,
  phase ENUM('antenatal', 'intrapartum', 'postnatal', 'general') NOT NULL DEFAULT 'antenatal',
  entry_type ENUM(
    'antenatal_visit',
    'vitals',
    'sickness',
    'lab',
    'fetal_note',
    'birth_outcome',
    'newborn_check',
    'growth',
    'immunization',
    'other'
  ) NOT NULL DEFAULT 'other',
  title VARCHAR(200) NOT NULL,
  notes TEXT NULL,
  findings_json JSON NULL,
  recorded_at DATETIME NOT NULL,
  facility_id BIGINT NULL,
  created_by BIGINT NULL,
  updated_by BIGINT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_ce_mother FOREIGN KEY (mother_user_id) REFERENCES users(id),
  CONSTRAINT fk_ce_pregnancy FOREIGN KEY (pregnancy_episode_id) REFERENCES pregnancy_episodes(id) ON DELETE SET NULL,
  CONSTRAINT fk_ce_child FOREIGN KEY (child_id) REFERENCES child_profiles(id) ON DELETE SET NULL,
  CONSTRAINT fk_ce_incident FOREIGN KEY (incident_id) REFERENCES incidents(id) ON DELETE SET NULL,
  CONSTRAINT fk_ce_facility FOREIGN KEY (facility_id) REFERENCES facilities(id) ON DELETE SET NULL,
  CONSTRAINT fk_ce_created_by FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_ce_updated_by FOREIGN KEY (updated_by) REFERENCES users(id) ON DELETE SET NULL,
  KEY idx_ce_mother (mother_user_id),
  KEY idx_ce_pregnancy (pregnancy_episode_id),
  KEY idx_ce_child (child_id),
  KEY idx_ce_recorded (recorded_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT INTO permissions (code, name, description) VALUES
('incident:create', 'Create incidents', 'Create pregnancy, sickness, prediction, and child-health incidents'),
('incident:read', 'Read incidents', 'View incidents, pregnancy episodes, and clinical care entries'),
('incident:update', 'Update incidents', 'Update incident status and pregnancy care timelines')
ON DUPLICATE KEY UPDATE
  name = VALUES(name),
  description = VALUES(description);

INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
JOIN permissions p ON p.code IN ('incident:create', 'incident:read', 'incident:update')
WHERE r.code IN ('admin', 'nurse_doctor');

INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
JOIN permissions p ON p.code IN ('incident:create', 'incident:read')
WHERE r.code IN ('employee_staff');
