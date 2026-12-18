set local lock_timeout = '5s';

-- Do not route traffic until the matching Edge Function has passed its smoke checks.
alter table public.app_config add column server_predictions_enabled boolean not null default false;
alter table public.app_config add column prediction_generation bigint not null default 0;

-- Small on purpose. No other accounts, taste answers or rating history here.
create function public.get_prediction_route(p_expected_user_id uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare viewer uuid := auth.uid();
begin
  if viewer is null or viewer is distinct from p_expected_user_id
      or not exists (select 1 from public.profiles where id=viewer) then
    raise exception 'BEVI_UNAUTHORIZED' using errcode='42501';
  end if;
  return jsonb_build_object(
    'viewerId',viewer,'generatedAt',now(),
    'enabled',coalesce((select server_predictions_enabled from public.app_config),false),
    'rankingCount',(select count(*) from public.rankings r where r.user_id=viewer),
    'hiddenCount',cardinality(public.get_hidden_recommendations()));
end;
$$;

-- Never trust cached eligibility. The Edge Function checks the caller's JWT on
-- every request and rechecks membership of every returned id before serving.
-- Version personal inputs immediately. Shared popularity and graph changes may
-- age for the short worker TTL, or operators can bump prediction_generation.
create function public.get_prediction_stamp(p_expected_user_id uuid,p_ids uuid[] default '{}')
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  route jsonb := public.get_prediction_route(p_expected_user_id);
  viewer uuid := auth.uid();
  adult boolean := public.viewer_is_adult();
  hidden uuid[];
  zone_name text;
  today date;
  version_inputs jsonb;
  visible boolean;
begin
  if p_ids is null or cardinality(p_ids)>100 or coalesce(array_ndims(p_ids),1)<>1 then
    raise exception 'BEVI_VALIDATION' using errcode='22023',detail='ids';
  end if;
  if (route->>'enabled')::boolean is not true then return route; end if;
  select coalesce(timezone,'UTC') into zone_name from public.profiles where id=viewer;
  begin
    today := (now() at time zone zone_name)::date;
  exception when invalid_parameter_value then
    zone_name := 'UTC';
    today := (now() at time zone 'UTC')::date;
  end;
  select coalesce(array_agg(id order by id),'{}') into hidden from unnest(public.get_hidden_recommendations()) id;
  select not exists (
    select 1 from unnest(p_ids) i where not exists (
      select 1 from public.bevs b join public.categories c on c.id=b.category_id
      where b.id=i and b.status='active' and (adult or not c.is_alcoholic)
        and not (b.id=any(hidden))
        and not exists(select 1 from public.rankings r where r.user_id=viewer and r.bev_id=b.id)
    )
  ) into visible;
  version_inputs := jsonb_build_array(
    viewer,zone_name,today,adult,hidden,
    (select jsonb_build_array(prediction_generation,taste_feedback_enabled) from public.app_config),
    (select jsonb_agg(category_id order by rank) from public.user_category_picks where user_id=viewer),
    (select jsonb_agg(jsonb_build_array(r.id,r.bev_id,r.score,r.bucket,f.reason,f.order_again,
        o.event_id,o.preparation->'sweetness',o.preparation->'milk',o.preparation->'ice') order by r.id)
       from public.rankings r left join public.ranking_preferences f on f.ranking_id=r.id
       left join public.feed_events e on e.ranking_id=r.id and e.actor_id=viewer
       left join public.tasting_orders o on o.event_id=e.id where r.user_id=viewer),
    (select jsonb_agg(jsonb_build_array(h.bev_id,h.reason,h.created_at) order by h.bev_id)
       from public.hidden_recommendations h where h.user_id=viewer),
    (select max(i.observed_at) from public.recommendation_requests q
       join public.recommendation_impressions i on i.request_id=q.id
       where q.user_id=viewer and q.created_at>=now()-interval '99 days'
         and i.observed_at>=((today-7)::timestamp at time zone zone_name)
         and i.observed_at<(today::timestamp at time zone zone_name))
  );
  return route||jsonb_build_object('revision',encode(sha256(convert_to(version_inputs::text,'UTF8')),'hex'),
    'hidden',hidden,'visible',visible);
end;
$$;

-- Admission controls for uncached computations. This path uses only the
-- caller's ordinary authenticated privileges, including the snapshot age gate.
create function public.get_served_prediction_input(p_expected_user_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  if (public.get_prediction_route(p_expected_user_id)->>'enabled')::boolean is not true then
    return null;
  end if;
  perform public.assert_rate('served_prediction',90,interval '1 minute');
  return public.get_prediction_snapshot();
end;
$$;

revoke all on function public.get_prediction_route(uuid),public.get_prediction_stamp(uuid,uuid[]),
  public.get_served_prediction_input(uuid) from public,anon;
grant execute on function public.get_prediction_route(uuid),public.get_prediction_stamp(uuid,uuid[]),
  public.get_served_prediction_input(uuid) to authenticated;
notify pgrst, 'reload schema';
