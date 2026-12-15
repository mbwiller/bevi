begin;

create table public.hidden_recommendations (
  user_id uuid not null references public.profiles(id) on delete cascade,
  bev_id uuid not null references public.bevs(id) on delete cascade,
  created_at timestamptz not null default now(), primary key(user_id,bev_id)
);
create table public.recommendation_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  policy text not null, scope text, snapshot_at timestamptz not null,
  items jsonb not null, created_at timestamptz not null default now()
);
create index recommendation_requests_user_time on public.recommendation_requests(user_id,created_at desc);
create table public.recommendation_impressions (
  request_id uuid not null references public.recommendation_requests(id) on delete cascade,
  bev_id uuid not null references public.bevs(id) on delete cascade,
  position int not null check(position between 0 and 49),
  observed_at timestamptz not null default now(), primary key(request_id,bev_id)
);
create table public.recommendation_outcomes (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  bev_id uuid not null references public.bevs(id) on delete cascade,
  request_id uuid references public.recommendation_requests(id) on delete set null,
  kind text not null check(kind in ('saved','unsaved','ranked','reranked','ranking_removed')),
  transaction_id bigint not null default txid_current(),
  occurred_at timestamptz not null default now()
);
alter table public.hidden_recommendations enable row level security;
alter table public.recommendation_requests enable row level security;
alter table public.recommendation_impressions enable row level security;
alter table public.recommendation_outcomes enable row level security;
create policy hidden_recommendations_read on public.hidden_recommendations for select to authenticated using(user_id=auth.uid());
create policy recommendation_requests_read on public.recommendation_requests for select to authenticated using(user_id=auth.uid() or public.is_admin());
create policy recommendation_impressions_read on public.recommendation_impressions for select to authenticated using(exists(
 select 1 from public.recommendation_requests r where r.id=request_id and (r.user_id=auth.uid() or public.is_admin())));
create policy recommendation_outcomes_read on public.recommendation_outcomes for select to authenticated using(user_id=auth.uid() or public.is_admin());
revoke all on public.hidden_recommendations,public.recommendation_requests,public.recommendation_impressions,public.recommendation_outcomes from anon,authenticated;
grant select on public.hidden_recommendations,public.recommendation_requests,public.recommendation_impressions,public.recommendation_outcomes to authenticated;

create function public.get_hidden_recommendations() returns uuid[] language plpgsql stable security definer set search_path=public as $$
begin
 if auth.uid() is null then raise exception 'BEVI_UNAUTHORIZED' using errcode='42501'; end if;
 return coalesce((select array_agg(distinct public.resolve_bev_id(bev_id)) from public.hidden_recommendations where user_id=auth.uid()),'{}'::uuid[]);
end; $$;
create function public.set_recommendation_hidden(p_bev_id uuid,p_hidden boolean) returns void
language plpgsql security definer set search_path=public as $$
declare v_id uuid;
begin
 if auth.uid() is null then raise exception 'BEVI_UNAUTHORIZED' using errcode='42501'; end if;
 v_id:=public.resolve_bev_id(p_bev_id);
 if p_hidden then
  if not exists(select 1 from public.bevs b join public.categories c on c.id=b.category_id where b.id=v_id and b.status='active'
   and (not c.is_alcoholic or public.viewer_is_adult())) then raise exception 'BEVI_NOT_FOUND' using errcode='P0002'; end if;
  insert into public.hidden_recommendations(user_id,bev_id) values(auth.uid(),v_id) on conflict do nothing;
 else
  delete from public.hidden_recommendations where user_id=auth.uid() and (bev_id=p_bev_id or public.resolve_bev_id(bev_id)=v_id);
 end if;
end; $$;
create function public.reset_hidden_recommendations() returns void language plpgsql security definer set search_path=public as $$
begin
 if auth.uid() is null then raise exception 'BEVI_UNAUTHORIZED' using errcode='42501'; end if;
 delete from public.hidden_recommendations where user_id=auth.uid();
end; $$;
create function public.begin_recommendation_request(p_policy text,p_scope text,p_snapshot_at timestamptz,p_items jsonb)
returns uuid language plpgsql security definer set search_path=public as $$
declare v_id uuid;
begin
 if auth.uid() is null then raise exception 'BEVI_UNAUTHORIZED' using errcode='42501'; end if;
 if p_policy is null or length(p_policy)>100 or p_snapshot_at is null or p_items is null or jsonb_typeof(p_items)<>'array'
  or jsonb_array_length(p_items)>50 or octet_length(p_items::text)>8192 then raise exception 'BEVI_VALIDATION' using errcode='22023'; end if;
 if char_length(p_scope)>100 then raise exception 'BEVI_VALIDATION' using errcode='22023',detail='scope'; end if;
 perform public.assert_rate('recommendation_request',120,interval '1 minute');
 if exists(select 1 from jsonb_array_elements(p_items) x where not exists(
  select 1 from public.bevs b join public.categories c on c.id=b.category_id where b.id=(x->>'bevId')::uuid and b.status='active'
   and (not c.is_alcoholic or public.viewer_is_adult()))) then raise exception 'BEVI_VALIDATION' using errcode='22023'; end if;
 insert into public.recommendation_requests(user_id,policy,scope,snapshot_at,items)
  values(auth.uid(),p_policy,p_scope,p_snapshot_at,p_items) returning id into v_id;
 return v_id;
end; $$;
create function public.record_recommendation_impressions(p_request_id uuid,p_rows jsonb) returns void
language plpgsql security definer set search_path=public as $$
declare v_request public.recommendation_requests; v_row jsonb;
begin
 if auth.uid() is null then raise exception 'BEVI_UNAUTHORIZED' using errcode='42501'; end if;
 select * into v_request from public.recommendation_requests where id=p_request_id and user_id=auth.uid() and created_at>now()-interval '90 days';
 if not found then raise exception 'BEVI_NOT_FOUND' using errcode='P0002'; end if;
 if jsonb_typeof(p_rows)<>'array' or jsonb_array_length(p_rows)>50 or octet_length(p_rows::text)>8192 then raise exception 'BEVI_VALIDATION' using errcode='22023'; end if;
 for v_row in select * from jsonb_array_elements(p_rows) loop
  if not exists(select 1 from jsonb_array_elements(v_request.items) x where x->>'bevId'=v_row->>'bevId') then
   raise exception 'BEVI_VALIDATION' using errcode='22023';
  end if;
  insert into public.recommendation_impressions(request_id,bev_id,position)
   values(p_request_id,(v_row->>'bevId')::uuid,(v_row->>'position')::int) on conflict do nothing;
 end loop;
end; $$;
create function public.record_recommendation_outcome() returns trigger language plpgsql security definer set search_path=public as $$
declare v_user uuid; v_bev uuid; v_kind text; v_request uuid; v_removed bigint;
begin
 if tg_op='DELETE' then v_user:=old.user_id; v_bev:=old.bev_id;
 else v_user:=new.user_id; v_bev:=new.bev_id; end if;
 if tg_table_name='want_to_try' then v_kind:=case when tg_op='DELETE' then 'unsaved' else 'saved' end;
 elsif tg_op='UPDATE' then
  if new.ranked_at=old.ranked_at and new.bucket=old.bucket then return new; end if;
  v_kind:='reranked';
 else v_kind:=case when tg_op='DELETE' then 'ranking_removed' else 'ranked' end; end if;
 if tg_table_name='rankings' and tg_op='INSERT' then
  select id into v_removed from public.recommendation_outcomes where user_id=v_user and bev_id=v_bev
   and kind='ranking_removed' and transaction_id=txid_current() order by id desc limit 1;
  if v_removed is not null then
   delete from public.recommendation_outcomes where id=v_removed;
   v_kind:='reranked';
  end if;
 end if;
 -- Link to a served request; actual visibility is a separate impression row.
 -- This is observational attribution, never a fabricated exposure propensity.
 select r.id into v_request from public.recommendation_requests r where r.user_id=v_user and r.created_at>now()-interval '7 days'
  and exists(select 1 from jsonb_array_elements(r.items) x where x->>'bevId'=v_bev::text) order by r.created_at desc,r.id limit 1;
 insert into public.recommendation_outcomes(user_id,bev_id,request_id,kind) values(v_user,v_bev,v_request,v_kind);
 if tg_op='DELETE' then return old; else return new; end if;
exception when others then
 if tg_op='DELETE' then return old; else return new; end if;
end; $$;
create trigger want_to_try_recommendation_outcome after insert or delete on public.want_to_try for each row execute function public.record_recommendation_outcome();
create trigger ranking_recommendation_outcome after insert or update or delete on public.rankings for each row execute function public.record_recommendation_outcome();
revoke all on function public.record_recommendation_outcome() from public,anon,authenticated;
revoke all on function public.get_hidden_recommendations(),public.set_recommendation_hidden(uuid,boolean),public.reset_hidden_recommendations(),
 public.begin_recommendation_request(text,text,timestamptz,jsonb),public.record_recommendation_impressions(uuid,jsonb) from public,anon;
grant execute on function public.get_hidden_recommendations(),public.set_recommendation_hidden(uuid,boolean),public.reset_hidden_recommendations(),
 public.begin_recommendation_request(text,text,timestamptz,jsonb),public.record_recommendation_impressions(uuid,jsonb) to authenticated;
select cron.schedule('purge-recommendation-observations','35 3 * * *',$$ delete from public.recommendation_outcomes where occurred_at<now()-interval '90 days';
 delete from public.recommendation_requests where created_at<now()-interval '90 days'; $$);

commit;
