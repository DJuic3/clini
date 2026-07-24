SET NAMES utf8mb4;

-- Lets users dismiss derived (non-stored) notification alerts so badges clear.
CREATE TABLE IF NOT EXISTS notification_dismissals (
  user_id BIGINT NOT NULL,
  source_key VARCHAR(120) NOT NULL,
  dismissed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, source_key),
  CONSTRAINT fk_notification_dismissals_user
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
