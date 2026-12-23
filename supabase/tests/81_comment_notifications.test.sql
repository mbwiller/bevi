-- 20261222000200: "replied to your comment" and "liked your comment".
begin;
select plan(15);

insert into auth.users (id, email, raw_user_meta_data, aud, role)
values ('00000000-0000-4000-8000-0000000000f1', 'pgtapcn1@users.bevi.app',
        '{"invite_code": "local-test-invite-code"}', 'authenticated', 'authenticated'),
       ('00000000-0000-4000-8000-0000000000f2', 'pgtapcn2@users.bevi.app',
        '{"invite_code": "local-test-invite-code"}', 'authenticated', 'authenticated'),
       ('00000000-0000-4000-8000-0000000000f3', 'pgtapcn3@users.bevi.app',
        '{"invite_code": "local-test-invite-code"}', 'authenticated', 'authenticated');

update public.profiles
   set birth_date = (current_date - interval '30 years')::date, onboarded = true
 where id::text like '00000000-0000-4000-8000-0000000000f_';

-- f2 and f3 follow f1; f1 posts.
insert into public.follows (follower_id, followee_id)
values ('00000000-0000-4000-8000-0000000000f2', '00000000-0000-4000-8000-0000000000f1'),
       ('00000000-0000-4000-8000-0000000000f3', '00000000-0000-4000-8000-0000000000f1');

create temporary table t_ids (k text primary key, id bigint) on commit drop;
grant select, insert on t_ids to authenticated;

set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-0000000000f1", "role": "authenticated"}';
select public.submit_ranking(
  (select b.id from public.bevs b join public.categories c on c.id = b.category_id
    where b.source = 'seed' and b.status = 'active' and not c.is_alcoholic
    order by b.name, b.id limit 1),
  3::smallint, 0, 0);
insert into t_ids values ('event', (select max(id) from public.feed_events));

-- f2 comments (f1: 'comment'). f1, the post's author, replies to it (f2: 'reply').
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-0000000000f2", "role": "authenticated"}';
insert into t_ids select 'c1', id from public.add_comment((select id from t_ids where k = 'event'), 'top');
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-0000000000f1", "role": "authenticated"}';
insert into t_ids select 'r1', id from public.add_reply((select id from t_ids where k = 'c1'), 'thanks');
-- f3 replies to f1's reply (answers f1, the post's author: one 'reply', no 'comment'),
-- then to f2's comment (f2: 'reply'; f1: 'comment').
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-0000000000f3", "role": "authenticated"}';
insert into t_ids select 'r2', id from public.add_reply((select id from t_ids where k = 'r1'), 'to f1');
insert into t_ids select 'r3', id from public.add_reply((select id from t_ids where k = 'c1'), 'to f2');
-- f2 and f3 like f1's reply; f1 likes their own reply (nothing).
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-0000000000f2", "role": "authenticated"}';
select public.like_comment((select id from t_ids where k = 'r1'));
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-0000000000f3", "role": "authenticated"}';
select public.like_comment((select id from t_ids where k = 'r1'));
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-0000000000f1", "role": "authenticated"}';
select public.like_comment((select id from t_ids where k = 'r1'));

reset role;

select is(
  (select array_agg(kind || ':' || comment_id order by id) from public.notifications
    where recipient_id = '00000000-0000-4000-8000-0000000000f2'),
  array['reply:' || (select id from t_ids where k = 'r1'), 'reply:' || (select id from t_ids where k = 'r3')],
  'the person replied to gets a reply notification each time'
);
select is(
  (select array_agg(kind || ':' || comment_id order by id) from public.notifications
    where recipient_id = '00000000-0000-4000-8000-0000000000f1' and kind in ('comment', 'reply')),
  array['comment:' || (select id from t_ids where k = 'c1'),
        'reply:' || (select id from t_ids where k = 'r2'),
        'comment:' || (select id from t_ids where k = 'r3')],
  'the post''s author gets a comment per reply, except a reply to them, which is a reply instead'
);
select is(
  (select count(*)::int from public.notifications
    where recipient_id = '00000000-0000-4000-8000-0000000000f1' and kind = 'comment_like'),
  2,
  'a like on your comment is a notification, and your own like on it is not'
);
select is(
  (select array_agg(distinct kind order by kind) from public.push_outbox
    where kind <> 'follow' and recipient_id in ('00000000-0000-4000-8000-0000000000f1', '00000000-0000-4000-8000-0000000000f2')),
  array['comment', 'comment_like', 'reply'],
  'each new kind queues a push'
);

-- ---------------------------------------------------------------------------
-- The inbox, as f1.
-- ---------------------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-0000000000f1", "role": "authenticated"}';

select is(
  (select array_agg(distinct kind order by kind) from public.get_notifications(50, null)),
  array['comment', 'follow'],
  'get_notifications without p_all_kinds answers as before, for installed builds'
);
select is(
  (select array_agg(distinct kind order by kind) from public.get_notifications(50, null, true)),
  array['comment', 'comment_like', 'follow', 'reply'],
  'with p_all_kinds it includes replies and comment likes'
);
select ok(
  (select actor_count = 2 and jsonb_array_length(actors) = 2
          and comment_id = (select id from t_ids where k = 'r1') and comment_body = 'thanks'
     from public.get_notifications(50, null, true) where kind = 'comment_like'),
  'likes on one comment are one row, with both likers and the comment'
);
select ok(
  (select comment_body = 'to f1' from public.get_notifications(50, null, true) where kind = 'reply'),
  'a reply row quotes the reply'
);
select is(public.get_unread_notification_count(), 4, 'the old badge counts the old kinds (two follows, two comments)');
select is(public.get_unread_notification_count(true), 6, 'the new badge adds the reply and the grouped likes');

-- Unliking hides that like; a deleted reply hides its notification.
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-0000000000f3", "role": "authenticated"}';
select public.unlike_comment((select id from t_ids where k = 'r1'));
select public.delete_comment((select id from t_ids where k = 'r2'));
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-0000000000f1", "role": "authenticated"}';
select is(
  (select actor_count from public.get_notifications(50, null, true) where kind = 'comment_like'),
  1,
  'an unlike leaves the like row with one liker'
);
select is(
  (select count(*)::int from public.get_notifications(50, null, true) where kind = 'reply'),
  0,
  'a deleted reply''s notification is gone'
);

-- Deleting the top-level comment takes the thread, and every notification about it.
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-0000000000f2", "role": "authenticated"}';
select public.delete_comment((select id from t_ids where k = 'c1'));
select is(
  (select count(*)::int from public.get_notifications(50, null, true) where kind <> 'follow'),
  0,
  'f2 has nothing left once their thread is gone'
);
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-0000000000f1", "role": "authenticated"}';
select is(
  (select count(*)::int from public.get_notifications(50, null, true) where kind <> 'follow'),
  0,
  'nor does f1: the comments, the reply and the likes on it went with the thread'
);

reset role;
select throws_ok(
  $$ insert into public.notifications (recipient_id, actor_id, kind, feed_event_id, comment_id)
     values ('00000000-0000-4000-8000-0000000000f1', '00000000-0000-4000-8000-0000000000f2',
             'reply', (select id from t_ids where k = 'event'), null) $$,
  '23514', null,
  'a reply row without its comment breaks the shape check'
);

select * from finish();
rollback;
