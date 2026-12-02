-- Sign-up is open (20261201000100_open_sign_up.sql): a user with no invite
-- code, or a wrong one, still gets a profile, and check_invite_code answers
-- true for the binaries cut before 3.12.0 that still call it.
begin;
select plan(5);

insert into auth.users (id, email, raw_user_meta_data, aud, role)
values ('00000000-0000-4000-8000-000000045a01', 'opensignup1@users.bevi.app',
        '{}', 'authenticated', 'authenticated'),
       ('00000000-0000-4000-8000-000000045a02', 'opensignup2@users.bevi.app',
        '{"invite_code": "not-the-code"}', 'authenticated', 'authenticated');

select is(
  (select handle from public.profiles where id = '00000000-0000-4000-8000-000000045a01'),
  'opensignup1',
  'a sign-up with no invite code gets a profile'
);
select is(
  (select handle from public.profiles where id = '00000000-0000-4000-8000-000000045a02'),
  'opensignup2',
  'a sign-up with a wrong invite code (an old binary) gets a profile'
);
select ok(public.check_invite_code('anything'), 'check_invite_code accepts any code');

select throws_ok(
  $$ insert into auth.users (id, email, raw_user_meta_data, aud, role)
     values ('00000000-0000-4000-8000-000000045a03', 'opensignup1@users.bevi.app', '{}', 'authenticated', 'authenticated') $$,
  '23505', null,
  'a taken username is still refused'
);
select throws_ok(
  $$ insert into auth.users (id, email, raw_user_meta_data, aud, role)
     values ('00000000-0000-4000-8000-000000045a04', 'admin@users.bevi.app', '{}', 'authenticated', 'authenticated') $$,
  '22023', 'BEVI_VALIDATION',
  'a reserved username is still refused'
);

select * from finish();
rollback;
