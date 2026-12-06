-- ============================================================================
-- FoodMemo — read models
--
-- The old feed did 5N+1 round trips: one query for reviews, then four more per
-- card (liked-by-me, bookmarked-by-me, is-following, like-count) plus one for
-- the comment count. On a 30-item feed that is 151 HTTP requests per page view.
--
-- These SECURITY INVOKER functions return everything a card needs in a single
-- query. INVOKER (not DEFINER) is deliberate: RLS still applies, so a user can
-- never read another user's private bookmarks through them.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- get_feed: paginated feed with all per-card state pre-joined.
--
-- Keyset pagination on (created_at, id) rather than OFFSET: stable under
-- concurrent inserts and index-only, unlike `range()` which re-scans.
-- ---------------------------------------------------------------------------
create or replace function public.get_feed(
  p_limit        integer default 20,
  p_cursor_time  timestamptz default null,
  p_cursor_id    uuid default null,
  p_tag          text default null,
  p_cuisine      text default null,
  p_search       text default null,
  p_author       uuid default null
)
returns table (
  id               uuid,
  user_id          uuid,
  content          text,
  image_urls       text[],
  tags             text[],
  location_name    text,
  location_coords  jsonb,
  created_at       timestamptz,
  author_username  text,
  author_avatar    text,
  like_count       bigint,
  comment_count    bigint,
  liked_by_me      boolean,
  bookmarked_by_me boolean,
  following_author boolean
)
language sql
stable
security invoker
set search_path = public, pg_temp
as $$
  with page as (
    select r.*
    from public.reviews r
    where (p_cursor_time is null or (r.created_at, r.id) < (p_cursor_time, p_cursor_id))
      and (p_author is null or r.user_id = p_author)
      and (p_tag is null or r.tags @> array[p_tag])
      and (p_cuisine is null or r.tags @> array['#' || p_cuisine])
      -- Escape LIKE metacharacters so a search for "100%" does not become a
      -- leading-wildcard full scan triggered by user input.
      and (p_search is null or r.content ilike '%' || public.escape_like(p_search) || '%')
    order by r.created_at desc, r.id desc
    limit least(coalesce(p_limit, 20), 50)
  )
  select
    p.id,
    p.user_id,
    p.content,
    p.image_urls,
    p.tags,
    p.location_name,
    p.location_coords,
    p.created_at,
    pr.username,
    pr.avatar_url,
    (select count(*) from public.fm_likes l where l.review_id = p.id),
    (select count(*) from public.comments c where c.review_id = p.id),
    exists (select 1 from public.fm_likes l2
             where l2.review_id = p.id and l2.user_id = (select auth.uid())),
    exists (select 1 from public.fm_bookmarks b
             where b.review_id = p.id and b.user_id = (select auth.uid())),
    exists (select 1 from public.follows f
             where f.follower_id = (select auth.uid()) and f.following_id = p.user_id)
  from page p
  join public.profiles pr on pr.id = p.user_id
  order by p.created_at desc, p.id desc;
$$;

-- ---------------------------------------------------------------------------
-- get_user_stats: one round trip instead of five counted sequential queries.
-- Replaces the user_stats_view (which was granted to anon and had no
-- security_invoker, so it bypassed RLS on the underlying tables).
-- ---------------------------------------------------------------------------
create or replace function public.get_user_stats(p_user_id uuid)
returns table (
  total_posts          bigint,
  total_likes_received bigint,
  total_bookmarks_made bigint,
  followers_count      bigint,
  following_count      bigint
)
language sql
stable
security invoker
set search_path = public, pg_temp
as $$
  select
    (select count(*) from public.reviews r where r.user_id = p_user_id),
    (select count(*) from public.fm_likes l
       join public.reviews r on r.id = l.review_id
      where r.user_id = p_user_id),
    (select count(*) from public.fm_bookmarks b where b.user_id = p_user_id),
    (select count(*) from public.follows f where f.following_id = p_user_id),
    (select count(*) from public.follows f where f.follower_id = p_user_id);
$$;

-- ---------------------------------------------------------------------------
-- get_trending_tags: aggregate in the database.
-- The old RightSidebar downloaded the `tags` array of *every* review and
-- counted in JavaScript, which is O(all rows) of network traffic per page view.
-- ---------------------------------------------------------------------------
create or replace function public.get_trending_tags(p_limit integer default 5)
returns table (tag text, uses bigint)
language sql
stable
security invoker
set search_path = public, pg_temp
as $$
  select t.tag, count(*) as uses
  from public.reviews r
  cross join lateral unnest(r.tags) as t(tag)
  where r.created_at > now() - interval '90 days'
  group by t.tag
  order by uses desc, t.tag
  limit least(coalesce(p_limit, 5), 20);
$$;

-- ---------------------------------------------------------------------------
-- get_top_authors: leaderboard in the database.
-- ---------------------------------------------------------------------------
create or replace function public.get_top_authors(p_limit integer default 3)
returns table (user_id uuid, username text, avatar_url text, post_count bigint)
language sql
stable
security invoker
set search_path = public, pg_temp
as $$
  select r.user_id, p.username, p.avatar_url, count(*) as post_count
  from public.reviews r
  join public.profiles p on p.id = r.user_id
  group by r.user_id, p.username, p.avatar_url
  order by post_count desc, p.username
  limit least(coalesce(p_limit, 3), 10);
$$;

-- ---------------------------------------------------------------------------
-- get_conversation: pairwise thread without leaking other people's messages.
-- ---------------------------------------------------------------------------
create or replace function public.get_conversation(
  p_other_user uuid,
  p_limit      integer default 50
)
returns table (
  id          uuid,
  sender_id   uuid,
  receiver_id uuid,
  content     text,
  is_read     boolean,
  created_at  timestamptz
)
language sql
stable
security invoker
set search_path = public, pg_temp
as $$
  select m.id, m.sender_id, m.receiver_id, m.content, m.is_read, m.created_at
  from public.messages m
  where (m.sender_id = (select auth.uid()) and m.receiver_id = p_other_user)
     or (m.sender_id = p_other_user and m.receiver_id = (select auth.uid()))
  order by m.created_at desc
  limit least(coalesce(p_limit, 50), 200);
$$;

-- ---------------------------------------------------------------------------
-- Grants: these are read models, so authenticated users need EXECUTE.
-- ---------------------------------------------------------------------------
grant execute on function public.get_feed(integer, timestamptz, uuid, text, text, text, uuid) to authenticated;
grant execute on function public.get_user_stats(uuid) to authenticated, anon;
grant execute on function public.get_trending_tags(integer) to authenticated, anon;
grant execute on function public.get_top_authors(integer) to authenticated, anon;
grant execute on function public.get_conversation(uuid, integer) to authenticated;

-- Drop the old leaky view and the legacy parallel invitation table.
drop view if exists public.user_stats_view;
drop table if exists public.invitation_codes;
