-- Run as MySQL root once to create the app database and user.
-- Example:
--   mysql -uroot -p < infra/mysql/bootstrap.sql

CREATE DATABASE IF NOT EXISTS clini_voice_ai
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

CREATE USER IF NOT EXISTS 'clini_voice'@'localhost' IDENTIFIED BY 'clini_voice_secret';
CREATE USER IF NOT EXISTS 'clini_voice'@'%' IDENTIFIED BY 'clini_voice_secret';

GRANT ALL PRIVILEGES ON clini_voice_ai.* TO 'clini_voice'@'localhost';
GRANT ALL PRIVILEGES ON clini_voice_ai.* TO 'clini_voice'@'%';
FLUSH PRIVILEGES;
