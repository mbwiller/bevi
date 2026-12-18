begin;
select no_plan();
create function pg_temp.a(n int) returns uuid language sql immutable as $$
  select ('00000000-0000-4000-8000-'||lpad((813000000+n)::text,12,'0'))::uuid
$$;
insert into auth.users(id,email,raw_user_meta_data,aud,role)
  select pg_temp.a(n),'gatherprediction'||n||'@users.bevi.app','{}','authenticated','authenticated'
  from generate_series(1,2) n;
set local bevi.rpc_bypass='true';
update public.profiles set birth_date=(current_date-interval '17 years')::date where id=pg_temp.a(1);
set local bevi.rpc_bypass='false';
insert into public.bevs(id,name,category_id,photo_path,price_tier,status)
 values (pg_temp.a(101),'zzpredictionsoda','soda','cup.jpg',1,'active'),
        (pg_temp.a(102),'zzpredictionhidden','soda','cup.jpg',1,'hidden'),
        (pg_temp.a(103),'zzpredictionbeer','beer','cup.jpg',1,'active');
select ok(not has_function_privilege('anon','public.get_prediction_route(uuid)','execute'),'no anonymous eligibility checks');
select ok(not has_function_privilege('anon','public.get_prediction_stamp(uuid,uuid[])','execute'),'no anonymous cache validation');
select ok(not has_function_privilege('anon','public.get_served_prediction_input(uuid)','execute'),'no anonymous scoring');
create temp table revisions(n int,stamp jsonb);
grant select,insert on revisions to authenticated;
set local role authenticated;
select set_config('request.jwt.claims',jsonb_build_object('sub',pg_temp.a(1),'role','authenticated')::text,true);
select throws_ok($$select public.get_prediction_route(pg_temp.a(2))$$,'42501','BEVI_UNAUTHORIZED','expected account is only a guard');
select throws_ok($$select public.get_prediction_stamp(null)$$,'42501','BEVI_UNAUTHORIZED','null caller cannot read a revision');
select is(public.get_prediction_route(pg_temp.a(1))->>'enabled','false','disabled until deployed');
select is(public.get_served_prediction_input(pg_temp.a(1)),null::jsonb,'no computation when disabled');
select is(public.get_prediction_route(pg_temp.a(1))->>'rankingCount','0','real count before any ranking');
reset role;
update public.app_config set server_predictions_enabled=true;
set local role authenticated;
insert into revisions values(1,public.get_prediction_stamp(pg_temp.a(1),array[pg_temp.a(101)]));
select is((select stamp->>'visible' from revisions where n=1),'true','visible unranked drink can leave cache');
select is(public.get_prediction_stamp(pg_temp.a(1),array[pg_temp.a(102)])->>'visible','false','hidden drink invalidates page');
select is(public.get_prediction_stamp(pg_temp.a(1),array[pg_temp.a(103)])->>'visible','false','age gate checked on cache hits');
select is(public.get_prediction_stamp(pg_temp.a(1),array[pg_temp.a(999)])->>'visible','false','unknown drink invalidates page');
select throws_ok($$select public.get_prediction_stamp(pg_temp.a(1),array_fill(pg_temp.a(101),array[101]))$$,
  '22023','BEVI_VALIDATION','bounded batch');
select public.set_recommendation_hidden(pg_temp.a(101),true);
insert into revisions values(2,public.get_prediction_stamp(pg_temp.a(1),array[pg_temp.a(101)]));
select is((select stamp->>'visible' from revisions where n=2),'false','dismissal invalidates existing cached card');
select public.set_taste_feedback(pg_temp.a(101),null,'too_sweet',null);
insert into revisions values(3,public.get_prediction_stamp(pg_temp.a(1)));
select is((select count(distinct stamp->>'revision')::int from revisions),3,'dismissal and private feedback change the revision');
select ok(not exists(select 1 from revisions where stamp::text like '%too_sweet%'),'no feedback text in cache protocol');
select public.reset_hidden_recommendations();
select * from public.submit_ranking(pg_temp.a(101),3::smallint,0,0,'[]'::jsonb,null);
select is(public.get_prediction_route(pg_temp.a(1))->>'rankingCount','1','count follows personal rankings');
select is(public.get_prediction_stamp(pg_temp.a(1),array[pg_temp.a(101)])->>'visible','false','ranked drink drops from eligible items');
select ok(public.get_prediction_stamp(pg_temp.a(1))->>'revision'<>(select stamp->>'revision' from revisions where n=1),
  'ranking changes invalidate old pages');
select is(public.get_served_prediction_input(pg_temp.a(1))#>>'{viewer,id}',pg_temp.a(1)::text,'same snapshot identity');
select throws_ok($$select public.get_served_prediction_input(pg_temp.a(2))$$,'42501','BEVI_UNAUTHORIZED','no cross-account scoring');
select * from finish();
rollback;
