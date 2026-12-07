-- Ordered, caller-only picks are additive snapshot context, including cold starts.
begin;
select plan(7);

insert into auth.users (id, email, raw_user_meta_data, aud, role)
values
  ('00000000-0000-4000-8000-000000005201', 'picks_snapshot_1@users.bevi.app', '{"invite_code":"local-test-invite-code"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-000000005202', 'picks_snapshot_2@users.bevi.app', '{"invite_code":"local-test-invite-code"}', 'authenticated', 'authenticated');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000005201","role":"authenticated"}';
select is(public.get_prediction_snapshot() #> '{viewer,picks}', '[]'::jsonb, 'no picks is an empty array');
create temporary table snapshot_before as select public.get_prediction_snapshot() as body;
do $$ begin perform public.set_category_picks(array['tea', 'coffee', 'energy']); end $$;
select is(public.get_prediction_snapshot() #> '{viewer,picks}', '["tea","coffee","energy"]'::jsonb, 'picks retain rank order, not category order');
select is(public.get_prediction_snapshot() #> '{viewer,rankingCount}', '0'::jsonb, 'a viewer with no rankings still gets picks');
select is(
  public.get_prediction_snapshot() #- '{viewer,picks}',
  (select body #- '{viewer,picks}' from snapshot_before),
  'setting picks changes no other snapshot field'
);

set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000005202","role":"authenticated"}';
select is(public.get_prediction_snapshot() #> '{viewer,picks}', '[]'::jsonb, 'another caller cannot receive the first caller''s picks');
do $$ begin perform public.set_category_picks(array['water']); end $$;
select is(public.get_prediction_snapshot() #> '{viewer,picks}', '["water"]'::jsonb, 'another caller receives only their own picks');
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000005201","role":"authenticated"}';
do $$ begin perform public.set_category_picks(array[]::text[]); end $$;
select is(public.get_prediction_snapshot() #> '{viewer,picks}', '[]'::jsonb, 'cleared picks are reflected immediately');

select * from finish();
rollback;
