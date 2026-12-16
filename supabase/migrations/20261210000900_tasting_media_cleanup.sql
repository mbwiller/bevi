set local lock_timeout = '5s';

-- Separate transaction from 00800: VALIDATE takes SHARE UPDATE EXCLUSIVE, not
-- the ACCESS EXCLUSIVE held by DROP CONSTRAINT. Normal feed reads/writes continue.
alter table public.feed_events validate constraint feed_events_ranking_id_fkey;

-- Storage deletes use the Storage API, never raw storage.objects DML.
-- No profile FK: account deletion must leave its cleanup work available to the worker.
create table public.tasting_media_cleanup (
 id bigint generated always as identity primary key,
 owner_id uuid not null,
 path text not null unique,
 queued_at timestamptz not null default now(),
 attempts int not null default 0,
 claimed_at timestamptz,
 last_error text
);
alter table public.tasting_media_cleanup enable row level security;
revoke all on public.tasting_media_cleanup from anon,authenticated;
grant select on public.tasting_media_cleanup to authenticated;
create policy tasting_cleanup_admin on public.tasting_media_cleanup for select to authenticated using(public.is_admin());
-- All attachment paths take the same queue reservation as photo editing.
create function private.reserve_tasting_photos(p_paths text[]) returns void
language plpgsql security definer set search_path=public,extensions as $$
declare uid uuid:=auth.uid(); v_path text;
begin
 if uid is null then raise exception 'BEVI_UNAUTHORIZED' using errcode='42501'; end if;
 if p_paths is null or coalesce(array_ndims(p_paths),1)<>1 or cardinality(p_paths)>3
   or (select count(distinct p) from unnest(p_paths) p)<>cardinality(p_paths) then
  raise exception 'BEVI_VALIDATION' using errcode='22023',detail='photoAssetIds'; end if;
 foreach v_path in array p_paths loop
  if v_path is null or v_path !~* '^[0-9a-f-]{36}/[A-Za-z0-9._-]{1,200}$'
    or split_part(v_path,'/',1)<>uid::text or split_part(v_path,'/',2) in ('.','..') then
   raise exception 'BEVI_VALIDATION' using errcode='22023',detail='photoAssetIds'; end if;
 end loop;
 insert into public.tasting_media_cleanup(owner_id,path)
  select uid,p from unnest(p_paths) p order by p on conflict(path) do nothing;
 perform q.id from public.tasting_media_cleanup q where q.path=any(p_paths) order by q.path for update;
 if exists(select 1 from public.tasting_media_cleanup q where q.path=any(p_paths) and q.claimed_at is not null) then
  raise exception 'BEVI_VALIDATION' using errcode='22023',detail='photoAssetIds:cleanup_in_progress'; end if;
 -- Recheck after the lock: cleanup might have finished before our reservation.
 foreach v_path in array p_paths loop
  if not exists(select 1 from storage.objects o where o.bucket_id='bev-photos' and o.name=v_path
    and (storage.foldername(o.name))[1]=uid::text) then
   raise exception 'BEVI_VALIDATION' using errcode='22023',detail='photoAssetIds'; end if;
 end loop;
 delete from public.tasting_media_cleanup where path=any(p_paths) and claimed_at is null;
end; $$;
revoke all on function private.reserve_tasting_photos(text[]) from public,anon,authenticated;

create function private.queue_tasting_media_cleanup() returns trigger
language plpgsql security definer set search_path=public,extensions as $$
begin
 insert into public.tasting_media_cleanup(owner_id,path)
 select old.owner_id,p from unnest(old.photo_paths) p where (storage.foldername(p))[1]=old.owner_id::text on conflict(path) do nothing;
 return old;
end; $$;
revoke all on function private.queue_tasting_media_cleanup() from public,anon,authenticated;
create trigger queue_tasting_media_cleanup before delete on public.tasting_posts for each row execute function private.queue_tasting_media_cleanup();

create function public.claim_tasting_media_cleanup() returns table(id bigint,path text)
language plpgsql security definer set search_path=public,extensions as $$
begin
 -- Retained catalog/ranking media and photos another occasion still uses never get deleted.
 delete from public.tasting_media_cleanup q where
  exists(select 1 from public.bevs b where b.photo_path=q.path or b.thumb_path=q.path)
  or exists(select 1 from public.rankings r where r.photo_path=q.path)
  or exists(select 1 from public.bev_icon_jobs j where j.source_photo_path=q.path)
  or exists(select 1 from public.tasting_posts t where q.path=any(t.photo_paths));
 return query with candidates as (
  select q.id from public.tasting_media_cleanup q where q.attempts<5 and (q.claimed_at is null or q.claimed_at<now()-interval '10 minutes')
  order by q.id for update skip locked limit 25
 ) update public.tasting_media_cleanup q set attempts=q.attempts+1,claimed_at=now()
 from candidates c where q.id=c.id returning q.id,q.path;
end; $$;
revoke all on function public.claim_tasting_media_cleanup() from public,anon,authenticated;
grant execute on function public.claim_tasting_media_cleanup() to service_role;
create function public.finish_tasting_media_cleanup(p_ids bigint[],p_error text default null) returns void
language plpgsql security definer set search_path=public,extensions as $$
begin
 if p_error is null then delete from public.tasting_media_cleanup where id=any(p_ids);
 else update public.tasting_media_cleanup set last_error=left(p_error,200) where id=any(p_ids); end if;
end; $$;
revoke all on function public.finish_tasting_media_cleanup(bigint[],text) from public,anon,authenticated;
grant execute on function public.finish_tasting_media_cleanup(bigint[],text) to service_role;

create function private.drain_tasting_media_cleanup() returns void
language plpgsql security definer set search_path=public,extensions as $$
declare endpoint text; token text;
begin
 if not exists(select 1 from public.tasting_media_cleanup where attempts<5) then return; end if;
 select decrypted_secret into endpoint from vault.decrypted_secrets where name='tasting_cleanup_function_url' limit 1;
 select decrypted_secret into token from vault.decrypted_secrets where name='tasting_cleanup_webhook_token' limit 1;
 if endpoint is null or token is null then return; end if;
 perform net.http_post(url:=endpoint,headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||token),body:='{}'::jsonb,timeout_milliseconds:=10000);
end; $$;
revoke all on function private.drain_tasting_media_cleanup() from public,anon,authenticated;
select cron.schedule('tasting-media-cleanup','*/10 * * * *','select private.drain_tasting_media_cleanup()');
