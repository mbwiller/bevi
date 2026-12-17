begin;
select no_plan();

select ok(private.valid_drink_order('{}') and private.valid_drink_order(
  '{"sweetness":0,"size":"16 oz","milk":"Oat","ice":"none","toppings":"Aloe, boba","extras":"Half caf"}'),
  'plain and fully customized orders including 0 percent sweetness');
select ok(not exists (
  select 1 from unnest(array[null,'null','[]','5','{"ice":"dry"}','{"milk":null}',
    '{"milk":" "}','{"extras":"a\nb"}','{"milk":" trailing"}','{"size":false}',
    '{"venue":"Private"}','{"sweetness":"0"}','{"sweetness":-1}','{"sweetness":1.5}','{"sweetness":101}']) x
  where private.valid_drink_order(x::jsonb)
), 'only known bounded fields are accepted');
select ok(not private.valid_drink_order(jsonb_build_object('milk',U&'oat\2028milk'))
      and not private.valid_drink_order(jsonb_build_object('extras',U&'first\2029second'))
      and private.valid_drink_order(jsonb_build_object('extras','🍵')),
 'non-ASCII line separators are rejected without dropping supplementary characters');
select ok(not exists (
  select 1 from (values ('size',24),('milk',40),('toppings',80),('extras',100)) f(field,n)
  where not private.valid_drink_order(jsonb_build_object(field,repeat('ü',n)))
    or private.valid_drink_order(jsonb_build_object(field,repeat('ü',n+1)))
), 'validation counts characters for each text field');

insert into auth.users(id,email,raw_user_meta_data,aud,role) values
  ('00000000-0000-4000-8000-00000000a771','orderowner@users.bevi.app','{}','authenticated','authenticated'),
  ('00000000-0000-4000-8000-00000000a772','orderother@users.bevi.app','{}','authenticated','authenticated'),
  ('00000000-0000-4000-8000-00000000a773','orderstarter@users.bevi.app','{}','authenticated','authenticated');
set local bevi.rpc_bypass='true';
update public.profiles set onboarded=true where id in
 ('00000000-0000-4000-8000-00000000a771','00000000-0000-4000-8000-00000000a772');
set local bevi.rpc_bypass='false';
insert into public.bevs(id,name,category_id,photo_path,price_tier,status,merged_into) values
 ('00000000-0000-4000-8000-00000000b771','Order tea','tea','cup.jpg',1,'active',null),
 ('00000000-0000-4000-8000-00000000b772','Merged tea','tea','cup.jpg',1,'merged','00000000-0000-4000-8000-00000000b771');
insert into public.venues(id,name,kind,lat,lng,source) values
 ('00000000-0000-4000-8000-00000000c771','Order cafe','craft',40.75,-73.98,'manual');
insert into storage.objects(bucket_id,name) values('bev-photos','00000000-0000-4000-8000-00000000a771/order.jpg');
create temporary table orders_case(first_id bigint, post_id bigint, usual_id uuid);
grant select, insert, update on orders_case to authenticated;

set local role authenticated;
set local request.jwt.claims='{"sub":"00000000-0000-4000-8000-00000000a773","role":"authenticated"}';
select throws_ok($$select * from public.rank_with_order('00000000-0000-4000-8000-00000000b771',3::smallint,0,0,'{"ice":"none"}',false)$$,
  '22023','BEVI_VALIDATION','no customized posts from private onboarding');
set local request.jwt.claims='{"sub":"00000000-0000-4000-8000-00000000a771","role":"authenticated"}';
select ok((public.get_app_config()).drink_orders_enabled, 'the migration confirms support');
select throws_ok($$select public.save_drink_usual('00000000-0000-4000-8000-00000000b771','{}')$$,
  'P0002','BEVI_NOT_FOUND','only a ranked drink can become a usual');
select throws_ok($$select * from public.rank_with_order('00000000-0000-4000-8000-00000000b771',3::smallint,0,0,'{"sweetness":-5}',false)$$,
  '22023','BEVI_VALIDATION','bad preparation fails before ranking');
select throws_ok($$select * from public.rank_with_order('00000000-0000-4000-8000-00000000b771',3::smallint,0,0,'{"ice":"none"}',false,array['unknown.jpg'])$$,
  '22023','BEVI_VALIDATION','invalid media cannot leave a partial ranking');
select * from public.rank_with_order('00000000-0000-4000-8000-00000000b771',3::smallint,0,0,
  '{"sweetness":0,"milk":"Oat"}',false,array['00000000-0000-4000-8000-00000000a771/order.jpg'],'[]','My tea',
  '00000000-0000-4000-8000-00000000c771');
insert into orders_case(first_id) select max(id) from public.feed_events where actor_id=auth.uid();
-- Simulate commit so the existing deferred venue trigger has run.
set constraints finish_tasting_venue immediate;
set constraints finish_tasting_venue deferred;
select ok((public.list_bev_tastings('00000000-0000-4000-8000-00000000b771')->0) @>
  '{"order":{"sweetness":0,"milk":"Oat"},"note":"My tea","venue":{"id":"00000000-0000-4000-8000-00000000c771"},"photoPaths":["00000000-0000-4000-8000-00000000a771/order.jpg"]}',
  'ranking and order, caption, venue and photo were saved together');
update orders_case set usual_id=(public.save_drink_usual('00000000-0000-4000-8000-00000000b772',
  '{"milk":"Oat","sweetness":0}')->>'id')::uuid;
select is((public.save_drink_usual('00000000-0000-4000-8000-00000000b771',
  '{"sweetness":0,"milk":"Oat"}')->>'id')::uuid, (select usual_id from orders_case), 'identical and merged saves are idempotent');
select public.save_drink_usual('00000000-0000-4000-8000-00000000b771','{}');
select is(jsonb_array_length(public.list_drink_usuals()),2,'distinct variations of one drink');
select throws_ok($$select public.save_drink_usual('00000000-0000-4000-8000-00000000b771','{}',(select usual_id from orders_case),1)$$,
  '23505','BEVI_STALE_USUAL','replacement cannot collide with another variation');
select is((public.save_drink_usual('00000000-0000-4000-8000-00000000b771','{"ice":"light"}',
  (select usual_id from orders_case),1)->>'revision')::int,2,'an edit bumps the revision');
select throws_ok($$select public.save_drink_usual('00000000-0000-4000-8000-00000000b771','{"ice":"none"}',(select usual_id from orders_case),1)$$,
  '23505','BEVI_STALE_USUAL','stale edits fail');
select throws_ok($$select public.remove_drink_usual((select usual_id from orders_case),1)$$,
  '23505','BEVI_STALE_USUAL','stale removal fails');
update orders_case set post_id=(public.log_tasting_with_order('00000000-0000-4000-8000-00000000b772','order-repeat-1',
  '{"ice":"light"}')->>'id')::bigint;
select is((public.log_tasting_with_order('00000000-0000-4000-8000-00000000b771','order-repeat-1',
  '{"ice":"light"}')->>'id')::bigint,(select post_id from orders_case),'retry returns the same post');
select throws_ok($$select public.log_tasting_with_order('00000000-0000-4000-8000-00000000b771','order-repeat-1','{"ice":"extra"}')$$,
  '23505','BEVI_STALE_TASTING','same key cannot rewrite a post');
select is(jsonb_array_length(public.list_bev_tastings('00000000-0000-4000-8000-00000000b771')),2,'one repeat creates one post');
select ok((public.get_tasting_snapshots(array[(select post_id from orders_case)])->0) @>
  '{"kind":"occasion","note":null,"venue":null,"photoPaths":[],"order":{"ice":"light"}}',
  'logging a usual never copies other content');
select is((select count(*)::int from public.rankings where user_id=auth.uid() and bucket=3 and note='My tea'),1,
  'repeat keeps the preference and score bucket');
select * from public.rank_with_order('00000000-0000-4000-8000-00000000b771',2::smallint,0,0,'{"size":"Small"}',true);
set constraints finish_tasting_venue immediate;
set constraints finish_tasting_venue deferred;
select ok((public.list_bev_tastings('00000000-0000-4000-8000-00000000b771')->0) @>
  '{"order":{"size":"Small"},"venue":{"id":"00000000-0000-4000-8000-00000000c771"}}',
  're-ranking preserves the place when omitted');
select is((public.list_drink_usuals()->0->>'score')::numeric,
  (select score from public.rankings where user_id=auth.uid()),'usual shows the current score');
select public.log_tasting('00000000-0000-4000-8000-00000000b771','legacy-plain');
select ok(not ((public.list_bev_tastings('00000000-0000-4000-8000-00000000b771')->0) ? 'order'),'plain logs have the old shape');
select throws_ok($$select public.log_tasting_with_order('00000000-0000-4000-8000-00000000b771','legacy-plain','{"ice":"light"}')$$,
  '23505','BEVI_STALE_TASTING','a legacy log never silently acquires an order');

set local request.jwt.claims='{"sub":"00000000-0000-4000-8000-00000000a772","role":"authenticated"}';
select is(public.list_drink_usuals(),'[]'::jsonb,'another account cannot read a private usual');
select is(public.get_tasting_snapshots(array[(select post_id from orders_case)]),'[]'::jsonb,'post visibility covers its order');
select * from public.submit_ranking('00000000-0000-4000-8000-00000000b771',3::smallint,0,0);
select throws_ok($$select public.remove_drink_usual((select usual_id from orders_case),2)$$,
  'P0002','BEVI_NOT_FOUND','no cross-account removal');
select throws_ok($$select public.save_drink_usual('00000000-0000-4000-8000-00000000b771','{}',(select usual_id from orders_case),2)$$,
  'P0002','BEVI_NOT_FOUND','no cross-account replacement');

set local request.jwt.claims='{"sub":"00000000-0000-4000-8000-00000000a771","role":"authenticated"}';
select public.remove_drink_usual((select usual_id from orders_case),2);
select is(public.get_tasting_snapshots(array[(select first_id from orders_case)])->0->'order',
  '{"milk":"Oat","sweetness":0}'::jsonb,'editing and deleting a usual never rewrites a post');
select public.save_drink_usual('00000000-0000-4000-8000-00000000b771',jsonb_build_object('sweetness',i))
 from generate_series(1,29) i;
select throws_ok($$select public.save_drink_usual('00000000-0000-4000-8000-00000000b771','{"sweetness":30}')$$,
  '22023','BEVI_VALIDATION','usual collection is bounded');
select public.remove_ranking('00000000-0000-4000-8000-00000000b771');
select is(public.list_drink_usuals()->0->'score','null'::jsonb,'removed ranking disables logging without losing the recipe');
select throws_ok($$select public.log_tasting_with_order('00000000-0000-4000-8000-00000000b771','no-ranking','{"ice":"light"}')$$,
  'P0002','BEVI_NOT_FOUND','repeating an unranked drink is refused');
select public.edit_tasting((select post_id from orders_case),null,true);
reset role;
select ok(not exists(select 1 from public.tasting_orders where event_id=(select post_id from orders_case)), 'post deletion cascades');
delete from auth.users where id='00000000-0000-4000-8000-00000000a771';
select is((select count(*)::int from public.drink_usuals),0,'account deletion removes presets');
select ok(not has_table_privilege('authenticated','public.drink_usuals','SELECT')
  and not has_table_privilege('authenticated','public.drink_usuals','INSERT')
  and not has_table_privilege('authenticated','public.tasting_orders','SELECT')
  and not has_table_privilege('authenticated','public.tasting_orders','UPDATE')
  and not has_function_privilege('anon','public.list_drink_usuals()','EXECUTE')
  and not has_function_privilege('authenticated','private.valid_drink_order(jsonb)','EXECUTE')
  and not has_function_privilege('anon','private.valid_drink_order(jsonb)','EXECUTE')
  and not has_function_privilege('anon','private.visible_usuals()','EXECUTE')
  and not has_function_privilege('authenticated','private.visible_usuals()','EXECUTE'),
  'only authenticated owner and visibility checked RPCs expose orders');
select * from finish();
rollback;
