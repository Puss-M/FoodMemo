-- ============================================================================
-- FoodMemo — storage buckets & policies
--
-- The old FIX_STORAGE_POLICIES.sql inserted rows into `storage.policies`,
-- which is not the policies catalogue — so the fm-images bucket effectively had
-- no policy at all and uploads failed. Policies must be CREATE POLICY on
-- storage.objects. Bucket creation also moves here (it used to be a manual
-- dashboard step that was easy to forget).
-- ============================================================================

-- ---------------------------------------------------------------------------
-- Buckets
--   avatars  : public read, one immutable-ish file per user
--   fm-images: public read, review photos under <user-id>/…
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('avatars',   'avatars',   true, 2097152,  array['image/jpeg', 'image/png', 'image/webp']),
  ('fm-images', 'fm-images', true, 5242880,  array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public             = excluded.public,
      file_size_limit    = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- ---------------------------------------------------------------------------
-- avatars: anyone reads; only the owner writes into their own <uid>/ prefix.
-- (storage.foldername(name) splits the object path, so [1] is the user id.)
-- ---------------------------------------------------------------------------
drop policy if exists avatars_read on storage.objects;
create policy avatars_read on storage.objects
  for select using (bucket_id = 'avatars');

drop policy if exists avatars_insert_own on storage.objects;
create policy avatars_insert_own on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists avatars_update_own on storage.objects;
create policy avatars_update_own on storage.objects
  for update to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists avatars_delete_own on storage.objects;
create policy avatars_delete_own on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- ---------------------------------------------------------------------------
-- fm-images: same ownership rule, but wider quota.
-- ---------------------------------------------------------------------------
drop policy if exists fm_images_read on storage.objects;
create policy fm_images_read on storage.objects
  for select using (bucket_id = 'fm-images');

drop policy if exists fm_images_insert_own on storage.objects;
create policy fm_images_insert_own on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'fm-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists fm_images_delete_own on storage.objects;
create policy fm_images_delete_own on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'fm-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
