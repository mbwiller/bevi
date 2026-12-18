set local lock_timeout = '5s';

alter table public.app_config add column local_picks_enabled boolean not null default false;
update public.app_config set local_picks_enabled=true;

-- This supports an existing place sheet even when location permission is off.
-- Keep ranked and saved entries here. A report can concern either one.
create function public.get_menu_evidence(p_venue_id uuid)
returns table(bev_id uuid,source text,verified_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
declare adult boolean;
begin
  if auth.uid() is null then raise exception 'BEVI_UNAUTHORIZED' using errcode='42501'; end if;
  if not exists (select from public.app_config where local_picks_enabled) then return; end if;
  adult := public.viewer_is_adult();
  return query
    select m.bev_id,m.source,case when m.verified_at<=now() then m.verified_at end
      from public.venue_bevs m
      join public.venues v on v.id=m.venue_id and v.status='active'
      join public.bevs b on b.id=m.bev_id and b.status='active'
      join public.categories c on c.id=b.category_id
     where m.venue_id=p_venue_id and (adult or (not c.is_alcoholic and v.place_type not in ('bar','liquor')))
     order by m.bev_id limit 500;
end;
$$;

-- No write, location history, or implied availability. Candidates are an
-- advisory preference order. A branch listing is required for every result.
create function public.nearby_drink_picks(
  p_lat double precision, p_lng double precision, p_candidate_ids uuid[] default '{}'
) returns table (
  venue jsonb,bev jsonb,source text,verified_at timestamptz,distance_m integer,
  open_now boolean,saved boolean,friend_loves integer,caffeine smallint
) language plpgsql stable security definer set search_path='' as $$
declare
  viewer uuid := auth.uid();
  adult boolean;
  hidden uuid[];
  search_box box;
begin
  if viewer is null then raise exception 'BEVI_UNAUTHORIZED' using errcode='42501'; end if;
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180
    or p_candidate_ids is null or cardinality(p_candidate_ids)>50 or coalesce(array_ndims(p_candidate_ids),1)<>1 then
    raise exception 'BEVI_VALIDATION' using errcode='22023';
  end if;
  if not exists (select from public.app_config where local_picks_enabled) then return; end if;
  adult := public.viewer_is_adult();
  hidden := public.get_hidden_recommendations();
  -- Same GiST prefilter and date-line handling as nearby_saved_venues.
  search_box := case when abs(p_lat)<=80 and abs(p_lng)<=179.8
    then box(point(p_lng-.12,p_lat-.02),point(p_lng+.12,p_lat+.02))
    else box(point(-180,p_lat-.02),point(180,p_lat+.02)) end;

  return query
  with nearby as materialized (
    select v.id, private.distance_m(p_lat,p_lng,v.lat,v.lng) as metres,
      -- The existing hours parser assumes America/New_York. No timezone guesses.
      case when v.hours_known and v.lat between 40.477 and 40.918 and v.lng between -74.260 and -73.700
        then public.venue_open_at(v.hours_osm,now()) end as is_open
      from public.venues v
     where v.status='active' and v.geo <@ search_box and (adult or v.place_type not in ('bar','liquor'))
       and private.distance_m(p_lat,p_lng,v.lat,v.lng)<=2000
  ), loved as (
    select l.venue_id,l.bev_id,count(distinct l.user_id)::int as people
      from nearby n join private.visible_bev_locations l on l.venue_id=n.id
      join public.follows f on f.follower_id=viewer and f.followee_id=l.user_id
      join public.rankings r on r.id=l.ranking_id and r.bucket=3
     where n.is_open is not false
     group by l.venue_id,l.bev_id
  ), matches as (
    select n.id as venue_id,n.metres,n.is_open,m.bev_id,m.source as provenance,
      case when m.verified_at<=now() then m.verified_at end as checked,
      w.bev_id is not null as is_saved,coalesce(l.people,0) as friends,
      array_position(p_candidate_ids,b.id) as preference,s.rating_count,
      m.source='menu' and coalesce(m.verified_at between now()-interval '90 days' and now(),false) as recent
    from nearby n
    join public.venue_bevs m on m.venue_id=n.id
    join public.bevs b on b.id=m.bev_id and b.status='active'
    join public.categories c on c.id=b.category_id
    left join public.bev_stats s on s.bev_id=b.id
    left join loved l on l.venue_id=n.id and l.bev_id=b.id
    left join public.want_to_try w on w.bev_id=b.id and w.user_id=viewer
    where n.is_open is not false and (not c.is_alcoholic or adult) and not (b.id=any(hidden))
      and not exists (select from public.rankings r where r.user_id=viewer and r.bev_id=b.id)
  ), branches as (
    -- Prefer a checked menu, then evidence from followed people at this
    -- exact branch. A chain's many pins cannot crowd out other drinks.
    select distinct on (m.bev_id) m.* from matches m
      order by m.bev_id,m.recent desc,m.friends desc,m.is_open desc nulls last,m.metres,m.venue_id
  ), picks as materialized (
    select b.*,row_number() over (order by b.is_saved desc,b.friends desc,b.preference nulls last,
      b.recent desc,b.is_open desc nulls last,b.metres,b.rating_count desc nulls last,b.bev_id) as pos
      from branches b order by pos limit 20
  )
  select private.venue_json(v)||jsonb_build_object('hours_known',p.is_open is not null),
    jsonb_build_object('id',b.id,'name',b.name,'brand',b.brand,'flavor',b.flavor,
      'category_id',b.category_id,'photo_path',coalesce(b.thumb_path,b.photo_path),'price_tier',b.price_tier,
      'price_estimated',b.price_estimated,'icon_path',i.path,
      'bev_stats',jsonb_build_object('rating_count',coalesce(p.rating_count,0),'bayes_score',s.bayes_score)),
    p.provenance,p.checked,round(p.metres)::int,p.is_open,p.is_saved,p.friends,f.caffeine::smallint
    from picks p join public.venues v on v.id=p.venue_id join public.bevs b on b.id=p.bev_id
    left join public.bev_icons i on i.bev_id=b.id
    left join public.bev_stats s on s.bev_id=b.id
    left join public.bev_flavor_profiles f on f.bev_id=b.id and f.source='catalog'
   order by p.pos;
end;
$$;
alter function public.get_menu_evidence(uuid) owner to postgres;
alter function public.nearby_drink_picks(double precision,double precision,uuid[]) owner to postgres;
revoke all on function public.get_menu_evidence(uuid),public.nearby_drink_picks(double precision,double precision,uuid[])
  from public,anon;
grant execute on function public.get_menu_evidence(uuid),public.nearby_drink_picks(double precision,double precision,uuid[])
  to authenticated;
notify pgrst, 'reload schema';
