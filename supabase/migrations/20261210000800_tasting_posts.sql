-- Separate occasion content from the one current preference ranking.
create table public.tasting_posts (
  event_id bigint primary key references public.feed_events(id) on delete cascade,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null default 'ranking' check(kind in ('ranking','occasion')),
  occurred_at timestamptz not null,
  note text check(char_length(note)<=140),
  score numeric(4,2) not null,
  bucket smallint not null check(bucket in (1,2,3)),
  venue_id uuid references public.venues(id) on delete set null,
  photo_paths text[] not null default '{}',
  legacy_snapshot boolean not null default false,
  request_id text,
  unique(owner_id,request_id)
);
alter table public.tasting_posts enable row level security;
revoke all on public.tasting_posts from anon, authenticated;
grant select on public.tasting_posts to authenticated;
create policy tasting_posts_visible on public.tasting_posts for select to authenticated using (
  not private.is_blocked(owner_id) and exists(
    select 1 from public.feed_events e join public.bevs b on b.id=e.bev_id join public.categories c on c.id=b.category_id
    where e.id=event_id and (not c.is_alcoholic or public.viewer_is_adult())
      and (b.status='active' or b.created_by=auth.uid())
  )
);
create index tasting_posts_owner_idx on public.tasting_posts(owner_id,event_id desc);

-- Preserve only the content that still exists at cutover; historical changes cannot be inferred.
insert into public.tasting_posts(event_id,owner_id,occurred_at,note,score,bucket,venue_id,legacy_snapshot)
select e.id,e.actor_id,e.created_at,r.note,r.score,r.bucket,l.venue_id,true
from public.feed_events e join public.rankings r on r.id=e.ranking_id
left join public.bev_locations l on l.user_id=e.actor_id and l.bev_id=e.bev_id;

-- A re-rank deletes/reinserts its ranking. Keep the old post and its independent snapshot.
alter table public.feed_events drop constraint feed_events_ranking_id_fkey;
alter table public.feed_events add constraint feed_events_ranking_id_fkey foreign key(ranking_id) references public.rankings(id) on delete set null;

create function private.snapshot_tasting_post() returns trigger
language plpgsql security definer set search_path=public,extensions as $$
begin
  insert into public.tasting_posts(event_id,owner_id,occurred_at,note,score,bucket,venue_id)
  select new.id,new.actor_id,new.created_at,r.note,r.score,r.bucket,l.venue_id
    from public.rankings r left join public.bev_locations l on l.user_id=new.actor_id and l.bev_id=new.bev_id
   where r.id=new.ranking_id;
  return new;
end; $$;
revoke all on function private.snapshot_tasting_post() from public,anon,authenticated;
create trigger snapshot_tasting_post after insert on public.feed_events for each row execute function private.snapshot_tasting_post();

-- Location wrappers write after the ranking RPC. Capture their final venue in the same transaction.
create function private.finish_tasting_venue() returns trigger
language plpgsql security definer set search_path=public,extensions as $$
begin
  update public.tasting_posts t set venue_id=(select l.venue_id from public.bev_locations l where l.user_id=new.actor_id and l.bev_id=new.bev_id)
   where t.event_id=new.id and t.kind='ranking' and not t.legacy_snapshot;
  return null;
end; $$;
revoke all on function private.finish_tasting_venue() from public,anon,authenticated;
create constraint trigger finish_tasting_venue after insert on public.feed_events deferrable initially deferred for each row execute function private.finish_tasting_venue();

-- Body-only changes: every existing parameter and return column is retained.
-- The stored definitions are checked before replacing the one ranking join.
do $migration$
declare signature text; definition text; old_join text:='left join public.rankings r on r.id = e.ranking_id';
 new_join text:='left join public.tasting_posts tp on tp.event_id = e.id
 left join public.rankings live_r on live_r.id = e.ranking_id
 left join lateral (select
   case when tp.event_id is not null then tp.score else live_r.score end as score,
   case when tp.event_id is not null then tp.bucket else live_r.bucket end as bucket,
   case when tp.event_id is not null then tp.note else live_r.note end as note) r on true';
begin
  foreach signature in array array['public.get_feed(integer,bigint)','public.get_user_feed(uuid,integer,bigint)',
    'public.get_explore(integer,timestamp with time zone,integer)','public.get_post(bigint)'] loop
    definition:=pg_get_functiondef(signature::regprocedure);
    if position(old_join in definition)=0 then raise exception 'Tasting snapshot join not found in %',signature; end if;
    execute replace(definition,old_join,new_join);
  end loop;
end; $migration$;

-- Preserve explicit removeRanking semantics for older binaries: its ranking
-- posts go away, while separately logged occasions survive. Re-ranking does
-- not call remove_ranking and therefore preserves every prior post.
do $migration$
declare definition text; marker text:='delete from public.rankings where id = v_old.id;';
begin
 definition:=pg_get_functiondef('public.remove_ranking(uuid)'::regprocedure);
 if position(marker in definition)=0 then raise exception 'remove_ranking delete marker missing'; end if;
 execute replace(definition,marker,
  'delete from public.feed_events e where e.actor_id=v_uid and e.bev_id=p_bev_id
    and not exists(select 1 from public.tasting_posts t where t.event_id=e.id and t.kind=''occasion'');
   '||marker);
end; $migration$;

create function private.tasting_json(t public.tasting_posts) returns jsonb
language sql stable security definer set search_path=public,extensions as $$
 select jsonb_build_object('id',t.event_id::text,'bevId',e.bev_id,'kind',t.kind,'occurredAt',t.occurred_at,
  'note',t.note,'score',t.score,'bucket',t.bucket,'venue',to_jsonb(v),'photoPaths',t.photo_paths,'legacySnapshot',t.legacy_snapshot)
 from public.feed_events e left join public.venues v on v.id=t.venue_id and v.status='active' where e.id=t.event_id;
$$;
revoke all on function private.tasting_json(public.tasting_posts) from public,anon,authenticated;

create function public.get_tasting_snapshots(p_ids bigint[]) returns jsonb
language plpgsql stable security definer set search_path=public,extensions as $$
begin
 if auth.uid() is null then raise exception using errcode='42501',message='BEVI_UNAUTHORIZED'; end if;
 if coalesce(array_length(p_ids,1),0)>50 then raise exception using errcode='22023',message='BEVI_VALIDATION: too many posts'; end if;
 return coalesce((select jsonb_agg(private.tasting_json(t)) from public.tasting_posts t
  join public.feed_events e on e.id=t.event_id join public.bevs b on b.id=e.bev_id join public.categories c on c.id=b.category_id
  where t.event_id=any(p_ids) and not private.is_blocked(t.owner_id)
    and (not c.is_alcoholic or public.viewer_is_adult()) and (b.status='active' or b.created_by=auth.uid())), '[]'::jsonb);
end; $$;
revoke all on function public.get_tasting_snapshots(bigint[]) from public,anon;
grant execute on function public.get_tasting_snapshots(bigint[]) to authenticated;

create function public.list_bev_tastings(p_bev_id uuid,p_limit int default 20,p_before_id bigint default null) returns jsonb
language plpgsql stable security definer set search_path=public,extensions as $$
begin
 if auth.uid() is null then raise exception using errcode='42501',message='BEVI_UNAUTHORIZED'; end if;
 return coalesce((select jsonb_agg(private.tasting_json(t) order by t.event_id desc) from (
  select tp.* from public.tasting_posts tp join public.feed_events e on e.id=tp.event_id
   join public.bevs b on b.id=e.bev_id join public.categories c on c.id=b.category_id
  where tp.owner_id=auth.uid() and e.bev_id=p_bev_id and (p_before_id is null or e.id<p_before_id)
   and (not c.is_alcoholic or public.viewer_is_adult()) and (b.status='active' or b.created_by=auth.uid())
  order by tp.event_id desc limit greatest(1,least(p_limit,50))
 ) t), '[]'::jsonb);
end; $$;
revoke all on function public.list_bev_tastings(uuid,int,bigint) from public,anon;
grant execute on function public.list_bev_tastings(uuid,int,bigint) to authenticated;

create function public.log_tasting(p_bev_id uuid,p_request_id text,p_note text default null,p_venue_id uuid default null,
 p_photo_paths text[] default '{}',p_occurred_at timestamptz default null) returns jsonb
language plpgsql security definer set search_path=public,extensions as $$
declare uid uuid:=auth.uid(); r public.rankings; post_id bigint; found_post public.tasting_posts; path text;
begin
 if uid is null then raise exception using errcode='42501',message='BEVI_UNAUTHORIZED'; end if;
 if p_request_id is null or p_request_id !~ '^[A-Za-z0-9-]{8,80}$' or char_length(p_note)>140
   or coalesce(array_length(p_photo_paths,1),0)>3 or coalesce(p_occurred_at,now())>now()+interval '5 minutes' then
  raise exception using errcode='22023',message='BEVI_VALIDATION: invalid tasting';
 end if;
 perform pg_advisory_xact_lock(hashtextextended('tasting:'||uid||':'||p_request_id,0));
 select * into found_post from public.tasting_posts where owner_id=uid and request_id=p_request_id;
 if found then return private.tasting_json(found_post); end if;
 select ra.* into r from public.rankings ra join public.bevs b on b.id=ra.bev_id join public.categories c on c.id=b.category_id
  where ra.user_id=uid and ra.bev_id=p_bev_id and (not c.is_alcoholic or public.viewer_is_adult()) and (b.status='active' or b.created_by=uid);
 if not found then raise exception using errcode='P0002',message='BEVI_NOT_FOUND'; end if;
 if p_venue_id is not null and not exists(select 1 from public.venues where id=p_venue_id and status='active') then
  raise exception using errcode='P0002',message='BEVI_NOT_FOUND'; end if;
 foreach path in array coalesce(p_photo_paths,'{}') loop
  if path is null or not exists(select 1 from storage.objects o where o.bucket_id='bev-photos' and o.name=path and (storage.foldername(o.name))[1]=uid::text) then
   raise exception using errcode='22023',message='BEVI_VALIDATION: invalid tasting photo'; end if;
 end loop;
 perform public.assert_rate('log_tasting',30,interval '1 hour');
 -- Existing binaries receive the same ranked feed shape; the snapshot identifies occasions for new clients.
 insert into public.feed_events(actor_id,kind,bev_id,ranking_id) values(uid,'ranked',p_bev_id,r.id) returning id into post_id;
 update public.tasting_posts set kind='occasion',occurred_at=coalesce(p_occurred_at,now()),note=nullif(btrim(p_note),''),
  venue_id=p_venue_id,photo_paths=coalesce(p_photo_paths,'{}'),request_id=p_request_id where event_id=post_id returning * into found_post;
 return private.tasting_json(found_post);
end; $$;
revoke all on function public.log_tasting(uuid,text,text,uuid,text[],timestamptz) from public,anon;
grant execute on function public.log_tasting(uuid,text,text,uuid,text[],timestamptz) to authenticated;

create function public.edit_tasting(p_event_id bigint,p_note text default null,p_delete boolean default false) returns void
language plpgsql security definer set search_path=public,extensions as $$
begin
 if auth.uid() is null then raise exception using errcode='42501',message='BEVI_UNAUTHORIZED'; end if;
 if not exists(select 1 from public.tasting_posts where event_id=p_event_id and owner_id=auth.uid()) then
  raise exception using errcode='P0002',message='BEVI_NOT_FOUND'; end if;
 if char_length(p_note)>140 then raise exception using errcode='22023',message='BEVI_VALIDATION: caption is too long'; end if;
 perform public.assert_rate('edit_tasting',60,interval '1 hour');
 if p_delete then delete from public.feed_events where id=p_event_id and actor_id=auth.uid();
 else update public.tasting_posts set note=nullif(btrim(p_note),'') where event_id=p_event_id and owner_id=auth.uid(); end if;
end; $$;
revoke all on function public.edit_tasting(bigint,text,boolean) from public,anon;
grant execute on function public.edit_tasting(bigint,text,boolean) to authenticated;
