-- =====================================================================
-- Udaan Admin — schema for database `udaan_admin_local`
-- Works on XAMPP (MariaDB 10.4+) and MySQL 8.
-- Safe to re-run: every table uses CREATE TABLE IF NOT EXISTS.
-- Nothing here drops or deletes data.
-- =====================================================================

USE udaan_admin_local;

SET NAMES utf8mb4;

-- ---------------------------------------------------------------------
-- Roles
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS roles (
  id          TINYINT UNSIGNED NOT NULL AUTO_INCREMENT,
  name        VARCHAR(50)  NOT NULL,
  description VARCHAR(255) NULL,
  created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_roles_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- Admin users (only these accounts can enter the admin panel)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS admins (
  id             INT UNSIGNED     NOT NULL AUTO_INCREMENT,
  name           VARCHAR(120)     NOT NULL,
  username       VARCHAR(60)      NOT NULL,
  email          VARCHAR(190)     NOT NULL,
  password_hash  VARCHAR(255)     NOT NULL,
  role_id        TINYINT UNSIGNED NOT NULL,
  status         ENUM('active','inactive') NOT NULL DEFAULT 'active',
  last_login_at  DATETIME         NULL,
  created_at     DATETIME         NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     DATETIME         NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_admins_username (username),
  UNIQUE KEY uq_admins_email (email),
  KEY idx_admins_role (role_id),
  CONSTRAINT fk_admins_role FOREIGN KEY (role_id) REFERENCES roles (id)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- Refresh tokens (only a SHA-256 hash of the token is stored)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS refresh_tokens (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  admin_id    INT UNSIGNED    NOT NULL,
  token_hash  CHAR(64)        NOT NULL,
  expires_at  DATETIME        NOT NULL,
  revoked_at  DATETIME        NULL,
  user_agent  VARCHAR(255)    NULL,
  ip_address  VARCHAR(45)     NULL,
  created_at  DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_refresh_token_hash (token_hash),
  KEY idx_refresh_admin (admin_id),
  KEY idx_refresh_expires (expires_at),
  CONSTRAINT fk_refresh_admin FOREIGN KEY (admin_id) REFERENCES admins (id)
    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- Password reset tokens (hash only, single use, short expiry)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  admin_id    INT UNSIGNED    NOT NULL,
  token_hash  CHAR(64)        NOT NULL,
  expires_at  DATETIME        NOT NULL,
  used_at     DATETIME        NULL,
  created_at  DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_reset_token_hash (token_hash),
  KEY idx_reset_admin (admin_id),
  CONSTRAINT fk_reset_admin FOREIGN KEY (admin_id) REFERENCES admins (id)
    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- Categories
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS categories (
  id            INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  name          VARCHAR(120)  NOT NULL,
  slug          VARCHAR(140)  NOT NULL,
  description   VARCHAR(500)  NULL,
  -- Text for the category page hero
  hero_title_1  VARCHAR(120)  NULL,
  hero_title_2  VARCHAR(120)  NULL,
  hero_blurb    VARCHAR(255)  NULL,
  hero_level    VARCHAR(80)   NULL,
  featured_video_id INT UNSIGNED NULL,
  is_active     TINYINT(1)    NOT NULL DEFAULT 1,
  sort_order    SMALLINT      NOT NULL DEFAULT 0,
  created_by    INT UNSIGNED  NULL,
  created_at    DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_categories_slug (slug),
  UNIQUE KEY uq_categories_name (name),
  KEY idx_categories_active_sort (is_active, sort_order),
  CONSTRAINT fk_categories_created_by FOREIGN KEY (created_by) REFERENCES admins (id)
    ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- Videos (files live in storage; only paths + metadata are stored here)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS videos (
  id              INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  category_id     INT UNSIGNED  NOT NULL,
  title           VARCHAR(200)  NOT NULL,
  slug            VARCHAR(220)  NOT NULL,
  description     TEXT          NULL,
  topic           VARCHAR(80)   NULL,
  duration_sec    INT UNSIGNED  NOT NULL DEFAULT 0,
  video_path      VARCHAR(500)  NULL,
  thumbnail_path  VARCHAR(500)  NULL,
  file_size_bytes BIGINT UNSIGNED NULL,
  mime_type       VARCHAR(100)  NULL,
  status          ENUM('draft','published') NOT NULL DEFAULT 'draft',
  published_at    DATETIME      NULL,
  created_by      INT UNSIGNED  NULL,
  created_at      DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_videos_slug (slug),
  KEY idx_videos_category_status (category_id, status),
  KEY idx_videos_status_published (status, published_at),
  CONSTRAINT fk_videos_category FOREIGN KEY (category_id) REFERENCES categories (id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_videos_created_by FOREIGN KEY (created_by) REFERENCES admins (id)
    ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Category -> featured video (added after `videos` exists)
SET @fk_exists := (
  SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS
  WHERE CONSTRAINT_SCHEMA = DATABASE()
    AND TABLE_NAME = 'categories'
    AND CONSTRAINT_NAME = 'fk_categories_featured_video'
);
SET @sql := IF(@fk_exists = 0,
  'ALTER TABLE categories ADD CONSTRAINT fk_categories_featured_video FOREIGN KEY (featured_video_id) REFERENCES videos (id) ON DELETE SET NULL',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- ---------------------------------------------------------------------
-- Video chapters
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS video_chapters (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT,
  video_id    INT UNSIGNED NOT NULL,
  title       VARCHAR(150) NOT NULL,
  start_sec   INT UNSIGNED NOT NULL DEFAULT 0,
  sort_order  SMALLINT     NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  KEY idx_chapters_video (video_id, sort_order),
  CONSTRAINT fk_chapters_video FOREIGN KEY (video_id) REFERENCES videos (id)
    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- Audit log
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS audit_logs (
  id           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  admin_id     INT UNSIGNED    NULL,
  action       VARCHAR(60)     NOT NULL,
  entity_type  VARCHAR(40)     NULL,
  entity_id    VARCHAR(40)     NULL,
  details      TEXT            NULL,
  ip_address   VARCHAR(45)     NULL,
  created_at   DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_audit_admin (admin_id),
  KEY idx_audit_created (created_at),
  CONSTRAINT fk_audit_admin FOREIGN KEY (admin_id) REFERENCES admins (id)
    ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
