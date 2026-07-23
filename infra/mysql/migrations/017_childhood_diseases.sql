SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS childhood_diseases (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  code VARCHAR(40) NOT NULL,
  name VARCHAR(150) NOT NULL,
  category ENUM(
    'respiratory',
    'gastrointestinal',
    'infectious',
    'nutritional',
    'neurological',
    'skin',
    'other'
  ) NOT NULL DEFAULT 'other',
  description TEXT NULL,
  common_symptoms TEXT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_by_user_id BIGINT NULL,
  updated_by_user_id BIGINT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_childhood_diseases_code (code),
  UNIQUE KEY uq_childhood_diseases_name (name),
  KEY idx_childhood_diseases_active (is_active),
  KEY idx_childhood_diseases_category (category),
  CONSTRAINT fk_cdisease_created_by FOREIGN KEY (created_by_user_id) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_cdisease_updated_by FOREIGN KEY (updated_by_user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

SET @col_exists := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'child_sick_assessments'
    AND COLUMN_NAME = 'disease_id'
);
SET @sql := IF(
  @col_exists = 0,
  'ALTER TABLE child_sick_assessments ADD COLUMN disease_id BIGINT NULL AFTER facility_id, ADD KEY idx_csa_disease (disease_id), ADD CONSTRAINT fk_csa_disease FOREIGN KEY (disease_id) REFERENCES childhood_diseases(id) ON DELETE SET NULL',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @col_exists := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'child_past_illnesses'
    AND COLUMN_NAME = 'disease_id'
);
SET @sql := IF(
  @col_exists = 0,
  'ALTER TABLE child_past_illnesses ADD COLUMN disease_id BIGINT NULL AFTER child_id, ADD KEY idx_cpi_disease (disease_id), ADD CONSTRAINT fk_cpi_disease FOREIGN KEY (disease_id) REFERENCES childhood_diseases(id) ON DELETE SET NULL',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

INSERT INTO permissions (code, name, description) VALUES
('disease:read', 'Read childhood diseases', 'View the childhood disease reference catalog'),
('disease:manage', 'Manage childhood diseases', 'Create and update childhood disease catalog entries')
ON DUPLICATE KEY UPDATE
  name = VALUES(name),
  description = VALUES(description);

INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
JOIN permissions p ON p.code IN ('disease:read', 'disease:manage')
WHERE r.code IN ('admin', 'caregiver', 'nurse_doctor', 'employee_staff');

INSERT INTO childhood_diseases (code, name, category, description, common_symptoms, is_active) VALUES
('PNEUMONIA', 'Pneumonia', 'respiratory', 'Lower respiratory tract infection common in under-5s.', 'Cough, fast breathing, chest indrawing, fever', 1),
('URI', 'Upper respiratory infection', 'respiratory', 'Common cold and related upper airway infections.', 'Cough, runny nose, mild fever', 1),
('ASTHMA', 'Asthma / wheeze', 'respiratory', 'Recurrent wheeze or asthma exacerbation.', 'Wheeze, difficulty breathing, night cough', 1),
('DIARRHOEA', 'Diarrhoea', 'gastrointestinal', 'Acute watery or bloody diarrhoea.', 'Loose stools, dehydration risk, vomiting', 1),
('MALARIA', 'Malaria', 'infectious', 'Mosquito-borne febrile illness.', 'Fever, chills, vomiting, lethargy', 1),
('MEASLES', 'Measles', 'infectious', 'Vaccine-preventable viral illness.', 'Fever, rash, cough, conjunctivitis', 1),
('OTITIS', 'Otitis media', 'infectious', 'Middle ear infection.', 'Ear pain, fever, discharge', 1),
('MENINGITIS', 'Meningitis', 'neurological', 'Suspected CNS infection requiring urgent care.', 'Fever, stiff neck, irritability, seizures', 1),
('MALNUTRITION', 'Acute malnutrition', 'nutritional', 'Wasting or oedema related to poor nutrition.', 'Weight loss, low MUAC, oedema', 1),
('ANAEMIA', 'Anaemia', 'nutritional', 'Low haemoglobin / anaemia in children.', 'Pallor, fatigue, poor feeding', 1),
('SKIN_INF', 'Skin infection', 'skin', 'Impetigo, abscess, or other skin infections.', 'Rash, sores, swelling, fever', 1),
('UTI', 'Urinary tract infection', 'infectious', 'Suspected UTI in children.', 'Fever, dysuria, irritability', 1),
('OTHER', 'Other childhood disease', 'other', 'Use when the condition is not listed; describe in notes.', NULL, 1)
ON DUPLICATE KEY UPDATE
  name = VALUES(name),
  category = VALUES(category),
  description = VALUES(description),
  common_symptoms = VALUES(common_symptoms),
  is_active = VALUES(is_active);
