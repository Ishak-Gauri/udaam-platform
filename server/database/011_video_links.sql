-- =====================================================================
-- Udaan — videos can be a LINK instead of an uploaded file
-- (YouTube, Vimeo, Google Drive or a direct .mp4/.webm URL).
-- MariaDB 10.4+. Safe to re-run.
-- =====================================================================

USE udaan_admin_local;

ALTER TABLE videos
  ADD COLUMN IF NOT EXISTS external_url VARCHAR(500) NULL AFTER video_path,
  ADD COLUMN IF NOT EXISTS external_provider VARCHAR(20) NULL AFTER external_url;
