SET NAMES utf8mb4;

-- Who actually typed a care message when staff reply on behalf of a mother.
SET @col_exists := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'care_messages'
    AND COLUMN_NAME = 'sent_by_user_id'
);
SET @sql := IF(
  @col_exists = 0,
  'ALTER TABLE care_messages
     ADD COLUMN sent_by_user_id BIGINT NULL AFTER sender_user_id,
     ADD KEY idx_care_msg_sent_by (sent_by_user_id),
     ADD CONSTRAINT fk_care_msg_sent_by FOREIGN KEY (sent_by_user_id) REFERENCES users(id) ON DELETE SET NULL',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
