begin;

-- #360: comparison is evidence from actual rankings, not a new similarity score.
create function public.compare_tastes(p_user_id uuid, p_offset integer default 0, p_limit integer default 20)
returns jsonb language plpgsql stable security invoker set search_path = public as $$
declare v_result jsonb;
begin
  if auth.uid() is null then raise exception 'BEVI_UNAUTHORIZED' using errcode = '42501'; end if;
  if not exists (select 1 from public.profiles_view p where p.id = p_user_id) then
    raise exception 'BEVI_NOT_FOUND' using errcode = 'P0002';
  end if;
  with common as materialized (
    select b.id, lower(b.name) as name,
      case when m.bucket = 3 and t.bucket = 3 then 0
           when (m.bucket = 3 and t.bucket = 1) or (m.bucket = 1 and t.bucket = 3) then 1 else 2 end as priority,
      jsonb_build_object('bev', to_jsonb(b) || jsonb_build_object('bev_stats', to_jsonb(s), 'bev_icons', to_jsonb(i)),
        'mine', jsonb_build_object('bucket', m.bucket, 'score', m.score),
        'theirs', jsonb_build_object('bucket', t.bucket, 'score', t.score),
        'kind', case when m.bucket = 3 and t.bucket = 3 then 'shared_favourite'
           when (m.bucket = 3 and t.bucket = 1) or (m.bucket = 1 and t.bucket = 3) then 'disagreement' else 'other' end) as item
    from public.rankings m join public.rankings t on t.bev_id = m.bev_id and t.user_id = p_user_id
    join public.bevs b on b.id = m.bev_id and b.status = 'active'
    left join public.bev_stats s on s.bev_id = b.id
    left join public.bev_icons i on i.bev_id = b.id
    where m.user_id = auth.uid()
  ), page_rows as (
    select * from common order by priority, name, id
    offset greatest(coalesce(p_offset, 0), 0) limit least(greatest(coalesce(p_limit, 20), 1), 51)
  )
  select jsonb_build_object('overlap', (select count(*) from common),
    'items', coalesce((select jsonb_agg(item order by priority, name, id) from page_rows), '[]'::jsonb)) into v_result;
  return v_result;
end;
$$;
revoke all on function public.compare_tastes(uuid,integer,integer) from public, anon;
grant execute on function public.compare_tastes(uuid,integer,integer) to authenticated;

commit;
