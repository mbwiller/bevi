set local lock_timeout = '5s';

-- #355: additive scan reads and creation that retains a barcode without metadata.
create index bevs_barcode_lookup_idx on public.bevs (upc) where upc is not null;
create function public.lookup_bevs_barcode(p_barcode text)
returns setof jsonb language plpgsql stable security definer set search_path = public as $$
declare v_code text := trim(p_barcode); v_id uuid; v_bev public.bevs;
begin
  if auth.uid() is null then raise exception 'BEVI_UNAUTHORIZED' using errcode = '42501'; end if;
  if v_code is null or v_code !~ '^(\d{8}|\d{12}|\d{13})$' then
    raise exception 'BEVI_VALIDATION' using errcode = '22023', detail = 'barcode';
  end if;
  if length(v_code) = 13 and left(v_code, 1) = '0' then v_code := substr(v_code, 2); end if;
  for v_id in select distinct public.resolve_bev_id(b.id) from public.bevs b
    where b.upc = v_code or (length(v_code) = 12 and b.upc = '0' || v_code)
  loop
    select b.* into v_bev from public.bevs b join public.categories c on c.id = b.category_id
      where b.id = v_id and (b.status = 'active' or (b.status = 'pending_photo' and b.created_by = auth.uid()))
        and (not c.is_alcoholic or public.viewer_is_adult());
    if found then return query select to_jsonb(g) from public.get_bev(v_id) g; end if;
  end loop;
end;
$$;
alter function public.lookup_bevs_barcode(text) owner to postgres;
revoke all on function public.lookup_bevs_barcode(text) from public, anon;
grant execute on function public.lookup_bevs_barcode(text) to authenticated;

create function public.create_bev_with_barcode(
  p_barcode text, p_name text, p_brand text, p_flavor text, p_category_id text,
  p_price_tier smallint default null, p_price_estimated boolean default true,
  p_photo_asset_id text default null, p_label_asset_id text default null, p_nutrition jsonb default null
) returns public.bevs language plpgsql security definer set search_path = public as $$
declare v_code text := trim(p_barcode); v_bev public.bevs; v_existing uuid; v_nutrition_code text;
begin
  if auth.uid() is null then raise exception 'BEVI_UNAUTHORIZED' using errcode = '42501'; end if;
  if v_code is null or v_code !~ '^(\d{8}|\d{12}|\d{13})$' then
    raise exception 'BEVI_VALIDATION' using errcode = '22023', detail = 'barcode';
  end if;
  if length(v_code) = 13 and left(v_code, 1) = '0' then v_code := substr(v_code, 2); end if;
  perform pg_advisory_xact_lock(hashtextextended('bevi-barcode:' || v_code, 0));
  select (x->>'id')::uuid into v_existing from public.lookup_bevs_barcode(v_code) x limit 1;
  if v_existing is not null then
    raise exception 'BEVI_DUPLICATE_BEV' using errcode = '23505', detail = v_existing::text;
  end if;
  v_nutrition_code := p_nutrition->>'barcode';
  if length(v_nutrition_code) = 13 and left(v_nutrition_code, 1) = '0' then v_nutrition_code := substr(v_nutrition_code, 2); end if;
  if v_nutrition_code is not null and v_nutrition_code <> v_code then
    raise exception 'BEVI_VALIDATION' using errcode = '22023', detail = 'barcode';
  end if;
  begin
  if p_nutrition is null then
    v_bev := public.create_bev(p_name, p_brand, p_flavor, p_category_id,
      p_price_tier, p_price_estimated, null, p_photo_asset_id, p_label_asset_id);
  else
    v_bev := public.create_bev_with_nutrition_v2(p_name, p_brand, p_flavor, p_category_id,
      p_price_tier, p_price_estimated, p_photo_asset_id, p_label_asset_id, p_nutrition);
  end if;
    update public.bevs set upc = v_code, updated_at = now() where id = v_bev.id returning * into v_bev;
  exception when unique_violation then
    -- Preserve the identity returned by name/brand/flavor dedupe.
    if sqlerrm = 'BEVI_DUPLICATE_BEV' then raise; end if;
    select (x->>'id')::uuid into v_existing from public.lookup_bevs_barcode(v_code) x limit 1;
    -- An inaccessible conflicting code never reveals its Bev id.
    raise exception 'BEVI_DUPLICATE_BEV' using errcode = '23505', detail = coalesce(v_existing::text, '');
  end;
  return v_bev;
end;
$$;
alter function public.create_bev_with_barcode(text,text,text,text,text,smallint,boolean,text,text,jsonb) owner to postgres;
revoke all on function public.create_bev_with_barcode(text,text,text,text,text,smallint,boolean,text,text,jsonb) from public, anon;
grant execute on function public.create_bev_with_barcode(text,text,text,text,text,smallint,boolean,text,text,jsonb) to authenticated;
