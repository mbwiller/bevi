-- Add the caller's ordered category picks to personal prediction context.
-- Existing fields, visibility, aliases, signature and grants remain identical.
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
begin
  if v_uid is null then
    raise exception 'BEVI_UNAUTHORIZED' using errcode = '42501';
  end if;
  select timezone into v_tz from public.profiles where id = v_uid;
  v_adult := public.viewer_is_adult();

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
             coalesce(b.thumb_path, b.photo_path) as photo_path, c.is_alcoholic,
             coalesce(s.rating_count, 0) as rating_count, s.avg_score, s.score_stddev, s.bayes_score,
             (select bi.path from public.bev_icons bi where bi.bev_id = b.id) as icon_path
        from public.bevs b
        join public.categories c on c.id = b.category_id
        left join public.bev_stats s on s.bev_id = b.id
       where b.status = 'active'
         and (v_adult or not c.is_alcoholic)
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

