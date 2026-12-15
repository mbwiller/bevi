begin;

-- Credential hashes and reset reservations are service-only; no client read oracle.
create table public.account_recovery_codes (
 user_id uuid primary key references public.profiles(id) on delete cascade,
 code_hash text not null check(code_hash ~ '^[a-f0-9]{64}$'),
 expires_at timestamptz not null,
 used_at timestamptz,
 request_id text,
 intent_hash text,
 retry_until timestamptz,
 completed boolean not null default false
);
alter table public.account_recovery_codes enable row level security;
revoke all on public.account_recovery_codes from anon,authenticated;
create table public.account_recovery_attempts (
 key text not null, window_start timestamptz not null,hits int not null,
 primary key(key,window_start)
);
alter table public.account_recovery_attempts enable row level security;
revoke all on public.account_recovery_attempts from anon,authenticated;
create function private.bump_recovery_attempt(p_key text,p_window timestamptz,p_limit int) returns boolean
language plpgsql security definer set search_path=public,extensions as $$
declare count int;
begin
 insert into public.account_recovery_attempts(key,window_start,hits) values(p_key,p_window,1)
 on conflict(key,window_start) do update set hits=account_recovery_attempts.hits+1 returning hits into count;
 return count<=p_limit;
end; $$;
revoke all on function private.bump_recovery_attempt(text,timestamptz,int) from public,anon,authenticated;

-- Edge-only admission before password verification or anonymous code claims.
-- Keys are a verified user id for generate, or a keyed IP digest for reset.
create function public.record_account_recovery_attempt(p_kind text,p_key text) returns boolean
language plpgsql security definer set search_path=public,extensions as $$
begin
 if p_kind='generate' and p_key ~ '^[0-9a-f-]{36}$' then
  return private.bump_recovery_attempt('generate-attempt:'||p_key,date_trunc('hour',now()),5);
 elsif p_kind='reset' and p_key ~ '^[a-f0-9]{64}$' then
  return private.bump_recovery_attempt('reset:ip:'||p_key,date_trunc('hour',now()),50);
 end if;
 raise exception using errcode='22023',message='BEVI_VALIDATION';
end; $$;
revoke all on function public.record_account_recovery_attempt(text,text) from public,anon,authenticated;
grant execute on function public.record_account_recovery_attempt(text,text) to service_role;

create function public.rotate_recovery_code(p_user_id uuid,p_hash text) returns timestamptz
language plpgsql security definer set search_path=public,extensions as $$
declare expiry timestamptz:=now()+interval '365 days';
begin
 if p_hash is null or p_hash !~ '^[a-f0-9]{64}$' or not exists(select 1 from public.profiles where id=p_user_id) then
  raise exception using errcode='22023',message='BEVI_VALIDATION'; end if;
 if not private.bump_recovery_attempt('generate:'||p_user_id,date_trunc('hour',now()),3) then
  return null; end if;
 insert into public.account_recovery_codes(user_id,code_hash,expires_at) values(p_user_id,p_hash,expiry)
 on conflict(user_id) do update set code_hash=excluded.code_hash,expires_at=excluded.expires_at,used_at=null,
  request_id=null,intent_hash=null,retry_until=null,completed=false;
 return expiry;
end; $$;
revoke all on function public.rotate_recovery_code(uuid,text) from public,anon,authenticated;
grant execute on function public.rotate_recovery_code(uuid,text) to service_role;

create function public.claim_account_recovery(p_username text,p_hash text,p_request_id text,p_intent_hash text) returns jsonb
language plpgsql security definer set search_path=public,extensions as $$
declare v_handle text:=lower(btrim(p_username)); target uuid; saved public.account_recovery_codes;
begin
 if p_hash is null or p_hash !~ '^[a-f0-9]{64}$' or p_request_id is null or p_request_id !~ '^[A-Za-z0-9-]{8,80}$'
  or p_intent_hash is null or p_intent_hash !~ '^[a-f0-9]{64}$' then return '{"status":"invalid"}'; end if;
 select id into target from public.profiles where profiles.handle=v_handle;
 select * into saved from public.account_recovery_codes where user_id=target for update;
 -- An active reservation can only finish/replay its exact intent.
 if saved.code_hash=p_hash and saved.used_at is not null and saved.request_id=p_request_id and saved.intent_hash=p_intent_hash
  and saved.retry_until>now() then
  return jsonb_build_object('status',case when saved.completed then 'complete' else 'pending' end,'userId',target);
 end if;
 -- Crashed/failed workers cannot consume a code permanently. Completed resets
 -- remain consumed; only an expired unfinished lease can reserve a fresh intent.
 if saved.user_id is null or saved.code_hash<>p_hash or saved.expires_at<=now()
   or saved.completed or (saved.used_at is not null and (saved.retry_until is null or saved.retry_until>now()))
 then return '{"status":"invalid"}'; end if;
 update public.account_recovery_codes set used_at=now(),request_id=p_request_id,intent_hash=p_intent_hash,retry_until=now()+interval '5 minutes',completed=false where user_id=target;
 return jsonb_build_object('status','pending','userId',target);
end; $$;
revoke all on function public.claim_account_recovery(text,text,text,text) from public,anon,authenticated;
grant execute on function public.claim_account_recovery(text,text,text,text) to service_role;

create function public.finish_account_recovery(p_user_id uuid,p_request_id text,p_intent_hash text) returns boolean
language plpgsql security definer set search_path=public,extensions as $$
begin
 update public.account_recovery_codes set completed=true where user_id=p_user_id and request_id=p_request_id and intent_hash=p_intent_hash and used_at is not null;
 return found;
end; $$;
revoke all on function public.finish_account_recovery(uuid,text,text) from public,anon,authenticated;
grant execute on function public.finish_account_recovery(uuid,text,text) to service_role;
create function public.abort_account_recovery(p_user_id uuid,p_request_id text,p_intent_hash text) returns void
language sql security definer set search_path=public,extensions as $$
 update public.account_recovery_codes set used_at=null,request_id=null,intent_hash=null,retry_until=null
  where user_id=p_user_id and request_id=p_request_id and intent_hash=p_intent_hash and not completed;
$$;
revoke all on function public.abort_account_recovery(uuid,text,text) from public,anon,authenticated;
grant execute on function public.abort_account_recovery(uuid,text,text) to service_role;
select cron.schedule('purge-recovery-attempts','27 3 * * *',$$delete from public.account_recovery_attempts where window_start<now()-interval '2 days'$$);

commit;
