begin;
select no_plan();
create function pg_temp.a(n int) returns uuid language sql immutable as $$
  select ('00000000-0000-4000-8000-'||lpad((823000000+n)::text,12,'0'))::uuid
$$;
insert into auth.users(id,email,raw_user_meta_data,aud,role)
  values (pg_temp.a(1),'catalogquality@users.bevi.app','{}','authenticated','authenticated');
set local bevi.rpc_bypass='true';
update public.profiles set birth_date=(current_date-interval '17 years')::date where id=pg_temp.a(1);
set local bevi.rpc_bypass='false';
insert into public.bevs(id,name,category_id,photo_path,price_tier,status,upc) values
  (pg_temp.a(101),'zzquality-soda','soda','cup.jpg',1,'active',null),
  (pg_temp.a(102),'ZZquality soda','soda','cup.jpg',1,'active','4006381333931'),
  (pg_temp.a(103),'zzqualityhidden','soda','cup.jpg',1,'hidden',null),
  (pg_temp.a(104),'zzqualityale','beer','cup.jpg',1,'active',null);
insert into public.venues(id,name,kind,lat,lng,source,website,status) values
  (pg_temp.a(201),'Quality cafe','craft',40.751,-73.98,'manual','bad data','active'),
  (pg_temp.a(202),'Closed cafe','craft',40.751,-73.98,'manual',null,'hidden');
insert into public.venue_bevs(venue_id,bev_id,source,verified_at) values
  (pg_temp.a(201),pg_temp.a(101),'menu',now()-interval '91 days');
select ok(not has_table_privilege('authenticated','private.retail_codes','INSERT'),'no direct alias insert');
select ok(not has_table_privilege('authenticated','private.catalog_suggestions','SELECT'),'reports stay private');
select ok(not has_table_privilege('authenticated','private.catalog_quality_flags','SELECT'),'operator-only signals');
select ok(not has_function_privilege('authenticated','private.review_catalog_suggestion(uuid,boolean)','EXECUTE'),
  'no client approvals');
select ok(not has_function_privilege('anon','public.suggest_catalog_update(text,uuid,uuid,text)','EXECUTE'),
  'no signed-out submissions');
select is(private.retail_code('0036000291452'),'036000291452','UPC-A normalization');
select is(private.retail_code('96385074'),'96385074','EAN-8');
select is(private.retail_code('00000000'),null::text,'reject all zero');
select is((select count(*)::int from private.catalog_quality_flags where issue='possible_duplicate'
  and bev_id in (pg_temp.a(101),pg_temp.a(102))),2,'case and punctuation duplicate pair');
select ok(exists(select from private.catalog_quality_flags where issue='missing_icon' and bev_id=pg_temp.a(101)),
  'missing icon');
select ok(exists(select from private.catalog_quality_flags where issue='menu_recheck' and venue_id=pg_temp.a(201)),
  'stale listing');
select ok(exists(select from private.catalog_quality_flags where issue='check_website' and venue_id=pg_temp.a(201)),
  'invalid URL');
set local role authenticated;
select set_config('request.jwt.claims',jsonb_build_object('sub',pg_temp.a(1),'role','authenticated')::text,true);
select is((select x->>'id' from public.lookup_bevs_barcode('0049000000450') x),
  '04126845-996c-5186-9f6f-0d5af683028d','EAN of seeded Diet Coke');
select is((select x->>'id' from public.lookup_bevs_barcode('049000028911') x),
  '04126845-996c-5186-9f6f-0d5af683028d','multipack resolves to the same drink');
select throws_ok($$select public.suggest_catalog_update('barcode',pg_temp.a(101),null,'036000291453')$$,
  '22023','BEVI_VALIDATION','invalid check digit');
select throws_ok($$select public.suggest_catalog_update('closed',pg_temp.a(101),pg_temp.a(201))$$,
  '22023','BEVI_VALIDATION','reject extra fields');
select throws_ok($$select public.suggest_catalog_update('closed',null,pg_temp.a(202))$$,
  'P0002','BEVI_NOT_FOUND','hidden place');
select throws_ok($$select public.suggest_catalog_update('on_menu',pg_temp.a(103),pg_temp.a(201))$$,
  'P0002','BEVI_NOT_FOUND','hidden drink');
select throws_ok($$select public.suggest_catalog_update('on_menu',pg_temp.a(104),pg_temp.a(201))$$,
  'P0002','BEVI_NOT_FOUND','age restriction');
select throws_ok($$select public.suggest_catalog_update('not_listed',pg_temp.a(102),pg_temp.a(201))$$,
  '22023','BEVI_VALIDATION','cannot report absent listing as incorrect');
select public.suggest_catalog_update('not_listed',pg_temp.a(101),pg_temp.a(201));
select public.suggest_catalog_update('on_menu',pg_temp.a(102),pg_temp.a(201));
select public.suggest_catalog_update('wrong_link',null,pg_temp.a(201));
select public.suggest_catalog_update('closed',null,pg_temp.a(201));
select public.suggest_catalog_update('barcode',pg_temp.a(101),null,'036000291452');
select public.suggest_catalog_update('barcode',pg_temp.a(101),null,'0036000291452');
select is((select count(*)::int from public.lookup_bevs_barcode('036000291452')),0,'pending code not public');
select public.suggest_catalog_update('barcode',pg_temp.a(101),null,'4006381333931');
reset role;
select is((select count(*)::int from private.catalog_suggestions where reporter_id=pg_temp.a(1)),6,'one pending per target');
select is((select count(*)::int from public.user_actions where user_id=pg_temp.a(1) and action='catalog_suggestion'),
  6,'retry does not consume allowance');
select is((select count(*)::int from public.venue_bevs where venue_id=pg_temp.a(201)),1,'reports do not edit menus');
select throws_ok($$select private.review_catalog_suggestion(id,true) from private.catalog_suggestions
  where code='4006381333931'$$,'P0001','conflicting product code','no reassignment');
select throws_ok($$select private.review_catalog_suggestion(id,true) from private.catalog_suggestions
  where kind='on_menu'$$,'P0001','apply menu correction first','no premature approval');
select private.review_catalog_suggestion(id,false) from private.catalog_suggestions where code='4006381333931';
select private.review_catalog_suggestion(id,true) from private.catalog_suggestions where code='036000291452';
insert into public.user_actions(user_id,action)
  select pg_temp.a(1),'catalog_suggestion' from generate_series(1,14);
set local role authenticated;
select throws_ok($$select public.suggest_catalog_update('barcode',pg_temp.a(102),null,'96385074')$$,
  'P0001','BEVI_RATE_LIMITED','per-user daily limit');
select is((select x->>'id' from public.lookup_bevs_barcode('0036000291452') x),pg_temp.a(101)::text,'reviewed package');
select is((select x->>'id' from public.lookup_bevs_barcode('4006381333931') x),pg_temp.a(102)::text,'old UPC intact');
reset role;
update public.bevs set status='merged',merged_into=pg_temp.a(102) where id=pg_temp.a(101);
update public.app_config set catalog_suggestions_enabled=false;
set local role authenticated;
select is((select x->>'id' from public.lookup_bevs_barcode('036000291452') x),pg_temp.a(102)::text,'alias follows merge');
select throws_ok($$select public.suggest_catalog_update('closed',null,pg_temp.a(201))$$,
  'P0001','BEVI_UNSUPPORTED','kill switch');
reset role;
update public.bevs set status='hidden' where id=pg_temp.a(102);
select is((select count(*)::int from public.lookup_bevs_barcode('036000291452')),0,'no hidden survivors');
select * from finish();
rollback;
