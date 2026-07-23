SET NAMES utf8mb4;

-- Caregiver dispatch + nurse alert + ambulance request fields on incidents
SET @sql := (
  SELECT IF(
    EXISTS(
      SELECT 1 FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = 'incidents'
        AND COLUMN_NAME = 'assigned_caregiver_user_id'
    ),
    'SELECT 1',
    'ALTER TABLE incidents
       ADD COLUMN assigned_caregiver_user_id BIGINT NULL AFTER facility_id,
       ADD COLUMN caregiver_dispatched_at DATETIME NULL AFTER assigned_caregiver_user_id,
       ADD COLUMN nurse_notified_at DATETIME NULL AFTER caregiver_dispatched_at,
       ADD COLUMN ambulance_requested_at DATETIME NULL AFTER nurse_notified_at,
       ADD COLUMN ambulance_requested_by BIGINT NULL AFTER ambulance_requested_at,
       ADD COLUMN ambulance_notes TEXT NULL AFTER ambulance_requested_by,
       ADD COLUMN response_notes TEXT NULL AFTER ambulance_notes,
       ADD CONSTRAINT fk_inc_caregiver FOREIGN KEY (assigned_caregiver_user_id) REFERENCES users(id) ON DELETE SET NULL,
       ADD CONSTRAINT fk_inc_ambulance_by FOREIGN KEY (ambulance_requested_by) REFERENCES users(id) ON DELETE SET NULL'
  )
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

INSERT INTO permissions (code, name, description) VALUES
('incident:respond', 'Respond to incidents', 'Dispatch caregiver help, alert nurses, and request ambulance support')
ON DUPLICATE KEY UPDATE
  name = VALUES(name),
  description = VALUES(description);

INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
JOIN permissions p ON p.code IN (
  'incident:create',
  'incident:read',
  'incident:update',
  'incident:respond'
)
WHERE r.code IN ('caregiver', 'admin', 'nurse_doctor', 'employee_staff');
