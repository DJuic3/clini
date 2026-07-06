-- Roles, permissions, and starter clinical content
SET NAMES utf8mb4;

INSERT INTO facilities (id, name, code, district, ward, address) VALUES
(1, 'Senga Clinic', 'SENGA-01', 'Gweru', 'Senga', 'Senga, Gweru, Zimbabwe')
ON DUPLICATE KEY UPDATE name = VALUES(name);

INSERT INTO roles (id, code, name, description) VALUES
(1, 'mother', 'Mother', 'Pregnant woman or mother of a child'),
(2, 'caregiver', 'Caregiver', 'Family member supporting mother or child'),
(3, 'employee_staff', 'Staff / CHW', 'Community health worker or clinic support staff'),
(4, 'nurse_doctor', 'Nurse / Doctor', 'Clinical staff who review and confirm cases'),
(5, 'admin', 'Admin', 'System and facility administrator')
ON DUPLICATE KEY UPDATE name = VALUES(name);

INSERT INTO permissions (id, code, name, description) VALUES
(1,  'profile:read_own', 'Read own profile', 'View own user profile'),
(2,  'profile:update_own', 'Update own profile', 'Edit own user profile'),
(3,  'patient:link', 'Link patient', 'Create or accept patient links'),
(4,  'patient:read_linked', 'Read linked patients', 'View linked patient records'),
(5,  'patient:read_facility', 'Read facility patients', 'View patients in own facility'),
(6,  'patient:read_all', 'Read all patients', 'View all patients'),
(7,  'encounter:create', 'Create encounter', 'Start a triage session'),
(8,  'encounter:read_own', 'Read own encounters', 'View own triage history'),
(9,  'encounter:read_linked', 'Read linked encounters', 'View linked patient triage'),
(10, 'encounter:read_facility', 'Read facility encounters', 'View facility triage sessions'),
(11, 'encounter:update_clinical', 'Update clinical encounter', 'Edit clinical notes and confirm risk'),
(12, 'risk:run', 'Run risk model', 'Execute maternal/child risk prediction'),
(13, 'risk:override', 'Override risk', 'Clinically override model recommendation'),
(14, 'referral:create', 'Create referral', 'Create a high-risk referral'),
(15, 'referral:review', 'Review referral', 'Accept or review referrals'),
(16, 'referral:close', 'Close referral', 'Close referral with outcome'),
(17, 'protocol:read', 'Read protocols', 'Read clinical protocol guidance'),
(18, 'protocol:manage', 'Manage protocols', 'Upload and version protocols'),
(19, 'user:manage', 'Manage users', 'Create and edit users'),
(20, 'role:manage', 'Manage roles', 'Edit roles and permissions'),
(21, 'facility:manage', 'Manage facilities', 'Manage clinics and wards'),
(22, 'pilot:read', 'Read pilot metrics', 'View pilot study metrics'),
(23, 'pilot:manage', 'Manage pilot', 'Configure pilot instruments'),
(24, 'model:read', 'Read models', 'View model versions'),
(25, 'model:manage', 'Manage models', 'Publish models and FL rounds'),
(26, 'fl:participate', 'Federated learning', 'Contribute federated updates'),
(27, 'audit:read', 'Read audit logs', 'View system audit logs')
ON DUPLICATE KEY UPDATE name = VALUES(name);

-- mother: 1,2,3,7,8,12,14,17
INSERT IGNORE INTO role_permissions (role_id, permission_id) VALUES
(1,1),(1,2),(1,3),(1,7),(1,8),(1,12),(1,14),(1,17);

-- caregiver: 1,2,3,4,7,8,9,12,14,17 (+ patient:create via migration 010)
INSERT IGNORE INTO role_permissions (role_id, permission_id) VALUES
(2,1),(2,2),(2,3),(2,4),(2,7),(2,8),(2,9),(2,12),(2,14),(2,17);

-- employee_staff: 1,2,3,5,7,8,10,12,14,17,22,26
INSERT IGNORE INTO role_permissions (role_id, permission_id) VALUES
(3,1),(3,2),(3,3),(3,5),(3,7),(3,8),(3,10),(3,12),(3,14),(3,17),(3,22),(3,26);

-- nurse_doctor: 1,2,3,5,7,8,10,11,12,13,14,15,16,17,22,24
INSERT IGNORE INTO role_permissions (role_id, permission_id) VALUES
(4,1),(4,2),(4,3),(4,5),(4,7),(4,8),(4,10),(4,11),(4,12),(4,13),(4,14),(4,15),(4,16),(4,17),(4,22),(4,24);

-- admin: all permissions
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT 5, id FROM permissions;

INSERT INTO protocol_documents (title, source, version_label, category, content_text) VALUES
('Maternal Danger Signs — Quick Reference', 'MOHCC', '2024.1', 'maternal',
 'Danger signs in pregnancy: severe headache, blurred vision, convulsions, vaginal bleeding, severe abdominal pain, fever, reduced fetal movements. Action: urgent referral to facility.'),
('IMNCI Under-5 Child Danger Signs', 'WHO', '2023.1', 'child_under_5',
 'Under-5 child danger signs: unable to drink/breastfeed, vomits everything, convulsions, lethargy/unconscious, chest indrawing, fast breathing, diarrhoea with dehydration signs, fever with danger signs. Action: urgent referral.'),
('Postpartum Haemorrhage Protocol', 'MOHCC', '2024.1', 'maternal',
 'PPH: heavy bleeding after birth, dizziness, pallor, rapid pulse. Immediate referral and first-aid measures per national protocol.')
ON DUPLICATE KEY UPDATE title = VALUES(title);

INSERT INTO model_versions (name, version_label, model_type, is_active, notes) VALUES
('maternal_child_risk', 'v0.1-rules', 'risk', 1, 'Rule-based starter model for offline triage')
ON DUPLICATE KEY UPDATE is_active = VALUES(is_active);
