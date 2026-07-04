-- CliniVoice AI schema
SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

CREATE TABLE IF NOT EXISTS facilities (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  name VARCHAR(150) NOT NULL,
  code VARCHAR(50) NOT NULL UNIQUE,
  district VARCHAR(100) NOT NULL DEFAULT 'Gweru',
  ward VARCHAR(100) NULL,
  address VARCHAR(255) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS roles (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  code VARCHAR(50) NOT NULL UNIQUE,
  name VARCHAR(100) NOT NULL,
  description VARCHAR(255) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS permissions (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  code VARCHAR(100) NOT NULL UNIQUE,
  name VARCHAR(150) NOT NULL,
  description VARCHAR(255) NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS role_permissions (
  role_id BIGINT NOT NULL,
  permission_id BIGINT NOT NULL,
  PRIMARY KEY (role_id, permission_id),
  CONSTRAINT fk_rp_role FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE,
  CONSTRAINT fk_rp_permission FOREIGN KEY (permission_id) REFERENCES permissions(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS users (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  full_name VARCHAR(150) NOT NULL,
  phone VARCHAR(30) NULL UNIQUE,
  email VARCHAR(150) NULL UNIQUE,
  password_hash VARCHAR(255) NULL,
  pin_hash VARCHAR(255) NULL,
  facility_id BIGINT NULL,
  language_pref VARCHAR(20) NOT NULL DEFAULT 'en',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  must_change_password TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_users_facility FOREIGN KEY (facility_id) REFERENCES facilities(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS user_roles (
  user_id BIGINT NOT NULL,
  role_id BIGINT NOT NULL,
  assigned_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  assigned_by BIGINT NULL,
  PRIMARY KEY (user_id, role_id),
  CONSTRAINT fk_ur_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_ur_role FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE,
  CONSTRAINT fk_ur_assigned_by FOREIGN KEY (assigned_by) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS patient_links (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  patient_user_id BIGINT NOT NULL,
  linked_user_id BIGINT NOT NULL,
  relationship VARCHAR(50) NULL,
  status ENUM('pending', 'active', 'revoked') NOT NULL DEFAULT 'pending',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_pl_patient FOREIGN KEY (patient_user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_pl_linked FOREIGN KEY (linked_user_id) REFERENCES users(id) ON DELETE CASCADE,
  UNIQUE KEY uq_patient_link (patient_user_id, linked_user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS encounters (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  patient_user_id BIGINT NOT NULL,
  created_by BIGINT NOT NULL,
  facility_id BIGINT NULL,
  encounter_type ENUM('maternal', 'child', 'general') NOT NULL DEFAULT 'maternal',
  input_mode ENUM('voice', 'form', 'mixed') NOT NULL DEFAULT 'form',
  symptoms_json JSON NULL,
  notes TEXT NULL,
  status ENUM('open', 'completed', 'referred') NOT NULL DEFAULT 'open',
  started_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  completed_at TIMESTAMP NULL,
  CONSTRAINT fk_enc_patient FOREIGN KEY (patient_user_id) REFERENCES users(id),
  CONSTRAINT fk_enc_creator FOREIGN KEY (created_by) REFERENCES users(id),
  CONSTRAINT fk_enc_facility FOREIGN KEY (facility_id) REFERENCES facilities(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS risk_scores (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  encounter_id BIGINT NOT NULL,
  model_version VARCHAR(50) NOT NULL DEFAULT 'v0.1-rules',
  risk_level ENUM('low', 'medium', 'high') NOT NULL,
  score DECIMAL(5,4) NOT NULL,
  recommended_action ENUM('home_care', 'observe', 'refer') NOT NULL,
  features_json JSON NULL,
  rationale TEXT NULL,
  overridden TINYINT(1) NOT NULL DEFAULT 0,
  override_by BIGINT NULL,
  override_reason TEXT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_rs_encounter FOREIGN KEY (encounter_id) REFERENCES encounters(id) ON DELETE CASCADE,
  CONSTRAINT fk_rs_override_by FOREIGN KEY (override_by) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS referrals (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  encounter_id BIGINT NOT NULL,
  created_by BIGINT NOT NULL,
  facility_id BIGINT NULL,
  priority ENUM('routine', 'urgent', 'emergency') NOT NULL DEFAULT 'urgent',
  reason TEXT NOT NULL,
  status ENUM('pending', 'accepted', 'in_transit', 'completed', 'cancelled') NOT NULL DEFAULT 'pending',
  reviewed_by BIGINT NULL,
  outcome_notes TEXT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  reviewed_at TIMESTAMP NULL,
  closed_at TIMESTAMP NULL,
  CONSTRAINT fk_ref_encounter FOREIGN KEY (encounter_id) REFERENCES encounters(id),
  CONSTRAINT fk_ref_creator FOREIGN KEY (created_by) REFERENCES users(id),
  CONSTRAINT fk_ref_facility FOREIGN KEY (facility_id) REFERENCES facilities(id),
  CONSTRAINT fk_ref_reviewer FOREIGN KEY (reviewed_by) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS protocol_documents (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  title VARCHAR(255) NOT NULL,
  source ENUM('WHO', 'MOHCC', 'OTHER') NOT NULL DEFAULT 'MOHCC',
  version_label VARCHAR(50) NOT NULL,
  category VARCHAR(100) NULL,
  file_path VARCHAR(500) NULL,
  content_text MEDIUMTEXT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS model_versions (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  name VARCHAR(100) NOT NULL,
  version_label VARCHAR(50) NOT NULL,
  model_type ENUM('risk', 'nlp', 'embedding') NOT NULL DEFAULT 'risk',
  artifact_path VARCHAR(500) NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 0,
  notes TEXT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_model_version (name, version_label)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS fl_rounds (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  model_version_id BIGINT NULL,
  round_number INT NOT NULL,
  participants INT NOT NULL DEFAULT 0,
  status ENUM('pending', 'aggregating', 'completed', 'failed') NOT NULL DEFAULT 'pending',
  metrics_json JSON NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  completed_at TIMESTAMP NULL,
  CONSTRAINT fk_fl_model FOREIGN KEY (model_version_id) REFERENCES model_versions(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS pilot_metrics (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  user_id BIGINT NOT NULL,
  encounter_id BIGINT NULL,
  metric_type ENUM('triage_time_sec', 'referral_accuracy', 'satisfaction', 'voice_success') NOT NULL,
  metric_value DECIMAL(10,4) NOT NULL,
  notes VARCHAR(255) NULL,
  recorded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_pm_user FOREIGN KEY (user_id) REFERENCES users(id),
  CONSTRAINT fk_pm_encounter FOREIGN KEY (encounter_id) REFERENCES encounters(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS audit_logs (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  user_id BIGINT NULL,
  action VARCHAR(100) NOT NULL,
  resource_type VARCHAR(50) NULL,
  resource_id BIGINT NULL,
  metadata_json JSON NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_audit_user FOREIGN KEY (user_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

SET FOREIGN_KEY_CHECKS = 1;
