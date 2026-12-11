-- =====================================================================
-- Udaan — extra indexes for large data (10k+ users, videos, requests)
-- MariaDB 10.4+ (CREATE INDEX IF NOT EXISTS). Safe to re-run.
-- =====================================================================

USE udaan_admin_local;

-- Access requests filtered by course and status, newest first
CREATE INDEX IF NOT EXISTS idx_requests_category_status ON access_requests (category_id, status, created_at);

-- "Users with access to course X" (the primary key starts with user_id, so add the reverse)
CREATE INDEX IF NOT EXISTS idx_access_category_user ON user_category_access (category_id, user_id);

-- Public website feed and video lists: published videos per course in display order
CREATE INDEX IF NOT EXISTS idx_videos_cat_status_pub ON videos (category_id, status, published_at);
