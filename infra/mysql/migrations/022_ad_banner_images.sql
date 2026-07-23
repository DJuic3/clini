SET NAMES utf8mb4;

UPDATE ad_banners
SET image_url = 'https://images.unsplash.com/photo-1576091160399-112ba8d25d1d?auto=format&fit=crop&w=1200&h=560&q=80',
    body = NULL
WHERE title = 'Welcome to CliniVoice'
  AND (image_url IS NULL OR image_url = '');

UPDATE ad_banners
SET image_url = 'https://images.unsplash.com/photo-1579684385127-1ef15d508118?auto=format&fit=crop&w=1200&h=560&q=80',
    body = NULL
WHERE title = 'Care chat is ready'
  AND (image_url IS NULL OR image_url = '');

UPDATE ad_banners
SET image_url = 'https://images.unsplash.com/photo-1584515933487-779824d29309?auto=format&fit=crop&w=1200&h=560&q=80',
    body = NULL
WHERE title = 'Need urgent help?'
  AND (image_url IS NULL OR image_url = '');
