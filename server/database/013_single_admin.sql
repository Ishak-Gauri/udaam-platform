-- =====================================================================
-- 013: one admin role only, named "admin".
-- Everyone else is a website member (users table), not an admin.
-- (014 repeats this safely for databases where an older 013 already ran.)
-- =====================================================================
INSERT IGNORE INTO roles (name, description) VALUES ('admin', 'Admin: full access to the admin panel');

UPDATE admins
SET role_id = (SELECT id FROM (SELECT id FROM roles WHERE name = 'admin') r)
WHERE role_id <> (SELECT id FROM (SELECT id FROM roles WHERE name = 'admin') r2);

DELETE FROM roles WHERE name <> 'admin';
