SET NAMES utf8mb4;

-- Voice notes on care chat messages
SET @col_exists := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'care_messages'
    AND COLUMN_NAME = 'message_type'
);
SET @sql := IF(
  @col_exists = 0,
  'ALTER TABLE care_messages
     ADD COLUMN message_type ENUM(''text'', ''voice'') NOT NULL DEFAULT ''text'' AFTER body,
     ADD COLUMN media_path VARCHAR(500) NULL AFTER message_type,
     ADD COLUMN media_mime VARCHAR(100) NULL AFTER media_path,
     ADD COLUMN duration_ms INT NULL AFTER media_mime',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
