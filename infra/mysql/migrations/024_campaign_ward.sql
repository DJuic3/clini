SET NAMES utf8mb4;

-- Optional ward scoping for campaigns / ward functions
SET @col_exists := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'campaigns'
    AND COLUMN_NAME = 'ward_id'
);
SET @sql := IF(
  @col_exists = 0,
  'ALTER TABLE campaigns ADD COLUMN ward_id BIGINT NULL AFTER audience, ADD KEY idx_campaigns_ward (ward_id), ADD CONSTRAINT fk_campaigns_ward FOREIGN KEY (ward_id) REFERENCES wards(id) ON DELETE SET NULL',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- Attach demo clean-up campaign to the demo mother's ward when possible
UPDATE campaigns c
JOIN users u ON u.email = 'mother@clinivoice.local' AND u.ward_id IS NOT NULL
SET c.ward_id = u.ward_id
WHERE c.title = 'Community clean-up day'
  AND c.ward_id IS NULL;
