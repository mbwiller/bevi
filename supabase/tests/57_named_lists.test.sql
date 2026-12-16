begin;
select no_plan();
insert into auth.users(id,email,raw_user_meta_data,aud,role) values
 ('00000000-0000-4000-8000-000000003581','pgtaplistowner@users.bevi.app','{}','authenticated','authenticated'),
 ('00000000-0000-4000-8000-000000003582','pgtaplistviewer@users.bevi.app','{}','authenticated','authenticated');
insert into public.bevs(id,name,category_id,photo_path,price_tier) values
 ('00000000-0000-4000-8000-000000358001','Named list A','soda','test.jpg',1),
 ('00000000-0000-4000-8000-000000358002','Named list B','soda','test.jpg',1),
 ('00000000-0000-4000-8000-000000358003','Named list beer','beer','test.jpg',1);
set local bevi.rpc_bypass='true';
update public.profiles set birth_date=(current_date-interval '30 years')::date where id='00000000-0000-4000-8000-000000003581';
set local bevi.rpc_bypass='false';
create temporary table list_case(id uuid,token uuid);grant select,insert,update on list_case to authenticated;
set local role authenticated;
set local request.jwt.claims='{"sub":"00000000-0000-4000-8000-000000003581","role":"authenticated"}';
insert into list_case(id) select (public.create_named_list(' Weekend picks ')->>'id')::uuid;
select is(public.get_named_list((select id from list_case))->'list'->>'name','Weekend picks','creation trims the name');
select is(public.get_named_list((select id from list_case))->'list'->>'shared','false','new lists are private');
select public.edit_named_list((select id from list_case),'add',p_bev_id=>'00000000-0000-4000-8000-000000358001');
select public.edit_named_list((select id from list_case),'add',p_bev_id=>'00000000-0000-4000-8000-000000358002');
select public.edit_named_list((select id from list_case),'add',p_bev_id=>'00000000-0000-4000-8000-000000358001');
select is(jsonb_array_length(public.get_named_list((select id from list_case))->'items'),2,'duplicate membership is idempotent');
select public.edit_named_list((select id from list_case),'move',p_bev_id=>'00000000-0000-4000-8000-000000358002',p_before_bev_id=>'00000000-0000-4000-8000-000000358001');
select is(public.get_named_list((select id from list_case))->'items'->0->'bev'->>'name','Named list B','moving before uses current server order');
select public.edit_named_list((select id from list_case),'rename',p_name=>'Cold picks');
select is(public.get_named_list((select id from list_case))->'list'->>'name','Cold picks','renaming persists');
select public.edit_named_list((select id from list_case),'add',p_bev_id=>'00000000-0000-4000-8000-000000358003');
update list_case set token=(public.edit_named_list(id,'sharing',p_shared=>true)->>'shareToken')::uuid;
select is((select count(*)::int from public.rankings where user_id=auth.uid()),0,'list membership never creates rankings');
set local request.jwt.claims='{"sub":"00000000-0000-4000-8000-000000003582","role":"authenticated"}';
select throws_ok($$ select public.get_named_list((select id from list_case)) $$,'P0002','BEVI_NOT_FOUND','a private/unguessed link is inaccessible');
select is(jsonb_array_length(public.get_named_list((select id from list_case),(select token from list_case))->'items'),2,'shared list filters alcohol for a viewer without an adult birthdate');
select is(public.get_named_list((select id from list_case),(select token from list_case))->'list'->>'canEdit','false','a shared viewer cannot edit');
select throws_ok($$ select public.edit_named_list((select id from list_case),'delete') $$,'P0002','BEVI_NOT_FOUND','shared links grant no writes');
set local request.jwt.claims='{"sub":"00000000-0000-4000-8000-000000003581","role":"authenticated"}';
select public.edit_named_list((select id from list_case),'sharing',p_shared=>false);
set local request.jwt.claims='{"sub":"00000000-0000-4000-8000-000000003582","role":"authenticated"}';
select throws_ok($$ select public.get_named_list((select id from list_case),(select token from list_case)) $$,'P0002','BEVI_NOT_FOUND','revoking sharing invalidates old links');
set local request.jwt.claims='{"sub":"00000000-0000-4000-8000-000000003581","role":"authenticated"}';
select public.edit_named_list((select id from list_case),'delete');
select is((select count(*)::int from public.bevs where id in ('00000000-0000-4000-8000-000000358001','00000000-0000-4000-8000-000000358002')),2,'deleting a list preserves catalog Bevs');
reset role;
select ok(not has_table_privilege('authenticated','public.named_list_bevs','INSERT'),'membership writes require the owner RPC');
select * from finish();rollback;
