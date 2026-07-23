SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS wards (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  facility_id BIGINT NOT NULL,
  name VARCHAR(120) NOT NULL,
  code VARCHAR(50) NULL,
  description VARCHAR(255) NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_wards_facility FOREIGN KEY (facility_id) REFERENCES facilities(id) ON DELETE CASCADE,
  UNIQUE KEY uq_wards_facility_name (facility_id, name),
  UNIQUE KEY uq_wards_facility_code (facility_id, code),
  KEY idx_wards_facility (facility_id),
  KEY idx_wards_active (is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS caregiver_wards (
  user_id BIGINT NOT NULL,
  ward_id BIGINT NOT NULL,
  assigned_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  assigned_by_user_id BIGINT NULL,
  PRIMARY KEY (user_id, ward_id),
  CONSTRAINT fk_cw_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_cw_ward FOREIGN KEY (ward_id) REFERENCES wards(id) ON DELETE CASCADE,
  CONSTRAINT fk_cw_assigned_by FOREIGN KEY (assigned_by_user_id) REFERENCES users(id) ON DELETE SET NULL,
  KEY idx_cw_ward (ward_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

SET @col_exists := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'users'
    AND COLUMN_NAME = 'ward_id'
);
SET @sql := IF(
  @col_exists = 0,
  'ALTER TABLE users ADD COLUMN ward_id BIGINT NULL AFTER facility_id, ADD KEY idx_users_ward (ward_id), ADD CONSTRAINT fk_users_ward FOREIGN KEY (ward_id) REFERENCES wards(id) ON DELETE SET NULL',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @col_exists := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'child_profiles'
    AND COLUMN_NAME = 'ward_id'
);
SET @sql := IF(
  @col_exists = 0,
  'ALTER TABLE child_profiles ADD COLUMN ward_id BIGINT NULL AFTER facility_id, ADD KEY idx_child_profiles_ward (ward_id), ADD CONSTRAINT fk_child_profiles_ward FOREIGN KEY (ward_id) REFERENCES wards(id) ON DELETE SET NULL',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

INSERT INTO permissions (code, name, description) VALUES
('ward:read', 'Read wards', 'View facility wards and assignments'),
('ward:manage', 'Manage wards', 'Create and update wards and caregiver ward assignments')
ON DUPLICATE KEY UPDATE
  name = VALUES(name),
  description = VALUES(description);

INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
JOIN permissions p ON p.code IN ('ward:read', 'ward:manage')
WHERE r.code IN ('admin', 'nurse_doctor', 'employee_staff');

INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
JOIN permissions p ON p.code = 'ward:read'
WHERE r.code IN ('caregiver');

-- Seed one ward per facility from existing free-text facility.ward, else default
INSERT INTO wards (facility_id, name, code, description, is_active)
SELECT
  f.id,
  COALESCE(NULLIF(TRIM(f.ward), ''), CONCAT(f.name, ' Ward 1')),
  CONCAT(f.code, '-W1'),
  'Seeded ward for facility coverage',
  1
FROM facilities f
WHERE NOT EXISTS (
  SELECT 1 FROM wards w WHERE w.facility_id = f.id
);

-- Assign demo caregiver to all wards at their facility
INSERT IGNORE INTO caregiver_wards (user_id, ward_id, assigned_by_user_id)
SELECT u.id, w.id, a.id
FROM users u
JOIN user_roles ur ON ur.user_id = u.id
JOIN roles r ON r.id = ur.role_id AND r.code = 'caregiver'
JOIN wards w ON w.facility_id = u.facility_id AND w.is_active = 1
LEFT JOIN users a ON a.email = 'admin@clinivoice.local'
WHERE u.email = 'caregiver@clinivoice.local';

-- Place demo mother into first ward at her facility
UPDATE users u
JOIN wards w ON w.facility_id = COALESCE(u.facility_id, 1) AND w.is_active = 1
SET u.ward_id = (
  SELECT w2.id FROM wards w2
  WHERE w2.facility_id = COALESCE(u.facility_id, 1) AND w2.is_active = 1
  ORDER BY w2.id ASC
  LIMIT 1
)
WHERE u.email = 'mother@clinivoice.local'
  AND u.ward_id IS NULL;

-- Align child profiles linked to mothers with the mother's ward
UPDATE child_profiles cp
JOIN users u ON u.id = cp.patient_user_id
SET cp.ward_id = u.ward_id,
    cp.facility_id = COALESCE(cp.facility_id, u.facility_id)
WHERE u.ward_id IS NOT NULL
  AND (cp.ward_id IS NULL OR cp.ward_id <> u.ward_id);
