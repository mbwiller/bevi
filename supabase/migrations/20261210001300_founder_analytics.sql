set local lock_timeout = '5s';

-- #393 / contract 3.25. No existing RPC changes, no export-token use.
create table public.analytics_collection (
  singleton boolean primary key default true check (singleton),
  installed_at timestamptz not null default now(),
  first_received_at timestamptz, last_received_at timestamptz,
  trigger_failures bigint not null default 0
);
insert into public.analytics_collection(singleton) values(true);
create table public.analytics_user_facts (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  created_at timestamptz not null, complete_history boolean not null default false,
  is_internal boolean not null default false,
  distinct_rankings integer not null default 0,
  first_rank_at timestamptz, third_rank_at timestamptz
);
create index analytics_facts_created on public.analytics_user_facts(created_at);
insert into public.analytics_user_facts(user_id,created_at,is_internal)
  select id,created_at,role in ('admin','tester') from public.profiles;
-- Content IDs deliberately survive catalog deletion/merge; only a person's deletion
-- removes their ledger. This preserves distinct-first milestone semantics.
create table public.analytics_ranked_bevs (
  user_id uuid not null references public.profiles(id) on delete cascade,
  bev_id uuid not null, first_at timestamptz not null,
  primary key(user_id,bev_id)
);
create table public.usage_events (
  user_id uuid not null references public.profiles(id) on delete cascade,
  event_id uuid not null, session_id uuid not null, flow_id uuid,
  name text not null, occurred_at timestamptz not null, received_at timestamptz not null default now(),
  platform text not null check(platform in ('ios','web')),
  app_version text not null, build text not null, properties jsonb not null,
  is_internal boolean not null, primary key(user_id,event_id)
);
create index usage_events_time on public.usage_events(occurred_at);
create index usage_events_kind_time on public.usage_events(name,occurred_at,user_id);
create index usage_events_user_kind_time on public.usage_events(user_id,name,occurred_at);
create index usage_events_bev_time on public.usage_events(user_id,(properties->>'bevId'),occurred_at)
  where name in ('search_open','action');
create index usage_events_flow on public.usage_events(user_id,flow_id,occurred_at) where flow_id is not null;
create table public.usage_sessions (
  user_id uuid not null references public.profiles(id) on delete cascade,
  session_id uuid not null, first_at timestamptz not null, last_at timestamptz not null,
  platform text not null, app_version text not null, build text not null, is_internal boolean not null,
  primary key(user_id,session_id)
);
create index usage_sessions_time on public.usage_sessions(first_at);
create table public.usage_user_days (
  user_id uuid not null references public.profiles(id) on delete cascade,
  day date not null, platform text not null, app_version text not null, build text not null,
  is_internal boolean not null, actions bigint not null default 0,
  primary key(user_id,day,platform,app_version,build)
);
create index usage_user_days_day on public.usage_user_days(day,user_id);
create table public.usage_event_days (
  user_id uuid not null references public.profiles(id) on delete cascade,
  day date not null, platform text not null, app_version text not null, build text not null,
  name text not null, dimension text not null, is_internal boolean not null,
  events bigint not null, successes bigint not null, duration_ms bigint not null,
  lag_seconds double precision not null, dropped bigint not null,
  primary key(user_id,day,platform,app_version,build,name,dimension)
);
create index usage_event_days_day on public.usage_event_days(day,name);

alter table public.analytics_collection enable row level security;
alter table public.analytics_user_facts enable row level security;
alter table public.analytics_ranked_bevs enable row level security;
alter table public.usage_events enable row level security;
alter table public.usage_sessions enable row level security;
alter table public.usage_user_days enable row level security;
alter table public.usage_event_days enable row level security;
revoke all on public.analytics_collection,public.analytics_user_facts,public.analytics_ranked_bevs,
  public.usage_events,public.usage_sessions,public.usage_user_days,public.usage_event_days from anon,authenticated;

create function private.analytics_milestone() returns trigger
language plpgsql security definer set search_path='' as $$
declare inserted integer;
begin
  if tg_table_name='profiles' then
    insert into public.analytics_user_facts(user_id,created_at,complete_history,is_internal)
      values(new.id,new.created_at,tg_op='INSERT',new.role in ('admin','tester'))
      on conflict(user_id) do update set is_internal=analytics_user_facts.is_internal or excluded.is_internal;
  elsif new.kind='submit' and new.bev_id is not null then
    insert into public.analytics_ranked_bevs(user_id,bev_id,first_at)
      values(new.user_id,new.bev_id,new.created_at) on conflict do nothing;
    get diagnostics inserted=row_count;
    if inserted=1 then
      update public.analytics_user_facts set
        first_rank_at=case when distinct_rankings=0 then new.created_at else first_rank_at end,
        third_rank_at=case when distinct_rankings=2 then new.created_at else third_rank_at end,
        distinct_rankings=distinct_rankings+1 where user_id=new.user_id;
    end if;
  end if;
  return new;
exception when others then
  -- Measurement failure cannot prevent signup/ranking. The subtransaction has
  -- rolled back the partial ledger, and the gap makes milestones ineligible.
  begin
    update public.analytics_collection set trigger_failures=trigger_failures+1;
    if tg_table_name='ranking_events' then
      update public.analytics_user_facts set complete_history=false where user_id=new.user_id;
    end if;
  exception when others then null; end;
  raise log 'Bevi analytics milestone failed (SQLSTATE %)',sqlstate;
  return new;
end; $$;
revoke all on function private.analytics_milestone() from public,anon,authenticated;
create trigger analytics_profile_milestone after insert or update of role on public.profiles
  for each row execute function private.analytics_milestone();
create trigger analytics_ranking_milestone after insert on public.ranking_events
  for each row execute function private.analytics_milestone();

-- Existing observations are left unknown; never backfill from mutable rankings.
alter table public.recommendation_outcomes add column reaction smallint check(reaction between 1 and 3);
alter table public.recommendation_requests add column analytics_platform text;
alter table public.recommendation_requests add column analytics_app_version text;
alter table public.recommendation_requests add column analytics_build text;
alter table public.recommendation_requests add column analytics_session_id uuid;
alter table public.recommendation_requests add column analytics_internal boolean;
create index recommendation_impressions_time on public.recommendation_impressions(observed_at);
create index recommendation_impressions_bev_time on public.recommendation_impressions(bev_id,observed_at desc,request_id desc);
create index recommendation_requests_time on public.recommendation_requests(created_at);
create index recommendation_outcomes_time on public.recommendation_outcomes(occurred_at,user_id,bev_id);
create index ranking_events_time on public.ranking_events(created_at,user_id);
create function private.analytics_reaction() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.kind in ('ranked','reranked') then
    select r.bucket into new.reaction from public.rankings r where r.user_id=new.user_id and r.bev_id=new.bev_id;
  end if;
  return new;
exception when others then
  new.reaction:=null;
  return new;
end; $$;
revoke all on function private.analytics_reaction() from public,anon,authenticated;
create trigger analytics_reaction_at_action before insert on public.recommendation_outcomes
  for each row execute function private.analytics_reaction();

create function public.can_read_founder_analytics() returns boolean
language plpgsql stable security definer set search_path='' as $$
begin
  if auth.uid() is null then raise exception 'BEVI_UNAUTHORIZED' using errcode='42501'; end if;
  return public.is_admin();
end; $$;
revoke all on function public.can_read_founder_analytics() from public,anon;
grant execute on function public.can_read_founder_analytics() to authenticated;

create index usage_events_user_received on public.usage_events(user_id,received_at);

create function public.record_usage_events(p_events jsonb,p_expected_user_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  uid uuid:=auth.uid(); v jsonb; props jsonb; allowed text[]; k text; eid uuid;
  sid uuid; fid uuid; ts timestamptz; internal boolean; dim text; d date;
  accepted jsonb:='[]'::jsonb; inserted integer; wrote boolean:=false; daily_count integer;
  uuid_pattern constant text:='^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$';
begin
  if uid is null or uid is distinct from p_expected_user_id then raise exception 'BEVI_UNAUTHORIZED' using errcode='42501'; end if;
  if p_events is null or jsonb_typeof(p_events)<>'array' or jsonb_array_length(p_events)>50
     or octet_length(p_events::text)>65536 then raise exception 'BEVI_VALIDATION' using errcode='22023'; end if;
  select role in ('admin','tester') into internal from public.profiles where id=uid;
  if internal is null then raise exception 'BEVI_UNAUTHORIZED' using errcode='42501'; end if;
  if jsonb_array_length(p_events)>0 then perform public.assert_rate('usage_events',60,interval '1 minute'); end if;
  -- Serialize batches for this user so concurrent requests cannot pass the daily cap.
  perform pg_advisory_xact_lock(hashtextextended('usage-daily:'||uid::text,0));
  for v in select * from jsonb_array_elements(p_events) loop
    if jsonb_typeof(v)<>'object' or v->>'schemaVersion' is distinct from '1' or jsonb_typeof(v->'schemaVersion')<>'number'
       or exists(select 1 from jsonb_object_keys(v) x where x not in
         ('schemaVersion','id','sessionId','flowId','occurredAt','platform','appVersion','build','name','properties'))
       or coalesce(v->>'id','') !~ uuid_pattern or coalesce(v->>'sessionId','') !~ uuid_pattern
       or (v?'flowId' and coalesce(v->>'flowId','') !~ uuid_pattern)
       or coalesce(v->>'platform','') not in ('ios','web')
       or coalesce(v->>'appVersion','') !~ '^(unknown|[0-9]{1,4}\.[0-9]{1,4}\.[0-9]{1,4}([-+][0-9A-Za-z.]{1,24})?)$'
       or coalesce(v->>'build','') !~ '^(web|unknown|[0-9]{1,12})$'
       or exists(select 1 from jsonb_each(v) x where x.key in ('id','sessionId','flowId','occurredAt','platform','appVersion','build','name') and jsonb_typeof(x.value)<>'string')
       or length(coalesce(v->>'occurredAt',''))>40 or coalesce(v->>'occurredAt','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T'
       or coalesce(v->>'name','') not in ('foreground','action','onboarding','search','search_open','barcode',
         'comparison_start','comparison_complete','draft_save','draft_resume','draft_complete','recommendation_context','delivery_health')
       or jsonb_typeof(v->'properties') is distinct from 'object' then
      raise exception 'BEVI_VALIDATION' using errcode='22023';
    end if;
    eid:=(v->>'id')::uuid; sid:=(v->>'sessionId')::uuid; fid:=(v->>'flowId')::uuid;
    -- First accepted payload wins, even if a replay arrives after the late window.
    if exists(select 1 from public.usage_events where user_id=uid and event_id=eid) then
      accepted:=accepted||jsonb_build_array(eid); continue;
    end if;
    -- Only the first unseen ID needs a daily count. A replay-only batch
    -- returns its original acknowledgements even at the daily limit.
    if daily_count is null then
      select count(*) into daily_count from public.usage_events where user_id=uid
        and received_at >= date_trunc('day',now() at time zone 'UTC') at time zone 'UTC';
    end if;
    begin ts:=(v->>'occurredAt')::timestamptz;
    exception when others then raise exception 'BEVI_VALIDATION' using errcode='22023'; end;
    if ts is null or not isfinite(ts) or ts<now()-interval '7 days' or ts>now()+interval '5 minutes' then
      raise exception 'BEVI_VALIDATION' using errcode='22023';
    end if;
    props:=v->'properties';
    allowed:=case v->>'name'
      when 'foreground' then array[]::text[]
      when 'action' then array['action','ok','errorCode','durationMs','bevId','categoryId']
      when 'onboarding' then array['step']
      when 'search' then array['source','resultCount','peopleCount']
      when 'search_open' then array['source','bevId','categoryId']
      when 'barcode' then array['ok','resultCount','errorCode','durationMs']
      when 'comparison_start' then array['bevId'] when 'comparison_complete' then array['bevId','resultCount']
      when 'draft_save' then array['kind'] when 'draft_resume' then array['kind'] when 'draft_complete' then array['kind']
      when 'recommendation_context' then array['requestId'] when 'delivery_health' then array['dropped','attempts'] end;
    if exists(select 1 from jsonb_object_keys(props) x where not(x=any(allowed))) then
      raise exception 'BEVI_VALIDATION' using errcode='22023';
    end if;
    if (props?'action' and coalesce(props->>'action','') not in
       ('signup_complete','ranking_submit','ranking_rerank','ranking_remove','save','unsave','drink_create',
        'list_create','list_view','list_add','list_remove','list_reorder','list_share','list_unshare','tasting_log',
        'follow','unfollow','like','unlike','comment','comment_remove','rec_hide','rec_undo','rec_reset'))
       or (props?'ok' and jsonb_typeof(props->'ok')<>'boolean')
       or (props?'errorCode' and coalesce(props->>'errorCode','') not in
         ('unauthorized','not_found','conflict','validation','rate_limited','age_restricted','network','unknown'))
       or (props?'source' and coalesce(props->>'source','') not in ('catalog','people','popular','scan'))
       or (props?'step' and coalesce(props->>'step','') not in ('profile','picks','complete'))
       or (props?'kind' and coalesce(props->>'kind','') not in ('ranking','creation'))
       or (props?'bevId' and coalesce(props->>'bevId','') !~ uuid_pattern)
       or (props?'requestId' and coalesce(props->>'requestId','') !~ uuid_pattern)
       or (props?'categoryId' and not exists(select 1 from public.categories where id=props->>'categoryId')) then
      raise exception 'BEVI_VALIDATION' using errcode='22023';
    end if;
    foreach k in array array['durationMs','resultCount','peopleCount','dropped','attempts'] loop
      if props?k and (jsonb_typeof(props->k)<>'number' or (props->>k) !~ '^[0-9]{1,6}$'
         or (props->>k)::numeric>case when k='durationMs' then 120000 else 10000 end) then
        raise exception 'BEVI_VALIDATION' using errcode='22023';
      end if;
    end loop;
    if (v->>'name'='action' and not(props?'action' and props?'ok' and props?'durationMs'))
       or (v->>'name'='onboarding' and not(props?'step'))
       or (v->>'name'='search' and not(props?'source' and props?'resultCount'))
       or (v->>'name'='search_open' and not(props?'source' and props?'bevId'))
       or (v->>'name'='barcode' and not(props?'ok' and props?'resultCount'))
       or (v->>'name' in ('comparison_start','comparison_complete','draft_save','draft_resume','draft_complete') and fid is null)
       or (v->>'name' in ('draft_save','draft_resume','draft_complete') and not(props?'kind'))
       or (v->>'name'='recommendation_context' and not(props?'requestId')) then
      raise exception 'BEVI_VALIDATION' using errcode='22023';
    end if;
    if v->>'name'='recommendation_context' then
      if not exists(select 1 from public.recommendation_requests where id=(props->>'requestId')::uuid and user_id=uid) then
        raise exception 'BEVI_VALIDATION' using errcode='22023';
      end if;
      update public.recommendation_requests set analytics_platform=v->>'platform',
        analytics_app_version=v->>'appVersion',analytics_build=v->>'build',analytics_session_id=sid,analytics_internal=internal
        where id=(props->>'requestId')::uuid and user_id=uid and analytics_platform is null;
    end if;
    if daily_count>=2000 then raise exception 'BEVI_RATE_LIMITED' using errcode='P0001'; end if;
    insert into public.usage_events(user_id,event_id,session_id,flow_id,name,occurred_at,platform,app_version,build,properties,is_internal)
      values(uid,eid,sid,fid,v->>'name',ts,v->>'platform',v->>'appVersion',v->>'build',props,internal) on conflict do nothing;
    get diagnostics inserted=row_count;
    accepted:=accepted||jsonb_build_array(eid);
    if inserted=0 then continue; end if;
    daily_count:=daily_count+1;
    d:=(ts at time zone 'America/New_York')::date;
    dim:=coalesce(props->>'action',props->>'step',props->>'kind',props->>'source','all');
    insert into public.usage_event_days(user_id,day,platform,app_version,build,name,dimension,is_internal,events,successes,duration_ms,lag_seconds,dropped)
      values(uid,d,v->>'platform',v->>'appVersion',v->>'build',v->>'name',dim,internal,1,
        case when props->>'ok'='true' then 1 else 0 end,coalesce((props->>'durationMs')::int,0),
        greatest(0,extract(epoch from now()-ts)),coalesce((props->>'dropped')::int,0))
      on conflict(user_id,day,platform,app_version,build,name,dimension) do update set
        events=usage_event_days.events+1, successes=usage_event_days.successes+excluded.successes,
        duration_ms=usage_event_days.duration_ms+excluded.duration_ms,lag_seconds=usage_event_days.lag_seconds+excluded.lag_seconds,
        dropped=usage_event_days.dropped+excluded.dropped,is_internal=usage_event_days.is_internal or excluded.is_internal;
    if v->>'name' not in ('recommendation_context','delivery_health') then
      insert into public.usage_user_days(user_id,day,platform,app_version,build,is_internal,actions)
        values(uid,d,v->>'platform',v->>'appVersion',v->>'build',internal,case when v->>'name'='action' and props->>'ok'='true' then 1 else 0 end)
        on conflict(user_id,day,platform,app_version,build) do update set
          actions=usage_user_days.actions+excluded.actions,is_internal=usage_user_days.is_internal or excluded.is_internal;
      insert into public.usage_sessions(user_id,session_id,first_at,last_at,platform,app_version,build,is_internal)
        values(uid,sid,ts,ts,v->>'platform',v->>'appVersion',v->>'build',internal)
        on conflict(user_id,session_id) do update set
          platform=case when excluded.first_at<usage_sessions.first_at then excluded.platform else usage_sessions.platform end,
          app_version=case when excluded.first_at<usage_sessions.first_at then excluded.app_version else usage_sessions.app_version end,
          build=case when excluded.first_at<usage_sessions.first_at then excluded.build else usage_sessions.build end,
          first_at=least(usage_sessions.first_at,excluded.first_at),last_at=greatest(usage_sessions.last_at,excluded.last_at),
          is_internal=usage_sessions.is_internal or excluded.is_internal;
    end if;
    wrote:=true;
  end loop;
  if wrote then
    update public.analytics_collection set first_received_at=coalesce(first_received_at,now()),last_received_at=now();
  end if;
  return jsonb_build_object('acceptedIds',accepted,'receivedAt',now());
end; $$;
revoke all on function public.record_usage_events(jsonb,uuid) from public,anon;
grant execute on function public.record_usage_events(jsonb,uuid) to authenticated;

select cron.schedule('purge-usage-observations','43 3 * * *',$$
  delete from public.usage_events where occurred_at<now()-interval '210 days';
  delete from public.usage_sessions where last_at<now()-interval '210 days';
  delete from public.usage_event_days where day<((now()-interval '210 days') at time zone 'America/New_York')::date;
  delete from public.usage_user_days where day<((now()-interval '210 days') at time zone 'America/New_York')::date;
$$);
