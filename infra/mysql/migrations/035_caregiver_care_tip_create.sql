-- Allow caregivers to create Health and Child Care tips for mothers.

INSERT IGNORE INTO permissions (code, name, description) VALUES
('care_tip:create', 'Create mother care tips', 'Publish healthy-child tips for mothers from caregiver mobile');

INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
JOIN permissions p ON p.code = 'care_tip:create'
WHERE r.code = 'caregiver';
