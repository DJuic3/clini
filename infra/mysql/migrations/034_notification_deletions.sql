-- Allow users to permanently hide derived alerts (delete), separate from mark-as-read.

ALTER TABLE notification_dismissals
  ADD COLUMN is_deleted TINYINT(1) NOT NULL DEFAULT 0 AFTER dismissed_at;
