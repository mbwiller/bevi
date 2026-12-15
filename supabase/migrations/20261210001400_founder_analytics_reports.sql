begin;

-- #393. All functions returning analytics require an admin through the sole
-- public entry point. Helpers are private and not executable by client roles.
create function private.analytics_row(p_metric text,p_group text,p_value numeric,p_users bigint default null,
  p_denominator numeric default null,p_status text default 'available',p_note text default '') returns jsonb
language sql immutable set search_path='' as $$
 select jsonb_build_object('metric',p_metric,'group',p_group,'value',case when p_status in ('available','partial') then p_value end,
   'users',case when p_status<>'not_instrumented' then p_users end,
   'denominator',p_denominator,'status',p_status,'note',p_note);
$$;
revoke all on function private.analytics_row(text,text,numeric,bigint,numeric,text,text) from public,anon,authenticated;

create function private.analytics_period(p_from date,p_to date,p_platform text,p_version text,p_internal boolean,p_cohort text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  lo timestamptz:=p_from::timestamp at time zone 'America/New_York';
  hi timestamptz:=(p_to+1)::timestamp at time zone 'America/New_York';
  today date:=(now() at time zone 'America/New_York')::date;
  installed timestamptz; collected timestamptz; rec_first timestamptz; error_first timestamptz;
  us text; rs text; js text; rec_status text;
  result jsonb; reactions jsonb;
begin
  select installed_at into installed from public.analytics_collection;
  select min(e.occurred_at) into collected from public.usage_events e
    join public.profiles p on p.id=e.user_id join public.analytics_user_facts f on f.user_id=p.id
    where e.occurred_at>=now()-interval '210 days'
      and (p_internal or (not e.is_internal and not f.is_internal and p.role not in ('admin','tester')))
      and (p_platform is null or e.platform=p_platform) and (p_version is null or e.app_version=p_version);
  us:=case when collected is null or hi<=collected then 'not_instrumented'
    when lo<collected or p_to=today then 'partial' else 'available' end;
  rs:=case when p_platform is not null or p_version is not null then 'unavailable' else 'available' end;
  js:=case when hi<now()-interval '30 days' then 'unavailable'
    when lo<now()-interval '30 days' then 'partial' else 'available' end;
  select min(r.created_at) into rec_first from public.recommendation_requests r
    where r.created_at>=now()-interval '90 days' and (p_platform is null or r.analytics_platform=p_platform)
      and (p_version is null or r.analytics_app_version=p_version);
  rec_status:=case when rec_first is null or hi<=rec_first then 'not_instrumented'
    when lo<rec_first or lo<now()-interval '90 days' then 'partial' else 'available' end;
  select min(received_at) into error_first from public.app_error_reports where received_at>=now()-interval '30 days';
  if error_first is null or hi<=error_first then js:='not_instrumented'; end if;
  with
  people as materialized (
    select p.id,f.created_at,f.complete_history,f.first_rank_at,f.third_rank_at from public.profiles p
      join public.analytics_user_facts f on f.user_id=p.id
      where (p_internal or (not f.is_internal and p.role not in ('admin','tester')))
      and (p_cohort='all' or (p_cohort='new' and f.created_at>=lo and f.created_at<hi)
        or (p_cohort='existing' and f.created_at<lo))
  ),
  days as materialized (
    select d.* from public.usage_user_days d join people p on p.id=d.user_id
    where d.day>=p_from-30 and d.day<=least(today,p_to+30)
      and (p_internal or not d.is_internal) and (p_platform is null or d.platform=p_platform)
      and (p_version is null or d.app_version=p_version)
  ),
  counts as materialized (
    select d.* from public.usage_event_days d join people p on p.id=d.user_id
    where d.day between p_from and p_to and (p_internal or not d.is_internal)
      and (p_platform is null or d.platform=p_platform) and (p_version is null or d.app_version=p_version)
  ),
  events as materialized (
    select e.* from public.usage_events e join people p on p.id=e.user_id
    where e.occurred_at>=lo-interval '7 days' and e.occurred_at<least(now(),hi+interval '8 days')
      and (p_internal or not e.is_internal) and (p_platform is null or e.platform=p_platform)
      and (p_version is null or e.app_version=p_version)
  ),
  period_events as materialized (select * from events where occurred_at>=lo and occurred_at<hi),
  active as (select count(distinct d.user_id) as n,coalesce(sum(d.actions),0) as actions
    from days d where d.day between p_from and p_to),
  newborn as materialized (
    select p.* from people p where p.created_at>=lo and p.created_at<hi
      and (p_platform is null and p_version is null or exists(
        select 1 from days d where d.user_id=p.id and d.day between p_from and p_to))
  ),
  mature as materialized (
    select * from newborn where complete_history and created_at<=now()-interval '7 days'
  ),
  observed_cohort as materialized (
    select p.*,(p.created_at at time zone 'America/New_York')::date as cohort_day from newborn p
    where p.complete_history and p.created_at>=installed and exists(select 1 from days d where d.user_id=p.id
      and d.day between (p.created_at at time zone 'America/New_York')::date and (p.created_at at time zone 'America/New_York')::date+1)
  ),
  funnel as materialized (
    select p.id, s.profile_at,k.picks_at,c.complete_at from mature p join observed_cohort oc on oc.id=p.id
    left join lateral(select min(e.occurred_at) profile_at from events e where e.user_id=p.id and e.name='onboarding'
      and e.properties->>'step'='profile' and e.occurred_at>=p.created_at and e.occurred_at<=p.created_at+interval '7 days') s on true
    left join lateral(select min(e.occurred_at) picks_at from events e where e.user_id=p.id and e.name='onboarding'
      and e.properties->>'step'='picks' and e.occurred_at>=s.profile_at and e.occurred_at<=p.created_at+interval '7 days') k on true
    left join lateral(select min(e.occurred_at) complete_at from events e where e.user_id=p.id and e.name='onboarding'
      and e.properties->>'step'='complete' and e.occurred_at>=k.picks_at and e.occurred_at<=p.created_at+interval '7 days') c on true
  ),
  flows as materialized (
    select e.user_id,e.flow_id,min(e.occurred_at) started_at from period_events e
      where e.name='comparison_start' and e.flow_id is not null group by 1,2
  ),
  completed_flows as materialized (
    select f.*, (select min(e.occurred_at) from events e where e.user_id=f.user_id and e.flow_id=f.flow_id
      and e.name='comparison_complete' and e.occurred_at>=f.started_at and e.occurred_at<=f.started_at+interval '24 hours') completed_at from flows f
  ),
  attributed_search as materialized (
    select e.* from period_events e where e.name='action' and e.properties->>'ok'='true'
      and e.properties->>'action' in ('save','ranking_submit') and exists(select 1 from public.usage_events s
        where s.user_id=e.user_id and s.name='search_open' and s.properties->>'source'='catalog'
        -- A result tap and the mutation it initiates can share a client millisecond.
        and s.properties->>'bevId'=e.properties->>'bevId' and s.occurred_at<=e.occurred_at
        and (p_internal or not s.is_internal) and (p_platform is null or s.platform=p_platform) and (p_version is null or s.app_version=p_version)
        and s.occurred_at>=e.occurred_at-interval '7 days')
  ),
  failures as materialized (
    select properties->>'action' action,coalesce(properties->>'errorCode','unknown') code,count(*) n,count(distinct user_id) users
      from period_events where name='action' and properties->>'ok'='false'
      and properties->>'action' not in ('list_view','signup_complete')
      group by properties->>'action',coalesce(properties->>'errorCode','unknown')
  ),
  rows as (
    select private.analytics_row('accounts_current','all',case when rs='available' then (select count(*) from people) end,
      null,null,rs,'Current surviving accounts; no historical account balance.') r
    union all select private.analytics_row('new_accounts','all',count(*),count(*),null,
      case when p_platform is not null or p_version is not null then us else 'available' end,
      'Deletion revises history; release slices include only accounts observed on that release.') from newborn
    union all select private.analytics_row('dau','all',count(distinct user_id),count(distinct user_id),null,us) from days where day=p_to
    union all select private.analytics_row('wau','all',count(distinct user_id),count(distinct user_id),null,
      case when us='available' and collected>((p_to-6)::timestamp at time zone 'America/New_York') then 'partial' else us end) from days where day between p_to-6 and p_to
    union all select private.analytics_row('mau','all',count(distinct user_id),count(distinct user_id),null,
      case when us='available' and collected>((p_to-29)::timestamp at time zone 'America/New_York') then 'partial' else us end) from days where day between p_to-29 and p_to
    union all select private.analytics_row('new_accounts',g::date::text,count(p.id),count(p.id),null,
      case when p_platform is not null or p_version is not null then us else 'available' end)
      from generate_series(p_from,p_to,interval '1 day') g left join newborn p on (p.created_at at time zone 'America/New_York')::date=g::date group by g
    union all select private.analytics_row('daily_active',g::date::text,count(distinct d.user_id),count(distinct d.user_id),null,
      case when collected is null or g::date<(collected at time zone 'America/New_York')::date then 'not_instrumented'
        when g::date=today then 'partial' else 'available' end)
      from generate_series(p_from,p_to,interval '1 day') g left join days d on d.day=g::date group by g
    union all select private.analytics_row('new_active','all',count(distinct d.user_id),count(distinct d.user_id),null,us)
      from days d join people p on p.id=d.user_id where d.day between p_from and p_to and p.created_at>=lo and p.created_at<hi
    union all select private.analytics_row('returning_active','all',count(distinct d.user_id),count(distinct d.user_id),null,us)
      from days d join people p on p.id=d.user_id where d.day between p_from and p_to and p.created_at<lo
    union all select private.analytics_row('sessions','all',count(*),count(distinct s.user_id),null,us)
      from public.usage_sessions s join people p on p.id=s.user_id where s.first_at>=lo and s.first_at<hi
        and (p_internal or not s.is_internal) and (p_platform is null or s.platform=p_platform) and (p_version is null or s.app_version=p_version)
    union all select private.analytics_row('actions_per_user','all',actions,n,n,us) from active
    union all select private.analytics_row('activation_first','all',count(*) filter(where first_rank_at<=created_at+interval '7 days'),
      count(*),count(*),case when rs<>'available' then rs when count(*)=0 then 'unavailable' else 'available' end,'Only mature new accounts with complete server milestone history.') from mature
    union all select private.analytics_row('activation_third','all',count(*) filter(where third_rank_at<=created_at+interval '7 days'),
      count(*),count(*),case when rs<>'available' then rs when count(*)=0 then 'unavailable' else 'available' end,'Distinct Bevs; removals do not erase milestones.') from mature
    union all select private.analytics_row('time_to_first','all',
      (percentile_cont(0.5) within group(order by extract(epoch from first_rank_at-created_at)))::numeric,count(*),null,
      case when rs<>'available' then rs when count(*)=0 then 'unavailable' else 'available' end) from mature where first_rank_at<=created_at+interval '7 days'
    union all select private.analytics_row('time_to_third','all',
      (percentile_cont(0.5) within group(order by extract(epoch from third_rank_at-created_at)))::numeric,count(*),null,
      case when rs<>'available' then rs when count(*)=0 then 'unavailable' else 'available' end) from mature where third_rank_at<=created_at+interval '7 days'
    union all select private.analytics_row('onboarding_profile','all',count(profile_at),count(profile_at),count(*),us,'Mature observed signup cohort; steps within seven days of signup.') from funnel
    union all select private.analytics_row('onboarding_picks','all',count(picks_at),count(picks_at),count(*),us,'Requires a preceding observed profile step.') from funnel
    union all select private.analytics_row('onboarding_complete','all',count(complete_at),count(complete_at),count(*),us,'Requires preceding profile and picks steps.') from funnel
    union all select private.analytics_row('retention_d'||horizon,cohort_day::text,
      count(*) filter(where cohort_day+horizon+8<=today and exists(select 1 from days d where d.user_id=c.id and d.day=c.cohort_day+horizon)),
      count(*),count(*) filter(where cohort_day+horizon+8<=today),
      case when cohort_day+horizon+8>today then 'unavailable' else us end,'Exact day; seven-day late-arrival allowance. Observed signup cohort only.')
      from observed_cohort c cross join (values(1),(7),(30)) h(horizon) group by cohort_day,horizon
    union all select private.analytics_row('reactivated','all',count(distinct d.user_id),count(distinct d.user_id),null,us,'Requires a covered 30-day gap and an earlier observed visit.')
      from days d where d.day between p_from and p_to and collected is not null and d.day>=(collected at time zone 'America/New_York')::date+31
        and not exists(select 1 from public.usage_user_days x where x.user_id=d.user_id and x.day between d.day-30 and d.day-1
          and (p_platform is null or x.platform=p_platform) and (p_version is null or x.app_version=p_version))
        and exists(select 1 from public.usage_user_days x where x.user_id=d.user_id and x.day<d.day-30 and x.day>=today-210
          and (p_platform is null or x.platform=p_platform) and (p_version is null or x.app_version=p_version))
    union all select private.analytics_row('searches','all',count(*),count(distinct user_id),null,us) from period_events where name='search' and properties->>'source'='catalog'
    union all select private.analytics_row('no_result_rate','all',count(*) filter(where properties->>'resultCount'='0'),count(distinct user_id),count(*),us)
      from period_events where name='search' and properties->>'source'='catalog'
    union all select private.analytics_row('search_opens','all',count(*),count(distinct user_id),null,us) from period_events where name='search_open' and properties->>'source'='catalog'
    union all select private.analytics_row('search_saves','all',count(*),count(distinct user_id),null,us) from attributed_search where properties->>'action'='save'
    union all select private.analytics_row('search_rankings','all',count(*),count(distinct user_id),null,us) from attributed_search where properties->>'action'='ranking_submit'
    union all select private.analytics_row('barcode_matched','all',count(*),count(distinct user_id),null,us) from period_events where name='barcode' and properties->>'ok'='true' and (properties->>'resultCount')::int>0
    union all select private.analytics_row('barcode_missed','all',count(*),count(distinct user_id),null,us) from period_events where name='barcode' and properties->>'ok'='true' and properties->>'resultCount'='0'
    union all select private.analytics_row('barcode_errors','all',count(*),count(distinct user_id),null,us) from period_events where name='barcode' and properties->>'ok'='false'
    union all select private.analytics_row('creation_after_miss','all',count(*),count(distinct e.user_id),null,us) from period_events e
      where e.name='action' and e.properties->>'action'='drink_create' and e.properties->>'ok'='true' and exists(
        select 1 from public.usage_events s where s.user_id=e.user_id and s.name in ('search','barcode')
        and s.occurred_at<e.occurred_at and s.occurred_at>=e.occurred_at-interval '1 hour'
        and (p_internal or not s.is_internal) and (p_platform is null or s.platform=p_platform) and (p_version is null or s.app_version=p_version)
        and ((s.name='search' and s.properties->>'source'='catalog' and s.properties->>'resultCount'='0')
          or (s.name='barcode' and s.properties->>'ok'='true' and s.properties->>'resultCount'='0')))
    union all select private.analytics_row('feature_actions',dimension,sum(successes),count(distinct user_id) filter(where successes>0),null,us)
      from counts where name='action' group by dimension
    union all select private.analytics_row('comparison_started','all',count(*),count(distinct user_id),null,us) from flows
    union all select private.analytics_row('comparison_completed','all',count(completed_at),count(distinct user_id) filter(where completed_at is not null),count(*),us) from completed_flows
    union all select private.analytics_row('comparison_abandoned','all',count(*) filter(where completed_at is null),count(distinct user_id) filter(where completed_at is null),count(*),us,
      'Only starts older than eight days are eligible.') from completed_flows where started_at<=now()-interval '8 days'
    union all select private.analytics_row('draft_actions',name||':'||dimension,sum(events),count(distinct user_id),null,us)
      from counts where name in ('draft_save','draft_resume','draft_complete') group by name,dimension
    union all select private.analytics_row('server_rankings','all',case when rs='available' then count(*) end,case when rs='available' then count(distinct e.user_id) end,null,rs,'Backfills excluded; release context is unavailable.')
      from public.ranking_events e join people p on p.id=e.user_id where e.created_at>=lo and e.created_at<hi and e.kind='submit'
    union all select private.analytics_row('server_reranks','all',case when rs='available' then count(*) end,case when rs='available' then count(distinct e.user_id) end,null,rs)
      from public.ranking_events e join people p on p.id=e.user_id where e.created_at>=lo and e.created_at<hi and e.kind='rerank'
    union all select private.analytics_row('api_failures',dimension,sum(events-successes),count(distinct user_id) filter(where events>successes),sum(events),us)
      from counts where name='action' and dimension not in ('list_view','signup_complete') group by dimension
    union all select private.analytics_row('api_latency',dimension,sum(duration_ms)::numeric/nullif(sum(events),0),count(distinct user_id),sum(events),us)
      from counts where name='action' and dimension not in ('list_view','signup_complete') group by dimension
    union all select private.analytics_row('api_failures',f.action||':'||f.code,f.n,f.users,
      (select sum(c.events) from counts c where c.name='action' and c.dimension=f.action),us) from failures f
    union all select private.analytics_row('js_reports','all',count(*),count(distinct r.user_id),null,js,
      'Received reports; native crash coverage is unavailable.') from public.app_error_reports r join people p on p.id=r.user_id
      where r.received_at>=lo and r.received_at<hi and r.report->>'source'<>'test'
        and (p_platform is null or r.report->>'platform'=p_platform) and (p_version is null or r.report->>'appVersion'=p_version)
    union all select private.analytics_row('js_reports',r.report->>'platform'||' / '||
      case when r.report->>'appVersion' ~ '^[0-9]{1,4}\.[0-9]{1,4}\.[0-9]{1,4}([-+][0-9A-Za-z.]{1,24})?$' then r.report->>'appVersion' else 'unknown' end,count(*),count(distinct r.user_id),null,js,
      'Received reports; 30-day retention; no native crash denominator.') from public.app_error_reports r join people p on p.id=r.user_id
      where r.received_at>=lo and r.received_at<hi and r.report->>'source'<>'test'
        and (p_platform is null or r.report->>'platform'=p_platform) and (p_version is null or r.report->>'appVersion'=p_version)
    group by r.report->>'platform',case when r.report->>'appVersion' ~ '^[0-9]{1,4}\.[0-9]{1,4}\.[0-9]{1,4}([-+][0-9A-Za-z.]{1,24})?$' then r.report->>'appVersion' else 'unknown' end
    union all select private.analytics_row('delivery_dropped','all',coalesce(sum(dropped),0),count(distinct user_id),null,us,'Known reported loss only; disconnected devices cannot report losses.') from counts
    union all select private.analytics_row('delivery_lag','all',(sum(lag_seconds)/nullif(sum(events),0))::numeric,count(distinct user_id),sum(events),us) from counts
    union all select private.analytics_row('signup_starts','all',null,null,null,'not_instrumented','No pre-authentication collection.')
    union all select private.analytics_row('native_crashes','all',null,null,null,'not_instrumented','Use Apple crash reports; JS events do not establish crash-free sessions.')
  ) select coalesce(jsonb_agg(r),'[]'::jsonb) into result from rows;

  -- Impression-to-outcome attribution is independent of the served-request link.
  -- One outcome chooses the latest actual preceding impression across requests.
  with people as materialized (
    select p.id from public.profiles p join public.analytics_user_facts f on f.user_id=p.id
    where (p_internal or (not f.is_internal and p.role not in ('admin','tester')))
      and (p_cohort='all' or (p_cohort='new' and f.created_at>=lo and f.created_at<hi) or (p_cohort='existing' and f.created_at<lo))
  ), requests as materialized (
    select r.* from public.recommendation_requests r join people p on p.id=r.user_id
    where r.created_at>=greatest(lo-interval '90 days',now()-interval '90 days') and r.created_at<least(now(),hi+interval '7 days')
      and (p_internal or not coalesce(r.analytics_internal,false))
  ), impressions as materialized (
    select r.user_id,case when r.policy ~ '^ranking-[0-9]+\.[0-9]+\.[0-9]+/feedback-[0-9]+$' then r.policy else 'unknown' end policy,
      r.scope,i.request_id,i.bev_id,i.observed_at,
      coalesce((select (item->>'position')::int from jsonb_array_elements(r.items) item where item->>'bevId'=i.bev_id::text
        and item->>'position' ~ '^[0-9]{1,2}$' limit 1),i.position) position,
      r.analytics_platform,r.analytics_app_version from public.recommendation_impressions i join requests r on r.id=i.request_id
    where i.observed_at>=lo-interval '7 days' and i.observed_at<least(now(),hi+interval '7 days')
  ), outcomes as materialized (
    select o.*,a.request_id as attributed_request,a.observed_at from public.recommendation_outcomes o
    join people p on p.id=o.user_id
    -- Probe the indexed base tables, not a complete materialized impression
    -- relation for every outcome. The release/date slice still comes AFTER
    -- selecting the latest preceding view.
    join lateral (select i.request_id,i.observed_at,r.analytics_platform,r.analytics_app_version
      from public.recommendation_impressions i join public.recommendation_requests r on r.id=i.request_id
      where r.user_id=o.user_id and r.created_at>=now()-interval '90 days' and i.bev_id=o.bev_id
      and i.observed_at<o.occurred_at and i.observed_at>=o.occurred_at-interval '7 days'
      order by i.observed_at desc,i.request_id desc limit 1) a on true
    where o.occurred_at>=lo and o.occurred_at<least(now(),hi+interval '7 days')
      and (p_platform is null or a.analytics_platform=p_platform) and (p_version is null or a.analytics_app_version=p_version)
  ), exposure as materialized (
    select i.*,i.observed_at<=now()-interval '7 days' as mature from impressions i where i.observed_at>=lo and i.observed_at<hi
      and (p_platform is null or i.analytics_platform=p_platform) and (p_version is null or i.analytics_app_version=p_version)
  ), rows as (
    select private.analytics_row('recommendations_served','all',count(*),count(distinct user_id),null,
      rec_status,'Served is not viewed. Release slices exclude requests without attached client context.') r from requests where created_at>=lo and created_at<hi
        and (p_platform is null or analytics_platform=p_platform) and (p_version is null or analytics_app_version=p_version)
    union all select private.analytics_row('recommendations_viewed','all',count(*),count(distinct user_id),null,
      rec_status) from exposure
    union all select private.analytics_row('rec_view_to_save','all',count(*) filter(where i.mature and exists(select 1 from outcomes o where o.attributed_request=i.request_id and o.bev_id=i.bev_id and o.kind='saved')),
      count(distinct i.user_id) filter(where i.mature),count(*) filter(where i.mature),case when count(*) filter(where i.mature)=0 then 'unavailable' else 'available' end,
      'Latest preceding actual impression; seven-day follow-up. Observational.') from exposure i
    union all select private.analytics_row('rec_view_to_rank','all',count(*) filter(where i.mature and exists(select 1 from outcomes o where o.attributed_request=i.request_id and o.bev_id=i.bev_id and o.kind='ranked')),
      count(distinct i.user_id) filter(where i.mature),count(*) filter(where i.mature),case when count(*) filter(where i.mature)=0 then 'unavailable' else 'available' end) from exposure i
    union all select private.analytics_row('rec_satisfaction',case reaction when 3 then 'Loved' when 2 then 'Fine' when 1 then 'Disliked' else 'Unknown' end,
      count(*),count(distinct user_id),null,'available','Immutable reaction at action time; no historical reconstruction.')
      from outcomes where kind='ranked' and occurred_at>=lo and occurred_at<hi group by reaction
    union all select private.analytics_row('rec_reversals',kind,count(*),count(distinct user_id),null)
      from outcomes where kind in ('unsaved','ranking_removed') and occurred_at>=lo and occurred_at<hi group by kind
    union all select private.analytics_row('recommendations_viewed','position:'||position,count(*),count(distinct user_id),null) from exposure group by position
    union all select private.analytics_row('recommendations_viewed','policy:'||left(policy,100),count(*),count(distinct user_id),null) from exposure group by policy
    union all select private.analytics_row('recommendations_viewed','category:'||coalesce(b.category_id,'unknown'),count(*),count(distinct i.user_id),null)
      from exposure i left join public.bevs b on b.id=i.bev_id group by b.category_id
  ) select coalesce(jsonb_agg(r),'[]'::jsonb) into reactions from rows;
  return result||reactions;
end; $$;
revoke all on function private.analytics_period(date,date,text,text,boolean,text) from public,anon,authenticated;

create function public.get_founder_analytics(p_filter jsonb) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare
  first_day date; last_day date; today date:=(now() at time zone 'America/New_York')::date;
  platform text:=p_filter->>'platform'; version text:=p_filter->>'appVersion';
  internal boolean; cohort text:=coalesce(p_filter->>'cohort','all');
  span integer; curr jsonb; prev jsonb; rows jsonb; c public.analytics_collection; earliest timestamptz;
  rec_first timestamptz; error_first timestamptz; versions jsonb;
begin
  if auth.uid() is null or not public.is_admin() then raise exception 'BEVI_UNAUTHORIZED' using errcode='42501'; end if;
  if p_filter is null or jsonb_typeof(p_filter)<>'object'
    or exists(select 1 from jsonb_object_keys(p_filter) x where x not in ('from','to','platform','appVersion','includeInternal','cohort'))
    or coalesce(p_filter->>'from','') !~ '^\d{4}-\d{2}-\d{2}$' or coalesce(p_filter->>'to','') !~ '^\d{4}-\d{2}-\d{2}$'
    or (platform is not null and platform not in ('ios','web'))
    or (version is not null and version !~ '^(unknown|[0-9]{1,4}\.[0-9]{1,4}\.[0-9]{1,4}([-+][0-9A-Za-z.]{1,24})?)$')
    or (p_filter?'includeInternal' and jsonb_typeof(p_filter->'includeInternal')<>'boolean')
    or cohort not in ('all','new','existing') then raise exception 'BEVI_VALIDATION' using errcode='22023'; end if;
  internal:=coalesce((p_filter->>'includeInternal')::boolean,false);
  begin first_day:=(p_filter->>'from')::date; last_day:=(p_filter->>'to')::date;
  exception when others then raise exception 'BEVI_VALIDATION' using errcode='22023'; end;
  span:=last_day-first_day+1;
  if span<1 or span>90 or last_day>today or first_day<today-210 then raise exception 'BEVI_VALIDATION' using errcode='22023'; end if;
  select * into c from public.analytics_collection;
  select min(occurred_at) into earliest from public.usage_events where occurred_at>=now()-interval '210 days';
  select min(created_at) into rec_first from public.recommendation_requests where created_at>=now()-interval '90 days';
  select min(received_at) into error_first from public.app_error_reports where received_at>=now()-interval '30 days';
  curr:=private.analytics_period(first_day,last_day,platform,version,internal,cohort);
  prev:=private.analytics_period(first_day-span,first_day-1,platform,version,internal,cohort);
  select coalesce(jsonb_agg(x||jsonb_build_object(
    'previous',case when last_day<today and x->>'metric'<>'accounts_current' and y->>'status' in ('available','partial') then y->'value' else 'null'::jsonb end,
    'previousDenominator',case when last_day<today and x->>'metric'<>'accounts_current' and y->>'status' in ('available','partial') then y->'denominator' else 'null'::jsonb end)
    order by x->>'metric',x->>'group'),'[]'::jsonb) into rows
    from jsonb_array_elements(curr) x left join jsonb_array_elements(prev) y on x->>'metric'=y->>'metric' and x->>'group'=y->>'group';
  select coalesce(jsonb_agg(v order by v),'[]'::jsonb) into versions from (
    select distinct app_version v from public.usage_user_days where day>=today-210 order by app_version limit 50) s;
  return jsonb_build_object('schemaVersion',1,'generatedAt',now(),'timezone','America/New_York',
    'filter',jsonb_build_object('from',first_day,'to',last_day,'platform',platform,'appVersion',version,'includeInternal',internal,'cohort',cohort),
    'previous',jsonb_build_object('from',first_day-span,'to',first_day-1),
    'installedAt',c.installed_at,'lastReceivedAt',c.last_received_at,'deliveryFailures',c.trigger_failures,
    'versions',versions,'rows',rows,'coverage',jsonb_build_array(
      jsonb_build_object('source','accounts','from',null,'through',now(),'retentionDays',null,'status','partial','note','Current surviving accounts; deletion revises historical counts.'),
      jsonb_build_object('source','milestones','from',c.installed_at,'through',now(),'retentionDays',null,'status',case when c.trigger_failures>0 then 'partial' else 'available' end,'note','Complete first/third history only for accounts created after installation; affected gaps excluded.'),
      jsonb_build_object('source','usage','from',earliest,'through',c.last_received_at,'retentionDays',210,'status',case when earliest is null then 'not_instrumented' else 'partial' end,'note','Instrumented clients only. Seven-day late arrivals; device opt-out and undelivered events leave gaps.'),
      jsonb_build_object('source','rankings','from',null,'through',now(),'retentionDays',null,'status','partial','note','Submit/rerank only; no backfills or release context. Deleted accounts removed.'),
      jsonb_build_object('source','recommendations','from',rec_first,'through',now(),'retentionDays',90,'status',case when rec_first is null then 'not_instrumented' else 'partial' end,'note','Earliest retained request is not a guarantee of complete historical collection; old reactions and unattached release context remain unknown.'),
      jsonb_build_object('source','diagnostics','from',error_first,'through',now(),'retentionDays',30,'status',case when error_first is null then 'not_instrumented' else 'partial' end,'note','Earliest retained report; no proof of complete diagnostic coverage or native crash-free sessions.')
    ));
end; $$;
revoke all on function public.get_founder_analytics(jsonb) from public,anon;
grant execute on function public.get_founder_analytics(jsonb) to authenticated;

commit;
