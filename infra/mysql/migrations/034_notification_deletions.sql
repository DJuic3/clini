-- Allow users to permanently hide derived alerts (delete), separate from mark-as-read.

SET @col_exists := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'notification_dismissals'
    AND COLUMN_NAME = 'is_deleted'
);
SET @sql := IF(
  @col_exists = 0,
  'ALTER TABLE notification_dismissals ADD COLUMN is_deleted TINYINT(1) NOT NULL DEFAULT 0 AFTER dismissed_at',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
