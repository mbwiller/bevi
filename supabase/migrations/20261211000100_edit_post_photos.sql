begin;

-- Edit the media of one existing post, including an older ranking snapshot.
-- No preference, caption, feed-event or engagement row is rewritten.
create function public.edit_tasting_photos(
  p_event_id bigint,
  p_photo_paths text[],
  p_expected_photo_paths text[]
) returns void
language plpgsql security definer set search_path=public,extensions as $$
declare uid uuid:=auth.uid(); saved public.tasting_posts;
begin
  if uid is null then
    raise exception 'BEVI_UNAUTHORIZED' using errcode='42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('post-photo-edit:'||uid::text,0));
  select * into saved from public.tasting_posts
    where event_id=p_event_id and owner_id=uid for update;
  if not found then
    raise exception 'BEVI_NOT_FOUND' using errcode='P0002';
  end if;

  perform public.assert_rate('edit_tasting_photos',60,interval '1 hour');
  perform private.assert_ranking_post_photos(p_photo_paths);
  if p_expected_photo_paths is null or coalesce(array_ndims(p_expected_photo_paths),1)<>1
    or cardinality(p_expected_photo_paths)>3
    or (select count(distinct p) from unnest(p_expected_photo_paths) p)<>cardinality(p_expected_photo_paths) then
    raise exception 'BEVI_VALIDATION' using errcode='22023',detail='expectedPhotoAssetIds';
  end if;
  -- A response can be lost after commit. Replaying that same replacement is a no-op.
  if saved.photo_paths=p_photo_paths then return; end if;
  if saved.photo_paths<>p_expected_photo_paths then
    raise exception 'BEVI_STALE_POST_PHOTOS' using errcode='23505';
  end if;

  -- Creation, occasions and edits share one reservation against the cleanup worker.
  perform private.reserve_tasting_photos(p_photo_paths);

  insert into public.tasting_media_cleanup(owner_id,path)
    select uid,path from unnest(saved.photo_paths) path
    where not(path=any(p_photo_paths)) and (storage.foldername(path))[1]=uid::text
    on conflict(path) do nothing;
  update public.tasting_posts set photo_paths=p_photo_paths where event_id=p_event_id and owner_id=uid;
end; $$;

alter function public.edit_tasting_photos(bigint,text[],text[]) owner to postgres;
revoke all on function public.edit_tasting_photos(bigint,text[],text[]) from public,anon;
grant execute on function public.edit_tasting_photos(bigint,text[],text[]) to authenticated;
-- Confirm this separately deployed RPC through the existing app-config response.
alter table public.app_config add column post_photo_editing_enabled boolean not null default false;
update public.app_config set post_photo_editing_enabled=true;
notify pgrst,'reload schema';

commit;
