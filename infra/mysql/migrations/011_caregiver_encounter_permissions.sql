-- Ensure caregivers can access encounters for linked patients.
SET NAMES utf8mb4;

INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
JOIN permissions p ON p.code IN (
  'encounter:create',
  'encounter:read_linked',
  'encounter:read_own'
)
WHERE r.code = 'caregiver';
