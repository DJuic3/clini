SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS campaigns (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  title VARCHAR(150) NOT NULL,
  summary TEXT NULL,
  category ENUM(
    'cleanup',
    'conference',
    'health_outreach',
    'community',
    'other'
  ) NOT NULL DEFAULT 'other',
  image_url VARCHAR(500) NULL,
  location VARCHAR(200) NULL,
  link_url VARCHAR(500) NULL,
  cta_label VARCHAR(80) NULL,
  audience ENUM('all', 'mother', 'caregiver', 'staff') NOT NULL DEFAULT 'all',
  sort_order INT NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  starts_at DATETIME NULL,
  ends_at DATETIME NULL,
  created_by_user_id BIGINT NULL,
  updated_by_user_id BIGINT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_campaigns_active (is_active, sort_order),
  KEY idx_campaigns_category (category),
  KEY idx_campaigns_schedule (starts_at, ends_at),
  CONSTRAINT fk_campaigns_created_by FOREIGN KEY (created_by_user_id) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_campaigns_updated_by FOREIGN KEY (updated_by_user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT IGNORE INTO permissions (code, name, description) VALUES
('campaign:manage', 'Manage campaigns', 'Create and update community campaigns');

INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
JOIN permissions p ON p.code = 'campaign:manage'
WHERE r.code = 'admin';

INSERT INTO campaigns (
  title, summary, category, image_url, location, link_url, cta_label,
  audience, sort_order, is_active, starts_at, ends_at
)
SELECT
  'Community clean-up day',
  'Join neighbours and caregivers for a clean-up around the clinic grounds.',
  'cleanup',
  'https://images.unsplash.com/photo-1618477461853-cf6ed80faba5?auto=format&fit=crop&w=1200&h=700&q=80',
  'Senga Clinic grounds',
  NULL,
  'Join clean-up',
  'all',
  0,
  1,
  DATE_ADD(CURDATE(), INTERVAL 3 DAY) + INTERVAL 9 HOUR,
  DATE_ADD(CURDATE(), INTERVAL 3 DAY) + INTERVAL 13 HOUR
WHERE NOT EXISTS (
  SELECT 1 FROM campaigns WHERE title = 'Community clean-up day' LIMIT 1
);

INSERT INTO campaigns (
  title, summary, category, image_url, location, link_url, cta_label,
  audience, sort_order, is_active, starts_at, ends_at
)
SELECT
  'Women’s health conference',
  'Talks on maternal wellness, nutrition, and family support for mothers and caregivers.',
  'conference',
  'https://images.unsplash.com/photo-1576091160550-2173dba999ef?auto=format&fit=crop&w=1200&h=700&q=80',
  'Gweru Civic Centre',
  NULL,
  'Learn more',
  'mother',
  1,
  1,
  DATE_ADD(CURDATE(), INTERVAL 10 DAY) + INTERVAL 8 HOUR,
  DATE_ADD(CURDATE(), INTERVAL 10 DAY) + INTERVAL 16 HOUR
WHERE NOT EXISTS (
  SELECT 1 FROM campaigns WHERE title = 'Women’s health conference' LIMIT 1
);
