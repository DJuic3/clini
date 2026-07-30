-- Educational tips for mothers on keeping children healthy and fit.

CREATE TABLE IF NOT EXISTS mother_care_tips (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  title VARCHAR(160) NOT NULL,
  summary TEXT NULL,
  body TEXT NOT NULL,
  category ENUM(
    'nutrition',
    'hygiene',
    'growth',
    'immunization',
    'breastfeeding',
    'safety',
    'fitness',
    'other'
  ) NOT NULL DEFAULT 'other',
  audience ENUM('mother', 'caregiver', 'all') NOT NULL DEFAULT 'mother',
  image_url VARCHAR(500) NULL,
  sort_order INT NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  published_at DATETIME NULL,
  created_by_user_id BIGINT NULL,
  updated_by_user_id BIGINT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_mother_care_tips_active (is_active, sort_order, published_at),
  KEY idx_mother_care_tips_category (category),
  CONSTRAINT fk_mother_care_tips_created_by
    FOREIGN KEY (created_by_user_id) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_mother_care_tips_updated_by
    FOREIGN KEY (updated_by_user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT IGNORE INTO permissions (code, name, description) VALUES
('care_tip:manage', 'Manage mother care tips', 'Create and publish healthy-child education for mothers');

INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
JOIN permissions p ON p.code = 'care_tip:manage'
WHERE r.code = 'admin';

INSERT INTO mother_care_tips (
  title, summary, body, category, audience, sort_order, is_active, published_at
)
SELECT
  'Feed your child a balanced plate',
  'Simple everyday foods that help under-5s grow strong.',
  'Offer a mix of foods every day:\n\n• Energy foods: sadza, rice, potatoes, bread\n• Body-building foods: eggs, beans, peanut butter, milk, meat, fish\n• Protective foods: dark green leafy vegetables, carrots, fruit\n\nTips:\n• Breastfeed exclusively for the first 6 months if possible.\n• From 6 months, add soft complementary foods 2–3 times a day.\n• Wash hands with soap before preparing food and before feeding.\n• If your child refuses food, keep offering small amounts calmly — do not force.\n\nGo to the clinic if your child is not gaining weight, has persistent diarrhoea, or is too weak to eat.',
  'nutrition',
  'mother',
  0,
  1,
  NOW()
WHERE NOT EXISTS (
  SELECT 1 FROM mother_care_tips WHERE title = 'Feed your child a balanced plate' LIMIT 1
);

INSERT INTO mother_care_tips (
  title, summary, body, category, audience, sort_order, is_active, published_at
)
SELECT
  'Keep clean to prevent sickness',
  'Hygiene habits that protect babies and young children.',
  'Clean habits prevent diarrhoea, skin infections, and worms.\n\nDo this every day:\n• Wash hands with soap after toilet use, after cleaning the baby, and before feeding\n• Bathe your child regularly and keep nails short\n• Use clean water for drinking and cooking; boil water if you are unsure\n• Keep feeding cups and spoons clean and dry\n• Dispose of nappies and stool safely, away from play areas\n\nWatch for danger signs: watery diarrhoea, blood in stool, sunken eyes, or no tears when crying. Seek clinic care quickly.',
  'hygiene',
  'mother',
  1,
  1,
  NOW()
WHERE NOT EXISTS (
  SELECT 1 FROM mother_care_tips WHERE title = 'Keep clean to prevent sickness' LIMIT 1
);

INSERT INTO mother_care_tips (
  title, summary, body, category, audience, sort_order, is_active, published_at
)
SELECT
  'Help your child move and play',
  'Active play keeps children fit, happy, and developing well.',
  'Children need movement every day.\n\nIdeas by age:\n• Babies: tummy time, reaching for toys, gentle songs and touch\n• Toddlers: walking, dancing, ball play, outdoor time\n• Older under-5s: running games, skipping, helping with safe household tasks\n\nKeep it safe:\n• Supervise near roads, water, fire, and cooking areas\n• Limit long screen time; prefer play and talking together\n• Make sure your child rests and sleeps enough at night\n\nActive children usually eat and sleep better. If your child is unusually tired, breathless, or not interested in play for days, visit the clinic.',
  'fitness',
  'mother',
  2,
  1,
  NOW()
WHERE NOT EXISTS (
  SELECT 1 FROM mother_care_tips WHERE title = 'Help your child move and play' LIMIT 1
);

INSERT INTO mother_care_tips (
  title, summary, body, category, audience, sort_order, is_active, published_at
)
SELECT
  'Stay on the immunization schedule',
  'Vaccines protect children from serious diseases.',
  'Bring your child to the baby clinic for vaccines on time.\n\nRemember:\n• Keep the child health card safe and bring it to every visit\n• Mild fever after a vaccine can happen — give cool fluids and dress lightly\n• Do not skip visits even if your child looks healthy\n\nSeek urgent care if after a vaccine your child has a high fever, seizures, difficulty breathing, or becomes very floppy.\n\nAsk the nurse which vaccines are due next for your child’s age.',
  'immunization',
  'mother',
  3,
  1,
  NOW()
WHERE NOT EXISTS (
  SELECT 1 FROM mother_care_tips WHERE title = 'Stay on the immunization schedule' LIMIT 1
);
