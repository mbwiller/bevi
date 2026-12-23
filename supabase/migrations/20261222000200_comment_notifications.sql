-- Comment notifications (contract 3.30.0): "replied to your comment" and
-- "liked your comment", in the inbox and as pushes.
--
-- WHAT THIS FILE ADDS
--
--   notifications.kind / push_outbox.kind gain 'reply' and 'comment_like'
--                         (wider checks: additive). Both carry the post and a
--                         comment: the reply itself, or the comment liked.
--   public.notify_on_reply()         trigger on post_comments AFTER INSERT
--   public.notify_on_comment_like()  trigger on comment_likes AFTER INSERT
--
-- WHAT IT CHANGES
--
--   notify_on_comment       a reply whose "@" is the post's author no longer
--                           also makes a 'comment' row for them: the 'reply'
--                           row says it better, and one action is one
--                           notification.
--   visible_notifications_for  a 'reply' is shown while the reply is live; a
--                           'comment_like' while the like and the comment are.
--   get_notifications, get_unread_notification_count
--                           gain `p_all_kinds boolean default false`. Without
--                           it they answer exactly as before: follow, like and
--                           comment only. An installed build's mapper throws on
--                           a kind it does not know, so the new kinds reach
--                           only a client that asks for them (packages/api
--                           from 3.30.0). Likes on one COMMENT group into one
--                           row, as likes on one post do.
--   claim_push_batch        a reply is governed by the `comments` switch, a
--                           comment like by `likes` (no new switches), and the
--                           badge groups as get_notifications(true) does.
--
-- Same rules as Release 1 throughout: one row per thing that happened (partial
-- unique indexes), nothing about yourself, nothing about an occasion post
-- (installed clients cannot open one), shown only while still true.

set search_path = public, extensions;

-- ============================================================================
-- 1. The two kinds
-- ============================================================================

alter table public.notifications
  drop constraint notifications_kind_check,
  drop constraint notifications_shape,
  add constraint notifications_kind_check
    check (kind in ('follow', 'like', 'comment', 'reply', 'comment_like')),
  add constraint notifications_shape check (
    (kind = 'follow' and feed_event_id is null and comment_id is null)
    or (kind = 'like' and feed_event_id is not null and comment_id is null)
    or (kind in ('comment', 'reply', 'comment_like')
        and feed_event_id is not null and comment_id is not null)
  );

-- A reply is one notification, like a comment. A like on a comment is one per
-- (recipient, liker, comment), however often it is undone and redone.
create unique index notifications_reply_uniq
  on public.notifications (comment_id) where kind = 'reply';
create unique index notifications_comment_like_uniq
  on public.notifications (recipient_id, actor_id, comment_id) where kind = 'comment_like';

alter table public.push_outbox
  drop constraint push_outbox_kind_check,
  drop constraint push_outbox_shape,
  add constraint push_outbox_kind_check
    check (kind in ('follow', 'like', 'comment', 'post', 'reply', 'comment_like')),
  add constraint push_outbox_shape check (
    (kind = 'follow' and feed_event_id is null and comment_id is null)
    or (kind = 'like' and feed_event_id is not null and comment_id is null)
    or (kind in ('comment', 'reply', 'comment_like')
        and feed_event_id is not null and comment_id is not null)
    or (kind = 'post' and feed_event_id is not null and comment_id is null)
  );

-- ============================================================================
-- 2. The writers
-- ============================================================================

-- 20261210000800's notify_on_comment, plus the reply rule above.
create or replace function public.notify_on_comment()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_recipient uuid;
begin
  begin
    select e.actor_id into v_recipient
      from public.feed_events e
     where e.id = new.feed_event_id
       and not exists (select 1 from public.tasting_posts t
                        where t.event_id = e.id and t.kind = 'occasion');

    if v_recipient is not null and v_recipient is distinct from new.user_id
       and v_recipient is distinct from new.reply_to_user_id then
      insert into public.notifications (recipient_id, actor_id, kind, feed_event_id, comment_id)
      values (v_recipient, new.user_id, 'comment', new.feed_event_id, new.id)
      on conflict (comment_id) where kind = 'comment' do nothing;
    end if;
  exception when others then
    raise warning 'notify_on_comment: no notification for comment % (%: %)',
      new.id, sqlstate, sqlerrm;
  end;
  return null;
end;
$$;

-- The person a reply answers. add_reply already leaves reply_to_user_id null
-- on a reply to yourself; the no-self check is kept anyway for any other
-- writer.
create or replace function public.notify_on_reply()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  begin
    if new.reply_to_user_id is not null
       and new.reply_to_user_id is distinct from new.user_id
       and not exists (select 1 from public.tasting_posts t
                        where t.event_id = new.feed_event_id and t.kind = 'occasion') then
      insert into public.notifications (recipient_id, actor_id, kind, feed_event_id, comment_id)
      values (new.reply_to_user_id, new.user_id, 'reply', new.feed_event_id, new.id)
      on conflict (comment_id) where kind = 'reply' do nothing;
    end if;
  exception when others then
    raise warning 'notify_on_reply: no notification for reply % (%: %)',
      new.id, sqlstate, sqlerrm;
  end;
  return null;
end;
$$;

create or replace function public.notify_on_comment_like()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_comment public.post_comments;
begin
  begin
    select cm.* into v_comment
      from public.post_comments cm
     where cm.id = new.comment_id
       and not exists (select 1 from public.tasting_posts t
                        where t.event_id = cm.feed_event_id and t.kind = 'occasion');

    if v_comment.id is not null and v_comment.user_id is distinct from new.user_id then
      insert into public.notifications (recipient_id, actor_id, kind, feed_event_id, comment_id)
      values (v_comment.user_id, new.user_id, 'comment_like', v_comment.feed_event_id, v_comment.id)
      on conflict (recipient_id, actor_id, comment_id) where kind = 'comment_like' do nothing;
    end if;
  exception when others then
    raise warning 'notify_on_comment_like: no notification for % on comment % (%: %)',
      new.user_id, new.comment_id, sqlstate, sqlerrm;
  end;
  return null;
end;
$$;

alter function public.notify_on_reply() owner to postgres;
alter function public.notify_on_comment_like() owner to postgres;
revoke execute on function public.notify_on_reply() from public, anon, authenticated, service_role;
revoke execute on function public.notify_on_comment_like() from public, anon, authenticated, service_role;

create trigger notify_on_reply
  after insert on public.post_comments
  for each row
  when (new.reply_to_user_id is not null)
  execute function public.notify_on_reply();

create trigger notify_on_comment_like
  after insert on public.comment_likes
  for each row execute function public.notify_on_comment_like();

-- ============================================================================
-- 3. visible_notifications_for: 20261127000100's, plus the two kinds
-- ============================================================================

create or replace function public.visible_notifications_for(p_user uuid)
returns setof public.notifications
language sql
stable
security definer
set search_path = public, extensions
as $$
  select n.*
    from public.notifications n
    left join public.feed_events e on e.id = n.feed_event_id
    left join public.bevs b on b.id = e.bev_id
    left join public.categories c on c.id = b.category_id
   where p_user is not null
     and n.recipient_id = p_user
     and not public.blocked_between(p_user, n.actor_id)
     and case n.kind
           when 'follow' then exists (
             select 1 from public.follows f
              where f.follower_id = n.actor_id and f.followee_id = n.recipient_id)
           when 'like' then exists (
             select 1 from public.post_likes pl
              where pl.user_id = n.actor_id and pl.feed_event_id = n.feed_event_id)
           when 'comment' then exists (
             select 1 from public.post_comments pc
              where pc.id = n.comment_id and pc.deleted_at is null)
           -- 3.30.0. A reply is deleted with its thread (delete_comment), so
           -- its own deleted_at says it all.
           when 'reply' then exists (
             select 1 from public.post_comments pc
              where pc.id = n.comment_id and pc.deleted_at is null)
           when 'comment_like' then exists (
             select 1 from public.comment_likes cl
               join public.post_comments pc on pc.id = cl.comment_id
              where cl.comment_id = n.comment_id and cl.user_id = n.actor_id
                and pc.deleted_at is null)
           else false
         end
     and (n.kind = 'follow' or b.id is null or not c.is_alcoholic or public.user_is_adult(p_user));
$$;

-- ============================================================================
-- 4. The inbox: get_notifications / get_unread_notification_count
-- ============================================================================
-- A new parameter means a new signature, so each is dropped and created again
-- with its grant. The old call (no p_all_kinds) resolves to the default.
-- Grouping, generalised: likes group by the thing liked -- the post for
-- 'like', the comment for 'comment_like' -- and every other kind is a row of
-- its own. g_key / g_self replace 20261126000100's g_post / g_self.

drop function public.get_notifications(int, bigint);
drop function public.get_unread_notification_count();

create function public.get_notifications(
  p_limit     int     default 20,
  p_before_id bigint  default null,
  p_all_kinds boolean default false
)
returns table (
  id                   bigint,
  kind                 text,
  created_at           timestamptz,
  unread               boolean,
  actor_count          integer,
  actors               jsonb,
  feed_event_id        bigint,
  bev_id               uuid,
  bev_name             text,
  bev_brand            text,
  bev_flavor           text,
  bev_category_id      text,
  bev_thumb_path       text,
  bev_price_tier       smallint,
  bev_price_estimated  boolean,
  bev_status           text,
  bev_rating_count     integer,
  bev_bayes_score      numeric,
  bev_icon_path        text,
  comment_id           bigint,
  comment_body         text
)
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
#variable_conflict use_column
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'BEVI_UNAUTHORIZED' using errcode = '42501';
  end if;

  return query
    with v as materialized (
      -- g_key / g_self together are the row a notification is displayed in:
      -- (post, null) for a like, (comment, null) for a comment like, (null,
      -- its own id) for the others.
      select vn.id            as n_id,
             vn.kind          as n_kind,
             vn.actor_id      as n_actor,
             vn.feed_event_id as n_event,
             vn.comment_id    as n_comment,
             vn.created_at    as n_created,
             vn.read_at       as n_read,
             case vn.kind when 'like' then vn.feed_event_id
                          when 'comment_like' then vn.comment_id end      as g_key,
             case when vn.kind in ('like', 'comment_like') then null
                  else vn.id end                                         as g_self
        from public.visible_notifications() vn
       -- Installed builds before 3.30.0 throw on a kind they do not know.
       where p_all_kinds or vn.kind in ('follow', 'like', 'comment')
    ),
    grp as (
      select max(v.n_id)                    as g_id,
             bool_or(v.n_read is null)      as g_unread,
             count(distinct v.n_actor)::int as g_actor_count
        from v
       group by v.n_kind, v.g_key, v.g_self
    ),
    pg as (
      select grp.g_id, grp.g_unread, grp.g_actor_count
        from grp
       where p_before_id is null or grp.g_id < p_before_id
       order by grp.g_id desc
       limit least(greatest(coalesce(p_limit, 20), 1), 50)
    ),
    -- Once per call; see get_bev_leaderboard for why it must be MATERIALIZED.
    prior as materialized (select public.bayes_prior(null) as m)
    select pg.g_id,
           h.n_kind,
           h.n_created,
           pg.g_unread,
           pg.g_actor_count,
           coalesce(ac.items, '[]'::jsonb),
           h.n_event,
           b.id, b.name, b.brand, b.flavor, b.category_id, b.thumb_path,
           b.price_tier, b.price_estimated, b.status,
           s.rating_count,
           case when b.id is null then null
                else round(public.bayes_score(s.sum_score, s.rating_count, bp.m, 3), 2)::numeric
           end,
           (select bi.path from public.bev_icons bi where bi.bev_id = b.id),
           h.n_comment,
           pc.body
      from pg
      -- The head: the row's newest notification.
      join v h on h.n_id = pg.g_id
      left join lateral (
        select jsonb_agg(
                 jsonb_build_object(
                   'user_id', ap.id,
                   'handle', ap.handle,
                   'display_name', ap.display_name,
                   'avatar_path', ap.avatar_path,
                   'timezone', ap.timezone,
                   'onboarded', ap.onboarded,
                   'created_at', ap.created_at,
                   'is_following', exists (
                     select 1 from public.follows f
                      where f.follower_id = v_uid and f.followee_id = ap.id)
                 )
                 order by m.n_id desc
               ) as items
          from (
            select v2.n_id, v2.n_actor
              from v v2
             where v2.n_kind = h.n_kind
               and v2.g_key is not distinct from h.g_key
               and v2.g_self is not distinct from h.g_self
             order by v2.n_id desc
             limit 2
          ) m
          join public.profiles ap on ap.id = m.n_actor
      ) ac on true
      left join public.feed_events e on e.id = h.n_event
      left join public.bevs b on b.id = e.bev_id
      left join public.bev_stats s on s.bev_id = b.id
      left join public.post_comments pc on pc.id = h.n_comment
     cross join prior bp
     order by pg.g_id desc;
end;
$$;

create function public.get_unread_notification_count(p_all_kinds boolean default false)
returns integer
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
declare
  v_count integer;
begin
  if auth.uid() is null then
    raise exception 'BEVI_UNAUTHORIZED' using errcode = '42501';
  end if;

  select count(*)::integer into v_count
    from (
      select 1
        from public.visible_notifications() vn
       where p_all_kinds or vn.kind in ('follow', 'like', 'comment')
       group by vn.kind,
                case vn.kind when 'like' then vn.feed_event_id
                             when 'comment_like' then vn.comment_id end,
                case when vn.kind in ('like', 'comment_like') then null else vn.id end
      having bool_or(vn.read_at is null)
    ) unread_rows;

  return v_count;
end;
$$;

alter function public.get_notifications(int, bigint, boolean) owner to postgres;
alter function public.get_unread_notification_count(boolean) owner to postgres;
revoke execute on function public.get_notifications(int, bigint, boolean) from public, anon, authenticated;
revoke execute on function public.get_unread_notification_count(boolean) from public, anon, authenticated;
grant execute on function public.get_notifications(int, bigint, boolean) to authenticated;
grant execute on function public.get_unread_notification_count(boolean) to authenticated;

comment on function public.get_notifications(int, bigint, boolean) is
  'T-31: the caller''s inbox, newest first, keyset-paged on id (the newest notification in each row). Likes on one post, and likes on one comment, are one row with actor_count and the two newest actors; every other kind is a row each. Only what visible_notifications says is still true. The reply and comment_like kinds (3.30.0) only with p_all_kinds.';
comment on function public.get_unread_notification_count(boolean) is
  'T-31: how many rows of get_notifications(p_all_kinds) have anything unread (a row of likes counts once).';

-- ============================================================================
-- 5. claim_push_batch: 20261127000100's, with the two kinds' switches and
--    get_notifications(true)'s grouping for the badge. Same signature, so the
--    service_role grant stays.
-- ============================================================================

create or replace function public.claim_push_batch(p_limit int default 100)
returns table (
  id            bigint,
  kind          text,
  recipient_id  uuid,
  tokens        text[],
  actor_id      uuid,
  actor_handle  text,
  feed_event_id bigint,
  bev_name      text,
  bev_brand     text,
  bev_flavor    text,
  comment_id    bigint,
  comment_body  text,
  badge         integer
)
language plpgsql
security definer
set search_path = public, extensions
as $$
#variable_conflict use_column
declare
  v_limit int := least(greatest(coalesce(p_limit, 100), 1), 500);
begin
  return query
  with picked as (
    select o.id as o_id
      from public.push_outbox o
     where o.sent_at is null
       and (o.claimed_at is null or o.claimed_at < now() - interval '5 minutes')
     order by o.id
     limit v_limit
       for update of o skip locked
  ),
  recips as materialized (
    select distinct o.recipient_id as r_id
      from picked pk
      join public.push_outbox o on o.id = pk.o_id
  ),
  -- Each recipient's visible inbox, computed once.
  vis as materialized (
    select r.r_id as v_recipient, vn.id as v_id, vn.kind as v_kind, vn.actor_id as v_actor,
           vn.feed_event_id as v_event, vn.comment_id as v_comment, vn.read_at as v_read
      from recips r
      cross join lateral public.visible_notifications_for(r.r_id) vn
  ),
  -- The badge per recipient: displayed rows with anything unread.
  badges as materialized (
    select r.r_id as b_recipient,
           (select count(*)::integer
              from (
                select 1
                  from vis v
                 where v.v_recipient = r.r_id
                 group by v.v_kind,
                          case v.v_kind when 'like' then v.v_event
                                        when 'comment_like' then v.v_comment end,
                          case when v.v_kind in ('like', 'comment_like') then null else v.v_id end
                having bool_or(v.v_read is null)
              ) unread_rows) as b_count
      from recips r
  ),
  facts as materialized (
    select o.id            as j_id,
           o.kind          as j_kind,
           o.recipient_id  as j_recipient,
           o.actor_id      as j_actor,
           o.feed_event_id as j_event,
           o.comment_id    as j_comment,
           o.created_at    as j_created,
           o.attempts      as j_attempts,
           st.paused       as j_paused,
           case o.kind
             when 'follow'  then st.follows
             when 'like'    then st.likes
             when 'comment' then st.comments
             when 'post'    then st.posts
             -- 3.30.0: no switches of their own.
             when 'reply'        then st.comments
             when 'comment_like' then st.likes
             else false
           end             as j_kind_on,
           tk.toks         as j_tokens,
           public.blocked_between(o.recipient_id, o.actor_id) as j_blocked,
           (o.kind <> 'follow'
             and coalesce(c.is_alcoholic, false)
             and not public.user_is_adult(o.recipient_id))    as j_age_gated,
           case
             when o.kind = 'post' then
               e.id is not null
               and exists (
                 select 1 from public.post_notification_subscriptions s
                  where s.subscriber_id = o.recipient_id and s.target_id = o.actor_id)
               and exists (
                 select 1 from public.follows f
                  where f.follower_id = o.recipient_id and f.followee_id = o.actor_id)
             else exists (
               select 1 from vis v
                where v.v_recipient = o.recipient_id
                  and v.v_kind = o.kind
                  and v.v_actor = o.actor_id
                  and v.v_event is not distinct from o.feed_event_id
                  and v.v_comment is not distinct from o.comment_id)
           end             as j_true,
           ap.handle       as j_handle,
           b.name          as j_bev_name,
           b.brand         as j_bev_brand,
           b.flavor        as j_bev_flavor,
           pc.body         as j_comment_body
      from picked pk
      join public.push_outbox o on o.id = pk.o_id
      cross join lateral public.notification_settings_of(o.recipient_id) st
      left join lateral (
        select array_agg(t.token order by t.last_seen_at desc, t.token) as toks
          from public.push_tokens t
         where t.user_id = o.recipient_id
      ) tk on true
      left join public.profiles ap on ap.id = o.actor_id
      left join public.feed_events e on e.id = o.feed_event_id
      left join public.bevs b on b.id = e.bev_id
      left join public.categories c on c.id = b.category_id
      left join public.post_comments pc on pc.id = o.comment_id
  ),
  judged as materialized (
    select fx.*,
           case
             when fx.j_attempts >= 5                      then 'attempts'
             when fx.j_created < now() - interval '1 day' then 'expired'
             when fx.j_paused                             then 'paused'
             when not coalesce(fx.j_kind_on, false)       then 'kind off'
             when fx.j_tokens is null                     then 'no tokens'
             when fx.j_blocked                            then 'blocked'
             when fx.j_age_gated                          then 'age gate'
             when not fx.j_true                           then 'not true'
           end as j_skip
      from facts fx
  ),
  skipped as (
    update public.push_outbox o
       set sent_at = now(),
           claimed_at = now(),
           last_error = 'skipped: ' || jd.j_skip
      from judged jd
     where o.id = jd.j_id and jd.j_skip is not null
    returning o.id
  ),
  leased as (
    update public.push_outbox o
       set claimed_at = now(),
           attempts = o.attempts + 1
      from judged jd
     where o.id = jd.j_id and jd.j_skip is null
    returning o.id as l_id
  )
  select jd.j_id, jd.j_kind, jd.j_recipient, jd.j_tokens, jd.j_actor, jd.j_handle,
         jd.j_event, jd.j_bev_name, jd.j_bev_brand, jd.j_bev_flavor,
         jd.j_comment, jd.j_comment_body,
         coalesce(bg.b_count, 0)
    from judged jd
    join leased l on l.l_id = jd.j_id
    left join badges bg on bg.b_recipient = jd.j_recipient
   order by jd.j_id;
end;
$$;
