SET NAMES utf8mb4;

SET @column_exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'password_reset_tokens'
    AND COLUMN_NAME = 'delivery_channel'
);
SET @statement := IF(
  @column_exists = 0,
  'ALTER TABLE password_reset_tokens ADD COLUMN delivery_channel VARCHAR(40) NULL AFTER requested_by_user_id',
  'SELECT 1'
);
PREPARE stmt FROM @statement;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @column_exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'password_reset_tokens'
    AND COLUMN_NAME = 'delivery_status'
);
SET @statement := IF(
  @column_exists = 0,
  'ALTER TABLE password_reset_tokens ADD COLUMN delivery_status VARCHAR(40) NULL AFTER delivery_channel',
  'SELECT 1'
);
PREPARE stmt FROM @statement;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @column_exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'password_reset_tokens'
    AND COLUMN_NAME = 'delivered_at'
);
SET @statement := IF(
  @column_exists = 0,
  'ALTER TABLE password_reset_tokens ADD COLUMN delivered_at TIMESTAMP NULL AFTER delivery_status',
  'SELECT 1'
);
PREPARE stmt FROM @statement;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @column_exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'password_reset_tokens'
    AND COLUMN_NAME = 'delivery_error'
);
SET @statement := IF(
  @column_exists = 0,
  'ALTER TABLE password_reset_tokens ADD COLUMN delivery_error TEXT NULL AFTER delivered_at',
  'SELECT 1'
);
PREPARE stmt FROM @statement;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

INSERT INTO app_settings (setting_key, setting_value, description)
VALUES
  ('reset_delivery_enabled', 'false', 'Enable external password reset delivery webhook'),
  ('notification_default_filter', 'all', 'Default filter on notifications page')
ON DUPLICATE KEY UPDATE setting_key = setting_key;
