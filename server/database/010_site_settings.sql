-- =====================================================================
-- Udaan — website settings managed from the admin panel
-- (first one: the home page "featured session" block on /videos).
-- MariaDB 10.4+. Safe to re-run.
-- =====================================================================

USE udaan_admin_local;

CREATE TABLE IF NOT EXISTS site_settings (
  setting_key  VARCHAR(60)  NOT NULL,
  value_json   LONGTEXT     NOT NULL CHECK (JSON_VALID(value_json)),
  updated_by   INT UNSIGNED NULL,
  updated_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (setting_key),
  CONSTRAINT fk_settings_updated_by FOREIGN KEY (updated_by) REFERENCES admins (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
