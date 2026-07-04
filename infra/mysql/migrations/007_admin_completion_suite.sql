SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  user_id BIGINT NOT NULL,
  token_hash CHAR(64) NOT NULL,
  requested_by_user_id BIGINT NULL,
  expires_at TIMESTAMP NOT NULL,
  used_at TIMESTAMP NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_password_reset_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_password_reset_requested_by FOREIGN KEY (requested_by_user_id) REFERENCES users(id) ON DELETE SET NULL,
  UNIQUE KEY uq_password_reset_token_hash (token_hash),
  KEY idx_password_reset_user_active (user_id, used_at, expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS app_settings (
  setting_key VARCHAR(100) PRIMARY KEY,
  setting_value TEXT NULL,
  description VARCHAR(255) NULL,
  updated_by_user_id BIGINT NULL,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_app_settings_updated_by FOREIGN KEY (updated_by_user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS notifications (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  user_id BIGINT NULL,
  notification_type VARCHAR(80) NOT NULL,
  title VARCHAR(150) NOT NULL,
  message TEXT NULL,
  resource_type VARCHAR(60) NULL,
  resource_id BIGINT NULL,
  severity ENUM('info', 'warning', 'critical') NOT NULL DEFAULT 'info',
  read_at TIMESTAMP NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_notifications_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  KEY idx_notifications_user_read (user_id, read_at, created_at),
  KEY idx_notifications_resource (resource_type, resource_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT INTO app_settings (setting_key, setting_value, description)
VALUES
  ('system_name', 'CliniVoice AI', 'Display name used in admin pages'),
  ('support_contact', 'Contact your administrator', 'Support contact text for users'),
  ('password_policy_hint', 'Use at least 8 characters and avoid the default password.', 'Password policy hint'),
  ('notifications_enabled', 'true', 'Enable in-app notifications')
ON DUPLICATE KEY UPDATE setting_key = setting_key;

SET @column_exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'child_profiles'
    AND COLUMN_NAME = 'profile_confirmed_at'
);
SET @statement := IF(
  @column_exists = 0,
  'ALTER TABLE child_profiles ADD COLUMN profile_confirmed_at TIMESTAMP NULL AFTER is_active',
  'SELECT 1'
);
PREPARE stmt FROM @statement;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
