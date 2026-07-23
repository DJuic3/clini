SET NAMES utf8mb4;

-- Mother mobile: GBV / assistance categories, chat, and mother permissions

ALTER TABLE incidents
  MODIFY COLUMN category ENUM(
    'pregnancy_complication',
    'sickness',
    'prediction',
    'child_health',
    'other',
    'domestic_abuse',
    'assistance_request'
  ) NOT NULL;

CREATE TABLE IF NOT EXISTS care_conversations (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  mother_user_id BIGINT NOT NULL,
  caregiver_user_id BIGINT NOT NULL,
  last_message_at DATETIME NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_care_conv_mother FOREIGN KEY (mother_user_id) REFERENCES users(id),
  CONSTRAINT fk_care_conv_caregiver FOREIGN KEY (caregiver_user_id) REFERENCES users(id),
  UNIQUE KEY uq_care_conv_pair (mother_user_id, caregiver_user_id),
  KEY idx_care_conv_mother (mother_user_id),
  KEY idx_care_conv_caregiver (caregiver_user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS care_messages (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  conversation_id BIGINT NOT NULL,
  sender_user_id BIGINT NOT NULL,
  body TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_care_msg_conversation FOREIGN KEY (conversation_id) REFERENCES care_conversations(id) ON DELETE CASCADE,
  CONSTRAINT fk_care_msg_sender FOREIGN KEY (sender_user_id) REFERENCES users(id),
  KEY idx_care_msg_conversation (conversation_id, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT IGNORE INTO permissions (code, name, description) VALUES
('message:use', 'Care messaging', 'Chat between linked mothers and caregivers');

INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
JOIN permissions p ON p.code IN (
  'incident:create',
  'incident:read',
  'baby_clinic:read',
  'message:use'
)
WHERE r.code = 'mother';

INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
JOIN permissions p ON p.code = 'message:use'
WHERE r.code IN ('caregiver', 'admin', 'nurse_doctor', 'employee_staff');
