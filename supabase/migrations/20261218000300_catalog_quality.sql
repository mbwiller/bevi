set local lock_timeout = '5s';

-- Packages are aliases for a drink. Preserve every historical UPC and keep
-- lookup compatible with existing (including non-checksummed) codes.
create function private.retail_code(p_code text) returns text
language sql immutable strict set search_path = '' as $$
  select case when p_code ~ '^([0-9]{8}|[0-9]{12}|[0-9]{13})$' and p_code !~ '^0+$' then
    case when (
      select sum(substr(p_code,i,1)::int * case when (length(p_code)-i)%2=1 then 3 else 1 end)
      from generate_series(1,length(p_code)) i
    ) % 10 = 0 then
      case when length(p_code)=13 and left(p_code,1)='0' then substr(p_code,2) else p_code end
    end end;
$$;
revoke all on function private.retail_code(text) from public, anon, authenticated;

create table private.retail_codes (
  code text primary key check (private.retail_code(code) is not distinct from code),
  bev_id uuid not null references public.bevs on delete cascade,
  created_at timestamptz not null default now()
);
create index retail_package_bev on private.retail_codes(bev_id);
alter table private.retail_codes enable row level security;
create policy retail_codes_deny_clients on private.retail_codes as restrictive
  for all to anon,authenticated using (false) with check (false);
revoke all on private.retail_codes from public, anon, authenticated;

-- Dated evidence lives in data/catalog/retail-codes-20261218.json.
-- The catalog validator checks each product ID, code, package and source.
-- Do not override earlier claims, even when a conflicting drink is hidden.
with packages(code,bev_id) as (values
    ('049000000443', 'a767e075-f4bf-5215-a5f4-44cb8df8d420'::uuid),
    ('049000028904', 'a767e075-f4bf-5215-a5f4-44cb8df8d420'::uuid),
    ('049000000450', '04126845-996c-5186-9f6f-0d5af683028d'::uuid),
    ('049000028911', '04126845-996c-5186-9f6f-0d5af683028d'::uuid),
    ('049000040869', '1d2be6de-5c7f-5c11-829a-7393a9e7f979'::uuid),
    ('049000018011', '3e7120ef-bc47-548c-b75b-9807900d7ab2'::uuid),
    ('049000007640', '5f6616d1-5289-570b-ac9a-323c8dcd1dba'::uuid),
    ('049000037197', '72bc7b45-f9f5-5e7e-9ee9-55f374fc778d'::uuid),
    ('012000001291', '946588a1-e485-500a-a7c9-afdd321219b2'::uuid),
    ('012000171741', '78f2c3fb-838a-5950-8ec5-9d97c8bb973a'::uuid),
    ('012000171765', '78f2c3fb-838a-5950-8ec5-9d97c8bb973a'::uuid),
    ('012000018800', '37ea2b26-55ba-570a-8579-b5e32b9b387a'::uuid),
    ('078000082401', '686a8b0d-8d5f-53d6-ae2b-d84988f38daf'::uuid),
    ('078000083408', '3988d01a-1cac-5ece-877c-d428ffd1abfc'::uuid),
    ('012000001314', '4d46a498-dcea-5dc5-8342-cb091ba36d15'::uuid),
    ('012000001345', '3d372168-321c-5bb6-be06-b548c208c636'::uuid),
    ('049000019162', '1d8d5c08-5f2e-5525-8a4a-6d300419527c'::uuid),
    ('049000041439', 'ba07d583-5edd-57cb-8abe-928e3853ee0a'::uuid),
    ('611269991000', '7337b304-8257-570d-bfd8-8a5235cfb81c'::uuid),
    ('611269108026', '7337b304-8257-570d-bfd8-8a5235cfb81c'::uuid),
    ('611269101713', 'cb728448-96c4-54fc-8e91-6df453a652da'::uuid),
    ('611269109009', 'cb728448-96c4-54fc-8e91-6df453a652da'::uuid),
    ('070847811169', '63c34b3d-6496-509c-8e74-b12f17397ae8'::uuid),
    ('070847037569', '63c34b3d-6496-509c-8e74-b12f17397ae8'::uuid),
    ('632565000029', '0ac0167f-b60b-5d38-aa27-6d48d3a2ba2d'::uuid),
    ('786162001511', 'b64e5d9e-1f7c-5c90-850a-6c16bff5ea34'::uuid),
    ('786162338006', 'b64e5d9e-1f7c-5c90-850a-6c16bff5ea34'::uuid),
    ('860439001012', 'a5c2260a-69b7-5427-872a-303eb58901b0'::uuid),
    ('860439001043', 'a5c2260a-69b7-5427-872a-303eb58901b0'::uuid),
    ('709586514856', '64da2274-7acf-5fef-9cf0-11f4254f53e0'::uuid),
    ('810063710019', '64da2274-7acf-5fef-9cf0-11f4254f53e0'::uuid),
    ('025000044984', 'fbb7d222-21b7-5c09-8c5e-8f9e15f9d7de'::uuid),
    ('025000040887', 'a9dc8b10-da74-5ac9-952c-d42b68383b46'::uuid)
)
insert into private.retail_codes(code,bev_id)
select p.code,b.id from packages p join public.bevs b on b.id=p.bev_id and b.status='active'
where not exists (select from public.bevs x where x.upc in (p.code,'0'||p.code));

create or replace function public.lookup_bevs_barcode(p_barcode text)
returns setof jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_code text := trim(p_barcode); v_id uuid;
begin
  if auth.uid() is null then raise exception 'BEVI_UNAUTHORIZED' using errcode='42501'; end if;
  if v_code is null or v_code !~ '^(\d{8}|\d{12}|\d{13})$' then
    raise exception 'BEVI_VALIDATION' using errcode='22023', detail='barcode';
  end if;
  if length(v_code)=13 and left(v_code,1)='0' then v_code := substr(v_code,2); end if;
  for v_id in
    select public.resolve_bev_id(b.id) from public.bevs b
      where b.upc=v_code or (length(v_code)=12 and b.upc='0'||v_code)
    union
    select public.resolve_bev_id(r.bev_id) from private.retail_codes r where r.code=v_code
  loop
    if exists (select 1 from public.bevs b join public.categories c on c.id=b.category_id
      where b.id=v_id and (b.status='active' or (b.status='pending_photo' and b.created_by=auth.uid()))
        and (not c.is_alcoholic or public.viewer_is_adult()))
    then return query select to_jsonb(g) from public.get_bev(v_id) g; end if;
  end loop;
end;
$$;
revoke all on function public.lookup_bevs_barcode(text) from public,anon;
grant execute on function public.lookup_bevs_barcode(text) to authenticated;

create table private.catalog_suggestions (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles on delete cascade,
  kind text not null check (kind in ('barcode','on_menu','not_listed','wrong_link','closed')),
  bev_id uuid references public.bevs on delete cascade,
  venue_id uuid references public.venues on delete cascade,
  code text,
  submitted_at timestamptz not null default now(),
  reviewed_at timestamptz,
  decision text check (decision in ('applied','dismissed')),
  check ((reviewed_at is null) = (decision is null)),
  check ((kind='barcode') = (code is not null) and private.retail_code(code) is not distinct from code),
  check ((kind<>'barcode') = (venue_id is not null)),
  check ((kind in ('barcode','on_menu','not_listed')) = (bev_id is not null))
);
alter table private.catalog_suggestions enable row level security;
create policy catalog_suggestions_deny_clients on private.catalog_suggestions as restrictive
  for all to anon,authenticated using (false) with check (false);
revoke all on private.catalog_suggestions from public, anon, authenticated;
create unique index one_pending_catalog_suggestion
  on private.catalog_suggestions(reporter_id,kind,venue_id,bev_id,code) nulls not distinct
  where reviewed_at is null;
create index pending_catalog_review on private.catalog_suggestions(submitted_at) where reviewed_at is null;
create index catalog_reports_by_profile on private.catalog_suggestions(reporter_id);

alter table public.app_config add column catalog_suggestions_enabled boolean not null default false;
update public.app_config set catalog_suggestions_enabled=true;

create function public.suggest_catalog_update(
  p_kind text, p_bev_id uuid default null, p_venue_id uuid default null, p_barcode text default null
) returns void language plpgsql security definer set search_path = '' as $$
declare
  viewer uuid := auth.uid();
  product uuid;
  retail text := private.retail_code(p_barcode);
begin
  if viewer is null then raise exception 'BEVI_UNAUTHORIZED' using errcode='42501'; end if;
  if not exists (select from public.app_config where catalog_suggestions_enabled) then
    raise exception 'BEVI_UNSUPPORTED' using errcode='P0001';
  end if;
  if p_kind is null or p_kind not in ('barcode','on_menu','not_listed','wrong_link','closed')
      or (p_kind='barcode') <> (p_barcode is not null) or (p_kind='barcode' and retail is null)
      or (p_kind<>'barcode') <> (p_venue_id is not null)
      or (p_kind in ('barcode','on_menu','not_listed')) <> (p_bev_id is not null) then
    raise exception 'BEVI_VALIDATION' using errcode='22023';
  end if;
  if p_bev_id is not null then
    product := public.resolve_bev_id(p_bev_id);
    if not exists (select from public.bevs b join public.categories c on c.id=b.category_id
      where b.id=product and b.status='active' and (not c.is_alcoholic or public.viewer_is_adult())) then
      raise exception 'BEVI_NOT_FOUND' using errcode='P0002';
    end if;
  end if;
  if p_venue_id is not null and not exists (select from public.venues v
      where v.id=p_venue_id and v.status='active' and (p_kind<>'wrong_link' or nullif(trim(v.website),'') is not null)) then
    raise exception 'BEVI_NOT_FOUND' using errcode='P0002';
  end if;
  if p_kind in ('on_menu','not_listed') and (p_kind='not_listed') <>
      exists (select from public.venue_bevs where venue_id=p_venue_id and bev_id=product) then
    raise exception 'BEVI_VALIDATION' using errcode='22023';
  end if;
  -- Serialize just this reporter. Retries do not queue or charge twice.
  perform pg_advisory_xact_lock(hashtextextended('catalog-suggestion:'||viewer,0));
  insert into private.catalog_suggestions(reporter_id,kind,bev_id,venue_id,code)
    values (viewer,p_kind,product,p_venue_id,retail) on conflict do nothing;
  if found then perform public.assert_rate('catalog_suggestion',20,interval '1 day'); end if;
end;
$$;
alter function public.suggest_catalog_update(text,uuid,uuid,text) owner to postgres;
revoke all on function public.suggest_catalog_update(text,uuid,uuid,text) from public,anon;
grant execute on function public.suggest_catalog_update(text,uuid,uuid,text) to authenticated;

-- Operator-only and invoker-rights. A human checks the label or branch first.
-- Apply venue corrections in venue curation before marking them reviewed.
create function private.review_catalog_suggestion(p_id uuid,p_apply boolean)
returns void language plpgsql set search_path = '' as $$
declare
  report private.catalog_suggestions;
  product uuid;
begin
  select * into strict report from private.catalog_suggestions where id=p_id and reviewed_at is null for update;
  if p_apply is null then raise exception 'decision required'; end if;
  if p_apply and report.bev_id is not null then
    product := public.resolve_bev_id(report.bev_id);
    perform from public.bevs where id=product and status='active' for share;
    if not found then raise exception 'inactive drink'; end if;
  end if;
  if p_apply and report.kind='barcode' then
    perform pg_advisory_xact_lock(hashtextextended('bevi-barcode:'||report.code,0));
    if exists (
      select from public.bevs b where (b.upc=report.code or (length(report.code)=12 and b.upc='0'||report.code))
        and public.resolve_bev_id(b.id)<>product
      union all
      select from private.retail_codes r where r.code=report.code and public.resolve_bev_id(r.bev_id)<>product
    ) then raise exception 'conflicting product code'; end if;
    insert into private.retail_codes(code,bev_id) values (report.code,product) on conflict do nothing;
  elsif p_apply and report.kind in ('on_menu','not_listed') and (report.kind='on_menu') <>
    exists (select from public.venue_bevs where venue_id=report.venue_id and bev_id=product) then
    raise exception 'apply menu correction first';
  elsif p_apply and report.kind='closed' and
    exists (select from public.venues where id=report.venue_id and status='active') then
    raise exception 'confirm and hide closed venue first';
  end if;
  update private.catalog_suggestions set reviewed_at=now(), decision=case when p_apply then 'applied' else 'dismissed' end
    where id=p_id;
end;
$$;
revoke all on function private.review_catalog_suggestion(uuid,boolean) from public, anon, authenticated;

-- Run on demand from the operator console. No client queries or network fetches.
create view private.catalog_quality_flags with (security_invoker=true) as
with products as (
  select b.*,
    count(*) over (partition by b.category_id,
      regexp_replace(lower(coalesce(b.brand,'')),'[^[:alnum:]]','','g'),
      regexp_replace(lower(b.name),'[^[:alnum:]]','','g'),
      regexp_replace(lower(coalesce(b.flavor,'')),'[^[:alnum:]]','','g')) as matches
    from public.bevs b where b.status='active'
), codes as (
  select private.retail_code(upc) as code,id from products where upc is not null
  union select code,public.resolve_bev_id(bev_id) from private.retail_codes
)
select 'possible_duplicate' as issue,p.id as bev_id,null::uuid as venue_id from products p where matches>1
union all select 'barcode_conflict',id,null from codes where code in
 (select code from codes group by code having count(distinct id)>1)
union all select 'invalid_barcode',id,null from products where upc is not null and private.retail_code(upc) is null
union all select 'missing_icon',p.id,null from products p where nullif(p.generated_icon_path,'') is null
  and not exists (select from public.bev_icons i where i.bev_id=p.id)
union all select 'menu_recheck',p.id,v.id from public.venue_bevs m
  join public.venues v on v.id=m.venue_id and v.status='active' join products p on p.id=m.bev_id
  where m.verified_at is null or m.verified_at<now()-interval '90 days' or m.verified_at>now()
union all select 'check_website',null,v.id from public.venues v where v.status='active' and
  ((v.website is not null and v.website !~* '^https?://[a-z0-9.-]+\.[a-z]{2,}([/?#][^[:space:]]*)?$')
  or exists (select from private.catalog_suggestions s where s.venue_id=v.id and s.kind='wrong_link' and reviewed_at is null));
revoke all on private.catalog_quality_flags from public,anon,authenticated;
notify pgrst, 'reload schema';
