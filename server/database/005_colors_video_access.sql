-- =====================================================================
-- Udaan — course colours, single-video access, indexes for large lists
-- For XAMPP MariaDB 10.4+ (uses ADD COLUMN IF NOT EXISTS / CREATE INDEX IF NOT EXISTS).
-- Safe to re-run. Nothing is dropped or deleted.
-- =====================================================================

USE udaan_admin_local;

SET NAMES utf8mb4;

-- ---------------------------------------------------------------------
-- Colour per course, used for chips and badges in the admin panel
-- ---------------------------------------------------------------------
ALTER TABLE categories
  ADD COLUMN IF NOT EXISTS color CHAR(7) NOT NULL DEFAULT '#C5A457' AFTER slug;

UPDATE categories SET color = '#2563EB' WHERE slug = 'education'             AND color = '#C5A457';
UPDATE categories SET color = '#059669' WHERE slug = 'wealth-management'     AND color = '#C5A457';
UPDATE categories SET color = '#D97706' WHERE slug = 'community-development' AND color = '#C5A457';
UPDATE categories SET color = '#7C3AED' WHERE slug = 'property-solutions'    AND color = '#C5A457';

-- ---------------------------------------------------------------------
-- Access to one specific video (in addition to whole-course access)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS user_video_access (
  user_id     INT UNSIGNED NOT NULL,
  video_id    INT UNSIGNED NOT NULL,
  granted_by  INT UNSIGNED NULL,
  granted_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at  DATETIME     NULL,
  PRIMARY KEY (user_id, video_id),
  KEY idx_video_access_video (video_id),
  CONSTRAINT fk_video_access_user FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE CASCADE,
  CONSTRAINT fk_video_access_video FOREIGN KEY (video_id) REFERENCES videos (id)
    ON DELETE CASCADE,
  CONSTRAINT fk_video_access_granted_by FOREIGN KEY (granted_by) REFERENCES admins (id)
    ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- Indexes so lists stay fast with tens of thousands of rows
-- (newest-first sorting, title sorting, user lists)
-- ---------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_videos_created    ON videos (created_at);
CREATE INDEX IF NOT EXISTS idx_videos_title      ON videos (title(100));
CREATE INDEX IF NOT EXISTS idx_videos_cat_created ON videos (category_id, created_at);
CREATE INDEX IF NOT EXISTS idx_users_created     ON users (created_at);
