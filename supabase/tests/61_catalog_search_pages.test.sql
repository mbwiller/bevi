begin;
select no_plan();

insert into auth.users(id, email, raw_user_meta_data, aud, role) values
 ('00000000-0000-4000-8000-000000003891', 'pgtapcatalogadult@users.bevi.app', '{}', 'authenticated', 'authenticated'),
 ('00000000-0000-4000-8000-000000003892', 'pgtapcatalogminor@users.bevi.app', '{}', 'authenticated', 'authenticated'),
 ('00000000-0000-4000-8000-000000003893', 'pgtapcatalogother@users.bevi.app', '{}', 'authenticated', 'authenticated');
set local bevi.rpc_bypass = 'true';
update public.profiles set birth_date = (current_date - interval '30 years')::date
 where id = '00000000-0000-4000-8000-000000003891';
update public.profiles set birth_date = (current_date - interval '15 years')::date
 where id = '00000000-0000-4000-8000-000000003892';
set local bevi.rpc_bypass = 'false';

create temporary table catalog_test_bevs(id uuid primary key, n int) on commit drop;
insert into catalog_test_bevs select ('00000000-0000-4000-8000-' || lpad((389000 + n)::text, 12, '0'))::uuid, n
 from generate_series(1, 66) n;
grant select on catalog_test_bevs to authenticated;
insert into public.bevs(id, name, category_id, photo_path, price_tier, status, merged_into)
select id, 'zzcatalogpaging ' || lpad(n::text, 3, '0'),
 case when n = 62 then 'coffee' when n = 65 then 'beer' else 'soda' end,
 'test.jpg', 1, case n when 63 then 'hidden' when 64 then 'merged' when 66 then 'pending_photo' else 'active' end,
 case when n = 64 then '00000000-0000-4000-8000-000000389001'::uuid end
 from catalog_test_bevs;
insert into public.rankings(user_id, bev_id, bucket, position, score) values
 ('00000000-0000-4000-8000-000000003891', '00000000-0000-4000-8000-000000389001', 2, 0, 5),
 ('00000000-0000-4000-8000-000000003893', '00000000-0000-4000-8000-000000389002', 2, 0, 5);
insert into public.want_to_try(user_id, bev_id) values
 ('00000000-0000-4000-8000-000000003891', '00000000-0000-4000-8000-000000389002'),
 ('00000000-0000-4000-8000-000000003893', '00000000-0000-4000-8000-000000389001');

-- The REST default cap is 1000. Paging must happen in SQL over the whole set,
-- not in JS over an already-truncated result. Fixtures roll back with this test.
insert into public.bevs(name, category_id, photo_path, price_tier)
select 'zzcatalogdeep ' || lpad(n::text, 4, '0'), 'soda', 'test.jpg', 1 from generate_series(1, 1006) n;
-- Same name, popularity and similarity; punctuation keeps the natural keys
-- distinct while giving the relevance order an actual ID tie to break.
insert into public.bevs(id, name, flavor, category_id, photo_path, price_tier) values
 ('00000000-0000-4000-8000-000000389101', 'zzcatalogtie', ':', 'soda', 'test.jpg', 1),
 ('00000000-0000-4000-8000-000000389102', 'zzcatalogtie', ';', 'soda', 'test.jpg', 1),
 ('00000000-0000-4000-8000-000000389103', 'zzcatalogcafé', null, 'coffee', 'test.jpg', 1);
insert into public.bev_aliases(alias, bev_id, source) values
 ('zzcatalogalias', '00000000-0000-4000-8000-000000389103', 'manual');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000003891","role":"authenticated"}';
select is((select count(*)::int from public.search_bevs_page('zzcatalogpaging', 'soda', 0, 25)), 25, 'first page has 25');
select is((select count(*)::int from public.search_bevs_page('zzcatalogpaging', 'soda', 25, 25)), 25, 'second page has 25');
select is((select count(*)::int from public.search_bevs_page('zzcatalogpaging', 'soda', 50, 25)), 11, 'last page has 11');
select is((select count(*)::int from public.search_bevs_page('zzcatalogpaging', 'soda', 61, 25)), 0, 'end offset is empty');
select results_eq(
 $$select p.id from generate_series(0, 2) n cross join lateral public.search_bevs_page('zzcatalogpaging', 'soda', n * 25, 25) p$$,
 $$select id from public.search_bevs('zzcatalogpaging', 'soda', null)$$,
 'pages preserve every result and the legacy relevance order');
select is((select count(*)::int from public.search_bevs_page('zzcatalogpaging', null, 0, 10000)), 51, 'RPC is bounded including lookahead');
select is((select count(*)::int from public.search_bevs_page('zzcatalogdeep', 'soda', 1000, 25)), 6, 'matches beyond REST max_rows are reachable');
select is((select count(distinct p.id)::int from generate_series(0, 20) n
 cross join lateral public.search_bevs_page('zzcatalogdeep', 'soda', n * 50, 50) p), 1006,
 'all 1006 matches can be paged without repeating an ID');
select results_eq(
 $$select id from public.search_bevs_page('zzcatalogtie', null, 0, 1) union all select id from public.search_bevs_page('zzcatalogtie', null, 1, 1)$$,
 $$values ('00000000-0000-4000-8000-000000389101'::uuid), ('00000000-0000-4000-8000-000000389102'::uuid)$$,
 'ID breaks exact ties across pages');
select results_eq(
 $$select id from public.search_bevs_page(E'  ZZCATALOGPAGING\t\n', 'coffee')$$,
 $$select id from public.search_bevs('zzcatalogpaging', 'coffee')$$,
 'query whitespace and case are normalized, category applies before paging');
select is((select count(*)::int from public.search_bevs_page('zzcatalogalias')), 1, 'aliases still match');
select is((select count(*)::int from public.search_bevs_page('zzcatalogcafe')), 1, 'accents still match');
select results_eq(
 $$select id from public.search_bevs_page('zzcatalogcfee')$$,
 $$select id from public.search_bevs('zzcatalogcfee')$$,
 'typo fallback preserves legacy matching and order');
select is((select count(*)::int from public.search_bevs_page('   ')), 0, 'empty query is not the catalog');
select is((select count(*)::int from public.search_bevs_page('qzxxyqnotacatalogterm')), 0, 'no matches is empty');
select is((select count(*)::int from public.search_bevs_page('zzcatalogpaging', 'beer')), 1, 'adult can search alcohol');
select is((select is_ranked from public.search_bevs_page('zzcatalogpaging 001')), true, 'search carries caller ranking');
select is((select in_want_to_try from public.search_bevs_page('zzcatalogpaging 001')), false, 'other caller save is not exposed');
select is((select is_ranked from public.search_bevs_page('zzcatalogpaging 002')), false, 'other caller ranking is not exposed');
select is((select in_want_to_try from public.search_bevs_page('zzcatalogpaging 002')), true, 'search carries caller save');
select results_eq(
 $$select * from public.get_bev_viewer_states(array['00000000-0000-4000-8000-000000389002','00000000-0000-4000-8000-000000389001','00000000-0000-4000-8000-000000389002']::uuid[])$$,
 $$values ('00000000-0000-4000-8000-000000389002'::uuid, false, true), ('00000000-0000-4000-8000-000000389001'::uuid, true, false)$$,
 'batch preserves first-seen order, deduplicates, and returns caller flags');
select is((select count(*)::int from public.get_bev_viewer_states(array[
 '00000000-0000-4000-8000-000000389063', '00000000-0000-4000-8000-000000389064',
 '00000000-0000-4000-8000-000000389066', '00000000-0000-4000-8000-000000389999']::uuid[])), 0,
 'batch omits hidden, merged, pending and unknown IDs');
select is((select count(*)::int from public.get_bev_viewer_states('{}'::uuid[])), 0, 'empty batch is empty');
select throws_ok($$select * from public.get_bev_viewer_states((select array_agg(id) from catalog_test_bevs))$$,
 '22023', 'BEVI_VALIDATION', 'batch maximum is 50 distinct IDs');
select throws_ok($$select * from public.get_bev_viewer_states(array[null]::uuid[])$$,
 '22023', 'BEVI_VALIDATION', 'batch rejects null elements');
select throws_ok($$select * from public.search_bevs_page(repeat('x', 201))$$, '22023', 'BEVI_VALIDATION', 'long query rejected');
select throws_ok($$select * from public.search_bevs_page('zzcatalogpaging', null, -1)$$, '22023', 'BEVI_VALIDATION', 'negative offset rejected');

set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000003892","role":"authenticated"}';
select is((select count(*)::int from public.search_bevs_page('zzcatalogpaging', 'beer')), 0, 'minor cannot search alcohol');
select is((select count(*)::int from public.get_bev_viewer_states(array['00000000-0000-4000-8000-000000389065']::uuid[])), 0,
 'minor cannot read alcohol state');
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000003893","role":"authenticated"}';
select is((select count(*)::int from public.search_bevs_page('zzcatalogpaging', 'beer')), 0, 'unset birth date cannot search alcohol');
select is((select is_ranked from public.search_bevs_page('zzcatalogpaging 002')), true, 'switching caller changes viewer state');
set local request.jwt.claims = '{"role":"authenticated"}';
select throws_ok($$select * from public.search_bevs_page('zzcatalogpaging')$$, '42501', 'BEVI_UNAUTHORIZED', 'search requires caller');
select throws_ok($$select * from public.get_bev_viewer_states('{}'::uuid[])$$, '42501', 'BEVI_UNAUTHORIZED', 'batch requires caller even for empty input');
reset role;
select ok(not has_function_privilege('anon', 'public.search_bevs_page(text,text,integer,integer)', 'EXECUTE'), 'anon cannot call search');
select ok(not has_function_privilege('anon', 'public.get_bev_viewer_states(uuid[])', 'EXECUTE'), 'anon cannot call batch');
select ok(position('is_ranked' in pg_get_function_result('public.search_bevs(text,text,integer)'::regprocedure)) = 0,
 'legacy search return shape remains unchanged');
select * from finish();
rollback;
