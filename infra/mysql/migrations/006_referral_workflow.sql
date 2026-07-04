SET NAMES utf8mb4;

SET @column_exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'referrals'
    AND COLUMN_NAME = 'assigned_to_user_id'
);
SET @statement := IF(
  @column_exists = 0,
  'ALTER TABLE referrals ADD COLUMN assigned_to_user_id BIGINT NULL AFTER reviewed_by',
  'SELECT 1'
);
PREPARE stmt FROM @statement;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @column_exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'referrals'
    AND COLUMN_NAME = 'transfer_facility_id'
);
SET @statement := IF(
  @column_exists = 0,
  'ALTER TABLE referrals ADD COLUMN transfer_facility_id BIGINT NULL AFTER facility_id',
  'SELECT 1'
);
PREPARE stmt FROM @statement;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @column_exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'referrals'
    AND COLUMN_NAME = 'follow_up_at'
);
SET @statement := IF(
  @column_exists = 0,
  'ALTER TABLE referrals ADD COLUMN follow_up_at TIMESTAMP NULL AFTER reviewed_at',
  'SELECT 1'
);
PREPARE stmt FROM @statement;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @column_exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'referrals'
    AND COLUMN_NAME = 'escalated_at'
);
SET @statement := IF(
  @column_exists = 0,
  'ALTER TABLE referrals ADD COLUMN escalated_at TIMESTAMP NULL AFTER follow_up_at',
  'SELECT 1'
);
PREPARE stmt FROM @statement;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @column_exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'referrals'
    AND COLUMN_NAME = 'escalation_reason'
);
SET @statement := IF(
  @column_exists = 0,
  'ALTER TABLE referrals ADD COLUMN escalation_reason TEXT NULL AFTER escalated_at',
  'SELECT 1'
);
PREPARE stmt FROM @statement;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @column_exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'referrals'
    AND COLUMN_NAME = 'workflow_notes'
);
SET @statement := IF(
  @column_exists = 0,
  'ALTER TABLE referrals ADD COLUMN workflow_notes TEXT NULL AFTER escalation_reason',
  'SELECT 1'
);
PREPARE stmt FROM @statement;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @fk_exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'referrals'
    AND CONSTRAINT_NAME = 'fk_ref_assigned_to'
);
SET @statement := IF(
  @fk_exists = 0,
  'ALTER TABLE referrals ADD CONSTRAINT fk_ref_assigned_to FOREIGN KEY (assigned_to_user_id) REFERENCES users(id) ON DELETE SET NULL',
  'SELECT 1'
);
PREPARE stmt FROM @statement;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @fk_exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'referrals'
    AND CONSTRAINT_NAME = 'fk_ref_transfer_facility'
);
SET @statement := IF(
  @fk_exists = 0,
  'ALTER TABLE referrals ADD CONSTRAINT fk_ref_transfer_facility FOREIGN KEY (transfer_facility_id) REFERENCES facilities(id) ON DELETE SET NULL',
  'SELECT 1'
);
PREPARE stmt FROM @statement;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @index_exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'referrals'
    AND INDEX_NAME = 'idx_referrals_workflow'
);
SET @statement := IF(
  @index_exists = 0,
  'CREATE INDEX idx_referrals_workflow ON referrals (assigned_to_user_id, follow_up_at, escalated_at)',
  'SELECT 1'
);
PREPARE stmt FROM @statement;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
