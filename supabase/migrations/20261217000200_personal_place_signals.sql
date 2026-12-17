set local lock_timeout = '5s';

-- The same exact, visible menu matches power both foreground pins and the
-- background read. A visit or a similar store name is not a menu listing.
create view private.visible_saved_menu as
  select vb.venue_id, b.id as bev_id, w.created_at,
         jsonb_build_object('bevId', b.id, 'name', b.name, 'brand', b.brand) as drink
    from public.want_to_try w
    join public.venue_bevs vb on vb.bev_id = w.bev_id
    join public.venues v on v.id = vb.venue_id and v.status = 'active'
    join public.bevs b on b.id = vb.bev_id and b.status = 'active'
    join public.categories c on c.id = b.category_id
   where w.user_id = (select auth.uid())
     and (not c.is_alcoholic or (select public.viewer_is_adult()))
     and not exists (select 1 from public.rankings r where r.user_id = w.user_id and r.bev_id = w.bev_id);
alter view private.visible_saved_menu owner to postgres;
revoke all on private.visible_saved_menu from public, anon, authenticated;

-- Keep the saved-only lookup small. No location is stored, and no social data,
-- recommendation tracking or prediction snapshot is required. The 100 m
-- margin covers rounding the center to three decimals before leaving the phone.
-- Registration can run at night. A temporary closure must not prevent a
-- region from being armed. Ordinary reads always respect known closures.
create function public.nearby_saved_venues(
  p_lat double precision, p_lng double precision, p_for_monitoring boolean default false
)
returns table(venue jsonb, distance_m integer, saved_count integer, saved jsonb)
language plpgsql stable security definer set search_path = public, extensions as $$
declare
  search_box box;
begin
  if auth.uid() is null then raise exception 'BEVI_UNAUTHORIZED' using errcode = '42501'; end if;
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    raise exception 'BEVI_VALIDATION' using errcode = '22023', detail = 'position';
  end if;
  -- A constant box allows the active-venue GiST index even on a generic
  -- query plan. Use a latitude strip near the poles or across the date line.
  search_box := case when abs(p_lat) <= 80 and abs(p_lng) <= 179.8
    then box(point(p_lng - 0.12, p_lat - 0.02), point(p_lng + 0.12, p_lat + 0.02))
    else box(point(-180, p_lat - 0.02), point(180, p_lat + 0.02)) end;
  return query
  with nearby as materialized (
    select v.id, private.distance_m(p_lat, p_lng, v.lat, v.lng) as metres
      from public.venues v
     where v.status = 'active' and v.place_type in ('cafe','store')
       and v.geo <@ search_box
       and private.distance_m(p_lat, p_lng, v.lat, v.lng) <= 2100
       and (p_for_monitoring is true or not v.hours_known or public.venue_open_at(v.hours_osm, now()) is not false)
  ), matches as (
    select m.*, row_number() over (partition by m.venue_id order by m.created_at desc, m.bev_id) as pos
      from private.visible_saved_menu m join nearby n on n.id = m.venue_id
  ), menus as (
    select m.venue_id, count(*)::int as total,
           jsonb_agg(m.drink order by m.pos) filter (where m.pos <= 3) as sample
      from matches m group by m.venue_id
  )
  select private.venue_json(v), round(n.metres)::int, s.total, s.sample
    from menus s join nearby n on n.id = s.venue_id join public.venues v on v.id = n.id
   order by n.metres, v.id limit 50;
end;
$$;

-- Up to one hundred actual branch ids per call. Return only a small candidate
-- sample for the existing on-device ranking engine. The saved count and the
-- number of distinct followed people are computed before any sampling.
create function public.venue_highlights(p_venue_ids uuid[])
returns table (
  venue_id uuid, saved_count integer, saved jsonb, friend_count integer,
  friend_favorite jsonb, candidate_ids uuid[]
)
language plpgsql stable security definer set search_path = public, extensions as $$
declare
  uid uuid := auth.uid();
  adult boolean;
  hidden uuid[];
begin
  if uid is null then raise exception 'BEVI_UNAUTHORIZED' using errcode = '42501'; end if;
  if p_venue_ids is null or cardinality(p_venue_ids) > 100 or coalesce(array_ndims(p_venue_ids),1) <> 1 then
    raise exception 'BEVI_VALIDATION' using errcode = '22023', detail = 'venueIds';
  end if;
  if cardinality(p_venue_ids) = 0 then return; end if;
  adult := public.viewer_is_adult();
  hidden := public.get_hidden_recommendations();

  return query
  with requested as materialized (
    select v.id from public.venues v where v.id = any(p_venue_ids) and v.status = 'active'
  ), matches as (
    select m.*, row_number() over (partition by m.venue_id order by m.created_at desc, m.bev_id) as pos
      from private.visible_saved_menu m join requested q on q.id = m.venue_id
  ), menus as (
    select m.venue_id, count(*)::int as total,
           jsonb_agg(m.drink order by m.pos) filter (where m.pos <= 3) as sample
      from matches m group by m.venue_id
  ), loved as materialized (
    select l.venue_id, l.user_id, l.bev_id, l.ranked_at
      from requested q
      join private.visible_bev_locations l on l.venue_id = q.id
      join public.follows f on f.follower_id = uid and f.followee_id = l.user_id
      join public.rankings r on r.id = l.ranking_id and r.bucket = 3
  ), people as (
    select l.venue_id, count(distinct l.user_id)::int as total from loved l group by l.venue_id
  ), favorite as (
    select distinct on (l.venue_id) l.venue_id, l.bev_id
      from loved l group by l.venue_id, l.bev_id
     order by l.venue_id, count(*) desc, max(l.ranked_at) desc, l.bev_id
  ), candidates as (
    select q.id as venue_id, array(
      select b.id from public.venue_bevs vb
        join public.bevs b on b.id = vb.bev_id and b.status = 'active'
        join public.categories c on c.id = b.category_id
        left join public.bev_stats s on s.bev_id = b.id
        left join public.want_to_try w on w.bev_id = b.id and w.user_id = uid
       where vb.venue_id = q.id and (not c.is_alcoholic or adult)
         and not (b.id = any(hidden))
         and not exists (select 1 from public.rankings r where r.user_id = uid and r.bev_id = b.id)
       order by w.created_at desc nulls last, s.rating_count desc nulls last, b.id limit 12
    ) as ids from requested q
  )
  select a.venue_id, coalesce(m.total, 0), coalesce(m.sample, '[]'), coalesce(p.total, 0),
         case when b.id is not null then jsonb_build_object('bevId', b.id, 'name', b.name, 'brand', b.brand) end,
         a.ids
    from candidates a
    left join menus m on m.venue_id = a.venue_id
    left join people p on p.venue_id = a.venue_id
    left join favorite f on f.venue_id = a.venue_id
    left join public.bevs b on b.id = f.bev_id
   where m.total > 0 or p.total > 0 or cardinality(a.ids) > 0
   order by a.venue_id;
end;
$$;

alter function public.nearby_saved_venues(double precision,double precision,boolean) owner to postgres;
alter function public.venue_highlights(uuid[]) owner to postgres;
revoke all on function public.nearby_saved_venues(double precision,double precision,boolean),
  public.venue_highlights(uuid[]) from public, anon;
grant execute on function public.nearby_saved_venues(double precision,double precision,boolean),
  public.venue_highlights(uuid[]) to authenticated;

alter table public.app_config add column venue_highlights_enabled boolean not null default false;
update public.app_config set venue_highlights_enabled = true;
notify pgrst, 'reload schema';
