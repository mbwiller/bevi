set local lock_timeout = '5s';

-- A reason has exactly the lifetime and audience of its hide. The owner-only SELECT
-- policy and revocation of direct client writes already apply to this column.
alter table public.hidden_recommendations add column reason text
  check (reason in ('too_sweet','too_bitter','too_expensive','preparation','just_this'));

-- A replacement ranking gets a new UUID. A removed post also retires any
-- answer about its preparation, independently of the ranking itself.
create table public.ranking_preferences (
  ranking_id uuid primary key references public.rankings(id) on delete cascade,
  reason text check (reason in ('too_sweet','too_bitter','too_expensive','preparation','just_this')),
  order_again boolean,
  event_id bigint references public.tasting_orders(event_id) on delete cascade,
  check (num_nonnulls(reason, order_again) = 1),
  check ((event_id is null) = (order_again is null))
);
create index ranking_preferences_event on public.ranking_preferences(event_id) where event_id is not null;
alter table public.ranking_preferences enable row level security;
create policy ranking_preferences_rpc_only on public.ranking_preferences for select to authenticated using (false);
revoke all on public.ranking_preferences from public, anon, authenticated;

alter table public.app_config add column taste_feedback_enabled boolean not null default false;

create function public.set_taste_feedback(
  p_bev_id uuid, p_ranking_id uuid, p_reason text, p_order_again boolean
) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_uid uuid := auth.uid();
  v_id uuid;
  v_bucket smallint;
  v_event bigint;
begin
  if v_uid is null then raise exception 'BEVI_UNAUTHORIZED' using errcode = '42501'; end if;
  if not exists (select 1 from public.app_config where taste_feedback_enabled) then
    raise exception 'BEVI_TASTE_UNAVAILABLE' using errcode = 'P0002';
  end if;
  if p_bev_id is null or p_reason not in ('too_sweet','too_bitter','too_expensive','preparation','just_this')
      or (p_order_again is not null and (p_reason is not null or p_ranking_id is null)) then
    raise exception 'BEVI_VALIDATION' using errcode = '22023', detail = 'feedback';
  end if;
  v_id := public.resolve_bev_id(p_bev_id);
  if not exists (
    select 1 from public.bevs b join public.categories c on c.id = b.category_id
    where b.id = v_id and b.status = 'active' and (not c.is_alcoholic or public.viewer_is_adult())
  ) then raise exception 'BEVI_NOT_FOUND' using errcode = 'P0002'; end if;
  perform public.assert_rate('taste_feedback', 60, interval '10 minutes');

  if p_ranking_id is null then
    -- An answer arriving after Undo/reset cannot recreate a hide.
    update public.hidden_recommendations h set reason = p_reason
      where h.user_id = v_uid and public.resolve_bev_id(h.bev_id) = v_id
        and not exists (select 1 from public.rankings r where r.user_id = v_uid and r.bev_id = v_id);
    if not found then raise exception 'BEVI_STALE_TASTE' using errcode = '23505'; end if;
    return;
  end if;

  select r.bucket into v_bucket from public.rankings r
    where r.id = p_ranking_id and r.user_id = v_uid and r.bev_id = v_id for update;
  if not found then raise exception 'BEVI_STALE_TASTE' using errcode = '23505'; end if;
  if p_reason is null and p_order_again is null then
    delete from public.ranking_preferences where ranking_id = p_ranking_id;
    return;
  end if;
  if (p_reason is not null and v_bucket <> 1) or (p_order_again is not null and v_bucket = 1) then
    raise exception 'BEVI_VALIDATION' using errcode = '22023', detail = 'feedback';
  end if;
  if p_order_again is not null then
    select o.event_id into v_event
      from public.feed_events e join public.tasting_posts t on t.event_id = e.id
      join public.tasting_orders o on o.event_id = e.id
      where e.ranking_id = p_ranking_id and e.actor_id = v_uid and t.owner_id = v_uid
        and t.kind = 'ranking' and not t.legacy_snapshot
      order by e.id desc limit 1 for key share of o;
    if not found then raise exception 'BEVI_STALE_TASTE' using errcode = '23505'; end if;
  end if;
  insert into public.ranking_preferences(ranking_id, reason, order_again, event_id)
    values (p_ranking_id, p_reason, p_order_again, v_event)
    on conflict (ranking_id) do update
      set reason = excluded.reason, order_again = excluded.order_again, event_id = excluded.event_id;
end;
$$;
alter function public.set_taste_feedback(uuid,uuid,text,boolean) owner to postgres;
revoke all on function public.set_taste_feedback(uuid,uuid,text,boolean) from public, anon;
grant execute on function public.set_taste_feedback(uuid,uuid,text,boolean) to authenticated;

-- Keep the original fields, aliases, visibility and fourteen-element Bev tuples.
-- The optional taste object carries only the caller's private inputs and visible features.
create or replace function public.get_prediction_snapshot()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
declare
  v_uid   uuid := auth.uid();
  v_adult boolean;
  v_tz    text;
  v_today date;
  v_enabled boolean;
begin
  if v_uid is null then
    raise exception 'BEVI_UNAUTHORIZED' using errcode = '42501';
  end if;
  select timezone into v_tz from public.profiles where id = v_uid;
  v_adult := public.viewer_is_adult();
  select taste_feedback_enabled into v_enabled from public.app_config;
  begin
    v_tz := coalesce(v_tz, 'UTC');
    v_today := (now() at time zone v_tz)::date;
  exception when invalid_parameter_value then
    v_tz := 'UTC';
    v_today := (now() at time zone 'UTC')::date;
  end;

  return (
    with ranked as (
      select r.user_id, r.bev_id, r.score::float8 as score, b.category_id, c.is_alcoholic
        from public.rankings r
        join public.bevs b on b.id = r.bev_id
        join public.categories c on c.id = b.category_id
    ),
    raters as (
      select distinct user_id from ranked
      union
      select v_uid
    ),
    aliases as (
      select user_id,
             case when user_id = v_uid then user_id::text
                  else 'u' || row_number() over (order by user_id) end as alias
        from raters
    ),
    visible as (
      select b.id, b.name, b.brand, b.flavor, b.category_id, b.price_tier, b.price_estimated,
             b.leaf_category_id, b.upc, b.source,
             coalesce(b.thumb_path, b.photo_path) as photo_path, c.is_alcoholic,
             coalesce(s.rating_count, 0) as rating_count, s.avg_score, s.score_stddev, s.bayes_score,
             (select bi.path from public.bev_icons bi where bi.bev_id = b.id) as icon_path
        from public.bevs b
        join public.categories c on c.id = b.category_id
        left join public.bev_stats s on s.bev_id = b.id
       where b.status = 'active'
         and (v_adult or not c.is_alcoholic)
    ),
    -- Ranking 1.11 only transfers preparation or perceived sweetness inside a
    -- category. Avoid sending profiles for unrelated parts of the catalog.
    taste_categories as (
      select r.category_id from ranked r where r.user_id = v_uid
      union
      select v.category_id from public.hidden_recommendations h
      join visible v on v.id = public.resolve_bev_id(h.bev_id)
      where h.user_id = v_uid and h.reason = 'too_sweet'
    )
    select jsonb_build_object(
      'generatedAt', now(),
      'viewer', jsonb_build_object(
        'id', v_uid,
        'timezone', v_tz,
        'canSeeAlcohol', v_adult,
        'rankingCount', (select count(*) from ranked where user_id = v_uid),
        'picks', coalesce((
          select jsonb_agg(p.category_id order by p.rank)
            from public.user_category_picks p
           where p.user_id = v_uid
        ), '[]'::jsonb)
      ),
      'taste', case when v_enabled then jsonb_build_object(
        -- Curated profiles only. A copied profile would manufacture evidence.
        -- Keep likely packaged products out of preparation suggestions.
        'profiles', coalesce((
          select jsonb_agg(jsonb_build_array(
            v.id, v.leaf_category_id,
            v.upc is null and v.name !~* '\m(bottled|canned|rtd)\M' and (
              v.category_id = 'boba' or
              (v.category_id in ('coffee', 'tea', 'smoothie') and (
                v.source = 'user' or lower(coalesce(v.brand, 'generic')) = 'generic'
                or coalesce(p.serve in ('hot','either'), false)
              ))
            ),
            p.base, p.carbonated, p.caffeine, p.sweetness, p.dairy, p.serve
          ) order by v.id)
          from visible v left join public.bev_flavor_profiles p on p.bev_id = v.id and p.source = 'catalog'
          where v.category_id in (select category_id from taste_categories)
            and (p.bev_id is not null or v.category_id in ('boba', 'coffee', 'tea', 'smoothie'))
        ), '[]'::jsonb),
        'orders', coalesce((
          select jsonb_agg(jsonb_build_array(r.bev_id, jsonb_strip_nulls(jsonb_build_object(
            'milk', o.preparation->'milk', 'sweetness', o.preparation->'sweetness', 'ice', o.preparation->'ice'
          )), f.order_again) order by r.bev_id)
          from public.rankings r join visible v on v.id = r.bev_id
          join public.feed_events e on e.ranking_id = r.id and e.actor_id = v_uid
          join public.tasting_posts t on t.event_id = e.id and t.owner_id = v_uid
          join public.tasting_orders o on o.event_id = e.id
          left join public.ranking_preferences f on f.ranking_id = r.id and f.event_id = e.id
          where r.user_id = v_uid and t.kind = 'ranking' and not t.legacy_snapshot
        ), '[]'::jsonb),
        'reasons', coalesce((
          select jsonb_agg(jsonb_build_array(x.bev_id, x.reason) order by x.bev_id)
          from (
            select r.bev_id, f.reason
            from public.rankings r join public.ranking_preferences f on f.ranking_id = r.id
            where r.user_id = v_uid and r.bucket = 1 and f.reason is not null
            union all
            select h.bev_id, h.reason from (
              select distinct on (resolved) resolved as bev_id, reason
              from (
                select public.resolve_bev_id(bev_id) as resolved, reason, created_at, bev_id
                from public.hidden_recommendations where user_id = v_uid and reason is not null
              ) h0 order by resolved, created_at desc, h0.bev_id
            ) h where not exists (select 1 from public.rankings r where r.user_id = v_uid and r.bev_id = h.bev_id)
          ) x join visible v on v.id = x.bev_id
        ), '[]'::jsonb),
        'seen', coalesce((
          select jsonb_agg(jsonb_build_array(x.bev_id, v_today - x.last_seen) order by x.bev_id)
          from (
            select i.bev_id, max((i.observed_at at time zone v_tz)::date) as last_seen
            from public.recommendation_requests q join public.recommendation_impressions i on i.request_id = q.id
            join visible v on v.id = i.bev_id
            -- Requests accept impressions for 90 days. Allow the seven full local days
            -- after that plus a timezone margin while bounding the indexed request scan.
            where q.user_id = v_uid and q.created_at >= now() - interval '99 days'
              and i.observed_at >= ((v_today - 7)::timestamp at time zone v_tz)
              and i.observed_at < (v_today::timestamp at time zone v_tz)
            group by i.bev_id
          ) x
        ), '[]'::jsonb)
      ) end,
      'global', jsonb_build_object(
        'n', (select count(*) from ranked),
        'mean', (select avg(score) from ranked),
        'stddev', (select stddev_pop(score) from ranked),
        'byCategoryMean', coalesce((
          select jsonb_object_agg(category_id, m)
            from (select category_id, avg(score) as m from ranked
                   where v_adult or not is_alcoholic group by category_id) x
        ), '{}'::jsonb)
      ),
      'users', coalesce((
        select jsonb_agg(jsonb_build_array(a.alias, x.n, x.mean, x.sd))
          from (select user_id, count(*) as n, avg(score) as mean, stddev_pop(score) as sd
                  from ranked group by user_id) x
          join aliases a on a.user_id = x.user_id
      ), '[]'::jsonb),
      'categoryStats', coalesce((
        select jsonb_agg(jsonb_build_array(a.alias, x.category_id, x.n, x.mean, x.sd))
          from (select user_id, category_id, count(*) as n, avg(score) as mean, stddev_pop(score) as sd
                  from ranked where v_adult or not is_alcoholic group by user_id, category_id) x
          join aliases a on a.user_id = x.user_id
      ), '[]'::jsonb),
      'bevs', coalesce((
        select jsonb_agg(jsonb_build_array(
                 id, name, brand, flavor, category_id, price_tier, price_estimated, photo_path,
                 is_alcoholic, rating_count, avg_score, score_stddev, bayes_score, icon_path))
          from visible
      ), '[]'::jsonb),
      'rankings', coalesce((
        select jsonb_agg(jsonb_build_array(a.alias, r.bev_id, r.score))
          from ranked r
          join aliases a on a.user_id = r.user_id
         where exists (select 1 from visible v where v.id = r.bev_id)
      ), '[]'::jsonb),
      -- S-21: every stored edge touching a Bev the caller ranked, both ends
      -- visible, all rows, in a fixed order.
      'edges', coalesce((
        select jsonb_agg(jsonb_build_array(e.src_bev_id, e.dst_bev_id, e.weight)
                         order by e.src_bev_id, e.dst_bev_id)
          from public.bev_edges e
         where (e.src_bev_id in (select bev_id from ranked where user_id = v_uid)
                or e.dst_bev_id in (select bev_id from ranked where user_id = v_uid))
           and exists (select 1 from visible v where v.id = e.src_bev_id)
           and exists (select 1 from visible v where v.id = e.dst_bev_id)
      ), '[]'::jsonb),
      -- Stage 4: the viewer's stored taste neighbours, aliased exactly as in
      -- `users` and `rankings`; no version filter (see the header).
      'userNeighbors', coalesce((
        select jsonb_agg(jsonb_build_array(a.alias, n.sim, n.common)
                         order by n.sim desc, n.neighbor_id)
          from public.user_neighbors n
          join aliases a on a.user_id = n.neighbor_id
         where n.user_id = v_uid
      ), '[]'::jsonb),
      -- A-16 (4): each visible Bev's graph signals as
      -- [bev_id, community_id, pagerank, bridge], in bev_id order; rounded to
      -- keep the payload small, no version filter (see the header).
      'bevGraph', coalesce((
        select jsonb_agg(jsonb_build_array(g.bev_id, g.community_id,
                                           round(g.pagerank::numeric, 8)::float8,
                                           round(g.bridge::numeric, 4)::float8)
                         order by g.bev_id)
          from public.bev_graph_stats g
         where exists (select 1 from visible v where v.id = g.bev_id)
      ), '[]'::jsonb)
    )
  );
end;
$$;

alter function public.get_prediction_snapshot() owner to postgres;
revoke execute on function public.get_prediction_snapshot() from public, anon;
grant execute on function public.get_prediction_snapshot() to authenticated;


update public.app_config set taste_feedback_enabled = true;
