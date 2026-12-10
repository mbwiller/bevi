-- Preserve the existing v2 signatures/leases while protecting artwork that
-- arrives after enqueue or even after a generation has started.
create or replace function public.claim_bev_icon_jobs_v2(p_limit integer default 1)
returns table(bev_id uuid, source_photo_path text, attempt_count integer, claim_token uuid)
language plpgsql security definer set search_path = public, extensions as $$
#variable_conflict use_column
begin
  -- A merge or catalog publish can supply artwork after enqueue. Satisfy that
  -- work without spending a provider call or changing the existing image.
  with satisfied as (
    update public.bev_icon_jobs j set status='completed',completed_at=now(),
      retryable=false,claim_token=null,last_error=null
    where j.status <> 'completed' and exists (
      select 1 from public.bevs b where b.id=j.bev_id and
        (b.generated_icon_path is not null or exists(select 1 from public.bev_icons bi where bi.bev_id=b.id))
    ) returning j.bev_id
  ) update public.bevs b set icon_status='completed' where b.id in (select s.bev_id from satisfied s);
  with expired as (
    update public.bev_icon_jobs j
       set status = 'failed', retryable = false, claim_token = null,
           last_error = coalesce(j.last_error, 'generation_expired_or_unavailable')
     where j.status <> 'completed' and (j.retryable or j.status = 'processing')
       and (j.created_at < now() - public.bev_icon_give_up_after()
         or (j.attempt_count >= public.bev_icon_max_attempts()
             and (j.status <> 'processing' or j.started_at < now() - public.bev_icon_stale_after()))
         or not exists (select 1 from public.bevs b where b.id = j.bev_id and b.status = 'active'))
    returning j.bev_id
  ) update public.bevs b set icon_status = 'failed' where b.id in (select e.bev_id from expired e);

  return query
  with candidates as (
    select j.bev_id from public.bev_icon_jobs j
    join public.bevs b on b.id = j.bev_id and b.status = 'active'
    where b.generated_icon_path is null and not exists(select 1 from public.bev_icons bi where bi.bev_id=b.id)
      and j.retryable and j.attempt_count < public.bev_icon_max_attempts()
      and j.created_at >= now() - public.bev_icon_give_up_after()
      and j.next_attempt_at <= now()
      and (j.status in ('pending', 'failed')
        or (j.status = 'processing' and j.started_at < now() - public.bev_icon_stale_after()))
    order by j.created_at, j.bev_id
    limit least(greatest(coalesce(p_limit, 1), 1), 25)
    for update of j skip locked
  ), claimed as (
    update public.bev_icon_jobs j
       set status = 'processing', attempt_count = j.attempt_count + 1,
           started_at = now(), completed_at = null, last_error = null,
           claim_token = gen_random_uuid()
     where j.bev_id in (select c.bev_id from candidates c)
    returning j.*
  ), marked as (
    update public.bevs b set icon_status = 'processing'
    where b.id in (select c.bev_id from claimed c) returning b.id
  ) select c.bev_id, c.source_photo_path, c.attempt_count, c.claim_token from claimed c;
end;
$$;

create or replace function public.finish_bev_icon_job_v2(
  p_bev_id uuid, p_claim_token uuid, p_status text,
  p_icon_path text default null, p_error text default null,
  p_label_band jsonb default null, p_retryable boolean default true
) returns boolean language plpgsql security definer set search_path = public, extensions as $$
declare j public.bev_icon_jobs; v_retry boolean;
begin
  select * into j from public.bev_icon_jobs where bev_id = p_bev_id for update;
  if not found or j.status <> 'processing' or j.claim_token is distinct from p_claim_token
    or p_claim_token is null then return false; end if;
  if p_status is null or p_status not in ('completed', 'failed') then
    raise exception 'BEVI_VALIDATION' using errcode = '22023', detail = 'status';
  end if;
  if p_status = 'completed' and p_icon_path is distinct from
      (p_bev_id::text || '/' || p_claim_token::text || '/icon-768.png') then
    raise exception 'BEVI_VALIDATION' using errcode = '22023', detail = 'iconPath';
  end if;
  -- Serialize publication against a merge's Bev update and authored-icon FK inserts.
  perform 1 from public.bevs where id=p_bev_id for update;
  if not exists (select 1 from public.bevs where id = p_bev_id and status = 'active') then
    update public.bev_icon_jobs set status = 'failed', retryable = false,
      claim_token = null, last_error = 'bev_unavailable' where bev_id = p_bev_id;
    update public.bevs set icon_status = 'failed' where id = p_bev_id;
    return true;
  end if;
  if exists(select 1 from public.bevs where id=p_bev_id and generated_icon_path is not null)
    or exists(select 1 from public.bev_icons where bev_id=p_bev_id) then
    update public.bev_icon_jobs set status='completed',completed_at=now(),retryable=false,
      claim_token=null,last_error=null where bev_id=p_bev_id;
    update public.bevs set icon_status='completed' where id=p_bev_id;
    return true;
  end if;
  if p_status = 'completed' then
    update public.bev_icon_jobs set status = 'completed', completed_at = now(),
      claim_token = null, retryable = false, last_error = null where bev_id = p_bev_id;
    update public.bevs set generated_icon_path = p_icon_path, icon_label_band = p_label_band,
      icon_status = 'completed' where id = p_bev_id;
  else
    v_retry := coalesce(p_retryable, false) and j.attempt_count < public.bev_icon_max_attempts()
      and j.created_at >= now() - public.bev_icon_give_up_after();
    update public.bev_icon_jobs set status = 'failed', completed_at = null,
      retryable = v_retry, claim_token = null, last_error = left(p_error, 500),
      next_attempt_at = now() + make_interval(secs => least(1800, 60 * power(2, greatest(j.attempt_count - 1, 0)))::integer)
      where bev_id = p_bev_id;
    update public.bevs set icon_status = case when v_retry then 'pending' else 'failed' end where id = p_bev_id;
  end if;
  return true;
end;
$$;

-- Operator-only wiring and diagnostics. No job is claimed, requeued or enabled
-- by this migration. The Edge Function's explicit enable switch still owns spend.

create function public.configure_bev_icon_worker(p_function_url text, p_webhook_token text)
returns void language plpgsql security definer set search_path = public, extensions as $$
declare v_id uuid; v_job bigint;
begin
  if p_function_url is null or p_function_url !~
    '^https://[a-z0-9]{20}\.supabase\.co/functions/v1/generate-bev-icon$' then
    raise exception 'BEVI_VALIDATION' using errcode = '22023', detail = 'iconFunctionUrl';
  end if;
  -- Dedicated random bearer only. A JWT/service-role key must never enter pg_net.
  if p_webhook_token is null or p_webhook_token !~ '^[A-Za-z0-9_-]{32,128}$'
    or p_webhook_token like 'sb_secret_%' or p_webhook_token like 'sb_publishable_%' then
    raise exception 'BEVI_VALIDATION' using errcode = '22023', detail = 'iconWebhookToken';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('bevi.icon-worker.configuration', 0));
  select id into v_id from vault.secrets where name = 'icon_function_url';
  if found then
    perform vault.update_secret(v_id, p_function_url);
  else
    perform vault.create_secret(p_function_url, 'icon_function_url', 'Bevi icon worker endpoint');
  end if;
  select id into v_id from vault.secrets where name = 'icon_webhook_token';
  if found then
    perform vault.update_secret(v_id, p_webhook_token);
  else
    perform vault.create_secret(p_webhook_token, 'icon_webhook_token', 'Dedicated Bevi icon webhook bearer');
  end if;
  v_job := cron.schedule('drain-bev-icon-jobs', '* * * * *', 'select public.drain_bev_icon_jobs();');
  perform cron.alter_job(v_job, active := true);
end;
$$;

-- Missing art only: a retry never replaces authored/generated art or steals a
-- live lease. The original upload is preferable to a later processed photo.
create view public.bev_icon_backfill_candidates with (security_invoker = true) as
  select b.id as bev_id, photo.path as source_photo_path
  from public.bevs b left join public.bev_icon_jobs j on j.bev_id=b.id
  join lateral (
    select candidate.path from (values (j.source_photo_path,0),(b.photo_path,1)) candidate(path,preference)
    where candidate.path ~* '^[0-9a-f-]{36}/[A-Za-z0-9._-]{1,200}$'
      and split_part(candidate.path,'/',2) not in ('.','..')
      and exists(select 1 from storage.objects o where o.bucket_id='bev-photos' and o.name=candidate.path)
    order by candidate.preference limit 1
  ) photo on true
  where b.status='active' and b.generated_icon_path is null
    and not exists(select 1 from public.bev_icons bi where bi.bev_id=b.id)
    and (j.bev_id is null or (j.status <> 'completed'
      and not (j.status='processing' and j.started_at >= now()-public.bev_icon_stale_after())
      and (not j.retryable or j.created_at < now()-public.bev_icon_give_up_after()
        or j.attempt_count >= public.bev_icon_max_attempts())));
revoke all on public.bev_icon_backfill_candidates from public,anon,authenticated;
grant select on public.bev_icon_backfill_candidates to service_role;

create function public.backfill_bev_icon_jobs(p_limit integer default 25, p_apply boolean default false, p_after uuid default null)
returns table(bev_id uuid) language plpgsql security definer set search_path=public,extensions as $$
#variable_conflict use_column
declare v_ids uuid[];
begin
  if p_limit is null or p_limit < 1 or p_limit > 25 then
    raise exception 'BEVI_VALIDATION' using errcode='22023',detail='limit';
  end if;
  if not coalesce(p_apply,false) then
    return query select c.bev_id from public.bev_icon_backfill_candidates c
      where p_after is null or c.bev_id > p_after order by c.bev_id limit p_limit;
    return;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('bevi.icon-worker.backfill',0));
  with candidates as (
    select c.* from public.bev_icon_backfill_candidates c
      where p_after is null or c.bev_id > p_after order by c.bev_id limit p_limit
  ), queued as (
    insert into public.bev_icon_jobs(bev_id,source_photo_path)
      select c.bev_id,c.source_photo_path from candidates c
    on conflict(bev_id) do update set source_photo_path=excluded.source_photo_path,status='pending',retryable=true,attempt_count=0,
      claim_token=null,started_at=null,completed_at=null,last_error=null,created_at=now(),next_attempt_at=now()
    where bev_icon_jobs.status <> 'completed'
      and not (bev_icon_jobs.status='processing' and bev_icon_jobs.started_at >= now()-public.bev_icon_stale_after())
      and (not bev_icon_jobs.retryable or bev_icon_jobs.created_at < now()-public.bev_icon_give_up_after()
        or bev_icon_jobs.attempt_count >= public.bev_icon_max_attempts())
    returning bev_icon_jobs.bev_id
  ) select array_agg(q.bev_id order by q.bev_id) into v_ids from queued q;
  update public.bevs set icon_status='pending' where id=any(v_ids) and generated_icon_path is null;
  if cardinality(v_ids)>0 then perform public.drain_bev_icon_jobs(); end if;
  return query select unnest(v_ids);
end;
$$;
alter function public.backfill_bev_icon_jobs(integer,boolean,uuid) owner to postgres;
revoke all on function public.backfill_bev_icon_jobs(integer,boolean,uuid) from public,anon,authenticated;
grant execute on function public.backfill_bev_icon_jobs(integer,boolean,uuid) to service_role;
comment on function public.backfill_bev_icon_jobs(integer,boolean,uuid) is
  'Operator-only preview/apply of at most 25 missing photo-backed drink icons. Defaults to preview. Existing artwork and live leases are excluded; re-running does not reset newly queued work. No provider is called directly.';

create function public.get_bev_icon_pipeline_health(p_function_url text, p_token_sha256 text)
returns jsonb language plpgsql stable security definer set search_path = public, extensions as $$
declare v_url text; v_token text; v_checks jsonb; v_queue jsonb; v_ready boolean;
begin
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'icon_function_url';
  select decrypted_secret into v_token from vault.decrypted_secrets where name = 'icon_webhook_token';
  v_checks := jsonb_build_object(
    'functionUrlMatches', coalesce(v_url = p_function_url and v_url <> '', false),
    'webhookTokenMatches', coalesce(p_token_sha256 ~ '^[a-f0-9]{64}$'
      and encode(extensions.digest(v_token, 'sha256'), 'hex') = p_token_sha256 and length(v_token) >= 32, false),
    'drainScheduled', exists(select 1 from cron.job where jobname = 'drain-bev-icon-jobs'
      and active and schedule = '* * * * *' and trim(command) = 'select public.drain_bev_icon_jobs();'),
    'networkExtension', exists(select 1 from pg_extension where extname = 'pg_net'),
    'styleBucket', exists(select 1 from storage.buckets where id = 'bev-style-refs'
      and not public and file_size_limit >= 1048576
      and allowed_mime_types @> array['image/png','application/json']),
    'outputBucket', exists(select 1 from storage.buckets where id = 'bev-generated-icons'
      and public and file_size_limit >= 2097152 and allowed_mime_types @> array['image/png'])
  );
  select bool_and(value::boolean) into v_ready from jsonb_each_text(v_checks);
  select jsonb_build_object(
    'pending', count(*) filter(where j.status = 'pending'),
    'processing', count(*) filter(where j.status = 'processing'),
    'completed', count(*) filter(where j.status = 'completed'),
    'terminal', count(*) filter(where j.status = 'failed' and not j.retryable),
    'expired', count(*) filter(where j.status <> 'completed' and j.created_at < now() - public.bev_icon_give_up_after()),
    'eligible', count(*) filter(where b.status = 'active' and b.generated_icon_path is null
      and not exists(select 1 from public.bev_icons bi where bi.bev_id=b.id) and j.retryable
      and j.attempt_count < public.bev_icon_max_attempts()
      and j.created_at >= now() - public.bev_icon_give_up_after()
      and j.next_attempt_at <= now()
      and (j.status in ('pending','failed') or (j.status = 'processing' and j.started_at < now() - public.bev_icon_stale_after()))),
    'oldestPendingAt', min(j.created_at) filter(where j.status in ('pending','failed') and j.retryable)
  ) into v_queue from public.bev_icon_jobs j join public.bevs b on b.id = j.bev_id;
  v_queue := v_queue || jsonb_build_object('backfillEligible',(select count(*) from public.bev_icon_backfill_candidates));
  return jsonb_build_object('version', 1, 'ready', v_ready, 'checks', v_checks, 'queue', v_queue);
end;
$$;

alter function public.configure_bev_icon_worker(text,text) owner to postgres;
alter function public.get_bev_icon_pipeline_health(text,text) owner to postgres;
revoke all on function public.configure_bev_icon_worker(text,text),
  public.get_bev_icon_pipeline_health(text,text) from public, anon, authenticated;
grant execute on function public.configure_bev_icon_worker(text,text),
  public.get_bev_icon_pipeline_health(text,text) to service_role;
comment on function public.configure_bev_icon_worker(text,text) is
  'Operator only: idempotently configure the two dedicated icon Vault secrets and the existing minute drain. Does not enable the Edge Function, claim jobs, backfill or expose secrets. Run with generation disabled.';
comment on function public.get_bev_icon_pipeline_health(text,text) is
  'Operator only: compare worker configuration using a token digest, verify cron/buckets and report aggregate queue counts. No raw secrets, photo paths or user identifiers are returned. Never claims jobs.';
notify pgrst, 'reload schema';
