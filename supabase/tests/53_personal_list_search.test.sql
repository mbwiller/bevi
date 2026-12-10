begin;
select no_plan();
create temporary table list_test_users(id uuid primary key, label text) on commit drop;
insert into list_test_users values
 ('00000000-0000-4000-8000-000000003571', 'adult'),
 ('00000000-0000-4000-8000-000000003572', 'minor');
grant select on list_test_users to authenticated;
insert into auth.users(id, email, raw_user_meta_data, aud, role)
select id, 'pgtaplist' || label || '@users.bevi.app', '{}', 'authenticated', 'authenticated' from list_test_users;
set local bevi.rpc_bypass = 'true';
update public.profiles set birth_date = (current_date - interval '30 years')::date
 where id = '00000000-0000-4000-8000-000000003571';
update public.profiles set birth_date = (current_date - interval '15 years')::date
 where id = '00000000-0000-4000-8000-000000003572';
set local bevi.rpc_bypass = 'false';

create temporary table list_test_bevs(id uuid primary key, n int) on commit drop;
insert into list_test_bevs select ('00000000-0000-4000-8000-' || lpad((357000 + n)::text, 12, '0'))::uuid, n
 from generate_series(1, 57) n;
grant select on list_test_bevs to authenticated;
insert into public.bevs(id, name, brand, flavor, category_id, photo_path, price_tier, status)
select id, case when n = 55 then 'Needle cold brew' else 'List search ' || n end,
 case when n = 55 then 'Unique brand' else null end,
 case when n = 55 then 'Vanilla,%' else null end,
 case when n = 55 then 'coffee' when n = 57 then 'beer' else 'soda' end,
 'test.jpg', 1, case when n = 56 then 'hidden' else 'active' end from list_test_bevs;
insert into public.rankings(user_id, bev_id, bucket, position, score)
select u.id, b.id, 2, b.n - 1, 5 from list_test_users u cross join list_test_bevs b;
insert into public.want_to_try(user_id, bev_id)
select u.id, b.id from list_test_users u cross join list_test_bevs b;
-- A Bev the adult created without a photo stays pending_photo: visible to its creator only.
insert into public.bevs(id, name, category_id, photo_path, price_tier, status, created_by) values
 ('00000000-0000-4000-8000-000000357058', 'Pending own soda', 'soda', null, 1, 'pending_photo', '00000000-0000-4000-8000-000000003571');
insert into public.rankings(user_id, bev_id, bucket, position, score) select id, '00000000-0000-4000-8000-000000357058', 2, 57, 5 from list_test_users;
insert into public.want_to_try(user_id, bev_id) select id, '00000000-0000-4000-8000-000000357058' from list_test_users;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000003571","role":"authenticated"}';
select is((select count(*)::int from public.list_my_rankings_search('needle', null, null, 'score', 0, 1)), 1,
 'search finds a ranking beyond the first 50 records');
select is((select x->'bevs'->>'name' from public.list_my_rankings_search('UNIQUE BRAND', 'coffee', 2::smallint, 'name', 0, 1) x),
 'Needle cold brew', 'case-insensitive brand search combines with category and reaction');
select is((select count(*)::int from public.list_my_rankings_search('needle', 'soda')), 0, 'category is applied before pagination');
select is((select count(*)::int from public.list_my_rankings_search('needle', null, 3::smallint)), 0, 'reaction is applied before pagination');
select is((select count(*)::int from public.list_want_to_try_search('Vanilla,%', 'coffee', 0, 1)), 1,
 'flavor punctuation and percent are literal search text');
select is((select count(*)::int from public.list_want_to_try_search('%')), 1, 'percent does not turn into a wildcard');
select is((select count(*)::int from public.list_want_to_try_search('List search 56')), 0, 'hidden drinks are absent');
select is((select count(*)::int from public.list_my_rankings_search('List search 56')), 0, 'hidden rankings are absent');
select is((select count(*)::int from public.list_want_to_try_search('', 'coffee', 0, 1)), 1, 'category-only saved search finds a later record');
select is((select count(*)::int from public.list_want_to_try_search('', 'coffee', 1, 1)), 0, 'paging does not repeat a filtered result');
select is((select count(*)::int from public.list_my_rankings_search('Pending own soda')), 1, 'creator finds own photo-less ranking');
select is((select count(*)::int from public.list_want_to_try_search('Pending own soda')), 1, 'creator finds own photo-less saved Bev');
select throws_ok($$ select * from public.list_want_to_try_search(repeat('x',201)) $$,
 '22023', 'BEVI_VALIDATION', 'long queries are rejected');
select throws_ok($$ select * from public.list_my_rankings_search('', null, null, 'invalid') $$,
 '22023', 'BEVI_VALIDATION', 'unknown sort is rejected');
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000003572","role":"authenticated"}';
select is((select count(*)::int from public.list_want_to_try_search('List search 57')), 0, 'minor cannot search saved alcohol');
select is((select count(*)::int from public.list_my_rankings_search('List search 57')), 0, 'minor cannot search ranked alcohol');
select is((select count(*)::int from public.list_my_rankings_search('Pending own soda')), 0, 'another user does not see a pending Bev');
select is((select count(*)::int from public.list_want_to_try_search('Pending own soda')), 0, 'another user does not see a pending saved Bev');
set local request.jwt.claims = '{"role":"authenticated"}';
select throws_ok($$ select * from public.list_want_to_try_search() $$, '42501', 'BEVI_UNAUTHORIZED', 'missing caller is refused');
reset role;
select ok(not has_function_privilege('anon', 'public.list_want_to_try_search(text,text,integer,integer)', 'EXECUTE'), 'anon cannot execute saved search');
select ok(not has_function_privilege('anon', 'public.list_my_rankings_search(text,text,smallint,text,integer,integer)', 'EXECUTE'), 'anon cannot execute ranking search');
select * from finish();
rollback;
