-- ============================================================================
-- FoodMemo — seed data
--
-- Deterministic reference data for local development, E2E tests and screenshots.
-- Idempotent: `db reset` can run this as many times as you like.
--
-- NOTE: no user rows are inserted here. auth.users is owned by Supabase Auth,
-- so test users are created by scripts/seed-dev.mjs through the admin API. The
-- achievement catalogue, by contrast, is reference data and belongs here.
-- ============================================================================

insert into public.achievements (code, title, description, icon, requirement_type, requirement_value)
values
  ('first_bite',  '第一口',   '发布你的第一条美食评价', '🍽️', 'reviews_count',     1),
  ('foodie_10',   '十顿不倒', '累计发布 10 条美食评价', '🍜', 'reviews_count',    10),
  ('foodie_50',   '资深饕客', '累计发布 50 条美食评价', '👨‍🍳', 'reviews_count',    50),
  ('liked_10',    '初露锋芒', '累计获得 10 个赞',       '❤️', 'likes_received',   10),
  ('liked_100',   '人气之王', '累计获得 100 个赞',      '🔥', 'likes_received',  100),
  ('bookmark_10', '收藏家',   '收藏 10 条别人的评价',   '🔖', 'bookmarks_made',   10),
  ('social_5',    '社交达人', '关注 5 位吃货',          '🤝', 'following_count',   5),
  ('popular_5',   '小有名气', '被 5 位吃货关注',        '⭐', 'followers_count',   5),
  ('popular_20',  '圈内名人', '被 20 位吃货关注',       '🌟', 'followers_count',  20),
  ('photo_lover', '色香味全', '累计上传 20 张美食照片', '📸', 'photos_count',     20),
  ('explorer',    '城市猎人', '在 10 个不同地点打卡',   '🗺️', 'locations_count',  10),
  ('comment_20',  '话痨食客', '累计发表 20 条评论',     '💬', 'comments_count',   20)
on conflict (code) do update
  set title             = excluded.title,
      description       = excluded.description,
      icon              = excluded.icon,
      requirement_type  = excluded.requirement_type,
      requirement_value = excluded.requirement_value;
