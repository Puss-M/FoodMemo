-- ============================================================================
-- Close the three gaps the audit found in the "production-grade" rewrite.
--
--   1. Achievements were read-only: feed.ts selected from user_achievements and
--      the catalogue was seeded, but nothing ever wrote a row, so every
--      profile's achievement wall was permanently empty. This migration adds
--      the missing write path (a single grant function + triggers on the
--      events the catalogue counts).
--   2. Every authenticated user could mint unlimited invitation codes, both via
--      the action and directly through PostgREST, so the invite-only trust
--      chain was decorative. Adds a per-user quota and removes direct insert.
--   3. messages was never added to the supabase_realtime publication, so
--      ChatWindow's postgres_changes subscription could never fire.
--
-- Everything here is idempotent: `supabase db reset` replays it cleanly.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Achievement unlocking.
--
-- Design: one counter function, one grant function, and small triggers that
-- call them. Requirements are read from the catalogue (requirement_type /
-- requirement_value) rather than hard-coded, so adding an achievement is a
-- seed-row change, not a code change.
-- ---------------------------------------------------------------------------

-- Returns the user's current value for a requirement metric.
create or replace function public.achievement_metric(p_user_id uuid, p_type text)
returns integer
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select case p_type
    when 'reviews_count'    then (select count(*)::int from public.reviews        where user_id = p_user_id)
    when 'comments_count'   then (select count(*)::int from public.comments       where user_id = p_user_id)
    when 'likes_received'   then (
      select count(*)::int from public.fm_likes l
        join public.reviews r on r.id = l.review_id
       where r.user_id = p_user_id)
    when 'bookmarks_made'   then (select count(*)::int from public.fm_bookmarks   where user_id = p_user_id)
    when 'following_count'  then (select count(*)::int from public.follows        where follower_id = p_user_id)
    when 'followers_count'  then (select count(*)::int from public.follows        where following_id = p_user_id)
    when 'photos_count'     then (
      select coalesce(sum(coalesce(array_length(image_urls, 1), 0)), 0)::int
        from public.reviews where user_id = p_user_id)
    when 'locations_count'  then (
      select count(distinct location_name)::int
        from public.reviews
       where user_id = p_user_id and location_name is not null)
    else 0
  end;
$$;

-- Grants every achievement the user now qualifies for. Safe to call often:
-- the primary key on (user_id, achievement_id) makes re-grant a no-op.
create or replace function public.grant_achievements(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if p_user_id is null then
    return;
  end if;

  insert into public.user_achievements (user_id, achievement_id)
  select p_user_id, a.id
    from public.achievements a
   where public.achievement_metric(p_user_id, a.requirement_type) >= a.requirement_value
  on conflict (user_id, achievement_id) do nothing;
end;
$$;

revoke all on function public.grant_achievements(uuid) from anon, authenticated;
revoke all on function public.achievement_metric(uuid, text) from anon, authenticated;

-- Trigger wrapper: grant for whichever user an event affects.
create or replace function public.trg_grant_achievements()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid;
begin
  -- tg_argv[0] names the column that holds the affected user's id.
  v_user := (to_jsonb(new) ->> tg_argv[0])::uuid;
  perform public.grant_achievements(v_user);
  return null;
end;
$$;

drop trigger if exists reviews_grant_achievements on public.reviews;
create trigger reviews_grant_achievements
  after insert on public.reviews
  for each row execute function public.trg_grant_achievements('user_id');

drop trigger if exists comments_grant_achievements on public.comments;
create trigger comments_grant_achievements
  after insert on public.comments
  for each row execute function public.trg_grant_achievements('user_id');

drop trigger if exists bookmarks_grant_achievements on public.fm_bookmarks;
create trigger bookmarks_grant_achievements
  after insert on public.fm_bookmarks
  for each row execute function public.trg_grant_achievements('user_id');

drop trigger if exists follows_grant_achievements on public.follows;
create trigger follows_grant_achievements
  after insert on public.follows
  for each row execute function public.trg_grant_achievements('follower_id');

-- A like credits the *author* of the review, not the liker, so this one needs
-- its own function rather than the generic column lookup.
create or replace function public.trg_grant_like_achievements()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_author uuid;
begin
  select user_id into v_author from public.reviews where id = new.review_id;
  perform public.grant_achievements(v_author);
  return null;
end;
$$;

drop trigger if exists likes_grant_achievements on public.fm_likes;
create trigger likes_grant_achievements
  after insert on public.fm_likes
  for each row execute function public.trg_grant_like_achievements();

-- Backfill: existing users with reviews/likes already earned their badges, and
-- a trigger only fires on new events.
do $$
declare
  v_user uuid;
begin
  for v_user in select id from public.profiles loop
    perform public.grant_achievements(v_user);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. Invitation-code quota.
--
-- The old policy was `with check (auth.uid() = generated_by)`, which let any
-- authenticated user mint codes without limit — the invite gate could be
-- bypassed straight through PostgREST regardless of what the server action
-- checked. Keep direct insert (the action uses crypto.getRandomValues, which is
-- a better entropy source than anything in SQL) but bound it: a user may hold
-- at most INVITE_QUOTA unused codes at a time. Enforced here, at the table, so
-- there is no second path around it.
-- ---------------------------------------------------------------------------

drop policy if exists invitation_insert_own on public.fm_invitation_codes;

-- The quota check must NOT be a sub-select inside the policy: a policy on
-- `fm_invitation_codes` that queries `fm_invitation_codes` re-enters the same
-- policy and Postgres aborts with "infinite recursion detected in policy".
-- A SECURITY DEFINER function runs as the owner and bypasses RLS, so the count
-- sees all of the caller's rows without re-triggering the policy.
create or replace function public.live_invite_code_count(p_user uuid)
returns integer
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select count(*)::int
    from public.fm_invitation_codes
   where generated_by = p_user
     and is_used = false;
$$;

revoke all on function public.live_invite_code_count(uuid) from anon, authenticated;

create policy invitation_insert_own on public.fm_invitation_codes
  for insert with check (
    (select auth.uid()) = generated_by
    and public.live_invite_code_count((select auth.uid())) < 3  -- INVITE_QUOTA
  );

-- ---------------------------------------------------------------------------
-- 3. Realtime for messages.
--
-- Without this, `postgres_changes` subscriptions on public.messages never fire.
-- Guarded because the publication belongs to Supabase and may be absent in a
-- bare Postgres used by some test harnesses.
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'messages'
    ) then
      alter publication supabase_realtime add table public.messages;
    end if;
  end if;
end;
$$;

-- Read-only introspection so the DB test suite can assert the publication
-- contains messages. Returns just the table names, no schema internals.
create or replace function public.list_realtime_tables()
returns table (tablename text)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select pt.tablename::text
    from pg_publication_tables pt
   where pt.pubname = 'supabase_realtime'
     and pt.schemaname = 'public';
$$;

grant execute on function public.list_realtime_tables() to anon, authenticated;
