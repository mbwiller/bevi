begin;

-- Personal photos belong to the one ranking post, independently of catalog
-- artwork. New wrappers keep every shipped ranking RPC/signature intact.
create function private.assert_ranking_post_photos(p_paths text[])
returns void language plpgsql security definer set search_path=public,extensions as $$
declare uid uuid:=auth.uid(); path text;
begin
  if uid is null then raise exception 'BEVI_UNAUTHORIZED' using errcode='42501'; end if;
  if p_paths is null or coalesce(array_ndims(p_paths),1)<>1 or cardinality(p_paths)>3
    or (select count(distinct p) from unnest(p_paths) p)<>cardinality(p_paths) then
    raise exception 'BEVI_VALIDATION' using errcode='22023',detail='photoAssetIds';
  end if;
  if cardinality(p_paths)>0 and not exists(select 1 from public.profiles where id=uid and onboarded) then
    raise exception 'BEVI_VALIDATION' using errcode='22023',detail='photoAssetIds';
  end if;
  foreach path in array p_paths loop
    if path is null or path !~* '^[0-9a-f-]{36}/[A-Za-z0-9._-]{1,200}$'
      or split_part(path,'/',2) in ('.','..')
      or not exists(select 1 from storage.objects o where o.bucket_id='bev-photos'
        and o.name=path and (storage.foldername(o.name))[1]=uid::text) then
      raise exception 'BEVI_VALIDATION' using errcode='22023',detail='photoAssetIds';
    end if;
  end loop;
end; $$;

create function private.attach_ranking_post_photos(p_ranking_id uuid,p_paths text[])
returns void language plpgsql security definer set search_path=public,extensions as $$
begin
  update public.tasting_posts t set photo_paths=p_paths
    from public.feed_events e where e.id=t.event_id and e.ranking_id=p_ranking_id
      and e.actor_id=auth.uid() and t.owner_id=auth.uid() and t.kind='ranking' and not t.legacy_snapshot;
  if not found and cardinality(p_paths)>0 then
    -- A missing post must roll back the preference write, never silently lose media.
    raise exception 'BEVI_VALIDATION' using errcode='22023',detail='photoAssetIds';
  end if;
end; $$;

create function public.submit_ranking_with_photos(
  p_bev_id uuid,p_bucket smallint,p_insert_index integer,p_expected_bucket_size integer,
  p_photo_paths text[],p_comparisons jsonb default '[]',p_note text default null,p_venue_id uuid default null
) returns table(ranking public.rankings,bucket_size integer)
language plpgsql security definer set search_path=public,extensions as $$
declare result record; saved public.rankings;
begin
  perform private.assert_ranking_post_photos(p_photo_paths);
  perform private.reserve_tasting_photos(p_photo_paths);
  select * into result from public.submit_ranking_with_location(
    p_bev_id,p_bucket,p_insert_index,p_expected_bucket_size,p_comparisons,p_note,p_venue_id);
  saved:=result.ranking;
  perform private.attach_ranking_post_photos(saved.id,p_photo_paths);
  return query select saved,result.bucket_size::integer;
end; $$;

create function public.rerank_bev_with_photos(
  p_bev_id uuid,p_bucket smallint,p_insert_index integer,p_expected_bucket_size integer,
  p_photo_paths text[],p_comparisons jsonb default '[]',p_note text default null,
  p_venue_id uuid default null,p_update_venue boolean default false
) returns table(ranking public.rankings,bucket_size integer)
language plpgsql security definer set search_path=public,extensions as $$
declare result record; saved public.rankings;
begin
  perform private.assert_ranking_post_photos(p_photo_paths);
  perform private.reserve_tasting_photos(p_photo_paths);
  if p_update_venue then
    select * into result from public.rerank_bev_with_location(
      p_bev_id,p_bucket,p_insert_index,p_expected_bucket_size,p_comparisons,p_note,p_venue_id);
  else
    select * into result from public.rerank_bev(
      p_bev_id,p_bucket,p_insert_index,p_expected_bucket_size,p_comparisons,p_note);
  end if;
  saved:=result.ranking;
  perform private.attach_ranking_post_photos(saved.id,p_photo_paths);
  return query select saved,result.bucket_size::integer;
end; $$;

alter function private.assert_ranking_post_photos(text[]) owner to postgres;
alter function private.attach_ranking_post_photos(uuid,text[]) owner to postgres;
alter function public.submit_ranking_with_photos(uuid,smallint,integer,integer,text[],jsonb,text,uuid) owner to postgres;
alter function public.rerank_bev_with_photos(uuid,smallint,integer,integer,text[],jsonb,text,uuid,boolean) owner to postgres;
revoke all on function private.assert_ranking_post_photos(text[]),private.attach_ranking_post_photos(uuid,text[]) from public,anon,authenticated;
revoke all on function public.submit_ranking_with_photos(uuid,smallint,integer,integer,text[],jsonb,text,uuid),
  public.rerank_bev_with_photos(uuid,smallint,integer,integer,text[],jsonb,text,uuid,boolean) from public,anon;
grant execute on function public.submit_ranking_with_photos(uuid,smallint,integer,integer,text[],jsonb,text,uuid),
  public.rerank_bev_with_photos(uuid,smallint,integer,integer,text[],jsonb,text,uuid,boolean) to authenticated;
-- Extend the existing app-config capability signal without raising version floors.
alter table public.app_config add column ranking_photos_enabled boolean not null default false;
update public.app_config set ranking_photos_enabled=true;
notify pgrst,'reload schema';

commit;
