-- =====================================================================
-- Udaan — columns used when importing the old site's database (udaan_udaan)
-- MariaDB 10.4+. Safe to re-run. Nothing is dropped or deleted.
--
--   users.legacy_user_id        old members.member_user_id (links the two rows)
--   users.legacy_password       old password hash when it is NOT bcrypt (md5/sha1/sha256).
--                               Checked once at login, then replaced by bcrypt and cleared.
--   users.legacy_password_algo  'md5' | 'sha1' | 'sha256'
--   categories.legacy_package_id  old investment_packages.id (package -> course)
-- =====================================================================

USE udaan_admin_local;

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS legacy_user_id VARCHAR(100) NULL AFTER id,
  ADD COLUMN IF NOT EXISTS legacy_password VARCHAR(255) NULL AFTER password_hash,
  ADD COLUMN IF NOT EXISTS legacy_password_algo VARCHAR(10) NULL AFTER legacy_password;

CREATE UNIQUE INDEX IF NOT EXISTS uq_users_legacy_user_id ON users (legacy_user_id);

ALTER TABLE categories
  ADD COLUMN IF NOT EXISTS legacy_package_id INT NULL AFTER id;

CREATE UNIQUE INDEX IF NOT EXISTS uq_categories_legacy_package ON categories (legacy_package_id);
