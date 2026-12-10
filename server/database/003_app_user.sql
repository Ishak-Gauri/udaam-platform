-- =====================================================================
-- Restricted MySQL account for the Express API (do not use root in the app)
-- 1. Replace CHANGE_ME_STRONG_PASSWORD with a real password.
-- 2. Run this as root (phpMyAdmin > SQL tab, or the mysql CLI).
-- 3. Put the same username/password in server/.env (DB_USER / DB_PASSWORD).
-- =====================================================================

CREATE USER IF NOT EXISTS 'udaan_app'@'localhost' IDENTIFIED BY 'CHANGE_ME_STRONG_PASSWORD';

-- Data access only: no DROP, ALTER, CREATE, GRANT
GRANT SELECT, INSERT, UPDATE, DELETE ON udaan_admin_local.* TO 'udaan_app'@'localhost';

FLUSH PRIVILEGES;
