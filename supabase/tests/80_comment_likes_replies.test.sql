-- 20261222000100: comment likes and one-level reply threads.
begin;
select plan(32);

insert into auth.users (id, email, raw_user_meta_data, aud, role)
values ('00000000-0000-4000-8000-0000000000e1', 'pgtapreply1@users.bevi.app',
        '{"invite_code": "local-test-invite-code"}', 'authenticated', 'authenticated'),
       ('00000000-0000-4000-8000-0000000000e2', 'pgtapreply2@users.bevi.app',
        '{"invite_code": "local-test-invite-code"}', 'authenticated', 'authenticated'),
       ('00000000-0000-4000-8000-0000000000e3', 'pgtapreply3@users.bevi.app',
        '{"invite_code": "local-test-invite-code"}', 'authenticated', 'authenticated'),
       ('00000000-0000-4000-8000-0000000000e4', 'pgtapreply4@users.bevi.app',
        '{"invite_code": "local-test-invite-code"}', 'authenticated', 'authenticated');

update public.profiles
   set birth_date = (current_date - interval '30 years')::date, onboarded = true
 where id::text like '00000000-0000-4000-8000-0000000000e_';

-- e2 and e3 follow e1, so e1's post is in both their feeds. e4 follows nobody.
insert into public.follows (follower_id, followee_id)
values ('00000000-0000-4000-8000-0000000000e2', '00000000-0000-4000-8000-0000000000e1'),
       ('00000000-0000-4000-8000-0000000000e3', '00000000-0000-4000-8000-0000000000e1');

select ok(
  (select relrowsecurity from pg_class where oid = 'public.comment_likes'::regclass),
  'comment_likes has RLS enabled'
);
select is(
  (select count(*)::int from pg_policies
    where schemaname = 'public' and tablename = 'comment_likes'
      and cmd in ('INSERT', 'UPDATE', 'DELETE', 'ALL')),
  0,
  'no direct write policy on comment_likes'
);
select ok(
  not has_table_privilege('authenticated', 'public.comment_likes', 'INSERT')
    and not has_table_privilege('authenticated', 'public.comment_likes', 'TRUNCATE'),
  'authenticated can neither insert into nor truncate comment_likes'
);

select ok(
  not has_function_privilege('authenticated', 'private.comment_rows(bigint[])', 'EXECUTE')
    and not has_function_privilege('authenticated', 'private.inline_comments(bigint)', 'EXECUTE')
    and not has_function_privilege('authenticated', 'private.visible_comment(bigint)', 'EXECUTE'),
  'the private comment helpers are not client-executable'
);

create temporary table t_ids (k text primary key, id bigint) on commit drop;
grant select, insert on t_ids to authenticated;

-- e1 posts.
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-0000000000e1", "role": "authenticated"}';
select public.submit_ranking(
  (select b.id from public.bevs b join public.categories c on c.id = b.category_id
    where b.source = 'seed' and b.status = 'active' and not c.is_alcoholic
    order by b.name, b.id limit 1),
  3::smallint, 0, 0);
insert into t_ids values ('event', (select max(id) from public.feed_events));

-- e2 comments; e1 replies to it; e2 replies to e1's reply, then to their own comment.
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-0000000000e2", "role": "authenticated"}';
insert into t_ids select 'c1', id from public.add_comment((select id from t_ids where k = 'event'), 'top');

set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-0000000000e1", "role": "authenticated"}';
insert into t_ids select 'r1', id from public.add_reply((select id from t_ids where k = 'c1'), 'reply one');

select is(
  (select parent_id from public.post_comments where id = (select id from t_ids where k = 'r1')),
  (select id from t_ids where k = 'c1'),
  'a reply to a top-level comment sits under it'
);
select is(
  (select reply_to_user_id from public.post_comments where id = (select id from t_ids where k = 'r1')),
  '00000000-0000-4000-8000-0000000000e2'::uuid,
  'and answers its author'
);

set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-0000000000e2", "role": "authenticated"}';
insert into t_ids select 'r2', id from public.add_reply((select id from t_ids where k = 'r1'), 'reply two');
insert into t_ids select 'r3', id from public.add_reply((select id from t_ids where k = 'c1'), 'reply three');

select is(
  (select parent_id from public.post_comments where id = (select id from t_ids where k = 'r2')),
  (select id from t_ids where k = 'c1'),
  'a reply to a reply joins the same thread: one level deep'
);
select is(
  (select reply_to_handle from public.get_comment_replies((select id from t_ids where k = 'c1'), 20, null)
    where id = (select id from t_ids where k = 'r2')),
  (select handle from public.profiles where id = '00000000-0000-4000-8000-0000000000e1'),
  'and answers the author of the reply tapped, by handle'
);
select is(
  (select reply_to_id from public.get_comment_replies((select id from t_ids where k = 'c1'), 20, null)
    where id = (select id from t_ids where k = 'r3')),
  null,
  'a reply to your own comment answers nobody'
);

select throws_ok(
  $$ select * from public.add_reply((select id from t_ids where k = 'c1'), E' \n ') $$,
  '22023', 'BEVI_VALIDATION',
  'an empty reply is rejected'
);

-- ---------------------------------------------------------------------------
-- Reading threads.
-- ---------------------------------------------------------------------------

select is(
  (select array_agg(id) from public.get_comment_threads((select id from t_ids where k = 'event'), 20, null)),
  array[(select id from t_ids where k = 'c1')],
  'get_comment_threads lists top-level comments only'
);
select is(
  (select reply_count from public.get_comment_threads((select id from t_ids where k = 'event'), 20, null)),
  3,
  'with how many replies each has'
);
select is(
  (select array_agg(id order by ord) from (
     select id, row_number() over () as ord
       from public.get_comment_replies((select id from t_ids where k = 'c1'), 20, null)) x),
  array[(select id from t_ids where k = 'r1'), (select id from t_ids where k = 'r2'),
        (select id from t_ids where k = 'r3')],
  'get_comment_replies reads oldest first'
);
select is(
  (select array_agg(id) from public.get_comment_replies(
     (select id from t_ids where k = 'c1'), 1, (select id from t_ids where k = 'r1'))),
  array[(select id from t_ids where k = 'r2')],
  'and pages forward from p_after_id'
);
select throws_ok(
  $$ select * from public.get_comment_replies((select id from t_ids where k = 'r1'), 20, null) $$,
  'P0002', 'BEVI_NOT_FOUND',
  'a reply has no thread of its own'
);
select is(
  (select count(*)::int from public.get_comments((select id from t_ids where k = 'event'), 20, null)),
  4,
  'get_comments, for installed clients, still lists every comment flat'
);

-- ---------------------------------------------------------------------------
-- Likes.
-- ---------------------------------------------------------------------------

select lives_ok(
  $$ select public.like_comment((select id from t_ids where k = 'c1'));
     select public.like_comment((select id from t_ids where k = 'c1')) $$,
  'liking a comment twice does not raise'
);
select ok(
  (select like_count = 1 and liked_by_me
     from public.get_comment_threads((select id from t_ids where k = 'event'), 20, null)),
  'and counts once, as the caller''s'
);
select lives_ok(
  $$ select public.like_comment((select id from t_ids where k = 'r1')) $$,
  'a reply can be liked'
);

set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-0000000000e1", "role": "authenticated"}';
select public.like_comment((select id from t_ids where k = 'c1'));
select ok(
  (select like_count = 2 and liked_by_me
     from public.get_comment_threads((select id from t_ids where k = 'event'), 20, null)),
  'a second person''s like counts'
);
select ok(
  (select jsonb_array_length(comments) = 1
          and (comments -> 0 ->> 'like_count')::int = 2
          and (comments -> 0 ->> 'liked_by_me')::boolean
          and (comments -> 0 ->> 'reply_count')::int = 3
          and comment_count = 4
     from public.get_feed(20, null) where id = (select id from t_ids where k = 'event')),
  'get_feed inlines top-level comments with likes and reply counts; comment_count still counts replies'
);
select ok(
  (select jsonb_array_length(comments) = 1 and (comments -> 0 ->> 'reply_count')::int = 3
     from public.get_post((select id from t_ids where k = 'event'))),
  'get_post inlines the same'
);

select lives_ok(
  $$ select public.unlike_comment((select id from t_ids where k = 'c1'));
     select public.unlike_comment((select id from t_ids where k = 'c1')) $$,
  'unliking twice does not raise'
);
select ok(
  (select like_count = 1 and not liked_by_me
     from public.get_comment_threads((select id from t_ids where k = 'event'), 20, null)),
  'and takes only the caller''s like back'
);

-- ---------------------------------------------------------------------------
-- e4 follows nobody: nothing on the post is theirs to touch.
-- ---------------------------------------------------------------------------

set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-0000000000e4", "role": "authenticated"}';
select throws_ok(
  $$ select public.like_comment((select id from t_ids where k = 'c1')) $$,
  'P0002', 'BEVI_NOT_FOUND',
  'liking a comment on a post you cannot see is not found'
);
select throws_ok(
  $$ select * from public.add_reply((select id from t_ids where k = 'c1'), 'hi') $$,
  'P0002', 'BEVI_NOT_FOUND',
  'so is replying to it'
);
select throws_ok(
  $$ select * from public.get_comment_replies((select id from t_ids where k = 'c1'), 20, null) $$,
  'P0002', 'BEVI_NOT_FOUND',
  'and reading its replies'
);
select is(
  (select count(*)::int from public.comment_likes),
  0,
  'RLS hides the likes on a comment you cannot see'
);

-- ---------------------------------------------------------------------------
-- e3 blocks e2: e2's comment, and its whole thread, leave e3's view.
-- ---------------------------------------------------------------------------

set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-0000000000e3", "role": "authenticated"}';
select public.block_user('00000000-0000-4000-8000-0000000000e2');
select is(
  (select count(*)::int from public.get_comment_threads((select id from t_ids where k = 'event'), 20, null)),
  0,
  'a blocked person''s comment is not a thread for the blocker'
);
select throws_ok(
  $$ select public.like_comment((select id from t_ids where k = 'c1')) $$,
  'P0002', 'BEVI_NOT_FOUND',
  'nor can it be liked'
);
select throws_ok(
  $$ select * from public.add_reply((select id from t_ids where k = 'r1'), 'hi') $$,
  'P0002', 'BEVI_NOT_FOUND',
  'nor replied into, even through a visible reply in its thread'
);

-- ---------------------------------------------------------------------------
-- e2 deletes their comment: the thread goes with it.
-- ---------------------------------------------------------------------------

set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-0000000000e2", "role": "authenticated"}';
select public.delete_comment((select id from t_ids where k = 'c1'));
select is(
  (select comment_count from public.get_feed(20, null) where id = (select id from t_ids where k = 'event')),
  0,
  'deleting a top-level comment deletes its replies, so comment_count drops to zero'
);

select * from finish();
rollback;
