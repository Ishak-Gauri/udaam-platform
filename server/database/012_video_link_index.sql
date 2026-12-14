-- =====================================================================
-- Udaan — fast "is this YouTube video already imported?" checks
-- (bulk import of thousands of video links). MariaDB 10.4+. Safe to re-run.
-- =====================================================================

USE udaan_admin_local;

CREATE INDEX IF NOT EXISTS idx_videos_external_url ON videos (external_url(191));
