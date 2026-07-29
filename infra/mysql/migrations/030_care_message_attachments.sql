SET NAMES utf8mb4;

-- Expand care message media types for images/files and keep original filename.
SET @col_type := (
  SELECT COLUMN_TYPE FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'care_messages'
    AND COLUMN_NAME = 'message_type'
  LIMIT 1
);
SET @sql := IF(
  @col_type IS NOT NULL AND @col_type NOT LIKE '%image%',
  'ALTER TABLE care_messages
     MODIFY COLUMN message_type ENUM(''text'', ''voice'', ''image'', ''file'') NOT NULL DEFAULT ''text''',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @col_name := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'care_messages'
    AND COLUMN_NAME = 'media_name'
);
SET @sql2 := IF(
  @col_name = 0,
  'ALTER TABLE care_messages
     ADD COLUMN media_name VARCHAR(255) NULL AFTER media_mime',
  'SELECT 1'
);
PREPARE stmt2 FROM @sql2;
EXECUTE stmt2;
DEALLOCATE PREPARE stmt2;
