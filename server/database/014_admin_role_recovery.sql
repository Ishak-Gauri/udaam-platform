-- =====================================================================
-- 014: (a) the only role is "admin" — no super_admin / editor;
--      (b) password recovery WITHOUT email (no SMTP):
--          the admin makes a one-time recovery code in the panel
--          (Account → Recovery code). Only its bcrypt hash is stored here.
--          "Forgot password" = username + recovery code + new password.
-- Safe to run more than once. For XAMPP MariaDB 10.4+.
-- =====================================================================
INSERT IGNORE INTO roles (name, description) VALUES ('admin', 'Admin: full access to the admin panel');
UPDATE roles SET description = 'Admin: full access to the admin panel' WHERE name = 'admin';

UPDATE admins
SET role_id = (SELECT id FROM (SELECT id FROM roles WHERE name = 'admin') r)
WHERE role_id <> (SELECT id FROM (SELECT id FROM roles WHERE name = 'admin') r2);

DELETE FROM roles WHERE name <> 'admin';

ALTER TABLE admins
  ADD COLUMN IF NOT EXISTS recovery_code_hash VARCHAR(255) NULL AFTER password_hash,
  ADD COLUMN IF NOT EXISTS recovery_code_created_at DATETIME NULL AFTER recovery_code_hash;
