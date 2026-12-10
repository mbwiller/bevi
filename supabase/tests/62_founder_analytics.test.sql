begin;
select no_plan();

create function pg_temp.aid(n integer) returns uuid language sql immutable as $$
 select ('00000000-0000-4000-8000-'||lpad((393000000+n)::text,12,'0'))::uuid;
$$;
create function pg_temp.event(n integer,kind text default 'foreground',props jsonb default '{}',
  ts timestamptz default now()-interval '2 days',sid integer default 900,flow integer default null)
returns jsonb language sql as $$
 select jsonb_strip_nulls(jsonb_build_object('schemaVersion',1,'id',pg_temp.aid(n),'sessionId',pg_temp.aid(sid),
  'flowId',case when flow is not null then pg_temp.aid(flow) end,'occurredAt',ts,'platform','ios',
  'appVersion','0.1.0','build','13','name',kind,'properties',props));
$$;
create function pg_temp.metric(report jsonb,metric text,grp text default 'all') returns jsonb language sql as $$
 select r from jsonb_array_elements(report->'rows') r where r->>'metric'=metric and r->>'group'=grp;
$$;
create function pg_temp.window(days_ago integer,span integer default 1) returns jsonb language sql as $$
 select jsonb_build_object('from',((now() at time zone 'America/New_York')::date-days_ago-span+1),
  'to',((now() at time zone 'America/New_York')::date-days_ago));
$$;

insert into auth.users(id,email,raw_user_meta_data,aud,role)
 select pg_temp.aid(n),'pgtapanalytics'||n||'@users.bevi.app','{}','authenticated','authenticated'
 from generate_series(1,5) n;
set local bevi.rpc_bypass='true';
update public.profiles set role=case id when pg_temp.aid(3) then 'admin' when pg_temp.aid(4) then 'tester' else 'user' end
 where id in (select pg_temp.aid(n) from generate_series(1,5) n);
set local bevi.rpc_bypass='false';
insert into public.bevs(id,name,category_id,photo_path,price_tier)
 select pg_temp.aid(100+n),'zzanalyticsfixture'||n,'soda','test.jpg',1 from generate_series(1,3) n;

select ok(not has_function_privilege('anon','public.get_founder_analytics(jsonb)','EXECUTE'),'anonymous callers cannot report');
select ok(not has_function_privilege('anon','public.record_usage_events(jsonb,uuid)','EXECUTE'),'anonymous callers cannot collect');
select ok(not has_function_privilege('authenticated','private.analytics_period(date,date,text,text,boolean,text)','EXECUTE'),'period helper is not a bypass');
select ok(not has_function_privilege('authenticated','private.analytics_row(text,text,numeric,bigint,numeric,text,text)','EXECUTE'),'row helper is private');
select ok(not has_function_privilege('authenticated','private.analytics_milestone()','EXECUTE'),'milestone trigger is private');
select ok(not has_function_privilege('authenticated','private.analytics_reaction()','EXECUTE'),'reaction trigger is private');
select is((select count(*)::int from pg_class where relname in ('analytics_collection','analytics_user_facts','analytics_ranked_bevs',
 'usage_events','usage_sessions','usage_user_days','usage_event_days') and relrowsecurity),7,'every new table has RLS');
select is((select count(*)::int from pg_class where relname in ('analytics_collection','analytics_user_facts','analytics_ranked_bevs',
 'usage_events','usage_sessions','usage_user_days','usage_event_days') and has_table_privilege('authenticated',oid,'SELECT')),0,'no direct analytics reads');

set local role authenticated;
select set_config('request.jwt.claims',jsonb_build_object('sub',pg_temp.aid(1),'role','authenticated')::text,true);
select is(public.can_read_founder_analytics(),false,'ordinary user cannot enter dashboard');
select throws_ok($$select public.get_founder_analytics(pg_temp.window(2))$$,'42501','BEVI_UNAUTHORIZED','direct report denied to ordinary users');
select throws_ok($$select * from public.usage_events$$,'42501',null,'event rows are never client-readable');
select throws_ok($$select public.record_usage_events(jsonb_build_array(pg_temp.event(10)),pg_temp.aid(2))$$,
 '42501','BEVI_UNAUTHORIZED','account switch during token acquisition is rejected');
select lives_ok($$select public.record_usage_events(jsonb_build_array(pg_temp.event(10,'action','{"action":"save","ok":true,"durationMs":20}')),pg_temp.aid(1))$$,'first action accepted');
select lives_ok($$select public.record_usage_events(jsonb_build_array(pg_temp.event(10,'action','{"action":"unsave","ok":true,"durationMs":99}')),pg_temp.aid(1))$$,'changed replay acknowledged without overwriting');
select throws_ok($$select public.record_usage_events(jsonb_build_array(pg_temp.event(11)||'{"userId":"spoof"}'::jsonb),pg_temp.aid(1))$$,
 '22023','BEVI_VALIDATION','cannot supply identity in event');
select throws_ok($$select public.record_usage_events(jsonb_build_array(pg_temp.event(11,'search','{"source":"catalog","resultCount":0,"query":"private"}')),pg_temp.aid(1))$$,
 '22023','BEVI_VALIDATION','raw search text rejected');
select throws_ok($$select public.record_usage_events(jsonb_build_array(pg_temp.event(11,'action','{"action":"save","ok":true,"durationMs":1,"password":"private"}')),pg_temp.aid(1))$$,
 '22023','BEVI_VALIDATION','raw form contents rejected');
select throws_ok($$select public.record_usage_events(jsonb_build_array(pg_temp.event(11,'foreground','{}',now()-interval '8 days')),pg_temp.aid(1))$$,
 '22023','BEVI_VALIDATION','events older than seven days rejected');
select throws_ok($$select public.record_usage_events(jsonb_build_array(pg_temp.event(11,'foreground','{}',now()+interval '6 minutes')),pg_temp.aid(1))$$,
 '22023','BEVI_VALIDATION','future clock skew bounded');
select throws_ok($$select public.record_usage_events(jsonb_build_array(pg_temp.event(11,'foreground')||'{"occurredAt":"now"}'::jsonb),pg_temp.aid(1))$$,
 '22023','BEVI_VALIDATION','relative timestamps rejected');
select throws_ok($$select public.record_usage_events((select jsonb_agg(pg_temp.event(100+n)) from generate_series(1,51) n),pg_temp.aid(1))$$,
 '22023','BEVI_VALIDATION','batch bounded');
select throws_ok($$select public.record_usage_events(jsonb_build_array(pg_temp.event(11,'comparison_start')),pg_temp.aid(1))$$,
 '22023','BEVI_VALIDATION','comparison requires flow identity');
reset role;
select is((select count(*)::int from public.usage_events),1,'retry produces one raw row');
select is((select sum(actions)::int from public.usage_user_days),1,'retry produces one action');
select is((select properties->>'action' from public.usage_events where event_id=pg_temp.aid(10)),'save','first payload wins');
select is((select count(*)::int from public.usage_sessions),1,'one session for one caller/session pair');
set local role authenticated;
select set_config('request.jwt.claims',jsonb_build_object('sub',pg_temp.aid(2),'role','authenticated')::text,true);
select lives_ok($$select public.record_usage_events(jsonb_build_array(pg_temp.event(10)),pg_temp.aid(2))$$,'same UUID under second account does not collide');
select set_config('request.jwt.claims',jsonb_build_object('sub',pg_temp.aid(4),'role','authenticated')::text,true);
select is(public.can_read_founder_analytics(),false,'testers are not founders');
select throws_ok($$select public.get_founder_analytics(pg_temp.window(2))$$,'42501','BEVI_UNAUTHORIZED','tester report denied');
select public.record_usage_events(jsonb_build_array(pg_temp.event(12)),pg_temp.aid(4));
select set_config('request.jwt.claims','{"role":"authenticated"}',true);
select throws_ok($$select public.get_founder_analytics(pg_temp.window(2))$$,'42501','BEVI_UNAUTHORIZED','no session report denied');
select set_config('request.jwt.claims',jsonb_build_object('sub',pg_temp.aid(3),'role','authenticated')::text,true);
select is(public.can_read_founder_analytics(),true,'admin allowed');
select throws_ok($$select public.get_founder_analytics(pg_temp.window(2,91))$$,'22023','BEVI_VALIDATION','91-day query denied');
select throws_ok($$select public.get_founder_analytics(pg_temp.window(-1))$$,'22023','BEVI_VALIDATION','future day denied');
select throws_ok($$select public.get_founder_analytics(pg_temp.window(2)||'{"sql":"select *"}'::jsonb)$$,'22023','BEVI_VALIDATION','extra report input denied');
create temporary table reports(name text primary key,data jsonb) on commit drop;
insert into reports values ('recent',public.get_founder_analytics(pg_temp.window(2))),
 ('internal',public.get_founder_analytics(pg_temp.window(2)||'{"includeInternal":true}'::jsonb)),
 ('today',public.get_founder_analytics(pg_temp.window(0)));
select is(pg_temp.metric((select data from reports where name='recent'),'dau')->>'value','2','DAU deduplicates people and excludes tester');
select is(pg_temp.metric((select data from reports where name='internal'),'dau')->>'value','3','internal filter is explicit');
select is(pg_temp.metric((select data from reports where name='recent'),'signup_starts')->>'value',null,'uninstrumented is null, not zero');
select is(pg_temp.metric((select data from reports where name='recent'),'accounts_current')->>'previous',null,'no invented historical account balance');
select is((select count(*)::int from reports r,jsonb_array_elements(r.data->'rows') x where r.name='today' and x->>'previous' is not null),0,'partial current day has no period comparison');
select ok((select data::text not like '%'||pg_temp.aid(1)::text||'%' from reports where name='recent'),'reports contain no individual account IDs');

-- Boundary and journey: a session crosses New York midnight, but counts once.
select set_config('request.jwt.claims',jsonb_build_object('sub',pg_temp.aid(1),'role','authenticated')::text,true);
select public.record_usage_events(jsonb_build_array(
 pg_temp.event(20,'foreground','{}',(((now() at time zone 'America/New_York')::date-3)::timestamp at time zone 'America/New_York')-interval '1 second',901),
 pg_temp.event(21,'search','{"source":"catalog","resultCount":0}',(((now() at time zone 'America/New_York')::date-3)::timestamp at time zone 'America/New_York')+interval '1 second',901),
 pg_temp.event(22,'action','{"action":"drink_create","ok":true,"durationMs":8}',(((now() at time zone 'America/New_York')::date-3)::timestamp at time zone 'America/New_York')+interval '1 minute',901),
 pg_temp.event(23,'comparison_start','{}',now()-interval '3 days',901,700),
 pg_temp.event(24,'comparison_start','{}',now()-interval '3 days'+interval '1 minute',901,700),
 pg_temp.event(25,'comparison_complete','{}',now()-interval '3 days'+interval '2 minutes',901,700),
 pg_temp.event(26,'search_open',jsonb_build_object('source','catalog','bevId',pg_temp.aid(101)),now()-interval '3 days'+interval '5 minutes',901),
 pg_temp.event(27,'action',jsonb_build_object('action','save','ok',true,'durationMs',10,'bevId',pg_temp.aid(101)),now()-interval '3 days'+interval '5 minutes',901)
),pg_temp.aid(1));
reset role;
select is((select (first_at at time zone 'America/New_York')::date from public.usage_sessions where user_id=pg_temp.aid(1) and session_id=pg_temp.aid(901)),
 (now() at time zone 'America/New_York')::date-4,'session assigned to first New York day');
select is((select count(*)::int from public.usage_user_days where user_id=pg_temp.aid(1) and day in
 ((now() at time zone 'America/New_York')::date-4,(now() at time zone 'America/New_York')::date-3)),2,'daily activity crosses midnight');
select set_config('request.jwt.claims',jsonb_build_object('sub',pg_temp.aid(3),'role','authenticated')::text,true);
insert into reports values ('journey',public.get_founder_analytics(pg_temp.window(2,4)));
select is(pg_temp.metric((select data from reports where name='journey'),'creation_after_miss')->>'value','1','creation follows missed catalog search');
select is(pg_temp.metric((select data from reports where name='journey'),'search_saves')->>'value','1','a search tap and save in the same client millisecond are attributed');
select is(pg_temp.metric((select data from reports where name='journey'),'comparison_started')->>'value','1','flow identity deduplicates repeated starts');
select is(pg_temp.metric((select data from reports where name='journey'),'comparison_completed')->>'value','1','ordered completion counted');
select is(pg_temp.metric((select data from reports where name='journey'),'comparison_abandoned')->>'denominator','0','immature starts excluded from abandonment');

-- Fixed historical fixtures are inserted as operator data. The collection RPC
-- above deliberately refuses to claim they arrived from an old client today.
update public.analytics_collection set installed_at=now()-interval '60 days';
set local bevi.rpc_bypass='true';
update public.profiles set created_at=(((now() at time zone 'America/New_York')::date-40)::timestamp at time zone 'America/New_York')+interval '12 hours'
 where id in (pg_temp.aid(1),pg_temp.aid(2));
set local bevi.rpc_bypass='false';
update public.analytics_user_facts f set created_at=p.created_at,complete_history=true from public.profiles p where f.user_id=p.id and p.id in (pg_temp.aid(1),pg_temp.aid(2));
insert into public.usage_user_days(user_id,day,platform,app_version,build,is_internal)
 select pg_temp.aid(u), (now() at time zone 'America/New_York')::date-40+d,'ios','0.1.0','13',false
 from (values(1,0),(1,1),(1,7),(1,30),(2,0),(2,7)) v(u,d);
insert into public.usage_events(user_id,event_id,session_id,name,occurred_at,platform,app_version,build,properties,is_internal)
 select pg_temp.aid(u),pg_temp.aid(1000+u*10+s),pg_temp.aid(950+u),'onboarding',
 p.created_at+make_interval(hours=>h),'ios','0.1.0','13',jsonb_build_object('step',step),false
 from (values(1,1,'profile',1),(1,2,'picks',2),(1,3,'complete',3),(2,1,'profile',2),(2,2,'picks',1),(2,3,'complete',3)) v(u,s,step,h)
 join public.profiles p on p.id=pg_temp.aid(u);
insert into public.ranking_events(user_id,bev_id,kind,created_at)
 select pg_temp.aid(1),pg_temp.aid(101),k,p.created_at+interval '1 hour'
 from (values('backfill'),('rerank')) v(k) cross join public.profiles p where p.id=pg_temp.aid(1);
select is((select distinct_rankings from public.analytics_user_facts where user_id=pg_temp.aid(1)),0,'backfills and reranks do not advance activation');
insert into public.ranking_events(user_id,bev_id,kind,created_at)
 select pg_temp.aid(1),pg_temp.aid(100+b),'submit',p.created_at+make_interval(days=>d)
 from (values(1,1),(1,1),(2,2),(3,3)) v(b,d) cross join public.profiles p where p.id=pg_temp.aid(1) order by d,b;
select is((select distinct_rankings from public.analytics_user_facts where user_id=pg_temp.aid(1)),3,'repeated same-Bev submit only advances once');
insert into reports values ('cohort',public.get_founder_analytics(pg_temp.window(40)));
select is(pg_temp.metric((select data from reports where name='cohort'),'activation_first')->>'value','1','first milestone numerator');
select is(pg_temp.metric((select data from reports where name='cohort'),'activation_third')->>'denominator','2','mature complete-history denominator');
select is(pg_temp.metric((select data from reports where name='cohort'),'time_to_third')->>'value','259200','third distinct time is three days');
select is(pg_temp.metric((select data from reports where name='cohort'),'onboarding_profile')->>'value','2','both completed profile');
select is(pg_temp.metric((select data from reports where name='cohort'),'onboarding_picks')->>'value','1','out-of-order picks do not advance funnel');
select is(pg_temp.metric((select data from reports where name='cohort'),'onboarding_complete')->>'value','1','completion requires ordered preceding steps');
select is(pg_temp.metric((select data from reports where name='cohort'),'retention_d1',((now() at time zone 'America/New_York')::date-40)::text)->>'value','1','D1 numerator exact day');
select is(pg_temp.metric((select data from reports where name='cohort'),'retention_d7',((now() at time zone 'America/New_York')::date-40)::text)->>'value','2','D7 numerator exact day');
select is(pg_temp.metric((select data from reports where name='cohort'),'retention_d30',((now() at time zone 'America/New_York')::date-40)::text)->>'denominator','2','D30 closed plus seven late days');
select is(pg_temp.metric(public.get_founder_analytics(pg_temp.window(40)||'{"cohort":"existing"}'::jsonb),'activation_first')->>'value',null,'existing cohort is not a new-account conversion denominator');
select is(pg_temp.metric(public.get_founder_analytics(pg_temp.window(40)||'{"platform":"ios"}'::jsonb),'server_rankings')->>'status','unavailable','unrecorded historical release context stays unavailable');

select is(pg_temp.metric(public.get_founder_analytics(pg_temp.window(40)||'{"platform":"ios"}'::jsonb),'activation_first')->>'status','unavailable','milestones cannot claim platform-specific outcomes');

-- Latest actual view wins across requests/platforms and even outside the
-- selected exposure window. A later SERVED request cannot steal the outcome.
insert into public.recommendation_requests(id,user_id,policy,scope,snapshot_at,items,created_at,analytics_platform,analytics_app_version)
 select pg_temp.aid(200+n),pg_temp.aid(1),'ranking-3.2.1/feedback-1',null,now()-make_interval(days=>11-n),
 jsonb_build_array(jsonb_build_object('bevId',pg_temp.aid(101),'position',7)),now()-make_interval(days=>11-n),
 case when n=1 then 'ios' else 'web' end,'0.1.0' from generate_series(1,3) n;
insert into public.recommendation_impressions(request_id,bev_id,position,observed_at)
 select pg_temp.aid(200+n),pg_temp.aid(101),0,now()-make_interval(days=>11-n)+interval '1 minute' from generate_series(1,2) n;
insert into public.recommendation_outcomes(user_id,bev_id,request_id,kind,occurred_at)
 values(pg_temp.aid(1),pg_temp.aid(101),pg_temp.aid(201),'saved',now()-interval '8 days'+interval '1 hour');
insert into reports values('ios_exposure',public.get_founder_analytics(pg_temp.window(10)||'{"platform":"ios"}'::jsonb)),
 ('web_exposure',public.get_founder_analytics(pg_temp.window(9)||'{"platform":"web"}'::jsonb));
select is(pg_temp.metric((select data from reports where name='ios_exposure'),'rec_view_to_save')->>'value','0','newer other-platform view outside selected dates takes attribution');
select is(pg_temp.metric((select data from reports where name='ios_exposure'),'rec_view_to_save')->>'denominator','1','old mature view remains an unconverted exposure');
select is(pg_temp.metric((select data from reports where name='web_exposure'),'rec_view_to_save')->>'value','1','latest actual view receives save despite incorrect served-request link');
select is(pg_temp.metric((select data from reports where name='web_exposure'),'recommendations_viewed','position:7')->>'value','1','position is taken from served ordering');
set local role authenticated;
select set_config('request.jwt.claims',jsonb_build_object('sub',pg_temp.aid(2),'role','authenticated')::text,true);
select throws_ok($$select public.record_usage_events(jsonb_build_array(pg_temp.event(300,'recommendation_context',jsonb_build_object('requestId',pg_temp.aid(201)))),pg_temp.aid(2))$$,
 '22023','BEVI_VALIDATION','cannot attach context to another account request');
reset role;
insert into public.rankings(user_id,bev_id,bucket,position,score) values(pg_temp.aid(1),pg_temp.aid(102),3,0,9);
select is((select reaction::int from public.recommendation_outcomes where user_id=pg_temp.aid(1) and bev_id=pg_temp.aid(102) and kind='ranked'),3,'reaction captured at ranking action');
update public.rankings set bucket=1,score=2 where user_id=pg_temp.aid(1) and bev_id=pg_temp.aid(102);
select is((select reaction::int from public.recommendation_outcomes where user_id=pg_temp.aid(1) and bev_id=pg_temp.aid(102) and kind='ranked'),3,'later rerank cannot rewrite original reaction');
delete from public.rankings where user_id=pg_temp.aid(1);
select is((select distinct_rankings from public.analytics_user_facts where user_id=pg_temp.aid(1)),3,'removing ranking does not remove milestone');
delete from auth.users where id=pg_temp.aid(1);
select is((select count(*)::int from public.analytics_ranked_bevs where user_id=pg_temp.aid(1)),0,'account deletion removes milestone ledger');
select is((select count(*)::int from public.usage_events where user_id=pg_temp.aid(1)),0,'account deletion removes observations');
select is((select count(*)::int from public.usage_user_days where user_id=pg_temp.aid(1)),0,'account deletion removes derived user days');
select is((select count(*)::int from public.usage_event_days where user_id=pg_temp.aid(1)),0,'account deletion removes derived counters');
select is((select count(*)::int from public.usage_sessions where user_id=pg_temp.aid(1)),0,'account deletion removes sessions');
select is((select count(*)::int from public.analytics_user_facts where user_id=pg_temp.aid(1)),0,'account deletion removes user facts');
select is((select count(*)::int from public.recommendation_requests where user_id=pg_temp.aid(1)),0,'account deletion removes recommendation context');
select * from finish();
rollback;
