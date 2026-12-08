-- Synthetic, deterministic capacity smoke test. This is not a production SLA.
-- 300 accounts, 60 days, 54,000 events and 3,000 recommendation views.
begin;
select no_plan();
create function pg_temp.cost_id(n integer) returns uuid language sql immutable as $$
 select ('00000000-0000-4000-8000-'||lpad((394000000+n)::text,12,'0'))::uuid;
$$;
insert into auth.users(id,email,raw_user_meta_data,aud,role)
 select pg_temp.cost_id(n),'pgtapanalyticscost'||n||'@users.bevi.app','{}','authenticated','authenticated' from generate_series(1,301) n;
set local bevi.rpc_bypass='true';
update public.profiles set created_at=now()-interval '90 days',role=case when id=pg_temp.cost_id(301) then 'admin' else 'user' end
 where id in (select pg_temp.cost_id(n) from generate_series(1,301) n);
set local bevi.rpc_bypass='false';
update public.analytics_user_facts f set created_at=p.created_at from public.profiles p where p.id=f.user_id;
insert into public.usage_user_days(user_id,day,platform,app_version,build,is_internal,actions)
 select pg_temp.cost_id(u),(now() at time zone 'America/New_York')::date-d,'ios','0.1.0','13',false,1
 from generate_series(1,300) u cross join generate_series(1,60) d;
insert into public.usage_sessions(user_id,session_id,first_at,last_at,platform,app_version,build,is_internal)
 select pg_temp.cost_id(u),pg_temp.cost_id(1000+u*100+d),now()-make_interval(days=>d),now()-make_interval(days=>d)+interval '2 minutes','ios','0.1.0','13',false
 from generate_series(1,300) u cross join generate_series(1,60) d;
insert into public.usage_events(user_id,event_id,session_id,name,occurred_at,platform,app_version,build,properties,is_internal)
 select pg_temp.cost_id(u),pg_temp.cost_id(100000+u*1000+d*3+n),pg_temp.cost_id(1000+u*100+d),
 case n when 1 then 'foreground' when 2 then 'search' else 'action' end,now()-make_interval(days=>d)+make_interval(secs=>n),
 'ios','0.1.0','13',case n when 1 then '{}'::jsonb when 2 then '{"source":"catalog","resultCount":0}'::jsonb
 else '{"action":"drink_create","ok":true,"durationMs":50}'::jsonb end,false
 from generate_series(1,300) u cross join generate_series(1,60) d cross join generate_series(1,3) n;
insert into public.usage_event_days(user_id,day,platform,app_version,build,name,dimension,is_internal,events,successes,duration_ms,lag_seconds,dropped)
 select user_id,(occurred_at at time zone 'America/New_York')::date,platform,app_version,build,name,
 coalesce(properties->>'action',properties->>'source','all'),false,1,case when name='action' then 1 else 0 end,
 case when name='action' then 50 else 0 end,1,0 from public.usage_events where event_id>=pg_temp.cost_id(100000);
insert into public.bevs(id,name,category_id,photo_path,price_tier) values(pg_temp.cost_id(900),'zzanalyticscostbev','soda','test.jpg',1);
insert into public.recommendation_requests(id,user_id,policy,snapshot_at,items,created_at,analytics_platform,analytics_app_version)
 select pg_temp.cost_id(500000+u*100+d),pg_temp.cost_id(u),'ranking-3.2.1/feedback-1',now()-make_interval(days=>d),
 jsonb_build_array(jsonb_build_object('bevId',pg_temp.cost_id(900),'position',0)),now()-make_interval(days=>d),'ios','0.1.0'
 from generate_series(1,300) u cross join generate_series(10,19) d;
insert into public.recommendation_impressions(request_id,bev_id,position,observed_at)
 select id,pg_temp.cost_id(900),0,created_at+interval '1 minute' from public.recommendation_requests where id>=pg_temp.cost_id(500000);
insert into public.recommendation_outcomes(user_id,bev_id,request_id,kind,occurred_at)
 select user_id,pg_temp.cost_id(900),id,'saved',created_at+interval '2 minutes' from public.recommendation_requests where id>=pg_temp.cost_id(500000);
analyze public.usage_user_days;
analyze public.usage_events;
analyze public.usage_event_days;
analyze public.usage_sessions;
analyze public.recommendation_requests;
analyze public.recommendation_impressions;
analyze public.recommendation_outcomes;
select set_config('request.jwt.claims',jsonb_build_object('sub',pg_temp.cost_id(301),'role','authenticated')::text,true);
create function pg_temp.report_cost() returns jsonb language plpgsql as $$
 declare plan jsonb;
 begin
  execute $q$explain (analyze,format json) select public.get_founder_analytics(jsonb_build_object(
   'from',(now() at time zone 'America/New_York')::date-30,'to',(now() at time zone 'America/New_York')::date-1))$q$ into plan;
  return plan;
 end;
$$;
create temporary table measured(plan jsonb) on commit drop;
insert into measured values(pg_temp.report_cost());
select diag('Founder report synthetic execution time: '||(select plan->0->>'Execution Time' from measured)||' ms; 54,000 observations, 3,000 exposures, two 30-day periods.');
select cmp_ok((select (plan->0->>'Execution Time')::numeric from measured),'<',15000::numeric,
 'bounded report completes below 15-second CI smoke budget (not a production SLA)');
select * from finish();
rollback;
