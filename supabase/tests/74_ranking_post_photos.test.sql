begin;
select no_plan();
insert into auth.users(id,email,raw_user_meta_data,aud,role) values
 ('00000000-0000-4000-8000-00000000f741','rankphoto@users.bevi.app','{}','authenticated','authenticated'),
 ('00000000-0000-4000-8000-00000000f742','otherphoto@users.bevi.app','{}','authenticated','authenticated');
insert into public.bevs(id,name,category_id,photo_path,price_tier,source) values
 ('00000000-0000-4000-8000-00000000f740','Photo ranking fixture','soda','catalog/original.jpg',1,'seed');
insert into public.bev_icons(bev_id,slug,path,sha256,style_version,status) values
 ('00000000-0000-4000-8000-00000000f740','ranking-photo-icon','ranking-photo-icon.'||repeat('0',16)||'.svg',repeat('0',64),'test','needs-review');
insert into storage.objects(bucket_id,name) values
 ('bev-photos','00000000-0000-4000-8000-00000000f741/first.jpg'),
 ('bev-photos','00000000-0000-4000-8000-00000000f741/second.jpg'),
 ('bev-photos','00000000-0000-4000-8000-00000000f742/foreign.jpg');
set local role authenticated;
set local request.jwt.claims='{"sub":"00000000-0000-4000-8000-00000000f741","role":"authenticated"}';
select throws_ok($q$select public.submit_ranking_with_photos('00000000-0000-4000-8000-00000000f740',3::smallint,0,0,
 array['00000000-0000-4000-8000-00000000f741/first.jpg'])$q$,'22023','BEVI_VALIDATION','starter flow cannot silently discard personal photos');
reset role;
set local bevi.rpc_bypass='true';
update public.profiles set onboarded=true where id='00000000-0000-4000-8000-00000000f741';
set local bevi.rpc_bypass='false';
set local role authenticated;
select throws_ok($q$select public.submit_ranking_with_photos('00000000-0000-4000-8000-00000000f740',3::smallint,0,0,
 array['00000000-0000-4000-8000-00000000f742/foreign.jpg'])$q$,'22023','BEVI_VALIDATION','another user photo is rejected');
select throws_ok($q$select public.submit_ranking_with_photos('00000000-0000-4000-8000-00000000f740',3::smallint,0,0,
 array['00000000-0000-4000-8000-00000000f741/missing.jpg'])$q$,'22023','BEVI_VALIDATION','missing objects are rejected');
select throws_ok($q$select public.submit_ranking_with_photos('00000000-0000-4000-8000-00000000f740',3::smallint,0,0,
 array['00000000-0000-4000-8000-00000000f741/first.jpg','00000000-0000-4000-8000-00000000f741/first.jpg'])$q$,'22023','BEVI_VALIDATION','duplicates are rejected');
select throws_ok($q$select public.submit_ranking_with_photos('00000000-0000-4000-8000-00000000f740',3::smallint,0,0,
 array['a','b','c','d'])$q$,'22023','BEVI_VALIDATION','four photos are rejected');
select throws_ok($q$select public.submit_ranking_with_photos('00000000-0000-4000-8000-00000000f740',3::smallint,0,0,
 array[null]::text[])$q$,'22023','BEVI_VALIDATION','null photo elements are rejected');
select is((select count(*)::integer from public.rankings where user_id=auth.uid()),0,'photo validation failures create no ranking');
select is((select count(*)::integer from public.feed_events where actor_id=auth.uid()),0,'photo validation failures create no post');

-- Invalid place fails after the underlying ranking write: the entire transaction rolls back.
select throws_ok($q$select public.submit_ranking_with_photos('00000000-0000-4000-8000-00000000f740',3::smallint,0,0,
 array['00000000-0000-4000-8000-00000000f741/first.jpg'],'[]','At a place','00000000-0000-4000-8000-00000000dead')$q$,
 'P0002','BEVI_NOT_FOUND','an invalid venue rolls back both ranking and media');
select is((select count(*)::integer from public.rankings where user_id=auth.uid()),0,'failed place saves no ranking');
select lives_ok($q$select public.submit_ranking_with_photos('00000000-0000-4000-8000-00000000f740',3::smallint,0,0,
 array['00000000-0000-4000-8000-00000000f741/first.jpg'],'[]','First photo')$q$,'can photograph a drink that already has an authored icon');
select is((select count(*)::integer from public.feed_events where actor_id=auth.uid()),1,'ranking plus photos creates exactly one post');
select is((public.list_bev_tastings('00000000-0000-4000-8000-00000000f740')->0->'photoPaths'->>0),
 '00000000-0000-4000-8000-00000000f741/first.jpg','post snapshot exposes the user photo');
select is((select photo_path from public.bevs where id='00000000-0000-4000-8000-00000000f740'),'catalog/original.jpg','catalog photo is unchanged');
select is((select slug from public.bev_icons where bev_id='00000000-0000-4000-8000-00000000f740'),'ranking-photo-icon','authored icon is unchanged');

select lives_ok($q$select public.rerank_bev_with_photos('00000000-0000-4000-8000-00000000f740',2::smallint,0,0,
 array['00000000-0000-4000-8000-00000000f741/second.jpg'],'[]','Second photo')$q$,'a rerank can carry its own photo');
select is((select count(*)::integer from public.rankings where user_id=auth.uid()),1,'there is still one current preference ranking');
select is((select count(*)::integer from public.feed_events where actor_id=auth.uid()),2,'rerank adds only its own post');
select is((public.list_bev_tastings('00000000-0000-4000-8000-00000000f740')->0->'photoPaths'->>0),
 '00000000-0000-4000-8000-00000000f741/second.jpg','new post carries the new photo');
select is((public.list_bev_tastings('00000000-0000-4000-8000-00000000f740')->1->'photoPaths'->>0),
 '00000000-0000-4000-8000-00000000f741/first.jpg','previous post keeps the original personal photo');
reset role;
select is((select count(*)::integer from public.bev_icon_jobs where bev_id='00000000-0000-4000-8000-00000000f740'),0,'post photos do not enqueue catalog icon generation');
select ok(not has_function_privilege('anon','public.submit_ranking_with_photos(uuid,smallint,integer,integer,text[],jsonb,text,uuid)','execute'),'anonymous callers cannot submit');
select ok(not has_function_privilege('authenticated','private.attach_ranking_post_photos(uuid,text[])','execute'),'users cannot bypass validation through attachment helper');
select ok(not has_function_privilege('authenticated','private.assert_ranking_post_photos(text[])','execute'),'private validation helper is not a client endpoint');
select * from finish();
rollback;
