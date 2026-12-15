begin;

-- #357. Additive reads: old clients keep their table reads. Invoker rights
-- retain the catalog/ranking RLS age gate and visibility rules.
create function public.list_my_rankings_search(
  p_query text default '', p_category_id text default null,
  p_bucket smallint default null, p_sort text default 'score',
  p_offset integer default 0, p_limit integer default 20
) returns setof jsonb language plpgsql stable security invoker
set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'BEVI_UNAUTHORIZED' using errcode = '42501'; end if;
  if length(coalesce(p_query, '')) > 200 then
    raise exception 'BEVI_VALIDATION' using errcode = '22023', detail = 'query';
  end if;
  if p_sort is null or p_sort not in ('score', 'recent', 'name') then
    raise exception 'BEVI_VALIDATION' using errcode = '22023', detail = 'sort';
  end if;
  return query
    select to_jsonb(r) || jsonb_build_object('bevs',
      to_jsonb(b) || jsonb_build_object('bev_stats', to_jsonb(s), 'bev_icons', to_jsonb(i)))
    from public.rankings r
    join public.bevs b on b.id = r.bev_id and (b.status = 'active' or (b.status = 'pending_photo' and b.created_by = auth.uid()))
    left join public.bev_stats s on s.bev_id = b.id
    left join public.bev_icons i on i.bev_id = b.id
    where r.user_id = auth.uid()
      and (p_bucket is null or r.bucket = p_bucket)
      and (p_category_id is null or b.category_id = p_category_id)
      and (coalesce(trim(p_query), '') = '' or
        strpos(lower(concat_ws(' ', b.name, b.brand, b.flavor)), lower(trim(p_query))) > 0)
    order by
      case when p_sort = 'score' then r.bucket end desc,
      case when p_sort = 'score' then r.position end asc,
      case when p_sort = 'recent' then r.ranked_at end desc,
      case when p_sort = 'name' then lower(b.name) end asc,
      r.id asc
    offset greatest(coalesce(p_offset, 0), 0)
    limit least(greatest(coalesce(p_limit, 20), 1), 51);
end;
$$;
revoke all on function public.list_my_rankings_search(text, text, smallint, text, integer, integer) from public, anon;
grant execute on function public.list_my_rankings_search(text, text, smallint, text, integer, integer) to authenticated;

create function public.list_want_to_try_search(
  p_query text default '', p_category_id text default null,
  p_offset integer default 0, p_limit integer default 20
) returns setof jsonb language plpgsql stable security invoker
set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'BEVI_UNAUTHORIZED' using errcode = '42501'; end if;
  if length(coalesce(p_query, '')) > 200 then
    raise exception 'BEVI_VALIDATION' using errcode = '22023', detail = 'query';
  end if;
  return query
    select jsonb_build_object('created_at', w.created_at, 'source_user_id', w.source_user_id,
      'bevs', to_jsonb(b) || jsonb_build_object('bev_stats', to_jsonb(s), 'bev_icons', to_jsonb(i)))
    from public.want_to_try w
    join public.bevs b on b.id = w.bev_id and (b.status = 'active' or (b.status = 'pending_photo' and b.created_by = auth.uid()))
    left join public.bev_stats s on s.bev_id = b.id
    left join public.bev_icons i on i.bev_id = b.id
    where w.user_id = auth.uid()
      and (p_category_id is null or b.category_id = p_category_id)
      and (coalesce(trim(p_query), '') = '' or
        strpos(lower(concat_ws(' ', b.name, b.brand, b.flavor)), lower(trim(p_query))) > 0)
    order by w.created_at desc, w.bev_id asc
    offset greatest(coalesce(p_offset, 0), 0)
    limit least(greatest(coalesce(p_limit, 20), 1), 51);
end;
$$;
revoke all on function public.list_want_to_try_search(text, text, integer, integer) from public, anon;
grant execute on function public.list_want_to_try_search(text, text, integer, integer) to authenticated;

commit;
