-- =====================================================================
-- Udaan Admin — starter data (roles, 4 categories, 12 videos, chapters)
-- Safe to re-run: uses INSERT IGNORE / unique keys, never deletes.
-- Admin users are NOT created here — use `npm run create-admin`.
-- =====================================================================

USE udaan_admin_local;

SET NAMES utf8mb4;

-- Roles
INSERT IGNORE INTO roles (name, description) VALUES
  ('super_admin', 'Full access, including managing other admins'),
  ('admin',       'Manage categories and videos'),
  ('editor',      'Create and edit videos, cannot delete or publish');

-- Categories
INSERT IGNORE INTO categories
  (name, slug, description, hero_title_1, hero_title_2, hero_blurb, hero_level, sort_order)
VALUES
  ('Education', 'education', 'Career and workplace skills',
   'Build a career that', 'grows with you.',
   'Practical skills. A clearer direction. Your next step starts here.', 'Beginner friendly', 1),
  ('Wealth Management', 'wealth-management', 'Money, saving and investing essentials',
   'Make informed choices.', 'Build lasting wealth.',
   'Start with the essentials of managing and protecting your money.', 'Expert webinar', 2),
  ('Community Development', 'community-development', 'Networking and community impact',
   'Stronger connections.', 'Stronger communities.',
   'Discover the people and ideas creating a meaningful impact.', 'Community stories', 3),
  ('Property Solutions', 'property-solutions', 'Property buying and investment',
   'A smarter approach', 'to property investment.',
   'Build the confidence to take your next step in property.', 'Expert insights', 4);

-- Videos (published; video/thumbnail paths are empty until files are uploaded)
INSERT IGNORE INTO videos (category_id, title, slug, topic, duration_sec, status, published_at)
SELECT c.id, v.title, v.slug, v.topic, v.duration_sec, 'published', NOW()
FROM (
  SELECT 'education' AS cat, 'Build a career that grows with you' AS title, 'build-a-career-that-grows-with-you' AS slug, 'Career skills' AS topic, 1080 AS duration_sec
  UNION ALL SELECT 'wealth-management', 'Mastering wealth management', 'mastering-wealth-management', 'Expert webinar', 1720
  UNION ALL SELECT 'community-development', 'Building thriving communities', 'building-thriving-communities', 'Community stories', 1455
  UNION ALL SELECT 'property-solutions', 'Modern property investment strategies', 'modern-property-investment-strategies', 'Expert insights', 1530
  UNION ALL SELECT 'education', 'Skills for your next career move', 'skills-for-your-next-career-move', 'Practical guide', 1330
  UNION ALL SELECT 'wealth-management', 'Make your money work smarter', 'make-your-money-work-smarter', 'Money essentials', 1005
  UNION ALL SELECT 'community-development', 'The power of meaningful connections', 'the-power-of-meaningful-connections', 'Networking', 1160
  UNION ALL SELECT 'property-solutions', 'What to look for in your first property', 'what-to-look-for-in-your-first-property', 'Property essentials', 1265
  UNION ALL SELECT 'education', 'Communicate with confidence at work', 'communicate-with-confidence-at-work', 'Workplace skills', 870
  UNION ALL SELECT 'wealth-management', 'Build better saving habits, one step at a time', 'build-better-saving-habits', 'Financial wellbeing', 770
  UNION ALL SELECT 'community-development', 'Create an impact in your community', 'create-an-impact-in-your-community', 'Getting involved', 1055
  UNION ALL SELECT 'property-solutions', 'Understanding long-term property value', 'understanding-long-term-property-value', 'Investment guide', 1390
) AS v
JOIN categories c ON c.slug = v.cat;

-- Chapters for the main featured video (only if it has none yet)
INSERT INTO video_chapters (video_id, title, start_sec, sort_order)
SELECT v.id, ch.title, ch.start_sec, ch.sort_order
FROM videos v
JOIN (
  SELECT 'Getting started' AS title, 0 AS start_sec, 1 AS sort_order
  UNION ALL SELECT 'Find your strengths', 180, 2
  UNION ALL SELECT 'Build skills that matter', 450, 3
  UNION ALL SELECT 'Plan your next step', 780, 4
) AS ch
WHERE v.slug = 'build-a-career-that-grows-with-you'
  AND NOT EXISTS (SELECT 1 FROM video_chapters x WHERE x.video_id = v.id);

-- Featured video for each category hero
UPDATE categories c
JOIN videos v ON v.slug = CASE c.slug
  WHEN 'education'             THEN 'build-a-career-that-grows-with-you'
  WHEN 'wealth-management'     THEN 'mastering-wealth-management'
  WHEN 'community-development' THEN 'building-thriving-communities'
  WHEN 'property-solutions'    THEN 'modern-property-investment-strategies'
END
SET c.featured_video_id = v.id
WHERE c.featured_video_id IS NULL;
