SET NAMES utf8mb4;

INSERT INTO permissions (code, name, description) VALUES
('patient:create', 'Create patients', 'Register mothers and child profiles')
ON DUPLICATE KEY UPDATE
  name = VALUES(name),
  description = VALUES(description);

INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
JOIN permissions p ON p.code = 'patient:create'
WHERE r.code = 'caregiver';
