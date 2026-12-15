begin;

-- #389, contract 3.24: page the complete relevance-ordered match set in SQL,
-- before PostgREST's max_rows applies. Keep the installed clients' search_bevs
-- signature and columns untouched; both entry points use the same matcher.
create function public.search_bevs_page(
  p_query text,
  p_category_id text default null,
  p_offset integer default 0,
  p_limit integer default 20
)
returns table (
  id uuid, name text, brand text, flavor text, category_id text,
  photo_path text, thumb_path text, price_tier smallint, price_estimated boolean,
  rating_count integer, avg_score numeric(4,2), bayes_score numeric(4,2), icon_path text,
  is_ranked boolean, in_want_to_try boolean
)
language plpgsql stable security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_query text := lower(btrim(regexp_replace(coalesce(p_query, ''), '\s+', ' ', 'g')));
  -- The API's public page maximum is 50, plus one row for lookahead.
  v_limit integer := greatest(1, least(coalesce(p_limit, 20), 51));
begin
  if v_uid is null then
    raise exception using errcode = '42501', message = 'BEVI_UNAUTHORIZED';
  end if;
  if char_length(v_query) > 200 or p_offset is null or p_offset < 0 then
    raise exception using errcode = '22023', message = 'BEVI_VALIDATION';
  end if;
  return query
  with page as materialized (
    select b.*
      -- The legacy matcher needs only this page's prefix. An unlimited call
      -- would materialize every matched summary/icon even for the first page.
      -- This is an internal SQL limit, so pages beyond REST max_rows still work.
      from public.search_bevs(v_query, p_category_id,
        least(p_offset::bigint + v_limit, 2147483647)::integer) with ordinality b
     order by b.ordinality
     offset p_offset limit v_limit
  )
  select p.id, p.name, p.brand, p.flavor, p.category_id,
         p.photo_path, p.thumb_path, p.price_tier, p.price_estimated,
         p.rating_count, p.avg_score, p.bayes_score, p.icon_path,
         exists(select 1 from public.rankings r where r.user_id = v_uid and r.bev_id = p.id),
         exists(select 1 from public.want_to_try w where w.user_id = v_uid and w.bev_id = p.id)
    from page p
   order by p.ordinality;
end;
$$;

alter function public.search_bevs_page(text, text, integer, integer) owner to postgres;
revoke execute on function public.search_bevs_page(text, text, integer, integer) from public, anon;
grant execute on function public.search_bevs_page(text, text, integer, integer) to authenticated;
comment on function public.search_bevs_page(text, text, integer, integer) is
  'Relevance-ordered live catalog pages with caller-only saved/ranked flags. Offsets are not a snapshot; clients deduplicate IDs and restart on refresh. Max 51 rows including API lookahead.';

-- Summary-only surfaces (Popular, for example) need one batch read, never a
-- full detail/graph/nutrition read for each visible row. Omit inaccessible IDs.
create function public.get_bev_viewer_states(p_bev_ids uuid[])
returns table (bev_id uuid, is_ranked boolean, in_want_to_try boolean)
language plpgsql stable security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception using errcode = '42501', message = 'BEVI_UNAUTHORIZED';
  end if;
  if p_bev_ids is null or array_position(p_bev_ids, null) is not null
     or (select count(distinct x) from unnest(p_bev_ids) x) > 50 then
    raise exception using errcode = '22023', message = 'BEVI_VALIDATION';
  end if;
  return query
  with requested as (
    select x.id, min(x.n) as n from unnest(p_bev_ids) with ordinality x(id, n) group by x.id
  )
  select b.id,
         exists(select 1 from public.rankings r where r.user_id = v_uid and r.bev_id = b.id),
         exists(select 1 from public.want_to_try w where w.user_id = v_uid and w.bev_id = b.id)
    from requested x
    join public.bevs b on b.id = x.id and b.status = 'active'
    join public.categories c on c.id = b.category_id
   where not c.is_alcoholic or public.viewer_is_adult()
   order by x.n;
end;
$$;

alter function public.get_bev_viewer_states(uuid[]) owner to postgres;
revoke execute on function public.get_bev_viewer_states(uuid[]) from public, anon;
grant execute on function public.get_bev_viewer_states(uuid[]) to authenticated;

commit;
