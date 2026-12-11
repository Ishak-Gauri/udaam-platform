-- =====================================================================
-- Udaan — let imported members also log in with their OLD username
-- (members.member_username, e.g. "Udaanglobal"). Not unique on the old site,
-- so it is a plain index; login checks the password of each match.
-- MariaDB 10.4+. Safe to re-run.
-- =====================================================================

USE udaan_admin_local;

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS legacy_username VARCHAR(100) NULL AFTER legacy_user_id;

CREATE INDEX IF NOT EXISTS idx_users_legacy_username ON users (legacy_username);
