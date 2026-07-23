SET NAMES utf8mb4;

INSERT INTO ad_banners (
  title, body, image_url, link_url, cta_label,
  placement, audience, sort_order, is_active
)
SELECT
  'Care chat is ready',
  NULL,
  'https://images.unsplash.com/photo-1579684385127-1ef15d508118?auto=format&fit=crop&w=1200&h=560&q=80',
  NULL,
  NULL,
  'home',
  'mother',
  1,
  1
WHERE NOT EXISTS (
  SELECT 1 FROM ad_banners WHERE title = 'Care chat is ready' LIMIT 1
);

INSERT INTO ad_banners (
  title, body, image_url, link_url, cta_label,
  placement, audience, sort_order, is_active
)
SELECT
  'Need urgent help?',
  NULL,
  'https://images.unsplash.com/photo-1584515933487-779824d29309?auto=format&fit=crop&w=1200&h=560&q=80',
  NULL,
  'Open Care',
  'home',
  'all',
  2,
  1
WHERE NOT EXISTS (
  SELECT 1 FROM ad_banners WHERE title = 'Need urgent help?' LIMIT 1
);
