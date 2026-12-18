begin;
select no_plan();
create function pg_temp.a(n int) returns uuid language sql immutable as $$
  select ('00000000-0000-4000-8000-'||lpad((833000000+n)::text,12,'0'))::uuid
$$;
insert into auth.users(id,email,raw_user_meta_data,aud,role)
  select pg_temp.a(n),'localpick'||n||'@users.bevi.app','{}','authenticated','authenticated' from generate_series(1,3) n;
set local bevi.rpc_bypass='true';
update public.profiles set onboarded=true,birth_date=(current_date-interval '30 years')::date
  where id in (pg_temp.a(1),pg_temp.a(2),pg_temp.a(3));
set local bevi.rpc_bypass='false';
insert into public.follows(follower_id,followee_id) values (pg_temp.a(1),pg_temp.a(2));
insert into public.bevs(id,name,category_id,photo_path,price_tier,status)
  select pg_temp.a(100+n),'zzlocaldrink'||n,case when n=4 then 'beer' else 'tea' end,'cup.jpg',1,
    case when n=3 then 'hidden' else 'active' end from generate_series(1,10) n;
insert into public.bev_flavor_profiles(bev_id,base,carbonated,caffeine,sweetness,dairy,alcohol,serve)
  values (pg_temp.a(101),'tea',false,0,1,false,false,'cold');
insert into public.venues(id,name,kind,lat,lng,source,status,place_type,hours_known,hours_osm)
  select pg_temp.a(200+n),'Branch','craft',case when n=4 then 40.79 else 40.75+.001*n end,-73.98,'manual',
    case when n=5 then 'hidden' else 'active' end,case when n=6 then 'liquor' else 'cafe' end,n=3,
    case when n=3 then case when extract(isodow from now() at time zone 'America/New_York')=1
      then 'Tu 12:00-13:00' else 'Mo 12:00-13:00' end end
    from generate_series(1,6) n;
insert into public.venue_bevs(venue_id,bev_id,source,verified_at) values
  (pg_temp.a(201),pg_temp.a(101),'chain',null),(pg_temp.a(202),pg_temp.a(101),'menu',now()-interval '5 days'),
  (pg_temp.a(201),pg_temp.a(102),'menu',now()+interval '1 day'),
  (pg_temp.a(201),pg_temp.a(103),'menu',now()),(pg_temp.a(201),pg_temp.a(104),'chain',null),
  (pg_temp.a(203),pg_temp.a(105),'menu',now()),(pg_temp.a(204),pg_temp.a(106),'menu',now()),
  (pg_temp.a(205),pg_temp.a(107),'menu',now()),(pg_temp.a(206),pg_temp.a(108),'menu',now()),
  (pg_temp.a(201),pg_temp.a(109),'menu',now());
select ok(not has_function_privilege('anon','public.get_menu_evidence(uuid)','execute') and
  not has_function_privilege('anon','public.nearby_drink_picks(double precision,double precision,uuid[])','execute'),
  'anonymous access denied');
set local role authenticated;
select set_config('request.jwt.claims',jsonb_build_object('sub',pg_temp.a(2),'role','authenticated')::text,true);
select * from public.submit_ranking_with_location(pg_temp.a(101),3::smallint,0,0,'[]',null,pg_temp.a(201));
select set_config('request.jwt.claims',jsonb_build_object('sub',pg_temp.a(3),'role','authenticated')::text,true);
select * from public.submit_ranking_with_location(pg_temp.a(102),3::smallint,0,0,'[]',null,pg_temp.a(201));
select set_config('request.jwt.claims',jsonb_build_object('sub',pg_temp.a(1),'role','authenticated')::text,true);
select public.add_want_to_try(pg_temp.a(101));
select throws_ok($$select * from public.nearby_drink_picks(91,0)$$,'22023','BEVI_VALIDATION','invalid lat');
select throws_ok($$select * from public.nearby_drink_picks(0,'NaN')$$,'22023','BEVI_VALIDATION','invalid lng');
select throws_ok($$select * from public.nearby_drink_picks(0,0,array_fill(pg_temp.a(101),array[51]))$$,
 '22023','BEVI_VALIDATION','maximum batch');
select is((select count(*)::int from public.get_menu_evidence(pg_temp.a(201))),4,'exact visible menu');
select is((select count(*)::int from public.get_menu_evidence(pg_temp.a(205))),0,'hidden branch');
select is((select verified_at from public.get_menu_evidence(pg_temp.a(201)) where bev_id=pg_temp.a(102)),
 null::timestamptz,'future date is not a check');
select is((select count(*)::int from public.nearby_drink_picks(40.75,-73.98,array[pg_temp.a(110)])),5,
 'requires a listing and excludes closed, duplicate, far and hidden results');
select ok((select bev->>'id'=pg_temp.a(101)::text and venue->>'id'=pg_temp.a(202)::text and source='menu'
  and verified_at is not null and saved and friend_loves=0 and caffeine=0 and open_now is null
  and distance_m between 215 and 230 from public.nearby_drink_picks(40.75,-73.98) limit 1),
 'checked branch wins, unknown hours stay unknown, no cross-branch social claim');
select ok((select friend_loves=0 and not saved and caffeine is null from public.nearby_drink_picks(40.75,-73.98)
 where bev->>'id'=pg_temp.a(102)::text),'same place different drink and non-followed ranking do not count');
select is((select bev->>'id' from public.nearby_drink_picks(40.75,-73.98,array[pg_temp.a(102)]) offset 1 limit 1),
 pg_temp.a(102)::text,'eligible preferences matter');
reset role;
delete from public.venue_bevs where venue_id=pg_temp.a(202);
set local role authenticated;
select ok((select friend_loves=1 and source='chain' and verified_at is null
 from public.nearby_drink_picks(40.75,-73.98) where bev->>'id'=pg_temp.a(101)::text),'exact branch with a followed love');
select public.set_recommendation_hidden(pg_temp.a(102),true);
select * from public.submit_ranking(pg_temp.a(109),3::smallint,0,0);
reset role;
insert into public.user_blocks(blocker_id,blocked_id) values (pg_temp.a(2),pg_temp.a(1));
set local bevi.rpc_bypass='true';
update public.profiles set birth_date=(current_date-interval '17 years')::date where id=pg_temp.a(1);
set local bevi.rpc_bypass='false';
set local role authenticated;
select is((select count(*)::int from public.get_menu_evidence(pg_temp.a(201))),3,'keep ranked and dismissed menu rows but gate alcohol');
select is((select count(*)::int from public.get_menu_evidence(pg_temp.a(206))),0,'gate liquor stores');
select is((select count(*)::int from public.nearby_drink_picks(40.75,-73.98,array[pg_temp.a(102),pg_temp.a(104)])),1,
 'cannot override age, dismissals, or ranked status with inputs');
select is((select friend_loves from public.nearby_drink_picks(40.75,-73.98)),0,'block in either direction removes endorsement');
reset role;
update public.app_config set local_picks_enabled=false;
set local role authenticated;
select is((select count(*)::int from public.nearby_drink_picks(40.75,-73.98)),0,'flag stops nearby reads');
select is((select count(*)::int from public.get_menu_evidence(pg_temp.a(201))),0,'flag stops evidence reads');
select * from finish();
rollback;
