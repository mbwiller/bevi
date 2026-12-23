-- Comment likes and replies (contract 3.30.0): Instagram-style threads.
--
-- WHAT THIS FILE ADDS
--
--   post_comments.parent_id           the top-level comment a reply sits under;
--                                     null on a top-level comment. Threads are
--                                     ONE level deep, as on Instagram: a reply
--                                     to a reply joins the same thread.
--   post_comments.reply_to_user_id    whom a reply answers (the "@handle" the
--                                     app draws before its text); null on a
--                                     top-level comment and on a reply to
--                                     yourself. Stored as an id, not typed into
--                                     the body, so a handle change follows.
--   public.comment_likes              one row per (comment, person)
--   private.comment_rows(bigint[])    THE one definition of a comment's
--                                     columns; every reader below goes
--                                     through it
--   private.inline_comments(bigint)   a post's first seven top-level comments
--                                     as jsonb, for the feed functions
--   public.get_comment_threads        RPC, a post's top-level comments
--   public.get_comment_replies        RPC, one thread's replies
--   public.add_reply                  RPC
--   public.like_comment / unlike_comment  RPCs
--
-- WHAT IT CHANGES
--
--   delete_comment     deleting a top-level comment also deletes its replies,
--                      so a thread never outlives the comment it hangs from
--                      and `comment_count` never counts a reply nobody can see.
--   get_feed, get_feed_history, get_user_feed, get_user_feed_history,
--   get_post, get_post_history
--                      re-emitted from 20261210000800 with ONE change each:
--                      the inline `comments` jsonb comes from
--                      private.inline_comments, which returns top-level
--                      comments only and carries the new keys. Same columns,
--                      same types, so `create or replace` keeps their grants
--                      and an installed client reads them as before (it
--                      ignores the new keys). `comment_count` is unchanged and
--                      still counts replies, as Instagram's "View all N
--                      comments" does.
--
-- WHAT IT LEAVES ALONE, FOR INSTALLED CLIENTS
--
--   get_comments and add_comment are untouched. A build from before 3.30.0
--   keeps listing every comment flat (replies included, without the @) and
--   adding top-level ones. New clients read get_comment_threads and post
--   replies through add_reply, so nothing an old binary calls changes shape.
--
-- NOTIFICATIONS. A reply is a post_comments row, so notify_on_comment already
-- tells the post's author about it, exactly as for any comment. A "replied to
-- your comment" / "liked your comment" kind is not in this file: that widens
-- the notifications check, the push queue and the inbox together, and gets its
-- own migration.

set search_path = public, extensions;

-- ============================================================================
-- 1. Replies: two columns on post_comments
-- ============================================================================
-- `on delete cascade` on parent_id only matters for a hard delete (an account
-- deletion cascading through profiles); everyday deletes are soft, handled by
-- delete_comment below. reply_to_user_id is `set null`: the reply survives the
-- person it answered deleting their account, it just loses its "@".

alter table public.post_comments
  add column parent_id bigint references public.post_comments(id) on delete cascade,
  add column reply_to_user_id uuid references public.profiles(id) on delete set null,
  add constraint post_comments_parent_not_self check (parent_id is null or parent_id <> id);

-- A thread's replies, oldest first, keyset-paged on id.
create index post_comments_parent_idx on public.post_comments (parent_id, id)
  where parent_id is not null;
-- The `set null` cascade from profiles looks rows up by it.
create index post_comments_reply_to_idx on public.post_comments (reply_to_user_id)
  where reply_to_user_id is not null;

-- ============================================================================
-- 2. comment_likes
-- ============================================================================

create table public.comment_likes (
  comment_id bigint      not null references public.post_comments(id) on delete cascade,
  user_id    uuid        not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (comment_id, user_id)
);

-- The profiles cascade (account deletion) finds a person's likes by it.
create index comment_likes_user_idx on public.comment_likes (user_id);

alter table public.comment_likes enable row level security;

-- Readable where the comment is (post_comments_select applies inside the
-- subquery), and always your own. Writes only through like_comment /
-- unlike_comment (supabase/CLAUDE.md: no write policy on content tables).
create policy comment_likes_select on public.comment_likes
  for select to authenticated using (
    user_id = auth.uid()
    or exists (select 1 from public.post_comments c where c.id = comment_id)
  );

-- Supabase's default privileges grant every verb, TRUNCATE included, which RLS
-- cannot deny (20261119152455; 42_table_privileges.test.sql).
revoke all on table public.comment_likes from anon, authenticated;
grant select on table public.comment_likes to authenticated;

-- ============================================================================
-- 3. private.comment_rows -- a comment's columns, defined once
-- ============================================================================
-- get_comment_threads, get_comment_replies, add_reply and inline_comments all
-- return these columns, in this order. The first ten are get_comments'; the
-- six after them are 3.30.0's. Callers order the rows themselves.
--
-- like_count counts every like, as post likes do. reply_count counts the
-- replies the caller can see: live, and from nobody with a block either way
-- (IS-7's rule for comments), so "View 3 replies" opens three.

create function private.comment_rows(p_ids bigint[])
returns table (
  id                  bigint,
  created_at          timestamptz,
  body                text,
  author_id           uuid,
  author_handle       text,
  author_display_name text,
  author_avatar_path  text,
  author_timezone     text,
  author_onboarded    boolean,
  author_created_at   timestamptz,
  parent_id           bigint,
  reply_to_id         uuid,
  reply_to_handle     text,
  like_count          integer,
  liked_by_me         boolean,
  reply_count         integer
)
language sql
stable
security definer
set search_path = public, extensions
as $$
  select cm.id, cm.created_at, cm.body,
         cm.user_id, p.handle, p.display_name, p.avatar_path,
         p.timezone, p.onboarded, p.created_at,
         cm.parent_id,
         rp.id, rp.handle,
         (select count(*) from public.comment_likes l
           where l.comment_id = cm.id)::integer,
         exists (select 1 from public.comment_likes l
                  where l.comment_id = cm.id and l.user_id = auth.uid()),
         (select count(*) from public.post_comments r
           where r.parent_id = cm.id and r.deleted_at is null
             and not private.is_blocked(r.user_id))::integer
    from public.post_comments cm
    join public.profiles p on p.id = cm.user_id
    left join public.profiles rp on rp.id = cm.reply_to_user_id
   where cm.id = any(p_ids);
$$;

-- The first seven top-level comments, oldest first, as the feed functions'
-- `comments` column. Replies stay in their thread, as on Instagram's feed.
create function private.inline_comments(p_event_id bigint)
returns jsonb
language sql
stable
security definer
set search_path = public, extensions
as $$
  select coalesce(jsonb_agg(to_jsonb(r) order by r.id), '[]'::jsonb)
    from private.comment_rows(array(
           select cm.id
             from public.post_comments cm
            where cm.feed_event_id = p_event_id
              and cm.parent_id is null
              and cm.deleted_at is null
              -- IS-7: a blocked person's comment on a post the caller can
              -- otherwise see. The post's own visibility says nothing about it.
              and not private.is_blocked(cm.user_id)
            order by cm.id
            limit 7
         )) r;
$$;

-- A comment the caller may act on: live, on a post they can see, by nobody
-- with a block between them. Null for anything else, which the callers turn
-- into BEVI_NOT_FOUND so the caller learns nothing about why.
create function private.visible_comment(p_id bigint)
returns public.post_comments
language sql
stable
security definer
set search_path = public, extensions
as $$
  select cm.*
    from public.post_comments cm
   where cm.id = p_id
     and cm.deleted_at is null
     and not private.is_blocked(cm.user_id)
     and public.feed_event_visible(cm.feed_event_id);
$$;

alter function private.comment_rows(bigint[]) owner to postgres;
alter function private.inline_comments(bigint) owner to postgres;
alter function private.visible_comment(bigint) owner to postgres;
revoke all on function
  private.comment_rows(bigint[]),
  private.inline_comments(bigint),
  private.visible_comment(bigint)
from public, anon, authenticated;

-- ============================================================================
-- 4. The RPCs
-- ============================================================================

-- A post's top-level comments, newest first, keyset-paged on id: get_comments'
-- paging with replies left out and the 3.30.0 columns added.
create function public.get_comment_threads(
  p_event_id  bigint,
  p_limit     int    default 20,
  p_before_id bigint default null
)
returns table (
  id                  bigint,
  created_at          timestamptz,
  body                text,
  author_id           uuid,
  author_handle       text,
  author_display_name text,
  author_avatar_path  text,
  author_timezone     text,
  author_onboarded    boolean,
  author_created_at   timestamptz,
  parent_id           bigint,
  reply_to_id         uuid,
  reply_to_handle     text,
  like_count          integer,
  liked_by_me         boolean,
  reply_count         integer
)
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
begin
  if auth.uid() is null then
    raise exception 'BEVI_UNAUTHORIZED' using errcode = '42501';
  end if;
  if not public.feed_event_visible(p_event_id) then
    raise exception 'BEVI_NOT_FOUND' using errcode = 'P0002';
  end if;

  return query
    select r.*
      from private.comment_rows(array(
             select cm.id
               from public.post_comments cm
              where cm.feed_event_id = p_event_id
                and cm.parent_id is null
                and cm.deleted_at is null
                and not private.is_blocked(cm.user_id)
                and (p_before_id is null or cm.id < p_before_id)
              order by cm.id desc
              limit least(greatest(coalesce(p_limit, 20), 1), 50)
           )) r
     order by r.id desc;
end;
$$;

-- One thread's replies, OLDEST first (the reading order under a comment),
-- keyset-paged on id. A comment that is gone, hidden or itself a reply is
-- BEVI_NOT_FOUND.
create function public.get_comment_replies(
  p_comment_id bigint,
  p_limit      int    default 20,
  p_after_id   bigint default null
)
returns table (
  id                  bigint,
  created_at          timestamptz,
  body                text,
  author_id           uuid,
  author_handle       text,
  author_display_name text,
  author_avatar_path  text,
  author_timezone     text,
  author_onboarded    boolean,
  author_created_at   timestamptz,
  parent_id           bigint,
  reply_to_id         uuid,
  reply_to_handle     text,
  like_count          integer,
  liked_by_me         boolean,
  reply_count         integer
)
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
declare
  v_parent public.post_comments;
begin
  if auth.uid() is null then
    raise exception 'BEVI_UNAUTHORIZED' using errcode = '42501';
  end if;
  v_parent := private.visible_comment(p_comment_id);
  if v_parent.id is null or v_parent.parent_id is not null then
    raise exception 'BEVI_NOT_FOUND' using errcode = 'P0002';
  end if;

  return query
    select r.*
      from private.comment_rows(array(
             select cm.id
               from public.post_comments cm
              where cm.parent_id = p_comment_id
                and cm.deleted_at is null
                and not private.is_blocked(cm.user_id)
                and (p_after_id is null or cm.id > p_after_id)
              order by cm.id
              limit least(greatest(coalesce(p_limit, 20), 1), 50)
           )) r
     order by r.id;
end;
$$;

-- Replies to any comment, top-level or reply. The reply joins the top-level
-- comment's thread, and answers (the "@") the author of the comment tapped,
-- unless that is the caller. Same body rules and the same hourly budget as
-- add_comment: a reply is a comment.
create function public.add_reply(p_comment_id bigint, p_body text)
returns table (
  id                  bigint,
  created_at          timestamptz,
  body                text,
  author_id           uuid,
  author_handle       text,
  author_display_name text,
  author_avatar_path  text,
  author_timezone     text,
  author_onboarded    boolean,
  author_created_at   timestamptz,
  parent_id           bigint,
  reply_to_id         uuid,
  reply_to_handle     text,
  like_count          integer,
  liked_by_me         boolean,
  reply_count         integer
)
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid    uuid := auth.uid();
  v_target public.post_comments;
  v_root   bigint;
  v_id     bigint;
  v_body   text := btrim(coalesce(p_body, ''), E' \t\n\r');
begin
  if v_uid is null then
    raise exception 'BEVI_UNAUTHORIZED' using errcode = '42501';
  end if;
  v_target := private.visible_comment(p_comment_id);
  if v_target.id is null then
    raise exception 'BEVI_NOT_FOUND' using errcode = 'P0002';
  end if;
  v_root := coalesce(v_target.parent_id, v_target.id);
  -- A reply's top-level comment can be hidden from the caller (a block with
  -- its author) while the reply is not. Replying would land in a thread they
  -- cannot open.
  if v_root <> v_target.id and (private.visible_comment(v_root)).id is null then
    raise exception 'BEVI_NOT_FOUND' using errcode = 'P0002';
  end if;
  if char_length(v_body) < 1 or char_length(v_body) > 280 then
    raise exception 'BEVI_VALIDATION' using errcode = '22023', detail = 'body';
  end if;

  perform public.assert_rate('add_comment', 60, interval '1 hour');

  insert into public.post_comments (feed_event_id, user_id, body, parent_id, reply_to_user_id)
  values (v_target.feed_event_id, v_uid, v_body, v_root,
          nullif(v_target.user_id, v_uid))
  returning post_comments.id into v_id;

  return query select r.* from private.comment_rows(array[v_id]) r;
end;
$$;

-- Idempotent: liking twice is one like.
create function public.like_comment(p_comment_id bigint)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'BEVI_UNAUTHORIZED' using errcode = '42501';
  end if;
  if (private.visible_comment(p_comment_id)).id is null then
    raise exception 'BEVI_NOT_FOUND' using errcode = 'P0002';
  end if;

  perform public.assert_rate('like_comment', 300, interval '1 hour');

  insert into public.comment_likes (comment_id, user_id)
  values (p_comment_id, v_uid)
  on conflict (comment_id, user_id) do nothing;
end;
$$;

-- Idempotent, and never not-found: taking back a like on a comment that has
-- since gone or been hidden must still succeed, or the heart would stick.
create function public.unlike_comment(p_comment_id bigint)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'BEVI_UNAUTHORIZED' using errcode = '42501';
  end if;

  perform public.assert_rate('unlike_comment', 300, interval '1 hour');

  delete from public.comment_likes
   where comment_id = p_comment_id and user_id = v_uid;
end;
$$;

-- 20261014000300's delete_comment, plus one statement: a top-level comment
-- takes its replies with it. Same signature, so `create or replace` keeps the
-- grant.
create or replace function public.delete_comment(p_id bigint)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'BEVI_UNAUTHORIZED' using errcode = '42501';
  end if;

  update public.post_comments
     set deleted_at = now()
   where id = p_id and user_id = v_uid and deleted_at is null;

  if found then
    update public.post_comments
       set deleted_at = now()
     where parent_id = p_id and deleted_at is null;
  elsif not exists (
    select 1 from public.post_comments where id = p_id and user_id = v_uid
  ) then
    raise exception 'BEVI_NOT_FOUND' using errcode = 'P0002';
  end if;
end;
$$;

alter function public.get_comment_threads(bigint, int, bigint) owner to postgres;
alter function public.get_comment_replies(bigint, int, bigint) owner to postgres;
alter function public.add_reply(bigint, text) owner to postgres;
alter function public.like_comment(bigint) owner to postgres;
alter function public.unlike_comment(bigint) owner to postgres;

revoke execute on function
  public.get_comment_threads(bigint, int, bigint),
  public.get_comment_replies(bigint, int, bigint),
  public.add_reply(bigint, text),
  public.like_comment(bigint),
  public.unlike_comment(bigint)
from public, anon;

grant execute on function
  public.get_comment_threads(bigint, int, bigint),
  public.get_comment_replies(bigint, int, bigint),
  public.add_reply(bigint, text),
  public.like_comment(bigint),
  public.unlike_comment(bigint)
to authenticated;

-- ============================================================================
-- 5. The six feed functions, inline comments through private.inline_comments
-- ============================================================================
-- Each is 20261210000800's definition, byte for byte, except its
-- `left join lateral (...) ic on true`, which is now one call. THE NEXT
-- MIGRATION TO TOUCH ANY OF THEM STARTS FROM HERE.

create or replace function public.get_feed(p_limit int default 20, p_before_id bigint default null)
returns table (
  id                   bigint,
  kind                 text,
  created_at           timestamptz,
  actor_id             uuid,
  actor_handle         text,
  actor_display_name   text,
  actor_avatar_path    text,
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
  ranking_id           uuid,
  score                numeric(4,2),
  bucket               smallint,
  note                 text,
  target_user_id       uuid,
  in_my_want_to_try    boolean,
  like_count           integer,
  liked_by_me          boolean,
  comment_count        integer,
  comments             jsonb,
  also_bevd            jsonb,
  bev_icon_path        text
)
language sql
stable
security definer
set search_path = public, extensions
as $$
  -- Once per call; see get_bev_leaderboard for why it must be MATERIALIZED.
  with prior as materialized (select public.bayes_prior(null) as m)
  select e.id, e.kind, e.created_at,
         e.actor_id, p.handle, p.display_name, p.avatar_path,
         e.bev_id, b.name, b.brand, b.flavor, b.category_id, b.thumb_path,
         b.price_tier, b.price_estimated, b.status,
         s.rating_count,
         round(public.bayes_score(s.sum_score, s.rating_count, bp.m, 3), 2)::numeric,
         e.ranking_id, r.score, r.bucket, r.note,
         e.target_user_id,
         exists (
           select 1 from public.want_to_try w
            where w.user_id = auth.uid() and w.bev_id = e.bev_id
         ),
         (select count(*) from public.post_likes pl
           where pl.feed_event_id = e.id)::integer,
         exists (
           select 1 from public.post_likes pl
            where pl.user_id = auth.uid() and pl.feed_event_id = e.id
         ),
         -- IS-7: agrees with the inline `comments` below, which is filtered.
         (select count(*) from public.post_comments pc
           where pc.feed_event_id = e.id and pc.deleted_at is null
             and not private.is_blocked(pc.user_id))::integer,
         coalesce(ic.items, '[]'::jsonb),
         -- 2.12.0: the one added column. See feed_also_bevd above.
         public.feed_also_bevd(e.bev_id, e.actor_id),
         (select bi.path from public.bev_icons bi where bi.bev_id = b.id)
    from public.feed_events e
    join public.profiles p on p.id = e.actor_id
    left join public.bevs b on b.id = e.bev_id
    left join public.categories c on c.id = b.category_id
    left join public.bev_stats s on s.bev_id = b.id
    left join public.rankings r on r.id = e.ranking_id
    left join lateral (select private.inline_comments(e.id) as items) ic on true
   cross join prior bp
   where e.kind in ('ranked', 'reranked')
       and private.is_legacy_ranking_post(e)
     -- IS-7, and load-bearing rather than belt-and-braces: until section 5h
     -- dropped it, `follows` had a direct INSERT policy (20261011000100) that
     -- let a client create a follow edge through PostgREST without going near
     -- follow_user, and an edge can also predate the block. This feed must be
     -- right on its own, whatever the follow graph holds.
     and not private.is_blocked(e.actor_id)
     and (e.actor_id = auth.uid()
          or e.actor_id in (select followee_id from public.follows where follower_id = auth.uid()))
     and (b.id is null or not c.is_alcoholic or public.viewer_is_adult())
     and (p_before_id is null or e.id < p_before_id)
   order by e.id desc
   limit p_limit;
$$;

create or replace function public.get_feed_history(p_limit int default 20, p_before_id bigint default null)
returns table (
  id                   bigint,
  kind                 text,
  created_at           timestamptz,
  actor_id             uuid,
  actor_handle         text,
  actor_display_name   text,
  actor_avatar_path    text,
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
  ranking_id           uuid,
  score                numeric(4,2),
  bucket               smallint,
  note                 text,
  target_user_id       uuid,
  in_my_want_to_try    boolean,
  like_count           integer,
  liked_by_me          boolean,
  comment_count        integer,
  comments             jsonb,
  also_bevd            jsonb,
  bev_icon_path        text
)
language sql
stable
security definer
set search_path = public, extensions
as $$
  -- Once per call; see get_bev_leaderboard for why it must be MATERIALIZED.
  with prior as materialized (select public.bayes_prior(null) as m)
  select e.id, e.kind, e.created_at,
         e.actor_id, p.handle, p.display_name, p.avatar_path,
         e.bev_id, b.name, b.brand, b.flavor, b.category_id, b.thumb_path,
         b.price_tier, b.price_estimated, b.status,
         s.rating_count,
         round(public.bayes_score(s.sum_score, s.rating_count, bp.m, 3), 2)::numeric,
         e.ranking_id, r.score, r.bucket, r.note,
         e.target_user_id,
         exists (
           select 1 from public.want_to_try w
            where w.user_id = auth.uid() and w.bev_id = e.bev_id
         ),
         (select count(*) from public.post_likes pl
           where pl.feed_event_id = e.id)::integer,
         exists (
           select 1 from public.post_likes pl
            where pl.user_id = auth.uid() and pl.feed_event_id = e.id
         ),
         -- IS-7: agrees with the inline `comments` below, which is filtered.
         (select count(*) from public.post_comments pc
           where pc.feed_event_id = e.id and pc.deleted_at is null
             and not private.is_blocked(pc.user_id))::integer,
         coalesce(ic.items, '[]'::jsonb),
         -- 2.12.0: the one added column. See feed_also_bevd above.
         public.feed_also_bevd(e.bev_id, e.actor_id),
         (select bi.path from public.bev_icons bi where bi.bev_id = b.id)
    from public.feed_events e
    join public.profiles p on p.id = e.actor_id
    left join public.bevs b on b.id = e.bev_id
    left join public.categories c on c.id = b.category_id
    left join public.bev_stats s on s.bev_id = b.id
    left join public.tasting_posts tp on tp.event_id=e.id
    left join public.rankings live_r on live_r.id=e.ranking_id
    left join lateral (select
      case when tp.event_id is not null then tp.score else live_r.score end as score,
      case when tp.event_id is not null then tp.bucket else live_r.bucket end as bucket,
      case when tp.event_id is not null then tp.note else live_r.note end as note) r on true
    left join lateral (select private.inline_comments(e.id) as items) ic on true
   cross join prior bp
   where e.kind in ('ranked', 'reranked')
     -- IS-7, and load-bearing rather than belt-and-braces: until section 5h
     -- dropped it, `follows` had a direct INSERT policy (20261011000100) that
     -- let a client create a follow edge through PostgREST without going near
     -- follow_user, and an edge can also predate the block. This feed must be
     -- right on its own, whatever the follow graph holds.
     and not private.is_blocked(e.actor_id)
     and (e.actor_id = auth.uid()
          or e.actor_id in (select followee_id from public.follows where follower_id = auth.uid()))
     and (b.id is null or not c.is_alcoholic or public.viewer_is_adult())
     and (p_before_id is null or e.id < p_before_id)
   order by e.id desc
   limit p_limit;
$$;

create or replace function public.get_user_feed(
  p_user_id   uuid,
  p_limit     int    default 20,
  p_before_id bigint default null
)
returns table (
  id                   bigint,
  kind                 text,
  created_at           timestamptz,
  actor_id             uuid,
  actor_handle         text,
  actor_display_name   text,
  actor_avatar_path    text,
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
  ranking_id           uuid,
  score                numeric(4,2),
  bucket               smallint,
  note                 text,
  target_user_id       uuid,
  in_my_want_to_try    boolean,
  like_count           integer,
  liked_by_me          boolean,
  comment_count        integer,
  comments             jsonb,
  also_bevd            jsonb,
  bev_icon_path        text
)
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
#variable_conflict use_column
begin
  if auth.uid() is null then
    raise exception 'BEVI_UNAUTHORIZED' using errcode = '42501';
  end if;
  if not exists (select 1 from public.profiles pr where pr.id = p_user_id) then
    raise exception 'BEVI_NOT_FOUND' using errcode = 'P0002';
  end if;
  -- IS-7: the same error as "no such user", on purpose. The caller learns
  -- nothing about whether they were blocked or whether the account exists, and
  -- the app needs no new error code to handle it. Returning an empty page
  -- instead would leave a profile screen with a working header and no posts.
  if private.is_blocked(p_user_id) then
    raise exception 'BEVI_NOT_FOUND' using errcode = 'P0002';
  end if;

  return query
    -- Once per call; see get_bev_leaderboard for why it must be MATERIALIZED.
    with prior as materialized (select public.bayes_prior(null) as m)
    select e.id, e.kind, e.created_at,
           e.actor_id, p.handle, p.display_name, p.avatar_path,
           e.bev_id, b.name, b.brand, b.flavor, b.category_id, b.thumb_path,
           b.price_tier, b.price_estimated, b.status,
           s.rating_count,
           round(public.bayes_score(s.sum_score, s.rating_count, bp.m, 3), 2)::numeric,
           e.ranking_id, r.score, r.bucket, r.note,
           e.target_user_id,
           exists (
             select 1 from public.want_to_try w
              where w.user_id = auth.uid() and w.bev_id = e.bev_id
           ),
           (select count(*) from public.post_likes pl
             where pl.feed_event_id = e.id)::integer,
           exists (
             select 1 from public.post_likes pl
              where pl.user_id = auth.uid() and pl.feed_event_id = e.id
           ),
           -- IS-7, as get_feed.
           (select count(*) from public.post_comments pc
             where pc.feed_event_id = e.id and pc.deleted_at is null
               and not private.is_blocked(pc.user_id))::integer,
           coalesce(ic.items, '[]'::jsonb),
           -- 2.12.0: the one added column. See feed_also_bevd above.
           public.feed_also_bevd(e.bev_id, e.actor_id),
           (select bi.path from public.bev_icons bi where bi.bev_id = b.id)
      from public.feed_events e
      join public.profiles p on p.id = e.actor_id
      left join public.bevs b on b.id = e.bev_id
      left join public.categories c on c.id = b.category_id
      left join public.bev_stats s on s.bev_id = b.id
      left join public.rankings r on r.id = e.ranking_id
      left join lateral (select private.inline_comments(e.id) as items) ic on true
      cross join prior bp
     where e.actor_id = p_user_id
       and e.kind in ('ranked', 'reranked')
       and private.is_legacy_ranking_post(e)
       and public.feed_event_visible(e.id)
       and (p_before_id is null or e.id < p_before_id)
     order by e.id desc
     limit least(greatest(coalesce(p_limit, 20), 1), 50);
end;
$$;

create or replace function public.get_user_feed_history(
  p_user_id   uuid,
  p_limit     int    default 20,
  p_before_id bigint default null
)
returns table (
  id                   bigint,
  kind                 text,
  created_at           timestamptz,
  actor_id             uuid,
  actor_handle         text,
  actor_display_name   text,
  actor_avatar_path    text,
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
  ranking_id           uuid,
  score                numeric(4,2),
  bucket               smallint,
  note                 text,
  target_user_id       uuid,
  in_my_want_to_try    boolean,
  like_count           integer,
  liked_by_me          boolean,
  comment_count        integer,
  comments             jsonb,
  also_bevd            jsonb,
  bev_icon_path        text
)
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
#variable_conflict use_column
begin
  if auth.uid() is null then
    raise exception 'BEVI_UNAUTHORIZED' using errcode = '42501';
  end if;
  if not exists (select 1 from public.profiles pr where pr.id = p_user_id) then
    raise exception 'BEVI_NOT_FOUND' using errcode = 'P0002';
  end if;
  -- IS-7: the same error as "no such user", on purpose. The caller learns
  -- nothing about whether they were blocked or whether the account exists, and
  -- the app needs no new error code to handle it. Returning an empty page
  -- instead would leave a profile screen with a working header and no posts.
  if private.is_blocked(p_user_id) then
    raise exception 'BEVI_NOT_FOUND' using errcode = 'P0002';
  end if;

  return query
    -- Once per call; see get_bev_leaderboard for why it must be MATERIALIZED.
    with prior as materialized (select public.bayes_prior(null) as m)
    select e.id, e.kind, e.created_at,
           e.actor_id, p.handle, p.display_name, p.avatar_path,
           e.bev_id, b.name, b.brand, b.flavor, b.category_id, b.thumb_path,
           b.price_tier, b.price_estimated, b.status,
           s.rating_count,
           round(public.bayes_score(s.sum_score, s.rating_count, bp.m, 3), 2)::numeric,
           e.ranking_id, r.score, r.bucket, r.note,
           e.target_user_id,
           exists (
             select 1 from public.want_to_try w
              where w.user_id = auth.uid() and w.bev_id = e.bev_id
           ),
           (select count(*) from public.post_likes pl
             where pl.feed_event_id = e.id)::integer,
           exists (
             select 1 from public.post_likes pl
              where pl.user_id = auth.uid() and pl.feed_event_id = e.id
           ),
           -- IS-7, as get_feed.
           (select count(*) from public.post_comments pc
             where pc.feed_event_id = e.id and pc.deleted_at is null
               and not private.is_blocked(pc.user_id))::integer,
           coalesce(ic.items, '[]'::jsonb),
           -- 2.12.0: the one added column. See feed_also_bevd above.
           public.feed_also_bevd(e.bev_id, e.actor_id),
           (select bi.path from public.bev_icons bi where bi.bev_id = b.id)
      from public.feed_events e
      join public.profiles p on p.id = e.actor_id
      left join public.bevs b on b.id = e.bev_id
      left join public.categories c on c.id = b.category_id
      left join public.bev_stats s on s.bev_id = b.id
      left join public.tasting_posts tp on tp.event_id=e.id
    left join public.rankings live_r on live_r.id=e.ranking_id
    left join lateral (select
      case when tp.event_id is not null then tp.score else live_r.score end as score,
      case when tp.event_id is not null then tp.bucket else live_r.bucket end as bucket,
      case when tp.event_id is not null then tp.note else live_r.note end as note) r on true
      left join lateral (select private.inline_comments(e.id) as items) ic on true
      cross join prior bp
     where e.actor_id = p_user_id
       and e.kind in ('ranked', 'reranked')
       and public.feed_event_visible(e.id)
       and (p_before_id is null or e.id < p_before_id)
     order by e.id desc
     limit least(greatest(coalesce(p_limit, 20), 1), 50);
end;
$$;

create or replace function public.get_post(p_event_id bigint)
returns table (
  id                   bigint,
  kind                 text,
  created_at           timestamptz,
  actor_id             uuid,
  actor_handle         text,
  actor_display_name   text,
  actor_avatar_path    text,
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
  ranking_id           uuid,
  score                numeric(4,2),
  bucket               smallint,
  note                 text,
  target_user_id       uuid,
  in_my_want_to_try    boolean,
  like_count           integer,
  liked_by_me          boolean,
  comment_count        integer,
  comments             jsonb,
  also_bevd            jsonb,
  bev_icon_path        text
)
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
#variable_conflict use_column
begin
  if auth.uid() is null then
    raise exception 'BEVI_UNAUTHORIZED' using errcode = '42501';
  end if;

  return query
    -- Once per call; see get_bev_leaderboard for why it must be MATERIALIZED.
    with prior as materialized (select public.bayes_prior(null) as m)
    select e.id, e.kind, e.created_at,
           e.actor_id, p.handle, p.display_name, p.avatar_path,
           e.bev_id, b.name, b.brand, b.flavor, b.category_id, b.thumb_path,
           b.price_tier, b.price_estimated, b.status,
           s.rating_count,
           round(public.bayes_score(s.sum_score, s.rating_count, bp.m, 3), 2)::numeric,
           e.ranking_id, r.score, r.bucket, r.note,
           e.target_user_id,
           exists (
             select 1 from public.want_to_try w
              where w.user_id = auth.uid() and w.bev_id = e.bev_id
           ),
           (select count(*) from public.post_likes pl
             where pl.feed_event_id = e.id)::integer,
           exists (
             select 1 from public.post_likes pl
              where pl.user_id = auth.uid() and pl.feed_event_id = e.id
           ),
           -- IS-7, as get_feed.
           (select count(*) from public.post_comments pc
             where pc.feed_event_id = e.id and pc.deleted_at is null
               and not private.is_blocked(pc.user_id))::integer,
           coalesce(ic.items, '[]'::jsonb),
           public.feed_also_bevd(e.bev_id, e.actor_id),
           (select bi.path from public.bev_icons bi where bi.bev_id = b.id)
      from public.feed_events e
      join public.profiles p on p.id = e.actor_id
      left join public.bevs b on b.id = e.bev_id
      left join public.categories c on c.id = b.category_id
      left join public.bev_stats s on s.bev_id = b.id
      left join public.rankings r on r.id = e.ranking_id
      left join lateral (select private.inline_comments(e.id) as items) ic on true
      cross join prior bp
     where e.id = p_event_id
       and e.kind in ('ranked', 'reranked')
       and private.is_legacy_ranking_post(e)
       and public.feed_event_visible(e.id);

  if not found then
    raise exception 'BEVI_NOT_FOUND' using errcode = 'P0002';
  end if;
end;
$$;

create or replace function public.get_post_history(p_event_id bigint)
returns table (
  id                   bigint,
  kind                 text,
  created_at           timestamptz,
  actor_id             uuid,
  actor_handle         text,
  actor_display_name   text,
  actor_avatar_path    text,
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
  ranking_id           uuid,
  score                numeric(4,2),
  bucket               smallint,
  note                 text,
  target_user_id       uuid,
  in_my_want_to_try    boolean,
  like_count           integer,
  liked_by_me          boolean,
  comment_count        integer,
  comments             jsonb,
  also_bevd            jsonb,
  bev_icon_path        text
)
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
#variable_conflict use_column
begin
  if auth.uid() is null then
    raise exception 'BEVI_UNAUTHORIZED' using errcode = '42501';
  end if;

  return query
    -- Once per call; see get_bev_leaderboard for why it must be MATERIALIZED.
    with prior as materialized (select public.bayes_prior(null) as m)
    select e.id, e.kind, e.created_at,
           e.actor_id, p.handle, p.display_name, p.avatar_path,
           e.bev_id, b.name, b.brand, b.flavor, b.category_id, b.thumb_path,
           b.price_tier, b.price_estimated, b.status,
           s.rating_count,
           round(public.bayes_score(s.sum_score, s.rating_count, bp.m, 3), 2)::numeric,
           e.ranking_id, r.score, r.bucket, r.note,
           e.target_user_id,
           exists (
             select 1 from public.want_to_try w
              where w.user_id = auth.uid() and w.bev_id = e.bev_id
           ),
           (select count(*) from public.post_likes pl
             where pl.feed_event_id = e.id)::integer,
           exists (
             select 1 from public.post_likes pl
              where pl.user_id = auth.uid() and pl.feed_event_id = e.id
           ),
           -- IS-7, as get_feed.
           (select count(*) from public.post_comments pc
             where pc.feed_event_id = e.id and pc.deleted_at is null
               and not private.is_blocked(pc.user_id))::integer,
           coalesce(ic.items, '[]'::jsonb),
           public.feed_also_bevd(e.bev_id, e.actor_id),
           (select bi.path from public.bev_icons bi where bi.bev_id = b.id)
      from public.feed_events e
      join public.profiles p on p.id = e.actor_id
      left join public.bevs b on b.id = e.bev_id
      left join public.categories c on c.id = b.category_id
      left join public.bev_stats s on s.bev_id = b.id
      left join public.tasting_posts tp on tp.event_id=e.id
    left join public.rankings live_r on live_r.id=e.ranking_id
    left join lateral (select
      case when tp.event_id is not null then tp.score else live_r.score end as score,
      case when tp.event_id is not null then tp.bucket else live_r.bucket end as bucket,
      case when tp.event_id is not null then tp.note else live_r.note end as note) r on true
      left join lateral (select private.inline_comments(e.id) as items) ic on true
      cross join prior bp
     where e.id = p_event_id
       and e.kind in ('ranked', 'reranked')
       and public.feed_event_visible(e.id);

  if not found then
    raise exception 'BEVI_NOT_FOUND' using errcode = 'P0002';
  end if;
end;
$$;
