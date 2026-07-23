SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS ad_banners (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  title VARCHAR(150) NOT NULL,
  body TEXT NULL,
  image_url VARCHAR(500) NULL,
  link_url VARCHAR(500) NULL,
  cta_label VARCHAR(80) NULL,
  placement ENUM('home', 'care', 'all') NOT NULL DEFAULT 'home',
  audience ENUM('all', 'mother', 'caregiver', 'staff') NOT NULL DEFAULT 'all',
  sort_order INT NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  starts_at DATETIME NULL,
  ends_at DATETIME NULL,
  created_by_user_id BIGINT NULL,
  updated_by_user_id BIGINT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_ad_banners_active_placement (is_active, placement, sort_order),
  KEY idx_ad_banners_schedule (starts_at, ends_at),
  CONSTRAINT fk_ad_banners_created_by FOREIGN KEY (created_by_user_id) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_ad_banners_updated_by FOREIGN KEY (updated_by_user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT IGNORE INTO permissions (code, name, description) VALUES
('banner:manage', 'Manage ad banners', 'Create and update mobile ad banners');

INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
JOIN permissions p ON p.code = 'banner:manage'
WHERE r.code = 'admin';

INSERT INTO ad_banners (
  title, body, image_url, link_url, cta_label,
  placement, audience, sort_order, is_active
)
SELECT
  'Welcome to CliniVoice',
  NULL,
  'https://images.unsplash.com/photo-1576091160399-112ba8d25d1d?auto=format&fit=crop&w=1200&h=560&q=80',
  NULL,
  NULL,
  'home',
  'all',
  0,
  1
WHERE NOT EXISTS (
  SELECT 1 FROM ad_banners WHERE title = 'Welcome to CliniVoice' LIMIT 1
);
