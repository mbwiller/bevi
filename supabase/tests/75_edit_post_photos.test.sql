begin;
select no_plan();
select is((select count(*)::int from supabase_migrations.schema_migrations
 where version='20261211000100'),1,'photo editor migration has a CLI receipt');
select ok((select post_photo_editing_enabled from public.app_config), 'app config confirms the installed photo edit RPC');

insert into auth.users(id,email,raw_user_meta_data,aud,role) values
 ('00000000-0000-4000-8000-00000000f751','postphotoedit@users.bevi.app','{}','authenticated','authenticated'),
 ('00000000-0000-4000-8000-00000000f752','postphotoother@users.bevi.app','{}','authenticated','authenticated');
set local bevi.rpc_bypass='true';
update public.profiles set onboarded=true where id in ('00000000-0000-4000-8000-00000000f751','00000000-0000-4000-8000-00000000f752');
set local bevi.rpc_bypass='false';
insert into public.bevs(id,name,category_id,photo_path,price_tier,source) values
 ('00000000-0000-4000-8000-00000000f750','Post photo editor fixture','soda','catalog/original.jpg',1,'seed');
insert into public.bev_icons(bev_id,slug,path,sha256,style_version,status) values
 ('00000000-0000-4000-8000-00000000f750','post-photo-edit-icon','post-photo-edit-icon.'||repeat('0',16)||'.svg',repeat('0',64),'test','needs-review');
insert into storage.objects(bucket_id,name) values
 ('bev-photos','00000000-0000-4000-8000-00000000f751/first.jpg'),
 ('bev-photos','00000000-0000-4000-8000-00000000f751/second.jpg'),
 ('bev-photos','00000000-0000-4000-8000-00000000f751/third.jpg'),
 ('bev-photos','00000000-0000-4000-8000-00000000f752/foreign.jpg');
create temporary table photo_edit_case(first_id bigint,second_id bigint,original_post jsonb);
grant select,insert,update on photo_edit_case to authenticated;

set local role authenticated;
set local request.jwt.claims='{"sub":"00000000-0000-4000-8000-00000000f751","role":"authenticated"}';
select public.submit_ranking('00000000-0000-4000-8000-00000000f750',3::smallint,0,0,'[]','Keep this caption');
insert into photo_edit_case(first_id) select max(id) from public.feed_events where actor_id=auth.uid();
select public.like_post((select first_id from photo_edit_case));
select public.add_comment((select first_id from photo_edit_case),'Keep this comment');
update photo_edit_case set original_post=(select to_jsonb(p) from public.get_post(first_id) p);

select lives_ok($q$select public.edit_tasting_photos((select first_id from photo_edit_case),
 array['00000000-0000-4000-8000-00000000f751/first.jpg'],'{}')$q$,'an icon-backed ranking post can gain a personal photo after publishing');
select lives_ok($q$select public.edit_tasting_photos((select first_id from photo_edit_case),
 array['00000000-0000-4000-8000-00000000f751/first.jpg'],'{}')$q$,'retrying the same saved edit succeeds even with the old expected list');
select is((select to_jsonb(p) from public.get_post((select first_id from photo_edit_case)) p),
 (select original_post from photo_edit_case),'photo editing preserves the feed row, caption, rating, time, likes and comments');
select is((public.get_tasting_snapshots(array[(select first_id from photo_edit_case)])->0->'photoPaths'),
 '["00000000-0000-4000-8000-00000000f751/first.jpg"]'::jsonb,'the edited snapshot returns the personal photo');
select is((select count(*)::int from public.feed_events where actor_id=auth.uid()),1,'photo edit and retry create no extra posts');
select is((select count(*)::int from public.rankings where user_id=auth.uid()),1,'photo edit creates no extra rankings');
select is((select photo_path from public.bevs where id='00000000-0000-4000-8000-00000000f750'),'catalog/original.jpg','catalog photo is preserved');
select is((select slug from public.bev_icons where bev_id='00000000-0000-4000-8000-00000000f750'),'post-photo-edit-icon','catalog icon is preserved');

select public.rerank_bev('00000000-0000-4000-8000-00000000f750',2::smallint,0,0,'[]','Second ranking');
update photo_edit_case set second_id=(select max(id) from public.feed_events where actor_id=auth.uid());
select lives_ok($q$select public.edit_tasting_photos((select first_id from photo_edit_case),
 array['00000000-0000-4000-8000-00000000f751/first.jpg','00000000-0000-4000-8000-00000000f751/second.jpg'],
 array['00000000-0000-4000-8000-00000000f751/first.jpg'])$q$,'an earlier ranking post remains editable after reranking');
select is((public.get_tasting_snapshots(array[(select second_id from photo_edit_case)])->0->'photoPaths'),'[]'::jsonb,'editing the older post leaves the rerank post alone');
select is((public.get_tasting_snapshots(array[(select first_id from photo_edit_case)])->0->>'bucket')::int,3,'the older post keeps its captured rating bucket');
select is((select bucket::int from public.rankings where user_id=auth.uid()),2,'the current preference keeps its new bucket');

select throws_ok($q$select public.edit_tasting_photos((select first_id from photo_edit_case),
 array['00000000-0000-4000-8000-00000000f751/third.jpg'],'{}')$q$,'23505','BEVI_STALE_POST_PHOTOS','a stale editor cannot overwrite newer photos');
select throws_ok($q$select public.edit_tasting_photos((select first_id from photo_edit_case),
 array['00000000-0000-4000-8000-00000000f752/foreign.jpg'],'{}')$q$,'22023','BEVI_VALIDATION','foreign uploads are rejected');
select throws_ok($q$select public.edit_tasting_photos((select first_id from photo_edit_case),
 array['00000000-0000-4000-8000-00000000f751/missing.jpg'],'{}')$q$,'22023','BEVI_VALIDATION','missing uploads are rejected');
select throws_ok($q$select public.edit_tasting_photos((select first_id from photo_edit_case),
 array['00000000-0000-4000-8000-00000000f751/first.jpg','00000000-0000-4000-8000-00000000f751/first.jpg'],'{}')$q$,'22023','BEVI_VALIDATION','duplicate photos are rejected');
select throws_ok($q$select public.edit_tasting_photos((select first_id from photo_edit_case),null,'{}')$q$,'22023','BEVI_VALIDATION','null replacement is rejected');
select throws_ok($q$select public.edit_tasting_photos((select first_id from photo_edit_case),array[null]::text[],'{}')$q$,'22023','BEVI_VALIDATION','null photo elements are rejected');
select throws_ok($q$select public.edit_tasting_photos((select first_id from photo_edit_case),array['a','b','c','d'],'{}')$q$,'22023','BEVI_VALIDATION','more than three photos are rejected');
select throws_ok($q$select public.edit_tasting_photos((select first_id from photo_edit_case),'{}',null)$q$,'22023','BEVI_VALIDATION','an expected list is required');
select throws_ok($q$select public.edit_tasting_photos((select first_id from photo_edit_case),'{}',array['a','a'])$q$,'22023','BEVI_VALIDATION','duplicate expected ids are rejected');
select is(jsonb_array_length(public.get_tasting_snapshots(array[(select first_id from photo_edit_case)])->0->'photoPaths'),2,'every rejected edit preserves the saved photos');

set local request.jwt.claims='{"sub":"00000000-0000-4000-8000-00000000f752","role":"authenticated"}';
select throws_ok($q$select public.edit_tasting_photos((select first_id from photo_edit_case),'{}','{}')$q$,'P0002','BEVI_NOT_FOUND','only the post owner can edit photos');
set local request.jwt.claims='{"sub":"00000000-0000-4000-8000-00000000f751","role":"authenticated"}';
select throws_ok($q$select public.edit_tasting_photos(0,'{}','{}')$q$,'P0002','BEVI_NOT_FOUND','a missing post cannot be edited');

-- Removed media is queued; retaining it again before a worker claims it cancels cleanup.
select public.edit_tasting_photos((select first_id from photo_edit_case),
 array['00000000-0000-4000-8000-00000000f751/first.jpg'],
 array['00000000-0000-4000-8000-00000000f751/first.jpg','00000000-0000-4000-8000-00000000f751/second.jpg']);
reset role;
select is((select count(*)::int from public.tasting_media_cleanup where path='00000000-0000-4000-8000-00000000f751/second.jpg'),1,'a removed photo enters cleanup');
select is((select count(*)::int from public.tasting_media_cleanup where path='00000000-0000-4000-8000-00000000f751/first.jpg'),0,'a retained photo is never queued');
set local role authenticated;
select public.edit_tasting_photos((select first_id from photo_edit_case),
 array['00000000-0000-4000-8000-00000000f751/first.jpg','00000000-0000-4000-8000-00000000f751/second.jpg'],
 array['00000000-0000-4000-8000-00000000f751/first.jpg']);
reset role;
select is((select count(*)::int from public.tasting_media_cleanup where path='00000000-0000-4000-8000-00000000f751/second.jpg'),0,'reattaching an unclaimed photo cancels its cleanup');

-- Another post keeps a shared photo, even after this one removes all personal media.
set local role authenticated;
select public.edit_tasting_photos((select second_id from photo_edit_case),array['00000000-0000-4000-8000-00000000f751/second.jpg'],'{}');
select public.edit_tasting_photos((select first_id from photo_edit_case),'{}',
 array['00000000-0000-4000-8000-00000000f751/first.jpg','00000000-0000-4000-8000-00000000f751/second.jpg']);
select is((public.get_tasting_snapshots(array[(select first_id from photo_edit_case)])->0->'photoPaths'),'[]'::jsonb,'all photos can be removed without deleting the post');
select is((select count(*)::int from public.feed_events where actor_id=auth.uid()),2,'both ranking posts survive photo removal');
reset role;
select is((select count(*)::int from public.claim_tasting_media_cleanup() where path='00000000-0000-4000-8000-00000000f751/second.jpg'),0,'cleanup does not claim a photo another post retains');
select is((select count(*)::int from public.tasting_media_cleanup where path='00000000-0000-4000-8000-00000000f751/first.jpg' and claimed_at is not null),1,'unreferenced removed photo can be claimed');
set local role authenticated;
select throws_ok($q$select public.edit_tasting_photos((select first_id from photo_edit_case),
 array['00000000-0000-4000-8000-00000000f751/first.jpg'],'{}')$q$,'22023','BEVI_VALIDATION','a photo already being deleted cannot be reattached');
reset role;
select is((select count(*)::int from public.bev_icon_jobs where bev_id='00000000-0000-4000-8000-00000000f750'),0,'post edits never trigger catalog icon generation');
select ok(not has_function_privilege('anon','public.edit_tasting_photos(bigint,text[],text[])','EXECUTE'),'anonymous callers cannot edit photos');
select ok(not has_table_privilege('authenticated','public.tasting_posts','UPDATE'),'direct content writes remain forbidden');
set local request.jwt.claims='{}';
select throws_ok($q$select public.edit_tasting_photos((select first_id from photo_edit_case),'{}','{}')$q$,'42501','BEVI_UNAUTHORIZED','the RPC also checks the caller identity');

select * from finish();
rollback;
