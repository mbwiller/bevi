begin;
select no_plan();
insert into auth.users(id,email,raw_user_meta_data,aud,role) values
 ('00000000-0000-4000-8000-000000003601','pgtapcompareme@users.bevi.app','{}','authenticated','authenticated'),
 ('00000000-0000-4000-8000-000000003602','pgtapcomparethem@users.bevi.app','{}','authenticated','authenticated');
set local bevi.rpc_bypass = 'true';
update public.profiles set birth_date = (current_date - interval '30 years')::date
 where id in ('00000000-0000-4000-8000-000000003601','00000000-0000-4000-8000-000000003602');
set local bevi.rpc_bypass = 'false';
insert into public.bevs(id,name,category_id,photo_path,price_tier,status) values
 ('00000000-0000-4000-8000-000000360001','Compare favourite','soda','test.jpg',1,'active'),
 ('00000000-0000-4000-8000-000000360002','Compare disagreement','soda','test.jpg',1,'active'),
 ('00000000-0000-4000-8000-000000360003','Compare okay','soda','test.jpg',1,'active'),
 ('00000000-0000-4000-8000-000000360004','Compare hidden','soda','test.jpg',1,'hidden');
insert into public.rankings(user_id,bev_id,bucket,position,score) values
 ('00000000-0000-4000-8000-000000003601','00000000-0000-4000-8000-000000360001',3,0,9),
 ('00000000-0000-4000-8000-000000003602','00000000-0000-4000-8000-000000360001',3,0,8),
 ('00000000-0000-4000-8000-000000003601','00000000-0000-4000-8000-000000360002',3,1,8),
 ('00000000-0000-4000-8000-000000003602','00000000-0000-4000-8000-000000360002',1,0,2),
 ('00000000-0000-4000-8000-000000003601','00000000-0000-4000-8000-000000360003',2,0,5),
 ('00000000-0000-4000-8000-000000003602','00000000-0000-4000-8000-000000360003',2,0,5),
 ('00000000-0000-4000-8000-000000003601','00000000-0000-4000-8000-000000360004',2,1,5),
 ('00000000-0000-4000-8000-000000003602','00000000-0000-4000-8000-000000360004',2,1,5);
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000003601","role":"authenticated"}';
select is((public.compare_tastes('00000000-0000-4000-8000-000000003602')->>'overlap')::int,3,'counts every eligible common ranking');
select is(public.compare_tastes('00000000-0000-4000-8000-000000003602')->'items'->0->>'kind','shared_favourite','both actual Loved ratings are shared favourites');
select is(public.compare_tastes('00000000-0000-4000-8000-000000003602')->'items'->1->>'kind','disagreement','Loved versus Disliked is a disagreement');
select is(public.compare_tastes('00000000-0000-4000-8000-000000003602')->'items'->2->>'kind','other','tied okay ratings remain common evidence');
select is((public.compare_tastes('00000000-0000-4000-8000-000000003602',1,1)->>'overlap')::int,3,'overlap count is not just the current page');
select is(jsonb_array_length(public.compare_tastes('00000000-0000-4000-8000-000000003602',1,1)->'items'),1,'page limit is enforced');
select is(public.compare_tastes('00000000-0000-4000-8000-000000003602',1,1)->'items'->0->'bev'->>'name','Compare disagreement','paging preserves deterministic evidence order');
select throws_ok($$ select public.compare_tastes('00000000-0000-4000-8000-000000003699') $$,'P0002','BEVI_NOT_FOUND','missing profile is refused');
select public.block_user('00000000-0000-4000-8000-000000003602');
select throws_ok($$ select public.compare_tastes('00000000-0000-4000-8000-000000003602') $$,'P0002','BEVI_NOT_FOUND','blocked profile has the same unavailable response');
reset role;
select ok(not has_function_privilege('anon','public.compare_tastes(uuid,integer,integer)','EXECUTE'),'anonymous comparison is refused');
select * from finish();
rollback;
