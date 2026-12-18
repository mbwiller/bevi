begin;
select no_plan();

create function pg_temp.a(n int) returns uuid language sql immutable as $$
  select ('00000000-0000-4000-8000-'||lpad((803000000+n)::text,12,'0'))::uuid
$$;
create function pg_temp.report(metric_name text, filters jsonb default '{}') returns jsonb language sql as $$
  select item from jsonb_array_elements(public.get_founder_engagement(jsonb_build_object(
    'from',(now() at time zone 'America/New_York')::date-40,
    'to',(now() at time zone 'America/New_York')::date-1,
    'appVersion','8.0.30')||filters)->'rows') item
    where item->>'metric'=metric_name and item->>'group'='all'
$$;
insert into auth.users(id,email,raw_user_meta_data,aud,role)
  select pg_temp.a(n),'gatheractivity'||n||'@users.bevi.app','{}','authenticated','authenticated'
  from generate_series(1,5) n;
set local bevi.rpc_bypass='true';
update public.profiles set role='admin' where id=pg_temp.a(4);
update public.profiles set role='tester' where id=pg_temp.a(5);
set local bevi.rpc_bypass='false';
update public.analytics_collection set installed_at=now()-interval '90 days';
update public.analytics_user_facts set created_at=now()-interval '31 days', complete_history=true
  where user_id in (select pg_temp.a(n) from generate_series(1,5) n);
update public.analytics_user_facts set created_at=now()-interval '3 days' where user_id=pg_temp.a(3);
insert into public.usage_events(user_id,event_id,session_id,name,occurred_at,platform,app_version,build,properties,is_internal)
  select pg_temp.a(n),pg_temp.a(100+n),pg_temp.a(700+n),'onboarding',
         now()-make_interval(days=>case when n=3 then 2 else 30 end),'ios','8.0.30','1','{"step":"complete"}',n=5
  from generate_series(1,5) n;
insert into public.usage_events(user_id,event_id,session_id,name,occurred_at,platform,app_version,build,properties,is_internal)
  select pg_temp.a(u),pg_temp.a(200+n),pg_temp.a(700+u),'action',now()-make_interval(days=>d),
         'ios','8.0.30','1',jsonb_build_object('action',kind,'ok',success,'durationMs',ms),u=5
  from (values
    (1,1,29,'ranking_submit',true,100),(2,2,30,'ranking_submit',true,100),
    (3,2,29,'ranking_rerank',true,111),(4,2,28,'ranking_submit',false,23),
    (5,2,19,'ranking_submit',true,23),(6,3,1,'ranking_submit',true,8),
    (7,1,6,'tasting_log',true,51),(8,1,4,'ranking_submit',true,11),
    (9,1,2,'tasting_log',true,100),(10,1,1,'tasting_log',false,199),
    (11,2,1,'ranking_submit',true,15),(12,2,1,'ranking_submit',true,15),
    (13,5,3,'tasting_log',true,1024)
  ) s(n,u,d,kind,success,ms);
insert into public.usage_user_days(user_id,day,platform,app_version,build,is_internal)
  select pg_temp.a(n),(now() at time zone 'America/New_York')::date-1,'ios','8.0.30','1',n=5
  from generate_series(1,5) n;
insert into public.bevs(id,name,category_id,photo_path,price_tier)
  select pg_temp.a(400+n),'zzengagementdrink'||n,'soda','test.jpg',1 from generate_series(1,4) n;
insert into public.recommendation_requests(id,user_id,policy,snapshot_at,items,created_at,analytics_platform,analytics_app_version)
  select pg_temp.a(500+n),pg_temp.a(1),'ranking-1.11.0/personal-1',now()-make_interval(days=>d),
    jsonb_build_array(jsonb_build_object('bevId',pg_temp.a(400+b),'position',0)),now()-make_interval(days=>d),platform,'8.0.30'
  from (values (1,1,12,'ios'),(2,1,11,'web'),(3,2,11,'ios'),(4,3,11,'ios'),(5,4,3,'ios')) s(n,b,d,platform);
insert into public.recommendation_impressions(request_id,bev_id,position,observed_at)
  select id,(items->0->>'bevId')::uuid,0,created_at+interval '1 minute'
  from public.recommendation_requests where analytics_app_version='8.0.30';
insert into public.recommendation_outcomes(user_id,bev_id,request_id,kind,occurred_at)
  select pg_temp.a(1),pg_temp.a(400+n),pg_temp.a(501+n),'ranked',
    now()-make_interval(days=>case when n=4 then 2 else 10 end)
  from generate_series(1,4) n;
-- Simulate two known snapshots and a historical unknown. No mutable score lookup in the report.
update public.recommendation_outcomes set reaction=case when bev_id=pg_temp.a(402) then 1 else 3 end
  where user_id=pg_temp.a(1) and bev_id<>pg_temp.a(403);

select ok(not has_function_privilege('anon','public.get_founder_engagement(jsonb)','execute'),'no anonymous reporting');
select ok(not has_function_privilege('authenticated','private.gather_engagement_period(date,date,text,text,boolean,text)','execute'),'no raw helper access');
set local role authenticated;
select set_config('request.jwt.claims',jsonb_build_object('sub',pg_temp.a(1),'role','authenticated')::text,true);
select throws_ok($$select public.get_founder_engagement('{}')$$,'42501','BEVI_UNAUTHORIZED','denied before validation');
select set_config('request.jwt.claims',jsonb_build_object('sub',pg_temp.a(4),'role','authenticated')::text,true);
select throws_ok($$select public.get_founder_engagement('{}')$$,'22023','BEVI_VALIDATION','old filter validation retained');
select is(pg_temp.report('voluntary_rank_7d')->>'value','1','only successful, strictly later new rankings in the conversion window count');
select is(pg_temp.report('voluntary_rank_7d')->>'denominator','2','immature and internal finishers excluded');
select is(pg_temp.report('logging_three_days')->>'value','1','distinct days, including repeat logs');
select is(pg_temp.report('logging_three_days')->>'denominator','3','active denominator includes people who did not log');
select is((pg_temp.report('repeat_log_median_ms')->>'value')::numeric,75.5,'failures and internal requests excluded from median');
select is(pg_temp.report('repeat_log_median_ms','{"includeInternal":true}')->>'users','2','explicit internal inclusion');
select is(pg_temp.report('rec_loved_rate')->>'value','1','only the mature Loved impression qualifies');
select is(pg_temp.report('rec_loved_rate')->>'denominator','2','unknown reactions and immature impressions excluded');
select is(pg_temp.report('rec_loved_rate','{"platform":"ios"}')->>'value','0','later web impression wins before filtering');
select is(pg_temp.report('rec_loved_rate','{"platform":"web"}')->>'value','1','latest actual view gets attribution');
select is(pg_temp.report('voluntary_rank_7d','{"cohort":"existing"}')->>'status','unavailable','empty cohort is not zero');
select is(pg_temp.report('logging_three_days','{"appVersion":"8.0.31"}')->>'value',null::text,'no sample has a null value');
select is(pg_temp.report('activation_first')->>'status','unavailable','filtered milestone still has no release context');
select ok(not exists(select 1 from jsonb_array_elements(public.get_founder_analytics(jsonb_build_object(
  'from',(now() at time zone 'America/New_York')::date-2,'to',(now() at time zone 'America/New_York')::date-1))->'rows') r
  where r->>'metric'='voluntary_rank_7d'),'legacy dashboard inventory unchanged');
select * from finish();
rollback;
