begin;
select no_plan();
insert into auth.users(id,email,raw_user_meta_data,aud,role) values
 ('00000000-0000-4000-8000-000000003611','pgtaptastingowner@users.bevi.app','{}','authenticated','authenticated'),
 ('00000000-0000-4000-8000-000000003612','pgtaptastingother@users.bevi.app','{}','authenticated','authenticated');
insert into public.bevs(id,name,category_id,photo_path,price_tier) values
 ('00000000-0000-4000-8000-000000361001','Tasting fixture soda','soda','catalog.jpg',1);
insert into storage.objects(bucket_id,name) values('bev-photos','00000000-0000-4000-8000-000000003611/tasting.jpg');
set local bevi.rpc_bypass='true';
update public.profiles set onboarded=true where id='00000000-0000-4000-8000-000000003611';
set local bevi.rpc_bypass='false';
create temporary table tasting_case(first_id bigint,second_id bigint);grant select,insert,update on tasting_case to authenticated;
set local role authenticated;
set local request.jwt.claims='{"sub":"00000000-0000-4000-8000-000000003611","role":"authenticated"}';
select * from public.submit_ranking('00000000-0000-4000-8000-000000361001',3::smallint,0,0,'[]'::jsonb,'First caption');
insert into tasting_case(first_id) select max(id) from public.feed_events where actor_id=auth.uid();
select public.update_ranking_note('00000000-0000-4000-8000-000000361001','Current preference note');
select is((select note from public.get_feed_history(50,null) where id=(select first_id from tasting_case)),'First caption','ranking note edits do not rewrite an earlier post');
update tasting_case set second_id=(public.log_tasting('00000000-0000-4000-8000-000000361001','second-request','Second caption',null,
 array['00000000-0000-4000-8000-000000003611/tasting.jpg'])->>'id')::bigint;
select public.log_tasting('00000000-0000-4000-8000-000000361001','second-request','Retry caption');
select is(jsonb_array_length(public.list_bev_tastings('00000000-0000-4000-8000-000000361001')),2,'logging retries never duplicate the occasion');
select is((select count(*)::int from public.rankings where user_id=auth.uid()),1,'an occasion keeps one current ranking');
select is((select note from public.rankings where user_id=auth.uid()),'Current preference note','an occasion does not replace preference notes');
select public.edit_tasting((select second_id from tasting_case),'Edited second');
select is((select note from public.get_post_history((select first_id from tasting_case))),'First caption','editing one occasion preserves another');
select is((select note from public.get_post_history((select second_id from tasting_case))),'Edited second','the caption belongs to the selected post');
select * from public.rerank_bev('00000000-0000-4000-8000-000000361001',2::smallint,0,0,'[]'::jsonb,'New ranking');
select is((select note from public.get_post_history((select first_id from tasting_case))),'First caption','delete/reinsert reranking preserves the original post snapshot');
select is((select bucket::int from public.get_post_history((select second_id from tasting_case))),3,'an occasion keeps its captured score and bucket after reranking');
select public.remove_ranking('00000000-0000-4000-8000-000000361001');
select is((select note from public.get_post_history((select second_id from tasting_case))),'Edited second','separate occasions survive preference removal');
select is(jsonb_array_length(public.get_tasting_snapshots(array[(select second_id from tasting_case)])),1,'the owner reads their own occasion snapshot');
set local request.jwt.claims='{"sub":"00000000-0000-4000-8000-000000003612","role":"authenticated"}';
select is(jsonb_array_length(public.get_tasting_snapshots(array[(select second_id from tasting_case)])),0,'a non-follower cannot read another user''s occasion by id');
select throws_ok($$select public.edit_tasting((select second_id from tasting_case),'Other user')$$,'P0002','BEVI_NOT_FOUND','other users cannot edit a post');
select is(jsonb_array_length(public.list_bev_tastings('00000000-0000-4000-8000-000000361001')),0,'per-drink history is account scoped');
reset role;
delete from auth.users where id='00000000-0000-4000-8000-000000003611';
select is((select count(*)::int from public.tasting_posts where owner_id='00000000-0000-4000-8000-000000003611'),0,'account deletion removes occasion records');
select is((select count(*)::int from public.tasting_media_cleanup where owner_id='00000000-0000-4000-8000-000000003611'),1,'account deletion retains queued physical photo cleanup');
select ok(not has_table_privilege('authenticated','public.tasting_posts','INSERT'),'content writes require validated RPCs');
select ok(not has_table_privilege('authenticated','public.tasting_posts','SELECT'),'occasions are read only through visibility-checked RPCs');
select ok(not has_function_privilege('authenticated','public.claim_tasting_media_cleanup()','EXECUTE'),'cleanup claims are service-role only');
select ok(not has_function_privilege('authenticated','private.tasting_json(public.tasting_posts)','EXECUTE')
 and not has_function_privilege('authenticated','private.snapshot_tasting_post()','EXECUTE')
 and not has_function_privilege('authenticated','private.finish_tasting_venue()','EXECUTE')
 and not has_function_privilege('authenticated','private.queue_tasting_media_cleanup()','EXECUTE')
 and not has_function_privilege('authenticated','private.drain_tasting_media_cleanup()','EXECUTE'),'private tasting helpers grant clients no additional access');
select * from finish();rollback;
