-- Sign-up is open: no invite code (contract 3.12.0).
--
-- handle_new_user (last defined in 20261011000400_contract_v1_rpc_fixes.sql)
-- loses its invite-code check and is otherwise unchanged: the username rules
-- and the handle-taken race backstop stay.
--
-- check_invite_code (20261011000600_packages_api_support.sql) is kept and now
-- answers true for any code. Every binary cut before 3.12.0 still calls it
-- from signUp and refuses to go on when it answers false, so dropping it, or
-- leaving it comparing against app_secrets, would keep those builds gated.
-- It is in the deprecation ledger (DEVELOPMENT-ARJUN.md §15). The
-- app_secrets 'invite_code' row is no longer read by anything; it is left in
-- place rather than deleted from a migration, since its value is a hosted
-- secret this file cannot see.

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_username text := split_part(new.email, '@', 1);
begin
  if v_username !~ '^[a-z0-9_]{3,20}$' then
    raise exception 'BEVI_VALIDATION' using errcode = '22023', detail = 'username';
  end if;

  if v_username = any(array['admin', 'bevi', 'support', 'null']) then
    raise exception 'BEVI_VALIDATION' using errcode = '22023', detail = 'username';
  end if;

  if exists (select 1 from public.profiles where handle = v_username) then
    raise exception 'BEVI_HANDLE_TAKEN' using errcode = '23505';
  end if;

  insert into public.profiles (id, handle, display_name) values (new.id, v_username, v_username);
  insert into public.user_stats (user_id) values (new.id);
  insert into public.streaks (user_id) values (new.id);
  return new;
end $$;

create or replace function public.check_invite_code(p_code text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select true;
$$;

revoke execute on function public.check_invite_code(text) from public, anon;
grant execute on function public.check_invite_code(text) to anon;
