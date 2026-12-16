begin;

-- Separate occasion content from the one current preference ranking.
create table public.tasting_posts (
  event_id bigint primary key references public.feed_events(id) on delete cascade,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null default 'ranking' check(kind in ('ranking','occasion')),
  occurred_at timestamptz not null,
  note text check(char_length(note)<=140),
  score numeric(4,2) not null,
  bucket smallint not null check(bucket in (1,2,3)),
  venue_id uuid references public.venues(id) on delete set null,
  photo_paths text[] not null default '{}',
  legacy_snapshot boolean not null default false,
  request_id text,
  unique(owner_id,request_id)
);
alter table public.tasting_posts enable row level security;
revoke all on public.tasting_posts from anon, authenticated;
-- No direct client reads: occasions (note, venue, personal photo paths) are served only through
-- definer RPCs that apply the post's own visibility (feed_event_visible) or owner scope.
create index tasting_posts_owner_idx on public.tasting_posts(owner_id,event_id desc);

-- Preserve only the content that still exists at cutover; historical changes cannot be inferred.
-- Block concurrent feed writes until the snapshot trigger is installed. Reads
-- remain available during the backfill; the later FK DDL lock performs no scan.
lock table public.feed_events in share row exclusive mode;
insert into public.tasting_posts(event_id,owner_id,occurred_at,note,score,bucket,venue_id,legacy_snapshot)
select e.id,e.actor_id,e.created_at,r.note,r.score,r.bucket,l.venue_id,true
from public.feed_events e join public.rankings r on r.id=e.ranking_id
left join public.bev_locations l on l.user_id=e.actor_id and l.bev_id=e.bev_id;

-- A re-rank deletes/reinserts its ranking. Keep the old post and its independent snapshot.
alter table public.feed_events drop constraint feed_events_ranking_id_fkey;
alter table public.feed_events add constraint feed_events_ranking_id_fkey foreign key(ranking_id) references public.rankings(id) on delete set null not valid;
-- Validation runs in 00900, a separate migration transaction, after this DDL lock releases.

create function private.snapshot_tasting_post() returns trigger
language plpgsql security definer set search_path=public,extensions as $$
begin
  insert into public.tasting_posts(event_id,owner_id,occurred_at,note,score,bucket,venue_id)
  select new.id,new.actor_id,new.created_at,r.note,r.score,r.bucket,l.venue_id
    from public.rankings r left join public.bev_locations l on l.user_id=new.actor_id and l.bev_id=new.bev_id
   where r.id=new.ranking_id;
  return new;
end; $$;
revoke all on function private.snapshot_tasting_post() from public,anon,authenticated;
create trigger snapshot_tasting_post after insert on public.feed_events for each row execute function private.snapshot_tasting_post();

-- Only a real ranking has a ranking_id at insert time. An occasion writes its
-- own snapshot below; a deferred check would be too late to prevent fan-out.
create or replace trigger enqueue_push_on_post
  after insert on public.feed_events for each row
  when (new.kind = 'ranked' and new.ranking_id is not null)
  execute function public.enqueue_push_on_post();

-- Installed clients cannot open an occasion from the inbox. Keep the like
-- and comment themselves, but skip the inbox row and its downstream push.
create or replace function public.notify_on_like()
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

    if v_recipient is not null and v_recipient is distinct from new.user_id then
      insert into public.notifications (recipient_id, actor_id, kind, feed_event_id)
      values (v_recipient, new.user_id, 'like', new.feed_event_id)
      on conflict (recipient_id, actor_id, feed_event_id) where kind = 'like' do nothing;
    end if;
  exception when others then
    raise warning 'notify_on_like: no notification for % on post % (%: %)',
      new.user_id, new.feed_event_id, sqlstate, sqlerrm;
  end;
  return null;
end;
$$;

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

    if v_recipient is not null and v_recipient is distinct from new.user_id then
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

-- Location wrappers write after the ranking RPC. Capture their final venue in the same transaction.
create function private.finish_tasting_venue() returns trigger
language plpgsql security definer set search_path=public,extensions as $$
begin
  update public.tasting_posts t set venue_id=(select l.venue_id from public.bev_locations l where l.user_id=new.actor_id and l.bev_id=new.bev_id)
   where t.event_id=new.id and t.kind='ranking' and not t.legacy_snapshot;
  return null;
end; $$;
revoke all on function private.finish_tasting_venue() from public,anon,authenticated;
create constraint trigger finish_tasting_venue after insert on public.feed_events deferrable initially deferred for each row execute function private.finish_tasting_venue();

-- The legacy entry points retain current preference values and one live ranking
-- post per actor/Bev. History/occasion posts are visible only through *_history.
create function private.is_legacy_ranking_post(e public.feed_events) returns boolean
language sql stable security definer set search_path=public,extensions as $$
 select e.kind in ('ranked','reranked')
   and exists(select 1 from public.rankings r where r.id=e.ranking_id and r.user_id=e.actor_id and r.bev_id=e.bev_id)
   and not exists(select 1 from public.tasting_posts t where t.event_id=e.id and t.kind='occasion')
   and not exists(
     select 1 from public.feed_events newer
     where newer.actor_id=e.actor_id and newer.bev_id=e.bev_id and newer.id>e.id
       and newer.ranking_id=e.ranking_id and newer.kind in ('ranked','reranked')
       and not exists(select 1 from public.tasting_posts t where t.event_id=newer.id and t.kind='occasion')
   );
$$;
revoke all on function private.is_legacy_ranking_post(public.feed_events) from public,anon,authenticated;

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
    left join lateral (
      select jsonb_agg(
               jsonb_build_object(
                 'id', t.id,
                 'body', t.body,
                 'created_at', t.created_at,
                 'author_id', t.user_id,
                 'author_handle', t.handle,
                 'author_display_name', t.display_name,
                 'author_avatar_path', t.avatar_path,
                 'author_timezone', t.timezone,
                 'author_onboarded', t.onboarded,
                 'author_created_at', t.author_created_at
               )
               order by t.id
             ) as items
        from (
          select cm.id, cm.body, cm.created_at, cm.user_id,
                 cp.handle, cp.display_name, cp.avatar_path,
                 cp.timezone, cp.onboarded, cp.created_at as author_created_at
            from public.post_comments cm
            join public.profiles cp on cp.id = cm.user_id
           where cm.feed_event_id = e.id and cm.deleted_at is null
             -- IS-7: a blocked person's comment on a post the caller can
             -- otherwise see. The post's own visibility says nothing about it.
             and not private.is_blocked(cm.user_id)
           order by cm.id
           limit 7
        ) t
    ) ic on true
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
    left join lateral (
      select jsonb_agg(
               jsonb_build_object(
                 'id', t.id,
                 'body', t.body,
                 'created_at', t.created_at,
                 'author_id', t.user_id,
                 'author_handle', t.handle,
                 'author_display_name', t.display_name,
                 'author_avatar_path', t.avatar_path,
                 'author_timezone', t.timezone,
                 'author_onboarded', t.onboarded,
                 'author_created_at', t.author_created_at
               )
               order by t.id
             ) as items
        from (
          select cm.id, cm.body, cm.created_at, cm.user_id,
                 cp.handle, cp.display_name, cp.avatar_path,
                 cp.timezone, cp.onboarded, cp.created_at as author_created_at
            from public.post_comments cm
            join public.profiles cp on cp.id = cm.user_id
           where cm.feed_event_id = e.id and cm.deleted_at is null
             -- IS-7: a blocked person's comment on a post the caller can
             -- otherwise see. The post's own visibility says nothing about it.
             and not private.is_blocked(cm.user_id)
           order by cm.id
           limit 7
        ) t
    ) ic on true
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

alter function public.get_feed(int,bigint) owner to postgres;
revoke all on function public.get_feed(int,bigint) from public,anon;
grant execute on function public.get_feed(int,bigint) to authenticated;
alter function public.get_feed_history(int,bigint) owner to postgres;
revoke all on function public.get_feed_history(int,bigint) from public,anon;
grant execute on function public.get_feed_history(int,bigint) to authenticated;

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
      left join lateral (
        select jsonb_agg(
                 jsonb_build_object(
                   'id', t.id,
                   'body', t.body,
                   'created_at', t.created_at,
                   'author_id', t.user_id,
                   'author_handle', t.handle,
                   'author_display_name', t.display_name,
                   'author_avatar_path', t.avatar_path,
                   'author_timezone', t.timezone,
                   'author_onboarded', t.onboarded,
                   'author_created_at', t.author_created_at
                 )
                 order by t.id
               ) as items
          from (
            select cm.id, cm.body, cm.created_at, cm.user_id,
                   cp.handle, cp.display_name, cp.avatar_path,
                   cp.timezone, cp.onboarded, cp.created_at as author_created_at
              from public.post_comments cm
              join public.profiles cp on cp.id = cm.user_id
             where cm.feed_event_id = e.id and cm.deleted_at is null
               -- IS-7, as get_feed.
               and not private.is_blocked(cm.user_id)
             order by cm.id
             limit 7
          ) t
      ) ic on true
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
      left join lateral (
        select jsonb_agg(
                 jsonb_build_object(
                   'id', t.id,
                   'body', t.body,
                   'created_at', t.created_at,
                   'author_id', t.user_id,
                   'author_handle', t.handle,
                   'author_display_name', t.display_name,
                   'author_avatar_path', t.avatar_path,
                   'author_timezone', t.timezone,
                   'author_onboarded', t.onboarded,
                   'author_created_at', t.author_created_at
                 )
                 order by t.id
               ) as items
          from (
            select cm.id, cm.body, cm.created_at, cm.user_id,
                   cp.handle, cp.display_name, cp.avatar_path,
                   cp.timezone, cp.onboarded, cp.created_at as author_created_at
              from public.post_comments cm
              join public.profiles cp on cp.id = cm.user_id
             where cm.feed_event_id = e.id and cm.deleted_at is null
               -- IS-7, as get_feed.
               and not private.is_blocked(cm.user_id)
             order by cm.id
             limit 7
          ) t
      ) ic on true
      cross join prior bp
     where e.actor_id = p_user_id
       and e.kind in ('ranked', 'reranked')
       and public.feed_event_visible(e.id)
       and (p_before_id is null or e.id < p_before_id)
     order by e.id desc
     limit least(greatest(coalesce(p_limit, 20), 1), 50);
end;
$$;

alter function public.get_user_feed(uuid,int,bigint) owner to postgres;
revoke all on function public.get_user_feed(uuid,int,bigint) from public,anon;
grant execute on function public.get_user_feed(uuid,int,bigint) to authenticated;
alter function public.get_user_feed_history(uuid,int,bigint) owner to postgres;
revoke all on function public.get_user_feed_history(uuid,int,bigint) from public,anon;
grant execute on function public.get_user_feed_history(uuid,int,bigint) to authenticated;

create or replace function public.get_explore(
  p_limit  int         default 20,
  p_before timestamptz default null,
  p_offset int         default 0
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
  bev_icon_path        text
)
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
#variable_conflict use_column
declare
  v_uid    uuid := auth.uid();
  -- The paging cut (client-settable, clamped both ways) and the decay clock
  -- (server-side, coarse). They are separate on purpose: see the note above.
  v_cut    timestamptz;
  v_snap   timestamptz;
  v_limit  int  := least(greatest(coalesce(p_limit, 20), 1), 50);
  -- Capped above as well as below: nodeLimit passes `offset + count` as the
  -- sort bound, so an unbounded offset defeats the bounded top-N heapsort and
  -- forces a full sort of the candidate set on every request.
  v_offset int  := least(greatest(coalesce(p_offset, 0), 0), 1000);
  -- D-01: below this many profiles the two-hop scope widens to everyone.
  v_global boolean;
begin
  if v_uid is null then
    raise exception 'BEVI_UNAUTHORIZED' using errcode = '42501';
  end if;

  v_cut  := least(
              greatest(coalesce(p_before, now()), now() - interval '30 days'),
              now() + interval '5 minutes'
            );
  -- Server-side, and never derived from a parameter. That is the whole fix:
  -- the caller cannot move it, so it cannot sweep it. Plain now() rather than
  -- a truncated clock on purpose -- quantising to the hour would make a post's
  -- rank depend on where in the hour the query runs, which is both surprising
  -- and a source of flapping tests, and it does not close the residual below
  -- (real time moves the ages on its own either way).
  v_snap := now();
  v_global := (select count(*) from public.profiles) < 20;

  return query
    with recursive hops as (
      -- Depth 1: who the caller follows. They are dropped from `scope` below
      -- (their posts are the feed), but they are the only way to depth 2.
      select f.followee_id as user_id, 1 as depth
        from public.follows f
       where f.follower_id = v_uid
         -- IS-7: a blocked person is not a BRIDGE either. Without this, the
         -- people they follow would still be recommended to the caller as
         -- "two hops away", which is discovery flowing through the wall.
         and not private.is_blocked(f.followee_id)
      union
      select f.followee_id, h.depth + 1
        from hops h
        join public.follows f on f.follower_id = h.user_id
       where h.depth < 2
    ),
    candidates as (
      select h.user_id
        from hops h
       where not v_global
      union
      -- D-01's fallback. Both branches are then narrowed by `scope`.
      select pr.id
        from public.profiles pr
       where v_global
    ),
    scope as (
      select c.user_id
        from candidates c
       where c.user_id <> v_uid
         -- IS-7. This is the one that matters: it narrows BOTH branches of
         -- `candidates`, so it covers D-01's "the instance is small, show
         -- everyone" fallback, where the two-hop walk above is bypassed
         -- entirely and every profile is a candidate.
         and not private.is_blocked(c.user_id)
         and not exists (
           select 1 from public.follows f
            where f.follower_id = v_uid and f.followee_id = c.user_id
         )
    ),
    -- Once per call; see get_bev_leaderboard for why it must be MATERIALIZED.
    prior as materialized (
      select public.bayes_prior(null) as m
    ),
    scored as (
      select e.id                  as id,
             e.kind                as kind,
             e.created_at          as created_at,
             e.actor_id            as actor_id,
             p.handle              as actor_handle,
             p.display_name        as actor_display_name,
             p.avatar_path         as actor_avatar_path,
             e.bev_id              as bev_id,
             b.name                as bev_name,
             b.brand               as bev_brand,
             b.flavor              as bev_flavor,
             b.category_id         as bev_category_id,
             b.thumb_path          as bev_thumb_path,
             b.price_tier          as bev_price_tier,
             b.price_estimated     as bev_price_estimated,
             b.status              as bev_status,
             s.rating_count        as bev_rating_count,
             round(public.bayes_score(s.sum_score, s.rating_count, bp.m, 3), 2)::numeric
                                   as bev_bayes_score,
             e.ranking_id          as ranking_id,
             r.score               as score,
             r.bucket              as bucket,
             r.note                as note,
             e.target_user_id      as target_user_id,
             exists (
               select 1 from public.want_to_try w
                where w.user_id = v_uid and w.bev_id = e.bev_id
             )                     as in_my_want_to_try,
             -- Ordering only: the like count never reaches the result (D-15).
             public.explore_hotness(
               (select count(*) from public.post_likes pl where pl.feed_event_id = e.id),
               (extract(epoch from (v_snap - e.created_at)) / 3600.0)::numeric
             )                     as hot
        from public.feed_events e
        join scope sc on sc.user_id = e.actor_id
        join public.profiles p on p.id = e.actor_id
        left join public.bevs b on b.id = e.bev_id
        left join public.categories c2 on c2.id = b.category_id
        left join public.bev_stats s on s.bev_id = b.id
        left join public.rankings r on r.id = e.ranking_id
        cross join prior bp
       where e.kind in ('ranked', 'reranked')
       and private.is_legacy_ranking_post(e)
         and e.created_at <= v_cut
         -- A post older than this can never reach a page under (h+2)^-1.5, and
         -- bounding it keeps the candidate set from growing without limit as
         -- feed_events does. Served by feed_events_created_idx below.
         and e.created_at > v_cut - interval '14 days'
         and (b.id is null or not c2.is_alcoholic or public.viewer_is_adult())
         -- The status half of bevs_select (20261011000100), which the alcohol
         -- predicate above reproduces but this originally did not. Without it
         -- a user can create_bev with no photo (status 'pending_photo', which
         -- only its creator may see), rank it, and push 80 characters of free
         -- text in each of name/brand/flavor to every stranger two hops out --
         -- or, under D-01's fallback, to the whole instance. It also keeps
         -- Explore from broadcasting a Bev that moderation has hidden.
         and (b.id is null or b.status = 'active')
    )
    select sc2.id, sc2.kind, sc2.created_at,
           sc2.actor_id, sc2.actor_handle, sc2.actor_display_name, sc2.actor_avatar_path,
           sc2.bev_id, sc2.bev_name, sc2.bev_brand, sc2.bev_flavor,
           sc2.bev_category_id, sc2.bev_thumb_path,
           sc2.bev_price_tier, sc2.bev_price_estimated, sc2.bev_status,
           sc2.bev_rating_count, sc2.bev_bayes_score,
           sc2.ranking_id, sc2.score, sc2.bucket, sc2.note,
           sc2.target_user_id, sc2.in_my_want_to_try,
           (select bi.path from public.bev_icons bi where bi.bev_id = sc2.bev_id)
      from scored sc2
     -- id desc is the tie-break that makes the order total (and so pageable).
     order by sc2.hot desc, sc2.id desc
     offset v_offset
     limit v_limit;
end;
$$;

create or replace function public.get_explore_history(
  p_limit  int         default 20,
  p_before timestamptz default null,
  p_offset int         default 0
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
  bev_icon_path        text
)
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
#variable_conflict use_column
declare
  v_uid    uuid := auth.uid();
  -- The paging cut (client-settable, clamped both ways) and the decay clock
  -- (server-side, coarse). They are separate on purpose: see the note above.
  v_cut    timestamptz;
  v_snap   timestamptz;
  v_limit  int  := least(greatest(coalesce(p_limit, 20), 1), 50);
  -- Capped above as well as below: nodeLimit passes `offset + count` as the
  -- sort bound, so an unbounded offset defeats the bounded top-N heapsort and
  -- forces a full sort of the candidate set on every request.
  v_offset int  := least(greatest(coalesce(p_offset, 0), 0), 1000);
  -- D-01: below this many profiles the two-hop scope widens to everyone.
  v_global boolean;
begin
  if v_uid is null then
    raise exception 'BEVI_UNAUTHORIZED' using errcode = '42501';
  end if;

  v_cut  := least(
              greatest(coalesce(p_before, now()), now() - interval '30 days'),
              now() + interval '5 minutes'
            );
  -- Server-side, and never derived from a parameter. That is the whole fix:
  -- the caller cannot move it, so it cannot sweep it. Plain now() rather than
  -- a truncated clock on purpose -- quantising to the hour would make a post's
  -- rank depend on where in the hour the query runs, which is both surprising
  -- and a source of flapping tests, and it does not close the residual below
  -- (real time moves the ages on its own either way).
  v_snap := now();
  v_global := (select count(*) from public.profiles) < 20;

  return query
    with recursive hops as (
      -- Depth 1: who the caller follows. They are dropped from `scope` below
      -- (their posts are the feed), but they are the only way to depth 2.
      select f.followee_id as user_id, 1 as depth
        from public.follows f
       where f.follower_id = v_uid
         -- IS-7: a blocked person is not a BRIDGE either. Without this, the
         -- people they follow would still be recommended to the caller as
         -- "two hops away", which is discovery flowing through the wall.
         and not private.is_blocked(f.followee_id)
      union
      select f.followee_id, h.depth + 1
        from hops h
        join public.follows f on f.follower_id = h.user_id
       where h.depth < 2
    ),
    candidates as (
      select h.user_id
        from hops h
       where not v_global
      union
      -- D-01's fallback. Both branches are then narrowed by `scope`.
      select pr.id
        from public.profiles pr
       where v_global
    ),
    scope as (
      select c.user_id
        from candidates c
       where c.user_id <> v_uid
         -- IS-7. This is the one that matters: it narrows BOTH branches of
         -- `candidates`, so it covers D-01's "the instance is small, show
         -- everyone" fallback, where the two-hop walk above is bypassed
         -- entirely and every profile is a candidate.
         and not private.is_blocked(c.user_id)
         and not exists (
           select 1 from public.follows f
            where f.follower_id = v_uid and f.followee_id = c.user_id
         )
    ),
    -- Once per call; see get_bev_leaderboard for why it must be MATERIALIZED.
    prior as materialized (
      select public.bayes_prior(null) as m
    ),
    scored as (
      select e.id                  as id,
             e.kind                as kind,
             e.created_at          as created_at,
             e.actor_id            as actor_id,
             p.handle              as actor_handle,
             p.display_name        as actor_display_name,
             p.avatar_path         as actor_avatar_path,
             e.bev_id              as bev_id,
             b.name                as bev_name,
             b.brand               as bev_brand,
             b.flavor              as bev_flavor,
             b.category_id         as bev_category_id,
             b.thumb_path          as bev_thumb_path,
             b.price_tier          as bev_price_tier,
             b.price_estimated     as bev_price_estimated,
             b.status              as bev_status,
             s.rating_count        as bev_rating_count,
             round(public.bayes_score(s.sum_score, s.rating_count, bp.m, 3), 2)::numeric
                                   as bev_bayes_score,
             e.ranking_id          as ranking_id,
             r.score               as score,
             r.bucket              as bucket,
             r.note                as note,
             e.target_user_id      as target_user_id,
             exists (
               select 1 from public.want_to_try w
                where w.user_id = v_uid and w.bev_id = e.bev_id
             )                     as in_my_want_to_try,
             -- Ordering only: the like count never reaches the result (D-15).
             public.explore_hotness(
               (select count(*) from public.post_likes pl where pl.feed_event_id = e.id),
               (extract(epoch from (v_snap - e.created_at)) / 3600.0)::numeric
             )                     as hot
        from public.feed_events e
        join scope sc on sc.user_id = e.actor_id
        join public.profiles p on p.id = e.actor_id
        left join public.bevs b on b.id = e.bev_id
        left join public.categories c2 on c2.id = b.category_id
        left join public.bev_stats s on s.bev_id = b.id
        left join public.tasting_posts tp on tp.event_id=e.id
    left join public.rankings live_r on live_r.id=e.ranking_id
    left join lateral (select
      case when tp.event_id is not null then tp.score else live_r.score end as score,
      case when tp.event_id is not null then tp.bucket else live_r.bucket end as bucket,
      case when tp.event_id is not null then tp.note else live_r.note end as note) r on true
        cross join prior bp
       where e.kind in ('ranked', 'reranked')
         and e.created_at <= v_cut
         -- A post older than this can never reach a page under (h+2)^-1.5, and
         -- bounding it keeps the candidate set from growing without limit as
         -- feed_events does. Served by feed_events_created_idx below.
         and e.created_at > v_cut - interval '14 days'
         and (b.id is null or not c2.is_alcoholic or public.viewer_is_adult())
         -- The status half of bevs_select (20261011000100), which the alcohol
         -- predicate above reproduces but this originally did not. Without it
         -- a user can create_bev with no photo (status 'pending_photo', which
         -- only its creator may see), rank it, and push 80 characters of free
         -- text in each of name/brand/flavor to every stranger two hops out --
         -- or, under D-01's fallback, to the whole instance. It also keeps
         -- Explore from broadcasting a Bev that moderation has hidden.
         and (b.id is null or b.status = 'active')
    )
    select sc2.id, sc2.kind, sc2.created_at,
           sc2.actor_id, sc2.actor_handle, sc2.actor_display_name, sc2.actor_avatar_path,
           sc2.bev_id, sc2.bev_name, sc2.bev_brand, sc2.bev_flavor,
           sc2.bev_category_id, sc2.bev_thumb_path,
           sc2.bev_price_tier, sc2.bev_price_estimated, sc2.bev_status,
           sc2.bev_rating_count, sc2.bev_bayes_score,
           sc2.ranking_id, sc2.score, sc2.bucket, sc2.note,
           sc2.target_user_id, sc2.in_my_want_to_try,
           (select bi.path from public.bev_icons bi where bi.bev_id = sc2.bev_id)
      from scored sc2
     -- id desc is the tie-break that makes the order total (and so pageable).
     order by sc2.hot desc, sc2.id desc
     offset v_offset
     limit v_limit;
end;
$$;

alter function public.get_explore(int,timestamptz,int) owner to postgres;
revoke all on function public.get_explore(int,timestamptz,int) from public,anon;
grant execute on function public.get_explore(int,timestamptz,int) to authenticated;
alter function public.get_explore_history(int,timestamptz,int) owner to postgres;
revoke all on function public.get_explore_history(int,timestamptz,int) from public,anon;
grant execute on function public.get_explore_history(int,timestamptz,int) to authenticated;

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
      left join lateral (
        select jsonb_agg(
                 jsonb_build_object(
                   'id', t.id,
                   'body', t.body,
                   'created_at', t.created_at,
                   'author_id', t.user_id,
                   'author_handle', t.handle,
                   'author_display_name', t.display_name,
                   'author_avatar_path', t.avatar_path,
                   'author_timezone', t.timezone,
                   'author_onboarded', t.onboarded,
                   'author_created_at', t.author_created_at
                 )
                 order by t.id
               ) as items
          from (
            select cm.id, cm.body, cm.created_at, cm.user_id,
                   cp.handle, cp.display_name, cp.avatar_path,
                   cp.timezone, cp.onboarded, cp.created_at as author_created_at
              from public.post_comments cm
              join public.profiles cp on cp.id = cm.user_id
             where cm.feed_event_id = e.id and cm.deleted_at is null
               -- IS-7, as get_feed.
               and not private.is_blocked(cm.user_id)
             order by cm.id
             limit 7
          ) t
      ) ic on true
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
      left join lateral (
        select jsonb_agg(
                 jsonb_build_object(
                   'id', t.id,
                   'body', t.body,
                   'created_at', t.created_at,
                   'author_id', t.user_id,
                   'author_handle', t.handle,
                   'author_display_name', t.display_name,
                   'author_avatar_path', t.avatar_path,
                   'author_timezone', t.timezone,
                   'author_onboarded', t.onboarded,
                   'author_created_at', t.author_created_at
                 )
                 order by t.id
               ) as items
          from (
            select cm.id, cm.body, cm.created_at, cm.user_id,
                   cp.handle, cp.display_name, cp.avatar_path,
                   cp.timezone, cp.onboarded, cp.created_at as author_created_at
              from public.post_comments cm
              join public.profiles cp on cp.id = cm.user_id
             where cm.feed_event_id = e.id and cm.deleted_at is null
               -- IS-7, as get_feed.
               and not private.is_blocked(cm.user_id)
             order by cm.id
             limit 7
          ) t
      ) ic on true
      cross join prior bp
     where e.id = p_event_id
       and e.kind in ('ranked', 'reranked')
       and public.feed_event_visible(e.id);

  if not found then
    raise exception 'BEVI_NOT_FOUND' using errcode = 'P0002';
  end if;
end;
$$;

alter function public.get_post(bigint) owner to postgres;
revoke all on function public.get_post(bigint) from public,anon;
grant execute on function public.get_post(bigint) to authenticated;
alter function public.get_post_history(bigint) owner to postgres;
revoke all on function public.get_post_history(bigint) from public,anon;
grant execute on function public.get_post_history(bigint) to authenticated;

create or replace function public.remove_ranking(p_bev_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid     uuid := auth.uid();
  v_old     public.rankings;
  v_bev_ids uuid[];
begin
  if v_uid is null then
    raise exception 'BEVI_UNAUTHORIZED' using errcode = '42501';
  end if;

  -- A-12 follow-up: a stale client may still hold a merged Bev's id.
  p_bev_id := public.resolve_bev_id(p_bev_id);

  perform pg_advisory_xact_lock(hashtext('rank:' || v_uid::text));

  select * into v_old
  from public.rankings
  where user_id = v_uid and bev_id = p_bev_id;

  if v_old.id is null then
    raise exception 'BEVI_NOT_FOUND' using errcode = 'P0002';
  end if;

  -- Remove all ranking posts for the preference, while independent occasions survive.
  delete from public.feed_events e where e.actor_id=v_uid and e.bev_id=p_bev_id
    and not exists(select 1 from public.tasting_posts t where t.event_id=e.id and t.kind='occasion');
  delete from public.rankings where id = v_old.id;

  update public.rankings
  set position = position - 1, updated_at = now()
  where user_id = v_uid and bucket = v_old.bucket and position > v_old.position;

  perform public.respace_bucket(v_uid, v_old.bucket);

  select coalesce(array_agg(bev_id), array[]::uuid[]) into v_bev_ids
  from public.rankings
  where user_id = v_uid and bucket = v_old.bucket;

  -- Refresh every Bev still in the bucket (respacing just changed their scores)
  -- plus the removed Bev itself (its stats must drop by this one rating).
  perform public.refresh_bev_stats(v_bev_ids || v_old.bev_id);

  perform public.refresh_user_stats(v_uid);
end;
$$;

create function private.tasting_json(t public.tasting_posts) returns jsonb
language sql stable security definer set search_path=public,extensions as $$
 select jsonb_build_object('id',t.event_id::text,'bevId',e.bev_id,'kind',t.kind,'occurredAt',t.occurred_at,
  'note',t.note,'score',t.score,'bucket',t.bucket,'venue',case when v.id is not null then private.venue_json(v) end,'photoPaths',t.photo_paths,'legacySnapshot',t.legacy_snapshot)
 from public.feed_events e left join public.venues v on v.id=t.venue_id and v.status='active' where e.id=t.event_id;
$$;
revoke all on function private.tasting_json(public.tasting_posts) from public,anon,authenticated;

create function public.get_tasting_snapshots(p_ids bigint[]) returns jsonb
language plpgsql stable security definer set search_path=public,extensions as $$
begin
 if auth.uid() is null then raise exception using errcode='42501',message='BEVI_UNAUTHORIZED'; end if;
 if coalesce(array_length(p_ids,1),0)>50 then raise exception using errcode='22023',message='BEVI_VALIDATION: too many posts'; end if;
 return coalesce((select jsonb_agg(private.tasting_json(t)) from public.tasting_posts t
  join public.feed_events e on e.id=t.event_id join public.bevs b on b.id=e.bev_id join public.categories c on c.id=b.category_id
  where t.event_id=any(p_ids) and not private.is_blocked(t.owner_id)
    and (t.owner_id=auth.uid() or public.feed_event_visible(t.event_id))
    and (not c.is_alcoholic or public.viewer_is_adult()) and (b.status='active' or b.created_by=auth.uid())), '[]'::jsonb);
end; $$;
revoke all on function public.get_tasting_snapshots(bigint[]) from public,anon;
grant execute on function public.get_tasting_snapshots(bigint[]) to authenticated;

create function public.list_bev_tastings(p_bev_id uuid,p_limit int default 20,p_before_id bigint default null) returns jsonb
language plpgsql stable security definer set search_path=public,extensions as $$
begin
 if auth.uid() is null then raise exception using errcode='42501',message='BEVI_UNAUTHORIZED'; end if;
 return coalesce((select jsonb_agg(private.tasting_json(t) order by t.event_id desc) from (
  select tp.* from public.tasting_posts tp join public.feed_events e on e.id=tp.event_id
   join public.bevs b on b.id=e.bev_id join public.categories c on c.id=b.category_id
  where tp.owner_id=auth.uid() and e.bev_id=p_bev_id and (p_before_id is null or e.id<p_before_id)
   and (not c.is_alcoholic or public.viewer_is_adult()) and (b.status='active' or b.created_by=auth.uid())
  order by tp.event_id desc limit greatest(1,least(p_limit,50))
 ) t), '[]'::jsonb);
end; $$;
revoke all on function public.list_bev_tastings(uuid,int,bigint) from public,anon;
grant execute on function public.list_bev_tastings(uuid,int,bigint) to authenticated;

create function public.log_tasting(p_bev_id uuid,p_request_id text,p_note text default null,p_venue_id uuid default null,
 p_photo_paths text[] default '{}',p_occurred_at timestamptz default null) returns jsonb
language plpgsql security definer set search_path=public,extensions as $$
declare uid uuid:=auth.uid(); r public.rankings; post_id bigint; found_post public.tasting_posts; path text;
begin
 if uid is null then raise exception using errcode='42501',message='BEVI_UNAUTHORIZED'; end if;
 if p_request_id is null or p_request_id !~ '^[A-Za-z0-9-]{8,80}$' or char_length(p_note)>140
   or coalesce(array_length(p_photo_paths,1),0)>3 or coalesce(p_occurred_at,now())>now()+interval '5 minutes' then
  raise exception using errcode='22023',message='BEVI_VALIDATION: invalid tasting';
 end if;
 perform pg_advisory_xact_lock(hashtextextended('tasting:'||uid||':'||p_request_id,0));
 p_bev_id:=public.resolve_bev_id(p_bev_id);
 select * into found_post from public.tasting_posts where owner_id=uid and request_id=p_request_id;
 if found then return private.tasting_json(found_post); end if;
 select ra.* into r from public.rankings ra join public.bevs b on b.id=ra.bev_id join public.categories c on c.id=b.category_id
  where ra.user_id=uid and ra.bev_id=p_bev_id and (not c.is_alcoholic or public.viewer_is_adult()) and (b.status='active' or b.created_by=uid);
 if not found then raise exception using errcode='P0002',message='BEVI_NOT_FOUND'; end if;
 if p_venue_id is not null and not exists(select 1 from public.venues where id=p_venue_id and status='active') then
  raise exception using errcode='P0002',message='BEVI_NOT_FOUND'; end if;
 foreach path in array coalesce(p_photo_paths,'{}') loop
  if path is null or not exists(select 1 from storage.objects o where o.bucket_id='bev-photos' and o.name=path and (storage.foldername(o.name))[1]=uid::text) then
   raise exception using errcode='22023',message='BEVI_VALIDATION: invalid tasting photo'; end if;
 end loop;
 perform private.reserve_tasting_photos(p_photo_paths);
 perform public.assert_rate('log_tasting',30,interval '1 hour');
 -- A tasting snapshots the preference but isn't itself a ranking. A NULL
 -- link skips both the automatic ranking snapshot and follower push.
 insert into public.feed_events(actor_id,kind,bev_id,ranking_id)
 values(uid,'ranked',p_bev_id,null) returning id into post_id;
 insert into public.tasting_posts(event_id,owner_id,kind,occurred_at,note,score,bucket,venue_id,photo_paths,request_id)
 values(post_id,uid,'occasion',coalesce(p_occurred_at,now()),nullif(btrim(p_note),''),r.score,r.bucket,
        p_venue_id,coalesce(p_photo_paths,'{}'),p_request_id) returning * into found_post;
 return private.tasting_json(found_post);
end; $$;
revoke all on function public.log_tasting(uuid,text,text,uuid,text[],timestamptz) from public,anon;
grant execute on function public.log_tasting(uuid,text,text,uuid,text[],timestamptz) to authenticated;

create function public.edit_tasting(p_event_id bigint,p_note text default null,p_delete boolean default false) returns void
language plpgsql security definer set search_path=public,extensions as $$
begin
 if auth.uid() is null then raise exception using errcode='42501',message='BEVI_UNAUTHORIZED'; end if;
 if not exists(select 1 from public.tasting_posts where event_id=p_event_id and owner_id=auth.uid()) then
  raise exception using errcode='P0002',message='BEVI_NOT_FOUND'; end if;
 if char_length(p_note)>140 then raise exception using errcode='22023',message='BEVI_VALIDATION: caption is too long'; end if;
 perform public.assert_rate('edit_tasting',60,interval '1 hour');
 if p_delete then delete from public.feed_events where id=p_event_id and actor_id=auth.uid();
 else update public.tasting_posts set note=nullif(btrim(p_note),'') where event_id=p_event_id and owner_id=auth.uid(); end if;
end; $$;
revoke all on function public.edit_tasting(bigint,text,boolean) from public,anon;
grant execute on function public.edit_tasting(bigint,text,boolean) to authenticated;

commit;
