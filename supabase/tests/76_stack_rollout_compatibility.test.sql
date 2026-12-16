begin;
select no_plan();
-- Inspect the CLI's replayed history, including the photo editor when installed.
select is((select count(*)::int from supabase_migrations.schema_migrations
 where version between '20261210000200' and '20261210001500'),14,'all base migrations recorded in CLI history');
select is((select count(*)::int from supabase_migrations.schema_migrations m, unnest(m.statements) s
 where (m.version between '20261210000200' and '20261210001500' or m.version='20261211000100')
 and btrim(s,E' ;\n\t\r') ~* '^(begin|commit)$'),0,'files leave the version insert in the CLI transaction');
select is((select count(*)::int from supabase_migrations.schema_migrations
 where version in ('20261210000300','20261210000800','20261210000900','20261210001300')
 and btrim(statements[1],E' ;\n\t\r') = 'set local lock_timeout = ''5s'''),4,'hot migrations set a local lock timeout before DDL');
select ok(to_regprocedure('public.rerank_bev_with_photos(uuid,smallint,integer,integer,text[],jsonb,text,uuid,boolean)') is not null,'runbook rerank photo signature resolves');
insert into auth.users(id,email,raw_user_meta_data,aud,role) values
 ('00000000-0000-4000-8000-00000000a761','compatowner@users.bevi.app','{}','authenticated','authenticated'),
 ('00000000-0000-4000-8000-00000000a762','compatfollower@users.bevi.app','{}','authenticated','authenticated'),
 ('00000000-0000-4000-8000-00000000a763','compatexplorer@users.bevi.app','{}','authenticated','authenticated');
set local bevi.rpc_bypass='true';
update public.profiles set onboarded=true where id in ('00000000-0000-4000-8000-00000000a761','00000000-0000-4000-8000-00000000a762','00000000-0000-4000-8000-00000000a763');
set local bevi.rpc_bypass='false';
insert into public.follows(follower_id,followee_id) values
 ('00000000-0000-4000-8000-00000000a762','00000000-0000-4000-8000-00000000a761'),
 ('00000000-0000-4000-8000-00000000a763','00000000-0000-4000-8000-00000000a762');
insert into public.post_notification_subscriptions(subscriber_id,target_id) values
 ('00000000-0000-4000-8000-00000000a762','00000000-0000-4000-8000-00000000a761');
insert into public.bevs(id,name,category_id,photo_path,price_tier,status,merged_into) values
 ('00000000-0000-4000-8000-00000000b761','Compatibility beverage','soda','catalog.jpg',1,'active',null),
 ('00000000-0000-4000-8000-00000000b762','Compatibility merged','soda','catalog.jpg',1,'merged','00000000-0000-4000-8000-00000000b761'),
 ('00000000-0000-4000-8000-00000000b763','Compatibility second','soda','catalog.jpg',1,'active',null);
insert into public.venues(id,name,kind,lat,lng,source,hours_known,hours_osm) values
 ('00000000-0000-4000-8000-00000000c761','Compatibility venue','craft',40.75,-73.98,'manual',true,'unsupported hours');
insert into storage.objects(bucket_id,name) values('bev-photos','00000000-0000-4000-8000-00000000a761/shared.jpg');
create temporary table compat_posts(first_id bigint,occasion_id bigint,last_id bigint);
grant all on compat_posts to authenticated;
set local role authenticated;
set local request.jwt.claims='{"sub":"00000000-0000-4000-8000-00000000a761","role":"authenticated"}';
select * from public.submit_ranking('00000000-0000-4000-8000-00000000b761',3::smallint,0,0,'[]','Original');
insert into compat_posts(first_id) select max(id) from public.feed_events where actor_id=auth.uid();
select public.update_ranking_note('00000000-0000-4000-8000-00000000b761','Live caption');
select is((select note from public.get_feed(50,null) where id=(select first_id from compat_posts)),'Live caption','3.16 feed still reads live preference captions');
select is((select note from public.get_feed_history(50,null) where id=(select first_id from compat_posts)),'Original','new feed reads the independent snapshot');
update compat_posts set occasion_id=(public.log_tasting('00000000-0000-4000-8000-00000000b762','occasion-request','Occasion','00000000-0000-4000-8000-00000000c761')->>'id')::bigint;
select is((public.list_bev_tastings('00000000-0000-4000-8000-00000000b761')->0->>'bevId'),'00000000-0000-4000-8000-00000000b761','log_tasting resolves a merged Bev id');
select is(public.get_tasting_snapshots(array[(select occasion_id from compat_posts)])->0->'venue'->>'name','Compatibility venue','tasting venue exposes the shared projection');
select is(public.get_tasting_snapshots(array[(select occasion_id from compat_posts)])->0->'venue'->>'hours_known','false','venue hours are evaluated by venue_json');
select ok(not ((public.get_tasting_snapshots(array[(select occasion_id from compat_posts)])->0->'venue') ?| array['created_at','updated_at','status','source','geo']),'tasting venue does not expose the raw table row');
select is((select count(*)::int from public.get_feed(50,null)),1,'legacy feed excludes occasions even before a rerank');
select throws_ok($q$select * from public.get_post((select occasion_id from compat_posts))$q$,'P0002','BEVI_NOT_FOUND','legacy post RPC never exposes an occasion');
set local request.jwt.claims='{"sub":"00000000-0000-4000-8000-00000000a762","role":"authenticated"}';
select public.like_post((select occasion_id from compat_posts));
select public.add_comment((select occasion_id from compat_posts),'Occasion reaction');
select public.like_post((select first_id from compat_posts));
select public.add_comment((select first_id from compat_posts),'Ranking reaction');
reset role;
select is((select count(*)::int from public.push_outbox where kind='post' and feed_event_id=(select first_id from compat_posts)),1,'a subscribed follower still gets a new ranking push');
select is((select count(*)::int from public.push_outbox where feed_event_id=(select occasion_id from compat_posts)),0,'no occasion or engagement push can lead to a missing legacy post');
select is((select count(*)::int from public.notifications where feed_event_id=(select occasion_id from compat_posts)),0,'occasion likes and comments skip the legacy inbox');
select is((select count(*)::int from public.notifications where feed_event_id=(select first_id from compat_posts) and kind in ('like','comment')),2,'ranking likes and comments still notify');
select is((select count(*)::int from public.post_likes where feed_event_id=(select occasion_id from compat_posts)),1,'the occasion like is saved');
select is((select count(*)::int from public.post_comments where feed_event_id=(select occasion_id from compat_posts)),1,'the occasion comment is saved');
set local role authenticated;
set local request.jwt.claims='{"sub":"00000000-0000-4000-8000-00000000a761","role":"authenticated"}';
select * from public.rerank_bev('00000000-0000-4000-8000-00000000b761',2::smallint,0,0,'[]','Newest');
update compat_posts set last_id=(select max(id) from public.feed_events where actor_id=auth.uid());
select is((select count(*)::int from public.get_feed(50,null)),1,'legacy feed has only newest ranking after rerank');
select is((select id from public.get_feed(50,null)),(select last_id from compat_posts),'newest ranking wins');
select is((select count(*)::int from public.get_feed(50,(select last_id from compat_posts))),0,'older page does not resurrect an earlier ranking');
select is((select count(*)::int from public.get_feed_history(50,null)),3,'new feed preserves both rankings and the occasion');
select is((select count(*)::int from public.get_user_feed(auth.uid(),50,null)),1,'legacy profile has only newest ranking');
select is((select count(*)::int from public.get_user_feed_history(auth.uid(),50,null)),3,'new profile has complete history');
select throws_ok($q$select * from public.get_post((select first_id from compat_posts))$q$,'P0002','BEVI_NOT_FOUND','legacy deep link cannot expose superseded ranking');
select is((select note from public.get_post_history((select first_id from compat_posts))),'Original','new deep link retains old post');
select is((select note from public.get_post((select last_id from compat_posts))),'Newest','legacy newest post stays readable');
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-00000000a762","role":"authenticated"}',true);
select is((select count(*)::int from public.get_feed(50,null)),1,'follower sees one legacy ranking');
select is((select count(*)::int from public.get_feed_history(50,null)),3,'follower sees full new history');
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-00000000a763","role":"authenticated"}',true);
select is((select count(*)::int from public.get_explore(50,now(),0) where actor_id='00000000-0000-4000-8000-00000000a761'),1,'legacy Explore shows one newest ranking and no occasion');
select is((select count(*)::int from public.get_explore_history(50,now(),0) where actor_id='00000000-0000-4000-8000-00000000a761'),3,'new Explore can show history');
select throws_ok($q$select * from public.get_post_history((select first_id from compat_posts))$q$,'P0002','BEVI_NOT_FOUND','history deep links retain existing post visibility');
reset role;
select ok((select convalidated from pg_constraint where conrelid='public.feed_events'::regclass and conname='feed_events_ranking_id_fkey'),'FK validated by the separate cleanup migration');
select is((select confdeltype::text from pg_constraint where conrelid='public.feed_events'::regclass and conname='feed_events_ranking_id_fkey'),'n','FK preserves snapshots on rerank');
select ok((select ranking_photos_enabled from public.app_config),'existing app-config signal confirms installed photo RPCs');

insert into public.tasting_media_cleanup(owner_id,path,claimed_at) values
 ('00000000-0000-4000-8000-00000000a761','00000000-0000-4000-8000-00000000a761/shared.jpg',now());
set local role authenticated;
set local request.jwt.claims='{"sub":"00000000-0000-4000-8000-00000000a761","role":"authenticated"}';
select throws_ok($q$select public.log_tasting('00000000-0000-4000-8000-00000000b761','claimed-occasion',null,null,array['00000000-0000-4000-8000-00000000a761/shared.jpg'])$q$,
 '22023','BEVI_VALIDATION','log cannot attach a photo already claimed for deletion');
select throws_ok($q$select public.submit_ranking_with_photos('00000000-0000-4000-8000-00000000b763',3::smallint,0,0,array['00000000-0000-4000-8000-00000000a761/shared.jpg'])$q$,
 '22023','BEVI_VALIDATION','submit cannot attach a photo already claimed for deletion');
select throws_ok($q$select public.rerank_bev_with_photos('00000000-0000-4000-8000-00000000b761',3::smallint,0,0,array['00000000-0000-4000-8000-00000000a761/shared.jpg'])$q$,
 '22023','BEVI_VALIDATION','rerank cannot attach a photo already claimed for deletion');
reset role;
update public.tasting_media_cleanup set claimed_at=null;
set local role authenticated;
select lives_ok($q$select public.log_tasting('00000000-0000-4000-8000-00000000b761','safe-occasion',null,null,array['00000000-0000-4000-8000-00000000a761/shared.jpg'])$q$,'an unclaimed queued photo can be safely retained');
select public.remove_ranking('00000000-0000-4000-8000-00000000b761');
select is((select count(*)::int from public.get_feed(50,null)),0,'remove ranking clears every legacy ranking post');
select is((select count(*)::int from public.get_feed_history(50,null)),2,'independent occasions survive preference removal');
reset role;
select is((select count(*)::int from public.tasting_media_cleanup),0,'successful attachment cancels its reservation');
insert into public.bev_icon_jobs(bev_id,source_photo_path) values
 ('00000000-0000-4000-8000-00000000b763','00000000-0000-4000-8000-00000000a761/icon-source.jpg');
insert into public.tasting_media_cleanup(owner_id,path) values
 ('00000000-0000-4000-8000-00000000a761','00000000-0000-4000-8000-00000000a761/icon-source.jpg');
select is((select count(*)::int from public.claim_tasting_media_cleanup()),0,'icon-job source photos stay on the cleanup keep-list');
select ok(not has_function_privilege('authenticated','private.reserve_tasting_photos(text[])','EXECUTE'),'attachment reservation is not a direct client endpoint');
select ok((select array_to_string(proconfig,',') like '%search_path=%' from pg_proc where oid='public.named_list_json(public.named_lists)'::regprocedure),'named list helper pins search_path');

set local role authenticated;
select throws_ok($q$select public.begin_recommendation_request('test',repeat('s',101),now(),'[]')$q$,'22023','BEVI_VALIDATION','recommendation scope is bounded');
reset role;
-- Fill a single user's received-today budget without relying on the minute limiter.
insert into public.usage_events(user_id,event_id,session_id,name,occurred_at,platform,app_version,build,properties,is_internal)
select '00000000-0000-4000-8000-00000000a761',gen_random_uuid(),'00000000-0000-4000-8000-00000000a760','foreground',now(),'ios','0.1.0','13','{}',false from generate_series(1,2000);
create function pg_temp.usage_event(eid uuid) returns jsonb language sql as $$
 select jsonb_build_array(jsonb_build_object('schemaVersion',1,'id',eid,'sessionId','00000000-0000-4000-8000-00000000a760',
 'name','foreground','occurredAt',now(),'platform','ios','appVersion','0.1.0','build','13','properties','{}'::jsonb));
$$;
create temporary table retry_event as select event_id from public.usage_events
 where user_id='00000000-0000-4000-8000-00000000a761' order by event_id limit 2;
grant select on retry_event to authenticated;
set local role authenticated;
select throws_ok($q$select public.record_usage_events(pg_temp.usage_event(gen_random_uuid()),auth.uid())$q$,'P0001','BEVI_RATE_LIMITED','daily usage cap limits a single user');
select is(public.record_usage_events((select jsonb_agg(pg_temp.usage_event(event_id)->0 order by event_id) from retry_event),auth.uid())->'acceptedIds',
 (select jsonb_agg(event_id order by event_id) from retry_event),'a full-budget retry acknowledges every accepted ID in order');
select throws_ok($q$select public.record_usage_events(pg_temp.usage_event((select min(event_id::text)::uuid from retry_event)) ||
 pg_temp.usage_event(gen_random_uuid()),auth.uid())$q$,'P0001','BEVI_RATE_LIMITED','a replay cannot sneak a new event past the daily cap');
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-00000000a762","role":"authenticated"}',true);
select lives_ok($q$select public.record_usage_events(pg_temp.usage_event(gen_random_uuid()),auth.uid())$q$,'one user does not consume another daily usage budget');
reset role;
select * from finish();
rollback;
