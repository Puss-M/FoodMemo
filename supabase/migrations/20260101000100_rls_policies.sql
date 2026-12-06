-- ============================================================================
-- FoodMemo — Row Level Security
--
-- Every table is RLS-enabled unconditionally. There is no kill switch file
-- anymore: a table that is exposed through PostgREST without a policy is a bug,
-- not a configuration choice.
--
-- Threat model: the anon key ships to the browser. Therefore *every* read and
-- write must be justified by a policy, and server-only operations go through
-- the service role explicitly (which bypasses RLS by design).
-- ============================================================================

-- ---------------------------------------------------------------------------
-- Enable RLS on everything, then default-deny is the Postgres behaviour.
-- ---------------------------------------------------------------------------
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'profiles', 'fm_invitation_codes', 'reviews', 'comments',
    'fm_likes', 'fm_bookmarks', 'follows', 'messages',
    'achievements', 'user_achievements'
  ]
  loop
    execute format('alter table public.%I enable row level security', tbl);
    execute format('alter table public.%I force row level security', tbl);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- profiles
--   Read: public (needed to render author names/avatars on the public feed).
--   Write: only your own row, and only the columns the app actually edits.
-- ---------------------------------------------------------------------------
drop policy if exists profiles_select_all on public.profiles;
create policy profiles_select_all on public.profiles
  for select using (true);

drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles
  for update using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

drop policy if exists profiles_insert_own on public.profiles;
create policy profiles_insert_own on public.profiles
  for insert with check ((select auth.uid()) = id);

-- Column-level protection: a user may not promote themselves by rewriting
-- invited_by. Only username/avatar_url/bio are granted for UPDATE.
revoke update on public.profiles from anon, authenticated;
grant update (username, avatar_url, bio) on public.profiles to authenticated;

-- ---------------------------------------------------------------------------
-- reviews
--   Read: public. Insert: own. Update/Delete: own — the DELETE policy was
--   missing entirely, which is why "withdraw" and "delete" silently failed.
-- ---------------------------------------------------------------------------
drop policy if exists reviews_select_all on public.reviews;
create policy reviews_select_all on public.reviews
  for select using (true);

drop policy if exists reviews_insert_own on public.reviews;
create policy reviews_insert_own on public.reviews
  for insert with check ((select auth.uid()) = user_id);

drop policy if exists reviews_update_own on public.reviews;
create policy reviews_update_own on public.reviews
  for update using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists reviews_delete_own on public.reviews;
create policy reviews_delete_own on public.reviews
  for delete using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- comments
-- ---------------------------------------------------------------------------
drop policy if exists comments_select_all on public.comments;
create policy comments_select_all on public.comments
  for select using (true);

drop policy if exists comments_insert_own on public.comments;
create policy comments_insert_own on public.comments
  for insert with check ((select auth.uid()) = user_id);

drop policy if exists comments_delete_own on public.comments;
create policy comments_delete_own on public.comments
  for delete using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- fm_likes — anybody may see the count, only you may add/remove your own.
-- ---------------------------------------------------------------------------
drop policy if exists likes_select_all on public.fm_likes;
create policy likes_select_all on public.fm_likes
  for select using (true);

drop policy if exists likes_insert_own on public.fm_likes;
create policy likes_insert_own on public.fm_likes
  for insert with check ((select auth.uid()) = user_id);

drop policy if exists likes_delete_own on public.fm_likes;
create policy likes_delete_own on public.fm_likes
  for delete using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- fm_bookmarks — private to the owner on every verb.
-- ---------------------------------------------------------------------------
drop policy if exists bookmarks_select_own on public.fm_bookmarks;
create policy bookmarks_select_own on public.fm_bookmarks
  for select using ((select auth.uid()) = user_id);

drop policy if exists bookmarks_insert_own on public.fm_bookmarks;
create policy bookmarks_insert_own on public.fm_bookmarks
  for insert with check ((select auth.uid()) = user_id);

drop policy if exists bookmarks_delete_own on public.fm_bookmarks;
create policy bookmarks_delete_own on public.fm_bookmarks
  for delete using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- follows — public read (needed for the social graph), own-row write.
-- ---------------------------------------------------------------------------
drop policy if exists follows_select_all on public.follows;
create policy follows_select_all on public.follows
  for select using (true);

drop policy if exists follows_insert_own on public.follows;
create policy follows_insert_own on public.follows
  for insert with check ((select auth.uid()) = follower_id);

drop policy if exists follows_delete_own on public.follows;
create policy follows_delete_own on public.follows
  for delete using ((select auth.uid()) = follower_id);

-- ---------------------------------------------------------------------------
-- messages — only the two participants may see a conversation.
-- ---------------------------------------------------------------------------
drop policy if exists messages_select_participant on public.messages;
create policy messages_select_participant on public.messages
  for select using (
    (select auth.uid()) = sender_id or (select auth.uid()) = receiver_id
  );

drop policy if exists messages_insert_sender on public.messages;
create policy messages_insert_sender on public.messages
  for insert with check ((select auth.uid()) = sender_id);

drop policy if exists messages_update_receiver on public.messages;
create policy messages_update_receiver on public.messages
  for update using ((select auth.uid()) = receiver_id)
  with check ((select auth.uid()) = receiver_id);

-- ---------------------------------------------------------------------------
-- achievements — catalogue is public read; writes are seed/service-role only.
-- ---------------------------------------------------------------------------
drop policy if exists achievements_select_all on public.achievements;
create policy achievements_select_all on public.achievements
  for select using (true);

drop policy if exists user_achievements_select_all on public.user_achievements;
create policy user_achievements_select_all on public.user_achievements
  for select using (true);

-- ---------------------------------------------------------------------------
-- fm_invitation_codes — you may only see the codes you generated.
--   Registration consumption happens through the service role, never here.
-- ---------------------------------------------------------------------------
drop policy if exists invitation_select_own on public.fm_invitation_codes;
create policy invitation_select_own on public.fm_invitation_codes
  for select using ((select auth.uid()) = generated_by);

drop policy if exists invitation_insert_own on public.fm_invitation_codes;
create policy invitation_insert_own on public.fm_invitation_codes
  for insert with check ((select auth.uid()) = generated_by);
