-- ============================================================================
-- FoodMemo — functions & triggers
--
-- Replaces the six competing definitions of handle_new_user() that used to be
-- scattered across fix_trigger.sql / NUCLEAR_FIX.sql / COMPLETE_FIX.sql.
-- There is exactly one definition now, and it tolerates a retried insert.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- handle_new_user: the only place a profile row is ever created.
-- SECURITY DEFINER is required: the trigger runs as the auth admin and must be
-- able to write into public.profiles even though RLS forbids it for the client.
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  fallback_username text;
begin
  fallback_username := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'username'), ''),
    split_part(new.email, '@', 1),
    'foodie'
  );

  insert into public.profiles (id, username, avatar_url, invited_by)
  values (
    new.id,
    left(fallback_username, 30),
    'https://api.dicebear.com/7.x/initials/svg?seed=' ||
      replace(replace(fallback_username, ' ', '+'), '&', 'and'),
    nullif(new.raw_user_meta_data ->> 'invited_by', '')::uuid
  )
  on conflict (id) do update
    set username   = excluded.username,
        avatar_url = coalesce(public.profiles.avatar_url, excluded.avatar_url),
        updated_at = now();

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- touch_updated_at: shared updated_at maintenance.
-- ---------------------------------------------------------------------------
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists profiles_touch_updated_at on public.profiles;
create trigger profiles_touch_updated_at
  before update on public.profiles
  for each row execute function public.touch_updated_at();

drop trigger if exists reviews_touch_updated_at on public.reviews;
create trigger reviews_touch_updated_at
  before update on public.reviews
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- escape_like: neutralize LIKE wildcards in user-supplied search terms.
-- ---------------------------------------------------------------------------
create or replace function public.escape_like(p_input text)
returns text
language sql
immutable
as $$
  select replace(replace(replace(p_input, '\', '\\'), '%', '\%'), '_', '\_');
$$;

-- ---------------------------------------------------------------------------
-- consume_invitation_code: atomic single-use claim.
--
-- The old TypeScript did SELECT → check → create user → UPDATE, which is a
-- check-then-act race: concurrent requests with the same code all passed the
-- check. Doing `UPDATE ... WHERE is_used = false ... RETURNING` is atomic — the
-- row lock serialises concurrent callers, and only one gets a row back.
-- ---------------------------------------------------------------------------
create or replace function public.consume_invitation_code(p_code text)
returns table (generated_by uuid)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  return query
  update public.fm_invitation_codes c
     set is_used = true,
         used_at = now()
   where c.code = upper(trim(p_code))
     and c.is_used = false
  returning c.generated_by;
end;
$$;

revoke all on function public.consume_invitation_code(text) from anon, authenticated;
grant execute on function public.consume_invitation_code(text) to service_role;

-- ---------------------------------------------------------------------------
-- finalize_invitation_code: bind the newly created user to the claimed code.
-- Called after auth.admin.createUser succeeds, so a failed signup does not
-- permanently burn a code.
-- ---------------------------------------------------------------------------
create or replace function public.finalize_invitation_code(p_code text, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  update public.fm_invitation_codes
     set used_by = p_user_id
   where code = upper(trim(p_code))
     and used_by is null;
end;
$$;

revoke all on function public.finalize_invitation_code(text, uuid) from anon, authenticated;
grant execute on function public.finalize_invitation_code(text, uuid) to service_role;

-- ---------------------------------------------------------------------------
-- release_invitation_code: roll a claim back when user creation failed.
-- ---------------------------------------------------------------------------
create or replace function public.release_invitation_code(p_code text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  update public.fm_invitation_codes
     set is_used = false,
         used_at = null,
         used_by = null
   where code = upper(trim(p_code))
     and used_by is null;
end;
$$;

revoke all on function public.release_invitation_code(text) from anon, authenticated;
grant execute on function public.release_invitation_code(text) to service_role;
