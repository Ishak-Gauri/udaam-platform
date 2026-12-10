-- =====================================================================
-- Udaan — access requests from website users
-- A user who sees a locked video can request access to that video (or its
-- whole course). Admins approve or reject requests in the admin panel.
-- Safe to re-run. Nothing is dropped or deleted.
-- =====================================================================

USE udaan_admin_local;

SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS access_requests (
  id           INT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id      INT UNSIGNED NOT NULL,
  -- What the user asked for: one video, or a whole course (category)
  scope        ENUM('video','course') NOT NULL,
  video_id     INT UNSIGNED NULL,
  category_id  INT UNSIGNED NOT NULL,
  message      VARCHAR(1000) NULL,
  status       ENUM('pending','approved','rejected') NOT NULL DEFAULT 'pending',
  -- What the admin granted when approving (may differ from what was asked)
  granted_scope ENUM('video','course') NULL,
  admin_note   VARCHAR(500) NULL,
  handled_by   INT UNSIGNED NULL,
  handled_at   DATETIME NULL,
  created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_requests_status_created (status, created_at),
  KEY idx_requests_user (user_id, status),
  CONSTRAINT fk_requests_user FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE CASCADE,
  CONSTRAINT fk_requests_video FOREIGN KEY (video_id) REFERENCES videos (id)
    ON DELETE SET NULL,
  CONSTRAINT fk_requests_category FOREIGN KEY (category_id) REFERENCES categories (id)
    ON DELETE CASCADE,
  CONSTRAINT fk_requests_handled_by FOREIGN KEY (handled_by) REFERENCES admins (id)
    ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
