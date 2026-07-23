SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS assistant_interactions (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  user_id BIGINT NULL,
  question TEXT NOT NULL,
  matched_id VARCHAR(120) NULL,
  score DECIMAL(10,2) NULL,
  answer_preview VARCHAR(500) NULL,
  next_action VARCHAR(500) NULL,
  red_flags_json JSON NULL,
  extracted_symptoms_json JSON NULL,
  input_source ENUM('typed', 'voice', 'api') NOT NULL DEFAULT 'typed',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  KEY idx_assistant_user_created (user_id, created_at),
  KEY idx_assistant_matched (matched_id),
  CONSTRAINT fk_assistant_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

SET @column_exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'encounters'
    AND COLUMN_NAME = 'transcript_text'
);
SET @statement := IF(
  @column_exists = 0,
  'ALTER TABLE encounters ADD COLUMN transcript_text TEXT NULL AFTER notes',
  'SELECT 1'
);
PREPARE stmt FROM @statement;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @column_exists := (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'encounters'
    AND COLUMN_NAME = 'nlp_predicted_symptoms_json'
);
SET @statement := IF(
  @column_exists = 0,
  'ALTER TABLE encounters ADD COLUMN nlp_predicted_symptoms_json JSON NULL AFTER transcript_text',
  'SELECT 1'
);
PREPARE stmt FROM @statement;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
