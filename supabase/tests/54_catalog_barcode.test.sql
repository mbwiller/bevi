begin;
select no_plan();
insert into auth.users(id, email, raw_user_meta_data, aud, role) values
 ('00000000-0000-4000-8000-000000003551','pgtapscanadult@users.bevi.app','{}','authenticated','authenticated'),
 ('00000000-0000-4000-8000-000000003552','pgtapscanminor@users.bevi.app','{}','authenticated','authenticated');
set local bevi.rpc_bypass = 'true';
update public.profiles set birth_date = (current_date - interval '30 years')::date where id = '00000000-0000-4000-8000-000000003551';
update public.profiles set birth_date = (current_date - interval '15 years')::date where id = '00000000-0000-4000-8000-000000003552';
set local bevi.rpc_bypass = 'false';
insert into public.bevs(id,name,category_id,photo_path,price_tier,upc,status,merged_into) values
 ('00000000-0000-4000-8000-000000355001','Scan survivor','soda','test.jpg',1,'123456789012','active',null),
 ('00000000-0000-4000-8000-000000355002','Scan variant','soda','test.jpg',1,'0123456789012','active',null),
 ('00000000-0000-4000-8000-000000355003','Scan old','soda','test.jpg',1,'223456789012','merged','00000000-0000-4000-8000-000000355001'),
 ('00000000-0000-4000-8000-000000355004','Scan hidden','soda','test.jpg',1,'323456789012','hidden',null),
 ('00000000-0000-4000-8000-000000355005','Scan alcohol','beer','test.jpg',1,'423456789012','active',null);
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000003551","role":"authenticated"}';
select is((select count(*)::int from public.lookup_bevs_barcode('123456789012')),2,'equivalent stored variants produce a deliberate ambiguity');
select is((select count(*)::int from public.lookup_bevs_barcode('0123456789012')),2,'native EAN-13 and web UPC-A return identical matches');
select is((select x->>'id' from public.lookup_bevs_barcode('223456789012') x),
 '00000000-0000-4000-8000-000000355001','a merged barcode opens the surviving Bev');
select is((select count(*)::int from public.lookup_bevs_barcode('323456789012')),0,'hidden match is absent');
select is((select count(*)::int from public.lookup_bevs_barcode('99999999')),0,'unknown barcode returns no matches');
select throws_ok($$ select * from public.lookup_bevs_barcode('not a barcode') $$,'22023','BEVI_VALIDATION','unsupported code is rejected');
select throws_ok($$ select public.create_bev_with_barcode('123456789012','Duplicate scan',null,null,'soda') $$,
 '23505','BEVI_DUPLICATE_BEV','known code does not create a duplicate');
select lives_ok($$ select public.create_bev_with_barcode('523456789012','Manual scan fallback',null,null,'soda') $$,
 'manual creation retains the barcode without external metadata');
select is((select count(*)::int from public.lookup_bevs_barcode('523456789012')),1,'creator can scan their pending-photo Bev again');
select is((select count(*)::int from public.lookup_bevs_barcode('0523456789012')),1,'new code is normalized across scanners');
select throws_ok($$ select public.create_bev_with_barcode('623456789012','Manual scan fallback',null,null,'soda') $$,
 '23505','BEVI_DUPLICATE_BEV','different barcode still uses existing name dedupe');
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000003552","role":"authenticated"}';
select is((select count(*)::int from public.lookup_bevs_barcode('423456789012')),0,'minor cannot discover alcohol by barcode');
select is((select count(*)::int from public.lookup_bevs_barcode('523456789012')),0,'someone else cannot read an unfinished Bev');
set local request.jwt.claims = '{"role":"authenticated"}';
select throws_ok($$ select * from public.lookup_bevs_barcode('123456789012') $$,'42501','BEVI_UNAUTHORIZED','a caller is required');
reset role;
select ok(not has_function_privilege('anon','public.lookup_bevs_barcode(text)','EXECUTE'),'anonymous lookup is denied');
select * from finish();
rollback;
