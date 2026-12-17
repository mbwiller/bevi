begin;
select no_plan();
insert into auth.users(id,email,raw_user_meta_data,aud,role) values
 ('00000000-0000-4000-8000-00000000a781','mapviewer@users.bevi.app','{}','authenticated','authenticated'),
 ('00000000-0000-4000-8000-00000000a782','mapfriend@users.bevi.app','{}','authenticated','authenticated'),
 ('00000000-0000-4000-8000-00000000a783','mapstranger@users.bevi.app','{}','authenticated','authenticated');
set local bevi.rpc_bypass='true';
update public.profiles set onboarded=true, birth_date=current_date-interval '30 years'
 where id in ('00000000-0000-4000-8000-00000000a781','00000000-0000-4000-8000-00000000a782','00000000-0000-4000-8000-00000000a783');
set local bevi.rpc_bypass='false';
insert into public.follows(follower_id,followee_id)
 values ('00000000-0000-4000-8000-00000000a781','00000000-0000-4000-8000-00000000a782');
insert into public.bevs(id,name,category_id,photo_path,price_tier,status) values
 ('00000000-0000-4000-8000-00000000b781','Pin tea','tea','cup.jpg',1,'active'),
 ('00000000-0000-4000-8000-00000000b782','Pin ale','beer','cup.jpg',1,'active'),
 ('00000000-0000-4000-8000-00000000b783','Hidden tea','tea','cup.jpg',1,'hidden'),
 ('00000000-0000-4000-8000-00000000b784','Unlisted tea','tea','cup.jpg',1,'active');
insert into public.venues(id,name,kind,lat,lng,source,place_type,status,hours_known,hours_osm) values
 ('00000000-0000-4000-8000-00000000c781','Pin cafe','craft',40.752,-73.98,'manual','cafe','active',false,null),
 ('00000000-0000-4000-8000-00000000c782','Pin cafe','craft',40.751,-73.98,'manual','cafe','active',false,null),
 ('00000000-0000-4000-8000-00000000c783','Far cafe','craft',40.79,-73.98,'manual','cafe','active',false,null),
 ('00000000-0000-4000-8000-00000000c784','Hidden shop','craft',40.751,-73.98,'manual','store','hidden',false,null),
 ('00000000-0000-4000-8000-00000000c785','Closed shop','craft',40.751,-73.98,'manual','store','active',true,
    case when extract(isodow from now() at time zone 'America/New_York') = 1 then 'Tu 12:00-13:00' else 'Mo 12:00-13:00' end),
 ('00000000-0000-4000-8000-00000000c786','Pin bar','craft',40.751,-73.98,'manual','bar','active',false,null),
 ('00000000-0000-4000-8000-00000000c787','Pin shop','craft',40.753,-73.98,'manual','store','active',false,null),
 ('00000000-0000-4000-8000-00000000c788','Date line','craft',0,-179.999,'manual','store','active',false,null);
insert into public.venue_bevs(venue_id,bev_id,source)
 select v.id,'00000000-0000-4000-8000-00000000b781','chain' from public.venues v
 where v.id::text like '00000000-0000-4000-8000-00000000c78_' and v.id <> '00000000-0000-4000-8000-00000000c782';
insert into public.venue_bevs(venue_id,bev_id,source) values
 ('00000000-0000-4000-8000-00000000c781','00000000-0000-4000-8000-00000000b782','menu'),
 ('00000000-0000-4000-8000-00000000c781','00000000-0000-4000-8000-00000000b783','menu');
-- More than a whole directory page of unrelated nearer results.
insert into public.venues(name,kind,lat,lng,source,place_type)
 select 'Other '||i,'craft',40.7501,-73.98,'manual','cafe' from generate_series(1,60) i;

set local role authenticated;
set local request.jwt.claims='{"sub":"00000000-0000-4000-8000-00000000a782","role":"authenticated"}';
select * from public.submit_ranking_with_location('00000000-0000-4000-8000-00000000b781',3::smallint,0,0,'[]',null,'00000000-0000-4000-8000-00000000c781');
select * from public.submit_ranking_with_location('00000000-0000-4000-8000-00000000b784',2::smallint,0,0,'[]',null,'00000000-0000-4000-8000-00000000c782');
set local request.jwt.claims='{"sub":"00000000-0000-4000-8000-00000000a783","role":"authenticated"}';
select * from public.submit_ranking_with_location('00000000-0000-4000-8000-00000000b784',3::smallint,0,0,'[]',null,'00000000-0000-4000-8000-00000000c781');
select public.add_want_to_try('00000000-0000-4000-8000-00000000b781');
set local request.jwt.claims='{"sub":"00000000-0000-4000-8000-00000000a781","role":"authenticated"}';
select ok((public.get_app_config()).venue_highlights_enabled,'rollout capability is explicit');
select is((select count(*)::int from public.nearby_saved_venues(40.75,-73.98)),0,'only the viewer''s Want to Try is used');
select public.add_want_to_try('00000000-0000-4000-8000-00000000b784');
select is((select count(*)::int from public.nearby_saved_venues(40.75,-73.98)),0,'a visit does not imply a listed drink');
select public.add_want_to_try('00000000-0000-4000-8000-00000000b781');
select public.add_want_to_try('00000000-0000-4000-8000-00000000b782');
select is((select array_agg(venue->>'id' order by distance_m) from public.nearby_saved_venues(40.75,-73.98)),
 array['00000000-0000-4000-8000-00000000c781','00000000-0000-4000-8000-00000000c787'],
 'matches only listed cafes and stores, excluding hidden, far, closed and similarly named branches');
select is((select array_agg(venue->>'id' order by distance_m) from public.nearby_saved_venues(40.75,-73.98,true)),
 array['00000000-0000-4000-8000-00000000c785','00000000-0000-4000-8000-00000000c781','00000000-0000-4000-8000-00000000c787'],
 'monitoring includes a temporarily closed branch while still applying visibility and distance');
select is((select count(*)::int from public.nearby_saved_venues(40.75,-73.98,null)),2,
 'only explicit registration can include closed venues');
select ok((select saved_count=2 and jsonb_array_length(saved)=2 and distance_m between 220 and 225
 from public.nearby_saved_venues(40.75,-73.98) limit 1),'nearest result has exact saved drinks and distance');
select is((select count(*)::int from public.nearby_saved_venues(0,179.999)),1,'the date line does not hide matches');
select is((select count(*)::int from public.venue_highlights(array[
 '00000000-0000-4000-8000-00000000c781','00000000-0000-4000-8000-00000000c781',
 '00000000-0000-4000-8000-00000000c782','00000000-0000-4000-8000-00000000c784']::uuid[])),1,
 'one row per active branch with evidence, excluding non-Loved visits');
select ok((select saved_count=2 and friend_count=1 and friend_favorite->>'name'='Pin tea' and cardinality(candidate_ids)=2
 from public.venue_highlights(array['00000000-0000-4000-8000-00000000c781']::uuid[])),
 'exact saved count, candidates and visible followed Loved rankings exclude strangers and hidden Bevs');
select public.set_recommendation_hidden('00000000-0000-4000-8000-00000000b781',true);
select ok((select saved_count=2 and candidate_ids=array['00000000-0000-4000-8000-00000000b782']::uuid[]
 from public.venue_highlights(array['00000000-0000-4000-8000-00000000c781']::uuid[])),
 'a hidden recommendation cannot turn into a prediction, while intentional saves remain');
select throws_ok($$select public.venue_highlights(array_fill(gen_random_uuid(),array[101]))$$,'22023','BEVI_VALIDATION','batches are bounded');
select throws_ok($$select public.nearby_saved_venues(null,null)$$,'22023','BEVI_VALIDATION','missing coordinates refused');
select throws_ok($$select public.nearby_saved_venues(91,0)$$,'22023','BEVI_VALIDATION','invalid coordinates refused');
select throws_ok($$select public.nearby_saved_venues(0,'NaN')$$,'22023','BEVI_VALIDATION','non-finite coordinates refused');
reset role;
set local bevi.rpc_bypass='true';
update public.profiles set birth_date=current_date-interval '15 years' where id='00000000-0000-4000-8000-00000000a781';
set local bevi.rpc_bypass='false';
insert into public.user_blocks(blocker_id,blocked_id) values
 ('00000000-0000-4000-8000-00000000a782','00000000-0000-4000-8000-00000000a781');
set local role authenticated;
select ok((select saved_count=1 and friend_count=0 and friend_favorite is null and cardinality(candidate_ids)=0
 from public.venue_highlights(array['00000000-0000-4000-8000-00000000c781']::uuid[])),
 'blocks apply to favorites and age restrictions apply to both saved and predicted drinks');
select ok((select saved_count=1 and saved->0->>'name'='Pin tea' from public.nearby_saved_venues(40.75,-73.98) limit 1),
 'the saved alert query applies the age gate too');
select public.remove_want_to_try('00000000-0000-4000-8000-00000000b781');
select is((select count(*)::int from public.nearby_saved_venues(40.75,-73.98)),0,'unsaving immediately removes the match');
select public.set_recommendation_hidden('00000000-0000-4000-8000-00000000b781',false);
select public.add_want_to_try('00000000-0000-4000-8000-00000000b781');
select * from public.submit_ranking('00000000-0000-4000-8000-00000000b781',3::smallint,0,0);
select is((select count(*)::int from public.nearby_saved_venues(40.75,-73.98)),0,'ranking immediately removes the match');
select is((select count(*)::int from public.venue_highlights(array['00000000-0000-4000-8000-00000000c781']::uuid[])),0,
 'no stale prediction after ranking');
reset role;
-- A busy branch still returns bounded arrays while counting all matches.
insert into public.bevs(id,name,category_id,photo_path,price_tier)
 select ('00000000-0000-4000-8000-00000000d7'||lpad(i::text,2,'0'))::uuid,
   'Menu variation '||i,'tea','cup.jpg',1 from generate_series(1,20) i;
insert into public.venue_bevs(venue_id,bev_id,source)
 select '00000000-0000-4000-8000-00000000c781',id,'menu' from public.bevs
 where id::text like '00000000-0000-4000-8000-00000000d7__';
insert into public.want_to_try(user_id,bev_id)
 select '00000000-0000-4000-8000-00000000a781',id from public.bevs
 where id::text like '00000000-0000-4000-8000-00000000d7__';
set local role authenticated;
select ok((select saved_count=20 and jsonb_array_length(saved)=3 and cardinality(candidate_ids)=12
 from public.venue_highlights(array['00000000-0000-4000-8000-00000000c781']::uuid[])), 'map counts are complete with bounded samples');
select ok((select saved_count=20 and jsonb_array_length(saved)=3 from public.nearby_saved_venues(40.75,-73.98) limit 1),
 'nearby count and sample agree with map highlights');
reset role;
select ok(not has_function_privilege('anon','public.nearby_saved_venues(double precision,double precision,boolean)','EXECUTE')
 and not has_function_privilege('anon','public.venue_highlights(uuid[])','EXECUTE')
 and not has_table_privilege('authenticated','private.visible_saved_menu','SELECT'), 'no anonymous or direct menu access');
select * from finish();
rollback;
