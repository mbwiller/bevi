begin;

create table public.named_lists (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles(id) on delete cascade,
 name text not null check(length(trim(name)) between 1 and 80), share_token uuid unique,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.named_list_bevs (
 list_id uuid not null references public.named_lists(id) on delete cascade,
 bev_id uuid not null references public.bevs(id) on delete cascade,
 position int not null check(position>=0), primary key(list_id,bev_id)
);
alter table public.named_lists enable row level security;
alter table public.named_list_bevs enable row level security;
create policy named_lists_read on public.named_lists for select to authenticated using(user_id=auth.uid());
create policy named_list_bevs_read on public.named_list_bevs for select to authenticated using(exists(
 select 1 from public.named_lists l where l.id=list_id and l.user_id=auth.uid()));
revoke all on public.named_lists,public.named_list_bevs from anon,authenticated;
grant select on public.named_lists,public.named_list_bevs to authenticated;

create function public.named_list_json(p_list public.named_lists) returns jsonb language sql stable set search_path=public,extensions as $$
 select jsonb_build_object('id',p_list.id,'name',p_list.name,'createdAt',p_list.created_at,'updatedAt',p_list.updated_at,
 'canEdit',p_list.user_id=auth.uid(),'shared',p_list.share_token is not null,
 'shareToken',case when p_list.user_id=auth.uid() then p_list.share_token else null end);
$$;
revoke all on function public.named_list_json(public.named_lists) from public,anon,authenticated;
create function public.get_my_named_lists() returns setof jsonb language plpgsql stable security definer set search_path=public as $$
begin
 if auth.uid() is null then raise exception 'BEVI_UNAUTHORIZED' using errcode='42501'; end if;
 return query select public.named_list_json(l) from public.named_lists l where user_id=auth.uid() order by created_at,id;
end; $$;
create function public.get_named_list(p_list_id uuid,p_share_token uuid default null) returns jsonb
language plpgsql stable security definer set search_path=public as $$
declare v_list public.named_lists; v_items jsonb;
begin
 if auth.uid() is null then raise exception 'BEVI_UNAUTHORIZED' using errcode='42501'; end if;
 select * into v_list from public.named_lists where id=p_list_id;
 if not found or private.is_blocked(v_list.user_id) or (v_list.user_id<>auth.uid() and
  (v_list.share_token is null or p_share_token is distinct from v_list.share_token)) then
  raise exception 'BEVI_NOT_FOUND' using errcode='P0002'; end if;
 with resolved_items as (
 select distinct on (b.id) b.id,m.position,
  jsonb_build_object('bev',to_jsonb(b)||jsonb_build_object('bev_stats',to_jsonb(s),'bev_icons',to_jsonb(i)), 'position',m.position,
   'ranked',exists(select 1 from public.rankings r where r.user_id=auth.uid() and r.bev_id=b.id),
   'saved',exists(select 1 from public.want_to_try w where w.user_id=auth.uid() and w.bev_id=b.id)) as item
 from public.named_list_bevs m join public.bevs b on b.id=public.resolve_bev_id(m.bev_id) and b.status='active'
 join public.categories c on c.id=b.category_id
 left join public.bev_stats s on s.bev_id=b.id left join public.bev_icons i on i.bev_id=b.id
 where m.list_id=p_list_id and (not c.is_alcoholic or public.viewer_is_adult()) order by b.id,m.position,m.bev_id
 ) select coalesce(jsonb_agg(item order by position,id),'[]'::jsonb) into v_items from resolved_items;
 return jsonb_build_object('list',public.named_list_json(v_list),'items',v_items);
end; $$;
create function public.create_named_list(p_name text) returns jsonb language plpgsql security definer set search_path=public as $$
declare v_list public.named_lists;
begin
 if auth.uid() is null then raise exception 'BEVI_UNAUTHORIZED' using errcode='42501'; end if;
 if p_name is null or length(trim(p_name)) not between 1 and 80 then raise exception 'BEVI_VALIDATION' using errcode='22023',detail='name'; end if;
 perform pg_advisory_xact_lock(hashtextextended('bevi-lists:'||auth.uid()::text,0));
 if (select count(*) from public.named_lists where user_id=auth.uid())>=20 then raise exception 'BEVI_VALIDATION' using errcode='22023',detail='listLimit'; end if;
 insert into public.named_lists(user_id,name) values(auth.uid(),trim(p_name)) returning * into v_list;
 return public.named_list_json(v_list);
end; $$;
create function public.edit_named_list(p_list_id uuid,p_action text,p_name text default null,p_shared boolean default null,
 p_bev_id uuid default null,p_before_bev_id uuid default null) returns jsonb language plpgsql security definer set search_path=public as $$
declare v_list public.named_lists; v_bev uuid; v_before uuid; v_ids uuid[]; v_at int;
begin
 if auth.uid() is null then raise exception 'BEVI_UNAUTHORIZED' using errcode='42501'; end if;
 select * into v_list from public.named_lists where id=p_list_id and user_id=auth.uid() for update;
 if not found then raise exception 'BEVI_NOT_FOUND' using errcode='P0002'; end if;
 if p_action='rename' then
  if p_name is null or length(trim(p_name)) not between 1 and 80 then raise exception 'BEVI_VALIDATION' using errcode='22023',detail='name'; end if;
  update public.named_lists set name=trim(p_name),updated_at=now() where id=p_list_id returning * into v_list;
 elsif p_action='sharing' then
  if p_shared is null then raise exception 'BEVI_VALIDATION' using errcode='22023'; end if;
  update public.named_lists set share_token=case when p_shared then coalesce(share_token,gen_random_uuid()) else null end,
   updated_at=now() where id=p_list_id returning * into v_list;
 elsif p_action='delete' then
  delete from public.named_lists where id=p_list_id; return null;
 elsif p_action in ('add','remove','move') then
  v_bev:=public.resolve_bev_id(p_bev_id);
  if p_action='add' then
   if not exists(select 1 from public.bevs b join public.categories c on c.id=b.category_id where b.id=v_bev and b.status='active'
    and (not c.is_alcoholic or public.viewer_is_adult())) then raise exception 'BEVI_NOT_FOUND' using errcode='P0002'; end if;
   if not exists(select 1 from public.named_list_bevs where list_id=p_list_id and public.resolve_bev_id(bev_id)=v_bev) then
    if (select count(*) from public.named_list_bevs where list_id=p_list_id)>=200 then raise exception 'BEVI_VALIDATION' using errcode='22023',detail='itemLimit'; end if;
    insert into public.named_list_bevs(list_id,bev_id,position) values(p_list_id,v_bev,
     coalesce((select max(position)+1 from public.named_list_bevs where list_id=p_list_id),0));
   end if;
  elsif p_action='remove' then
   delete from public.named_list_bevs where list_id=p_list_id and (bev_id=p_bev_id or public.resolve_bev_id(bev_id)=v_bev);
  else
   select array_agg(bev_id order by position,bev_id) into v_ids from public.named_list_bevs where list_id=p_list_id;
   v_bev:=coalesce((select bev_id from public.named_list_bevs where list_id=p_list_id and public.resolve_bev_id(bev_id)=v_bev limit 1),v_bev);
   if not v_bev=any(coalesce(v_ids,'{}')) then raise exception 'BEVI_NOT_FOUND' using errcode='P0002'; end if;
   if p_before_bev_id is null or public.resolve_bev_id(p_before_bev_id) is distinct from public.resolve_bev_id(v_bev) then
    v_ids:=array_remove(v_ids,v_bev);
    select bev_id into v_before from public.named_list_bevs where list_id=p_list_id
      and public.resolve_bev_id(bev_id)=public.resolve_bev_id(p_before_bev_id) order by position,bev_id limit 1;
    v_at:=case when p_before_bev_id is null then cardinality(v_ids)+1 else array_position(v_ids,v_before) end;
    if v_at is null then raise exception 'BEVI_CONFLICT' using errcode='P0001'; end if;
    v_ids:=coalesce(v_ids[1:v_at-1],'{}')||array[v_bev]||coalesce(v_ids[v_at:cardinality(v_ids)],'{}');
    update public.named_list_bevs m set position=x.n-1 from unnest(v_ids) with ordinality x(id,n) where m.list_id=p_list_id and m.bev_id=x.id;
   end if;
  end if;
  update public.named_lists set updated_at=now() where id=p_list_id returning * into v_list;
 else raise exception 'BEVI_VALIDATION' using errcode='22023'; end if;
 return public.named_list_json(v_list);
end; $$;
revoke all on function public.get_my_named_lists(),public.get_named_list(uuid,uuid),public.create_named_list(text),
 public.edit_named_list(uuid,text,text,boolean,uuid,uuid) from public,anon;
grant execute on function public.get_my_named_lists(),public.get_named_list(uuid,uuid),public.create_named_list(text),
 public.edit_named_list(uuid,text,text,boolean,uuid,uuid) to authenticated;

commit;
