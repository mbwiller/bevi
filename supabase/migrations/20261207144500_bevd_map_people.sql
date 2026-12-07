-- Append visible people to each map pin. Old clients keep reading the same four columns.
-- PostgreSQL requires recreation for an added OUT column. The migration runner applies this
-- whole file in one transaction, so the original signature is never absent between requests.

drop function public.bevd_map(text);

create function public.bevd_map(p_scope text default 'all')
returns table (
  venue      jsonb,
  bev_count  integer,
  mine_count integer,
  latest_at  timestamptz,
  people     jsonb
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'BEVI_UNAUTHORIZED' using errcode = '42501';
  end if;

  if p_scope is null or p_scope not in ('mine', 'friends', 'all') then
    raise exception 'BEVI_VALIDATION' using errcode = '22023', detail = 'scope';
  end if;

  return query
  with scoped as (
    select l.*
      from private.visible_bev_locations l
     where (p_scope in ('mine', 'all') and l.user_id = v_uid)
        or (p_scope in ('friends', 'all')
            and l.user_id in (select f.followee_id from public.follows f where f.follower_id = v_uid))
  ),
  agg as (
    select s.venue_id,
           count(*)::integer as bev_count,
           (count(*) filter (where s.user_id = v_uid))::integer as mine_count,
           max(s.ranked_at) as latest_at
      from scoped s
     group by s.venue_id
  ),
  person_latest as (
    select s.venue_id, s.user_id, max(s.ranked_at) as latest_at
      from scoped s
     where s.user_id <> v_uid
     group by s.venue_id, s.user_id
  ),
  ordered_people as (
    select p.*, row_number() over (partition by p.venue_id order by p.latest_at desc, p.user_id asc) as position
      from person_latest p
  ),
  pin_people as (
    select o.venue_id,
           jsonb_agg(jsonb_build_object('id', p.id, 'handle', p.handle, 'avatar_path', p.avatar_path)
                     order by o.latest_at desc, o.user_id asc) as people
      from ordered_people o
      join public.profiles p on p.id = o.user_id
     where o.position <= 3
     group by o.venue_id
  )
  select private.venue_json(v), a.bev_count, a.mine_count, a.latest_at, coalesce(p.people, '[]'::jsonb)
    from agg a
    join public.venues v on v.id = a.venue_id
    left join pin_people p on p.venue_id = a.venue_id
   order by a.latest_at desc, v.id asc
   limit 1000;
end;
$$;

alter function public.bevd_map(text) owner to postgres;
revoke execute on function public.bevd_map(text) from public, anon;
grant execute on function public.bevd_map(text) to authenticated;

comment on function public.bevd_map(text) is
  'One row per visible venue in scope, with unchanged ranking counts and up to three other people by their newest visible ranking there.';
