-- Keep the 3.25 report unchanged. Installed clients validate their metric inventory.
set local lock_timeout = '5s';

create function private.gather_engagement_period(
  p_from date, p_to date, p_platform text, p_version text, p_internal boolean, p_cohort text
) returns jsonb language sql stable security definer set search_path = '' as $$
  with bounds as (
    select p_from::timestamp at time zone 'America/New_York' as lo,
      (p_to+1)::timestamp at time zone 'America/New_York' as hi,
      (p_to-6)::timestamp at time zone 'America/New_York' as week_start
  ), people as materialized (
    select p.id, f.created_at, f.complete_history
    from public.profiles p join public.analytics_user_facts f on f.user_id=p.id cross join bounds b
    where (p_internal or (not f.is_internal and p.role not in ('admin','tester')))
      and (p_cohort='all' or (p_cohort='new' and f.created_at>=b.lo and f.created_at<b.hi)
        or (p_cohort='existing' and f.created_at<b.lo))
  ), events as materialized (
    select e.user_id, e.occurred_at, e.name, e.properties
    from public.usage_events e join people p on p.id=e.user_id cross join bounds b
    where e.occurred_at>=greatest(least(b.week_start,b.lo),now()-interval '210 days')
      and e.occurred_at<least(now(),b.hi+interval '14 days')
      and (p_internal or not e.is_internal)
      and (p_platform is null or e.platform=p_platform) and (p_version is null or e.app_version=p_version)
      and ((e.name='onboarding' and e.properties->>'step'='complete')
        or (e.name='action' and e.properties->>'ok'='true'
          and e.properties->>'action' in ('ranking_submit','tasting_log')))
  ), completions as (
    select p.id,min(e.occurred_at) as finished
    from people p join events e on e.user_id=p.id cross join bounds b
    where e.name='onboarding' and p.complete_history and p.created_at>=b.lo and p.created_at<b.hi
      and p.created_at>=now()-interval '210 days'
      and e.occurred_at between p.created_at and p.created_at+interval '7 days'
    group by p.id
  ), mature as (
    -- Require a closed follow-up and the existing seven-day late delivery allowance.
    select c.id, bool_or(e.occurred_at>c.finished and e.occurred_at<=c.finished+interval '7 days') as converted
    from completions c left join events e on e.user_id=c.id and e.properties->>'action'='ranking_submit'
    where c.finished<=now()-interval '14 days' group by c.id
  ), active as (
    select distinct d.user_id from public.usage_user_days d join people p on p.id=d.user_id
    where d.day between p_to-6 and p_to and (p_internal or not d.is_internal)
      and (p_platform is null or d.platform=p_platform) and (p_version is null or d.app_version=p_version)
  ), weekly as (
    select a.user_id,count(distinct (e.occurred_at at time zone 'America/New_York')::date) as n
    from active a cross join bounds b left join events e on e.user_id=a.user_id and e.name='action'
      and e.occurred_at>=b.week_start and e.occurred_at<b.hi
    group by a.user_id
  ), times as (
    select e.user_id,(e.properties->>'durationMs')::numeric as ms
    from events e cross join bounds b
    where e.occurred_at>=b.lo and e.occurred_at<b.hi and e.properties->>'action'='tasting_log'
      and jsonb_typeof(e.properties->'durationMs')='number'
  ), tried as (
    -- Attribute before filtering by release or date. A later view in a different
    -- slice wins. If the first reaction is unknown, a later submission cannot replace it.
    select distinct on (v.request_id,o.bev_id) o.user_id,o.reaction
    from public.recommendation_outcomes o join people p on p.id=o.user_id cross join bounds b
    join lateral (
      select i.request_id,i.observed_at,r.analytics_platform,r.analytics_app_version,r.analytics_internal
      from public.recommendation_impressions i join public.recommendation_requests r on r.id=i.request_id
      where r.user_id=o.user_id and r.created_at>=now()-interval '90 days' and i.bev_id=o.bev_id
        and i.observed_at<o.occurred_at and i.observed_at>=o.occurred_at-interval '7 days'
      order by i.observed_at desc,i.request_id desc limit 1
    ) v on true
    where o.kind='ranked' and o.occurred_at>=greatest(b.lo,now()-interval '90 days')
      and o.occurred_at<least(now(),b.hi+interval '7 days')
      and v.observed_at>=b.lo and v.observed_at<b.hi and v.observed_at<=now()-interval '7 days'
      and (p_internal or not coalesce(v.analytics_internal,false))
      and (p_platform is null or v.analytics_platform=p_platform)
      and (p_version is null or v.analytics_app_version=p_version)
    order by v.request_id,o.bev_id,o.occurred_at,o.id
  ), metrics as (
    select private.analytics_row('voluntary_rank_7d','all',count(*) filter(where converted),
      count(*),count(*),case when count(*)=0 then 'unavailable' else 'partial' end,
      'Opt-in signup cohorts completing in week one. Seven days to rank after completion plus seven days for delivery.') as item
    from mature
    union all
    select private.analytics_row('logging_three_days','all',count(*) filter(where n>=3),
      count(*),count(*),case when count(*)=0 or (select week_start from bounds)<now()-interval '210 days'
        or (select week_start from bounds)<(select installed_at from public.analytics_collection)
        then 'unavailable' else 'partial' end,
      'Observed active people in the trailing seven New York days. Recent days can still receive events.')
    from weekly
    union all
    select private.analytics_row('repeat_log_median_ms','all',percentile_cont(0.5) within group(order by ms)::numeric,
      count(distinct user_id),count(*),case when count(*)=0 then 'unavailable' else 'partial' end,
      'Successful repeat log requests only. Includes network time. Sample counts requests.')
    from times
    union all
    select private.analytics_row('rec_loved_rate','all',count(*) filter(where reaction=3),count(distinct user_id),
      count(*),case when count(*)=0 then 'unavailable' else 'partial' end,
      'One first ranking per mature view with a known reaction. Unknown reactions and views without trials are excluded.')
    from tried where reaction is not null
  )
  select jsonb_agg(item order by item->>'metric') from metrics
$$;
revoke all on function private.gather_engagement_period(date,date,text,text,boolean,text) from public,anon,authenticated;

create function public.get_founder_engagement(p_filter jsonb)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  report jsonb;
  f jsonb;
  day_from date;
  day_to date;
  extra jsonb;
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'BEVI_UNAUTHORIZED' using errcode='42501';
  end if;
  -- Use exactly the original filter validation, range limits and coverage.
  report := public.get_founder_analytics(p_filter);
  f := report->'filter';
  day_from := (f->>'from')::date;
  day_to := (f->>'to')::date;
  select jsonb_agg(x||jsonb_build_object(
    'previous',case when day_to<(now() at time zone 'America/New_York')::date
      and y->>'status' in ('available','partial') then y->'value' end,
    'previousDenominator',case when day_to<(now() at time zone 'America/New_York')::date
      and y->>'status' in ('available','partial') then y->'denominator' end)
    order by x->>'metric') into extra
    from jsonb_array_elements(private.gather_engagement_period(day_from,day_to,
      f->>'platform',f->>'appVersion',(f->>'includeInternal')::boolean,f->>'cohort')) x
    left join jsonb_array_elements(private.gather_engagement_period((report#>>'{previous,from}')::date,day_from-1,
      f->>'platform',f->>'appVersion',(f->>'includeInternal')::boolean,f->>'cohort')) y
      on x->>'metric'=y->>'metric';
  return jsonb_set(report,'{rows}',(report->'rows')||extra);
end;
$$;
revoke all on function public.get_founder_engagement(jsonb) from public,anon;
grant execute on function public.get_founder_engagement(jsonb) to authenticated;
notify pgrst, 'reload schema';
