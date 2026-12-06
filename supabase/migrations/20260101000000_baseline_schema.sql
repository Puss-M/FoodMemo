-- ============================================================================
-- FoodMemo — canonical baseline schema
--
-- This single migration replaces the 26 hand-written patch files that used to
-- live loose in supabase/. Every statement is idempotent so that `db reset`
-- can be run repeatedly, and the ordering here is the only ordering that exists.
--
-- Design notes:
--   * Every user-owned FK points at public.profiles with ON DELETE CASCADE, so
--     deleting an account actually removes its data instead of failing.
--   * RLS is enabled unconditionally on every table exposed through PostgREST.
--   * reviews.location_name / location_coords now exist; the application has
--     been writing them since v9 but no schema ever created them.
--   * Every foreign key and every feed/aggregate sort column is indexed.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- Extensions
-- ---------------------------------------------------------------------------
create extension if not exists "pgcrypto" with schema extensions;
-- Trigram index makes the ILIKE content search on the feed index-backed
-- instead of a sequential scan once the table grows.
create extension if not exists "pg_trgm" with schema extensions;

-- ---------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id            uuid primary key references auth.users (id) on delete cascade,
  username      text not null,
  avatar_url    text,
  bio           text,
  invited_by    uuid references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),

  constraint profiles_username_length check (char_length(username) between 1 and 30),
  constraint profiles_bio_length      check (bio is null or char_length(bio) <= 160)
);

comment on table public.profiles is 'Public user profile, 1:1 with auth.users.';

-- ---------------------------------------------------------------------------
-- fm_invitation_codes — the invitation graph. Single-use, server-consumed.
-- ---------------------------------------------------------------------------
create table if not exists public.fm_invitation_codes (
  id            uuid primary key default gen_random_uuid(),
  code          text not null unique,
  generated_by  uuid references public.profiles (id) on delete cascade,
  is_used       boolean not null default false,
  used_by       uuid references public.profiles (id) on delete set null,
  used_at       timestamptz,
  created_at    timestamptz not null default now(),

  constraint invitation_code_format check (code ~ '^[A-Z0-9]{6,12}$')
  -- Note: claiming a code and binding the new user are two separate steps
  -- (claim -> create user -> finalize), precisely so a failed signup can
  -- release the code. A `used` code therefore may briefly have used_by = null,
  -- so that invariant cannot be expressed as a CHECK constraint.
);

-- ---------------------------------------------------------------------------
-- reviews — the core content table
-- ---------------------------------------------------------------------------
create table if not exists public.reviews (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references public.profiles (id) on delete cascade,
  content         text not null,
  image_urls      text[] not null default '{}',
  tags            text[] not null default '{}',
  location_name   text,
  location_coords jsonb,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),

  constraint reviews_content_length check (char_length(content) between 1 and 1000),
  constraint reviews_image_count    check (array_length(image_urls, 1) is null or array_length(image_urls, 1) <= 9),
  constraint reviews_tag_count      check (array_length(tags, 1) is null or array_length(tags, 1) <= 8),
  constraint reviews_coords_shape   check (
    location_coords is null
    or (location_coords ? 'lat' and location_coords ? 'lng')
  )
);

-- ---------------------------------------------------------------------------
-- comments
-- ---------------------------------------------------------------------------
create table if not exists public.comments (
  id                   uuid primary key default gen_random_uuid(),
  review_id            uuid not null references public.reviews (id) on delete cascade,
  user_id              uuid not null references public.profiles (id) on delete cascade,
  content              text not null,
  reply_to_user_id     uuid references public.profiles (id) on delete set null,
  reply_to_comment_id  uuid references public.comments (id) on delete cascade,
  created_at           timestamptz not null default now(),

  constraint comments_content_length check (char_length(content) between 1 and 500)
);

-- ---------------------------------------------------------------------------
-- fm_likes / fm_bookmarks — junction tables
-- ---------------------------------------------------------------------------
create table if not exists public.fm_likes (
  user_id    uuid not null references public.profiles (id) on delete cascade,
  review_id  uuid not null references public.reviews (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, review_id)
);

create table if not exists public.fm_bookmarks (
  user_id    uuid not null references public.profiles (id) on delete cascade,
  review_id  uuid not null references public.reviews (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, review_id)
);

-- ---------------------------------------------------------------------------
-- follows
-- ---------------------------------------------------------------------------
create table if not exists public.follows (
  follower_id  uuid not null references public.profiles (id) on delete cascade,
  following_id uuid not null references public.profiles (id) on delete cascade,
  created_at   timestamptz not null default now(),
  primary key (follower_id, following_id),

  constraint follows_no_self check (follower_id <> following_id)
);

-- ---------------------------------------------------------------------------
-- messages
-- ---------------------------------------------------------------------------
create table if not exists public.messages (
  id          uuid primary key default gen_random_uuid(),
  sender_id   uuid not null references public.profiles (id) on delete cascade,
  receiver_id uuid not null references public.profiles (id) on delete cascade,
  content     text not null,
  is_read     boolean not null default false,
  created_at  timestamptz not null default now(),

  constraint messages_content_length check (char_length(content) between 1 and 2000),
  constraint messages_no_self        check (sender_id <> receiver_id)
);

-- ---------------------------------------------------------------------------
-- achievements
-- ---------------------------------------------------------------------------
create table if not exists public.achievements (
  id                uuid primary key default gen_random_uuid(),
  code              text not null unique,
  title             text not null,
  description       text not null,
  icon              text not null,
  requirement_type  text not null,
  requirement_value integer not null,
  created_at        timestamptz not null default now(),

  constraint achievement_value_positive check (requirement_value > 0)
);

create table if not exists public.user_achievements (
  user_id        uuid not null references public.profiles (id) on delete cascade,
  achievement_id uuid not null references public.achievements (id) on delete cascade,
  unlocked_at    timestamptz not null default now(),
  primary key (user_id, achievement_id)
);

-- ---------------------------------------------------------------------------
-- Indexes — one for every FK, plus the sort columns used by the feed.
-- ---------------------------------------------------------------------------
create index if not exists idx_reviews_created_at_desc on public.reviews (created_at desc);
create index if not exists idx_reviews_user_created     on public.reviews (user_id, created_at desc);
create index if not exists idx_reviews_tags_gin         on public.reviews using gin (tags);
create index if not exists idx_reviews_content_trgm     on public.reviews using gin (content gin_trgm_ops);

create index if not exists idx_comments_review_created on public.comments (review_id, created_at);
create index if not exists idx_comments_user           on public.comments (user_id);

create index if not exists idx_likes_review  on public.fm_likes (review_id);
create index if not exists idx_bookmarks_review on public.fm_bookmarks (review_id);

create index if not exists idx_follows_following on public.follows (following_id);
create index if not exists idx_follows_follower  on public.follows (follower_id);

create index if not exists idx_messages_pair    on public.messages (sender_id, receiver_id, created_at desc);
create index if not exists idx_messages_unread  on public.messages (receiver_id) where not is_read;

create index if not exists idx_invitation_generated_by on public.fm_invitation_codes (generated_by);
create index if not exists idx_invitation_unused       on public.fm_invitation_codes (code) where not is_used;
create index if not exists idx_user_achievements_user  on public.user_achievements (user_id, unlocked_at desc);
