SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS child_developmental_milestones (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  child_id BIGINT NOT NULL,
  facility_id BIGINT NULL,
  assessed_at DATETIME NOT NULL,
  age_months INT NULL,
  domain ENUM('motor', 'language', 'social', 'cognitive', 'other') NOT NULL DEFAULT 'other',
  milestone_name VARCHAR(200) NOT NULL,
  status ENUM('achieved', 'delayed', 'not_yet', 'concern') NOT NULL DEFAULT 'achieved',
  notes TEXT NULL,
  recorded_by_user_id BIGINT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_cdm_child FOREIGN KEY (child_id) REFERENCES child_profiles(id) ON DELETE CASCADE,
  CONSTRAINT fk_cdm_facility FOREIGN KEY (facility_id) REFERENCES facilities(id) ON DELETE SET NULL,
  CONSTRAINT fk_cdm_recorded_by FOREIGN KEY (recorded_by_user_id) REFERENCES users(id) ON DELETE SET NULL,
  KEY idx_cdm_child (child_id),
  KEY idx_cdm_assessed (assessed_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS child_nutrition_assessments (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  child_id BIGINT NOT NULL,
  facility_id BIGINT NULL,
  assessed_at DATETIME NOT NULL,
  age_months INT NULL,
  feeding_type VARCHAR(100) NULL,
  meals_per_day INT NULL,
  appetite ENUM('good', 'fair', 'poor', 'unknown') NOT NULL DEFAULT 'unknown',
  nutrition_status ENUM('normal', 'at_risk', 'moderate_malnutrition', 'severe_malnutrition', 'overweight', 'unknown') NOT NULL DEFAULT 'unknown',
  muac_cm DECIMAL(5,2) NULL,
  counseling_given TINYINT(1) NOT NULL DEFAULT 0,
  notes TEXT NULL,
  recorded_by_user_id BIGINT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_cna_child FOREIGN KEY (child_id) REFERENCES child_profiles(id) ON DELETE CASCADE,
  CONSTRAINT fk_cna_facility FOREIGN KEY (facility_id) REFERENCES facilities(id) ON DELETE SET NULL,
  CONSTRAINT fk_cna_recorded_by FOREIGN KEY (recorded_by_user_id) REFERENCES users(id) ON DELETE SET NULL,
  KEY idx_cna_child (child_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS child_clinic_visits (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  child_id BIGINT NOT NULL,
  facility_id BIGINT NULL,
  visit_at DATETIME NOT NULL,
  visit_type ENUM('well_child', 'sick_child', 'follow_up', 'immunization', 'growth', 'other') NOT NULL DEFAULT 'well_child',
  chief_complaint VARCHAR(255) NULL,
  findings TEXT NULL,
  plan TEXT NULL,
  next_visit_date DATE NULL,
  notes TEXT NULL,
  recorded_by_user_id BIGINT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_ccv_child FOREIGN KEY (child_id) REFERENCES child_profiles(id) ON DELETE CASCADE,
  CONSTRAINT fk_ccv_facility FOREIGN KEY (facility_id) REFERENCES facilities(id) ON DELETE SET NULL,
  CONSTRAINT fk_ccv_recorded_by FOREIGN KEY (recorded_by_user_id) REFERENCES users(id) ON DELETE SET NULL,
  KEY idx_ccv_child (child_id),
  KEY idx_ccv_visit (visit_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS child_sick_assessments (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  child_id BIGINT NOT NULL,
  facility_id BIGINT NULL,
  assessed_at DATETIME NOT NULL,
  symptoms_summary TEXT NULL,
  danger_signs TEXT NULL,
  classification VARCHAR(150) NULL,
  severity ENUM('low', 'medium', 'high', 'critical') NOT NULL DEFAULT 'medium',
  action_taken TEXT NULL,
  referral_needed TINYINT(1) NOT NULL DEFAULT 0,
  notes TEXT NULL,
  recorded_by_user_id BIGINT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_csa_child FOREIGN KEY (child_id) REFERENCES child_profiles(id) ON DELETE CASCADE,
  CONSTRAINT fk_csa_facility FOREIGN KEY (facility_id) REFERENCES facilities(id) ON DELETE SET NULL,
  CONSTRAINT fk_csa_recorded_by FOREIGN KEY (recorded_by_user_id) REFERENCES users(id) ON DELETE SET NULL,
  KEY idx_csa_child (child_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS child_lab_requests (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  child_id BIGINT NOT NULL,
  facility_id BIGINT NULL,
  requested_at DATETIME NOT NULL,
  test_name VARCHAR(200) NOT NULL,
  reason TEXT NULL,
  priority ENUM('routine', 'urgent', 'stat') NOT NULL DEFAULT 'routine',
  status ENUM('requested', 'collected', 'completed', 'cancelled') NOT NULL DEFAULT 'requested',
  result_summary TEXT NULL,
  notes TEXT NULL,
  recorded_by_user_id BIGINT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_clr_child FOREIGN KEY (child_id) REFERENCES child_profiles(id) ON DELETE CASCADE,
  CONSTRAINT fk_clr_facility FOREIGN KEY (facility_id) REFERENCES facilities(id) ON DELETE SET NULL,
  CONSTRAINT fk_clr_recorded_by FOREIGN KEY (recorded_by_user_id) REFERENCES users(id) ON DELETE SET NULL,
  KEY idx_clr_child (child_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS child_appointments (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  child_id BIGINT NOT NULL,
  facility_id BIGINT NULL,
  scheduled_at DATETIME NOT NULL,
  appointment_type ENUM('clinic', 'immunization', 'growth', 'follow_up', 'lab', 'other') NOT NULL DEFAULT 'clinic',
  status ENUM('scheduled', 'completed', 'missed', 'cancelled', 'rescheduled') NOT NULL DEFAULT 'scheduled',
  purpose VARCHAR(255) NULL,
  notes TEXT NULL,
  recorded_by_user_id BIGINT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_ca_child FOREIGN KEY (child_id) REFERENCES child_profiles(id) ON DELETE CASCADE,
  CONSTRAINT fk_ca_facility FOREIGN KEY (facility_id) REFERENCES facilities(id) ON DELETE SET NULL,
  CONSTRAINT fk_ca_recorded_by FOREIGN KEY (recorded_by_user_id) REFERENCES users(id) ON DELETE SET NULL,
  KEY idx_ca_child (child_id),
  KEY idx_ca_scheduled (scheduled_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS child_health_education (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  child_id BIGINT NOT NULL,
  facility_id BIGINT NULL,
  provided_at DATETIME NOT NULL,
  topic VARCHAR(200) NOT NULL,
  audience ENUM('mother', 'caregiver', 'family', 'other') NOT NULL DEFAULT 'mother',
  method ENUM('verbal', 'leaflet', 'demo', 'group', 'other') NOT NULL DEFAULT 'verbal',
  summary TEXT NULL,
  follow_up_needed TINYINT(1) NOT NULL DEFAULT 0,
  notes TEXT NULL,
  recorded_by_user_id BIGINT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_che_child FOREIGN KEY (child_id) REFERENCES child_profiles(id) ON DELETE CASCADE,
  CONSTRAINT fk_che_facility FOREIGN KEY (facility_id) REFERENCES facilities(id) ON DELETE SET NULL,
  CONSTRAINT fk_che_recorded_by FOREIGN KEY (recorded_by_user_id) REFERENCES users(id) ON DELETE SET NULL,
  KEY idx_che_child (child_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT INTO permissions (code, name, description) VALUES
('baby_clinic:read', 'Read baby clinic', 'View baby clinic child records and clinic sections'),
('baby_clinic:manage', 'Manage baby clinic', 'Create and update baby clinic child health records')
ON DUPLICATE KEY UPDATE
  name = VALUES(name),
  description = VALUES(description);

INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
JOIN permissions p ON p.code IN ('baby_clinic:read', 'baby_clinic:manage')
WHERE r.code IN ('admin', 'caregiver', 'nurse_doctor', 'employee_staff');
