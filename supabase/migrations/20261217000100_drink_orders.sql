set local lock_timeout = '5s';

-- Structured order fields are bounded even for callers outside the app. Never
-- coerce unknown fields, an invalid percentage, or a malformed value to plain.
create function private.valid_drink_order(p_order jsonb) returns boolean
language plpgsql immutable set search_path = public, extensions as $$
declare
  field text;
  val jsonb;
  content text;
  max_chars int;
begin
  if p_order is null or jsonb_typeof(p_order) <> 'object' then return false; end if;
  for field, val in select key, value from jsonb_each(p_order) loop
    content := val #>> '{}';
    if field = 'sweetness' then
      if jsonb_typeof(val) <> 'number' then return false; end if;
      if content::numeric not between 0 and 100 or trunc(content::numeric) <> content::numeric then
        return false;
      end if;
    elsif field = 'ice' then
      if jsonb_typeof(val) <> 'string' or content not in ('none','light','regular','extra') then
        return false;
      end if;
    else
      max_chars := case field when 'milk' then 40 when 'size' then 24
        when 'toppings' then 80 when 'extras' then 100 end;
      if max_chars is null or jsonb_typeof(val) <> 'string'
        or char_length(content) not between 1 and max_chars
        or content ~ U&'[\0001-\001f\007f-\009f\2028\2029]'
        or content <> btrim(content, U&' \00a0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200a\2028\2029\202f\205f\3000\feff')
      then return false; end if;
    end if;
  end loop;
  return true;
end;
$$;
alter function private.valid_drink_order(jsonb) owner to postgres;
revoke all on function private.valid_drink_order(jsonb) from public, anon, authenticated;

-- Sparse post data. No hot-table rewrite or backfill, and no mutable link from
-- a published order to an account's private presets.
create table public.tasting_orders (
  event_id bigint primary key references public.tasting_posts(event_id) on delete cascade,
  preparation jsonb not null check (private.valid_drink_order(preparation) and preparation <> '{}')
);
create table public.drink_usuals (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  bev_id uuid not null references public.bevs(id) on delete cascade,
  preparation jsonb not null check (private.valid_drink_order(preparation)),
  revision integer not null default 1 check (revision > 0),
  updated_at timestamptz not null default now(),
  unique (owner_id, bev_id, preparation)
);
create index drink_usuals_bev_idx on public.drink_usuals(bev_id);
alter table public.tasting_orders enable row level security;
alter table public.drink_usuals enable row level security;
-- The post RPCs apply the visibility, age and block checks before shaping
-- a post. No separate read surface for post contents or private preparations.
create policy tasting_orders_rpc_only on public.tasting_orders for select to authenticated using (false);
create policy usuals_owner_only on public.drink_usuals for select to authenticated using (owner_id = auth.uid());
revoke all on public.tasting_orders, public.drink_usuals from public, anon, authenticated;

create or replace function private.tasting_json(t public.tasting_posts) returns jsonb
language sql stable security definer set search_path = public, extensions as $$
  select jsonb_build_object(
    'id', t.event_id::text, 'bevId', e.bev_id, 'kind', t.kind, 'occurredAt', t.occurred_at,
    'note', t.note, 'score', t.score, 'bucket', t.bucket,
    'venue', case when v.id is not null then private.venue_json(v) end,
    'photoPaths', t.photo_paths, 'legacySnapshot', t.legacy_snapshot
  ) || case when o.event_id is null then '{}'::jsonb else jsonb_build_object('order', o.preparation) end
  from public.feed_events e
  left join public.venues v on v.id = t.venue_id and v.status = 'active'
  left join public.tasting_orders o on o.event_id = t.event_id
  where e.id = t.event_id;
$$;
alter function private.tasting_json(public.tasting_posts) owner to postgres;
revoke all on function private.tasting_json(public.tasting_posts) from public, anon, authenticated;

create function public.log_tasting_with_order(
  p_bev_id uuid, p_request_id text, p_order jsonb, p_note text default null,
  p_venue_id uuid default null, p_photo_paths text[] default '{}', p_occurred_at timestamptz default null
) returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare
  uid uuid := auth.uid();
  result jsonb;
  prior public.tasting_posts;
begin
  if uid is null then raise exception 'BEVI_UNAUTHORIZED' using errcode = '42501'; end if;
  if not private.valid_drink_order(p_order) or p_order = '{}'
     or not exists (select 1 from public.profiles where id = uid and onboarded) then
    raise exception 'BEVI_VALIDATION' using errcode = '22023', detail = 'order';
  end if;
  if p_request_id is null or p_request_id !~ '^[A-Za-z0-9-]{8,80}$' then
    raise exception 'BEVI_VALIDATION' using errcode = '22023', detail = 'requestId';
  end if;

  -- Serialize with both flavors of log_tasting. A retry must never turn a
  -- previously plain post into a customized one or overwrite another order.
  perform pg_advisory_xact_lock(hashtextextended('tasting:' || uid || ':' || p_request_id, 0));
  select * into prior from public.tasting_posts where owner_id = uid and request_id = p_request_id;
  if found then
    result := private.tasting_json(prior);
    if (result->'order') is distinct from p_order
       or (result->>'bevId')::uuid is distinct from public.resolve_bev_id(p_bev_id) then
      raise exception 'BEVI_STALE_TASTING' using errcode = '23505';
    end if;
    return result;
  end if;
  perform private.assert_ranking_post_photos(p_photo_paths);
  result := public.log_tasting(p_bev_id, p_request_id, p_note, p_venue_id, p_photo_paths, p_occurred_at);
  insert into public.tasting_orders(event_id, preparation) values ((result->>'id')::bigint, p_order);
  return result || jsonb_build_object('order', p_order);
end;
$$;

-- Delegate placement, comparison validation, location and media reservations
-- to the shipped RPCs. A missing post rolls back the entire ranking.
create function public.rank_with_order(
  p_bev_id uuid, p_bucket smallint, p_insert_index integer, p_expected_bucket_size integer,
  p_order jsonb, p_rerank boolean, p_photo_paths text[] default '{}', p_comparisons jsonb default '[]',
  p_note text default null, p_venue_id uuid default null, p_update_venue boolean default false
) returns table(ranking public.rankings, bucket_size integer)
language plpgsql security definer set search_path = public, extensions as $$
declare
  uid uuid := auth.uid();
  result record;
  saved public.rankings;
begin
  if uid is null then raise exception 'BEVI_UNAUTHORIZED' using errcode = '42501'; end if;
  if p_rerank is null or not private.valid_drink_order(p_order) or p_order = '{}'
      or not exists (select 1 from public.profiles where id = uid and onboarded) then
    raise exception 'BEVI_VALIDATION' using errcode = '22023', detail = 'order';
  end if;
  if p_rerank then
    select * into result from public.rerank_bev_with_photos(
      p_bev_id, p_bucket, p_insert_index, p_expected_bucket_size, p_photo_paths,
      p_comparisons, p_note, p_venue_id, p_update_venue);
  else
    select * into result from public.submit_ranking_with_photos(
      p_bev_id, p_bucket, p_insert_index, p_expected_bucket_size, p_photo_paths,
      p_comparisons, p_note, p_venue_id);
  end if;
  saved := result.ranking;
  insert into public.tasting_orders(event_id, preparation)
    select t.event_id, p_order from public.feed_events e join public.tasting_posts t on t.event_id = e.id
    where e.ranking_id = saved.id and e.actor_id = uid and t.owner_id = uid
      and t.kind = 'ranking' and not t.legacy_snapshot;
  if not found then raise exception 'BEVI_VALIDATION' using errcode = '22023', detail = 'order'; end if;
  return query select saved, result.bucket_size::integer;
end;
$$;

-- Resolve catalog merges on read. Keep the private recipe after unranking,
-- but never return a stale score or allow a repeat log without a ranking.
create function private.visible_usuals() returns table (
  id uuid, bev_id uuid, preparation jsonb, updated_at timestamptz, payload jsonb
) language sql stable security definer set search_path = public, extensions as $$
  select u.id, b.id, u.preparation, u.updated_at, jsonb_build_object(
    'id', u.id, 'revision', u.revision, 'bevId', b.id, 'name', b.name,
    'brand', b.brand, 'score', r.score, 'order', u.preparation)
  from public.drink_usuals u
  join public.bevs b on b.id = public.resolve_bev_id(u.bev_id)
  join public.categories c on c.id = b.category_id
  left join public.rankings r on r.user_id = u.owner_id and r.bev_id = b.id
  where u.owner_id = auth.uid() and (b.status = 'active' or b.created_by = auth.uid())
    and (not c.is_alcoholic or public.viewer_is_adult());
$$;
alter function private.visible_usuals() owner to postgres;
revoke all on function private.visible_usuals() from public, anon, authenticated;

create function public.list_drink_usuals() returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
begin
  if auth.uid() is null then raise exception 'BEVI_UNAUTHORIZED' using errcode = '42501'; end if;
  return (select coalesce(jsonb_agg(u.payload order by u.updated_at desc, u.id), '[]')
            from private.visible_usuals() u);
end;
$$;

create function public.save_drink_usual(
  p_bev_id uuid, p_order jsonb, p_id uuid default null, p_revision integer default null
) returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare
  uid uuid := auth.uid();
  current_row public.drink_usuals;
  same_id uuid;
  result jsonb;
begin
  if uid is null then raise exception 'BEVI_UNAUTHORIZED' using errcode = '42501'; end if;
  if not private.valid_drink_order(p_order) then
    raise exception 'BEVI_VALIDATION' using errcode = '22023', detail = 'order';
  end if;
  if (p_id is null) <> (p_revision is null) or p_revision < 1 then
    raise exception 'BEVI_VALIDATION' using errcode = '22023', detail = 'revision';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('usuals:' || uid, 0));
  p_bev_id := public.resolve_bev_id(p_bev_id);
  if not exists (
    select 1 from public.rankings r
    join public.bevs b on b.id = r.bev_id
    join public.categories c on c.id = b.category_id
    where r.user_id = uid and b.id = p_bev_id and (b.status = 'active' or b.created_by = uid)
      and (not c.is_alcoholic or public.viewer_is_adult())
  ) then raise exception 'BEVI_NOT_FOUND' using errcode = 'P0002'; end if;

  select u.id into same_id from private.visible_usuals() u
   where u.bev_id = p_bev_id and u.preparation = p_order order by u.id limit 1;
  if p_id is not null then
    select * into current_row from public.drink_usuals where owner_id = uid and id = p_id for update;
    if not found or public.resolve_bev_id(current_row.bev_id) <> p_bev_id then
      raise exception 'BEVI_NOT_FOUND' using errcode = 'P0002';
    end if;
    if same_id is distinct from p_id then
      if current_row.revision <> p_revision or same_id is not null then
        raise exception 'BEVI_STALE_USUAL' using errcode = '23505';
      end if;
      perform public.assert_rate('edit_usual', 60, interval '1 hour');
      update public.drink_usuals set preparation = p_order, revision = revision + 1, updated_at = clock_timestamp()
        where owner_id = uid and id = p_id;
    end if;
  elsif same_id is not null then
    p_id := same_id;
  else
    if (select count(*) from private.visible_usuals()) >= 30 then
      raise exception 'BEVI_VALIDATION' using errcode = '22023', detail = 'usuals:full';
    end if;
    perform public.assert_rate('edit_usual', 60, interval '1 hour');
    insert into public.drink_usuals(owner_id, bev_id, preparation, updated_at)
      values (uid, p_bev_id, p_order, clock_timestamp()) returning id into p_id;
  end if;
  select u.payload into result from private.visible_usuals() u where u.id = p_id;
  if result is null then raise exception 'BEVI_NOT_FOUND' using errcode = 'P0002'; end if;
  return result;
end;
$$;

create function public.remove_drink_usual(p_id uuid, p_revision integer) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then raise exception 'BEVI_UNAUTHORIZED' using errcode = '42501'; end if;
  if p_id is null or p_revision is null or p_revision < 1 then
    raise exception 'BEVI_VALIDATION' using errcode = '22023', detail = 'revision';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('usuals:' || uid, 0));
  delete from public.drink_usuals where id = p_id and owner_id = uid and revision = p_revision;
  if found then
    perform public.assert_rate('edit_usual', 60, interval '1 hour');
  elsif exists (select 1 from public.drink_usuals where id = p_id and owner_id = uid) then
    raise exception 'BEVI_STALE_USUAL' using errcode = '23505';
  else
    raise exception 'BEVI_NOT_FOUND' using errcode = 'P0002';
  end if;
end;
$$;

alter function public.log_tasting_with_order(uuid,text,jsonb,text,uuid,text[],timestamptz) owner to postgres;
alter function public.rank_with_order(uuid,smallint,integer,integer,jsonb,boolean,text[],jsonb,text,uuid,boolean) owner to postgres;
alter function public.list_drink_usuals() owner to postgres;
alter function public.save_drink_usual(uuid,jsonb,uuid,integer) owner to postgres;
alter function public.remove_drink_usual(uuid,integer) owner to postgres;
revoke all on function public.log_tasting_with_order(uuid,text,jsonb,text,uuid,text[],timestamptz),
  public.rank_with_order(uuid,smallint,integer,integer,jsonb,boolean,text[],jsonb,text,uuid,boolean),
  public.list_drink_usuals(), public.save_drink_usual(uuid,jsonb,uuid,integer),
  public.remove_drink_usual(uuid,integer) from public, anon;
grant execute on function public.log_tasting_with_order(uuid,text,jsonb,text,uuid,text[],timestamptz),
  public.rank_with_order(uuid,smallint,integer,integer,jsonb,boolean,text[],jsonb,text,uuid,boolean),
  public.list_drink_usuals(), public.save_drink_usual(uuid,jsonb,uuid,integer),
  public.remove_drink_usual(uuid,integer) to authenticated;

alter table public.app_config add column drink_orders_enabled boolean not null default false;
update public.app_config set drink_orders_enabled = true;
notify pgrst, 'reload schema';
