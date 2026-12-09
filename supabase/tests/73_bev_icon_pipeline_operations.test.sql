begin;
select no_plan();

delete from vault.secrets where name in ('icon_function_url','icon_webhook_token');
create temp table icon_health_before as select public.get_bev_icon_pipeline_health(
  'https://abcdefghijklmnopqrst.supabase.co/functions/v1/generate-bev-icon',
  encode(extensions.digest(repeat('pgtap-only-',4),'sha256'),'hex')) as value;
select is((select value->>'ready' from icon_health_before),'false','missing wiring is not ready');
select is((select value#>>'{checks,functionUrlMatches}' from icon_health_before),'false','missing URL is explicit');
select is((select value#>>'{checks,webhookTokenMatches}' from icon_health_before),'false','missing bearer is explicit');

select lives_ok($q$select public.configure_bev_icon_worker(
  'https://abcdefghijklmnopqrst.supabase.co/functions/v1/generate-bev-icon', repeat('pgtap-only-',4))$q$,
  'operator configures dedicated webhook wiring');
select lives_ok($q$select public.configure_bev_icon_worker(
  'https://abcdefghijklmnopqrst.supabase.co/functions/v1/generate-bev-icon', repeat('pgtap-only-',4))$q$,
  'configuration is idempotent');
select is((select count(*)::integer from vault.secrets where name in ('icon_function_url','icon_webhook_token')),2,'exactly two icon secrets');
select is((select count(*)::integer from cron.job where jobname='drain-bev-icon-jobs'),1,'exactly one drain schedule');
select is((public.get_bev_icon_pipeline_health('https://abcdefghijklmnopqrst.supabase.co/functions/v1/generate-bev-icon',
  encode(extensions.digest(repeat('pgtap-only-',4),'sha256'),'hex'))->>'ready'),'true','complete wiring is ready');
select is((public.get_bev_icon_pipeline_health('https://otherprojecttestabcd.supabase.co/functions/v1/generate-bev-icon',
  repeat('0',64))#>>'{checks,functionUrlMatches}'),'false','wrong endpoint is detected');
select is((public.get_bev_icon_pipeline_health('https://abcdefghijklmnopqrst.supabase.co/functions/v1/generate-bev-icon',
  repeat('0',64))#>>'{checks,webhookTokenMatches}'),'false','mismatched bearer is detected without revealing it');

select lives_ok($q$select public.configure_bev_icon_worker(
  'https://abcdefghijklmnopqrst.supabase.co/functions/v1/generate-bev-icon', repeat('rotated-test-',4))$q$,
  'rotation updates the existing token');
select is((select count(*)::integer from vault.secrets where name='icon_webhook_token'),1,'rotation creates no duplicate');
select ok(position(repeat('rotated-test-',4) in public.get_bev_icon_pipeline_health(
  'https://abcdefghijklmnopqrst.supabase.co/functions/v1/generate-bev-icon',repeat('0',64))::text)=0,'diagnostics never return the webhook token');

select cron.alter_job(jobid, active := false) from cron.job where jobname='drain-bev-icon-jobs';
select is((public.get_bev_icon_pipeline_health('https://abcdefghijklmnopqrst.supabase.co/functions/v1/generate-bev-icon',
  repeat('0',64))#>>'{checks,drainScheduled}'),'false','disabled scheduler is not ready');
select lives_ok($q$select public.configure_bev_icon_worker(
  'https://abcdefghijklmnopqrst.supabase.co/functions/v1/generate-bev-icon',repeat('rotated-test-',4))$q$,'configuration repairs a disabled scheduler');
select ok((select active from cron.job where jobname='drain-bev-icon-jobs'),'drain restored');
update storage.buckets set allowed_mime_types=array['image/png'] where id='bev-style-refs';
select is((public.get_bev_icon_pipeline_health('https://abcdefghijklmnopqrst.supabase.co/functions/v1/generate-bev-icon',
  repeat('0',64))#>>'{checks,styleBucket}'),'false','missing reference-index MIME support is detected');

select throws_ok($q$select public.configure_bev_icon_worker('https://example.com/functions/v1/generate-bev-icon',repeat('pgtap-only-',4))$q$,
  '22023','BEVI_VALIDATION','unrelated endpoints are rejected');
select throws_ok($q$select public.configure_bev_icon_worker('https://abcdefghijklmnopqrst.supabase.co/functions/v1/generate-bev-icon','short')$q$,
  '22023','BEVI_VALIDATION','short tokens are rejected');
select throws_ok($q$select public.configure_bev_icon_worker('https://abcdefghijklmnopqrst.supabase.co/functions/v1/generate-bev-icon','sb_secret_'||repeat('x',40))$q$,
  '22023','BEVI_VALIDATION','privileged Supabase keys cannot become webhook tokens');
select ok(not has_function_privilege('anon','public.configure_bev_icon_worker(text,text)','execute'),'anonymous callers cannot configure');
select ok(not has_function_privilege('authenticated','public.configure_bev_icon_worker(text,text)','execute'),'app users cannot configure');
select ok(not has_function_privilege('authenticated','public.get_bev_icon_pipeline_health(text,text)','execute'),'app users cannot read queue diagnostics');
select ok(has_function_privilege('service_role','public.configure_bev_icon_worker(text,text)','execute'),'operator can configure');
select ok(has_function_privilege('service_role','public.get_bev_icon_pipeline_health(text,text)','execute'),'operator can inspect');

-- No real wake-up in this rolled-back test. Work stays durable without Vault.
delete from vault.secrets where name in ('icon_function_url','icon_webhook_token');
insert into auth.users(id,email,raw_user_meta_data,aud,role) values
 ('00000000-0000-4000-8000-0000000fb073','icon-ops@users.bevi.app','{"invite_code":"local-test-invite-code"}','authenticated','authenticated');
insert into storage.objects(bucket_id,name,owner_id) values
 ('bev-photos','00000000-0000-4000-8000-0000000fb073/original.jpg','00000000-0000-4000-8000-0000000fb073'),
 ('bev-photos','00000000-0000-4000-8000-0000000fb073/current.jpg','00000000-0000-4000-8000-0000000fb073'),
 ('bev-photos','00000000-0000-4000-8000-0000000fb073/../unsafe.jpg','00000000-0000-4000-8000-0000000fb073');
insert into public.bevs(id,name,brand,category_id,price_tier,status,source,photo_path,created_by)
select ('00000000-0000-4000-8073-'||lpad(i::text,12,'0'))::uuid,
  'Icon ops '||i,'pgTAP icon ops','coffee',2,'active','user',
  '00000000-0000-4000-8000-0000000fb073/current.jpg','00000000-0000-4000-8000-0000000fb073'::uuid
from generate_series(1,12) i;
-- 1: no job, 2: expired, 3: terminal, 4: completed, 5: generated art,
-- 6: authored art, 7: live lease, 8: already queued, 9: photo missing,
-- 10: hidden, 11: unsafe photo path, 12: catalog row with a stored photo.
insert into public.bev_icon_jobs(bev_id,source_photo_path,status,created_at,retryable,attempt_count,started_at,completed_at,claim_token)
select ('00000000-0000-4000-8073-'||lpad(i::text,12,'0'))::uuid,
  '00000000-0000-4000-8000-0000000fb073/original.jpg',
  case i when 2 then 'pending' when 3 then 'failed' when 4 then 'completed' when 7 then 'processing' else 'pending' end,
  case when i=2 then now()-interval '2 days' else now() end,
  i not in (3,4),case when i in (3,7) then 5 else 0 end,
  case when i=7 then now() else null end,
  case when i=4 then now() else null end,
  case when i=7 then gen_random_uuid() else null end
from unnest(array[2,3,4,7,8]) i;
update public.bev_icon_jobs set source_photo_path='00000000-0000-4000-8000-0000000fb073/deleted-original.jpg'
 where bev_id='00000000-0000-4000-8073-000000000003';
update public.bevs set generated_icon_path='kept/icon.png',icon_status='completed'
 where id='00000000-0000-4000-8073-000000000005';
insert into public.bev_icons(bev_id,slug,path,sha256,style_version,status)
 values('00000000-0000-4000-8073-000000000006','ops-authored','ops-authored.'||repeat('0',16)||'.svg',repeat('0',64),'test','needs-review');
update public.bevs set photo_path='00000000-0000-4000-8000-0000000fb073/missing.jpg' where id='00000000-0000-4000-8073-000000000009';
update public.bevs set status='hidden' where id='00000000-0000-4000-8073-000000000010';
update public.bevs set photo_path='00000000-0000-4000-8000-0000000fb073/../unsafe.jpg' where id='00000000-0000-4000-8073-000000000011';
update public.bevs set source='seed' where id='00000000-0000-4000-8073-000000000012';

select results_eq($q$select bev_id from public.backfill_bev_icon_jobs()$q$,
  $q$select ('00000000-0000-4000-8073-'||lpad(i::text,12,'0'))::uuid from unnest(array[1,2,3,12]) i$q$,
  'preview includes only missing art with safe existing photos and recoverable jobs');
select is((select count(*)::integer from public.bev_icon_jobs where bev_id::text like '00000000-0000-4000-8073-%'),5,'preview creates no jobs');
select is((select attempt_count from public.bev_icon_jobs where bev_id='00000000-0000-4000-8073-000000000003'),5,'preview resets nothing');
select results_eq($q$select bev_id from public.backfill_bev_icon_jobs(1,false,'00000000-0000-4000-8073-000000000002')$q$,
  $q$values('00000000-0000-4000-8073-000000000003'::uuid)$q$,'bounded cursor preview is stable');
select is((select count(*)::integer from public.backfill_bev_icon_jobs(2,true)),2,'apply honors the batch cap');
select is((select source_photo_path from public.bev_icon_jobs where bev_id='00000000-0000-4000-8073-000000000002'),
  '00000000-0000-4000-8000-0000000fb073/original.jpg','retry keeps the original photo when available');
select is((select status from public.bev_icon_jobs where bev_id='00000000-0000-4000-8073-000000000002'),'pending','expired job gets a fresh pending lifetime');
select ok((select created_at=now() and next_attempt_at=now() and attempt_count=0 and retryable
 from public.bev_icon_jobs where bev_id='00000000-0000-4000-8073-000000000002'),'expired retries become claimable');
select is((select count(*)::integer from public.backfill_bev_icon_jobs(25,true)),2,'next batch resumes remaining work');
select is((select source_photo_path from public.bev_icon_jobs where bev_id='00000000-0000-4000-8073-000000000003'),
 '00000000-0000-4000-8000-0000000fb073/current.jpg','missing original falls back to the existing current photo');
select is((select count(*)::integer from public.backfill_bev_icon_jobs(25,true)),0,'re-running apply never resets newly queued jobs');
select is((select status from public.bev_icon_jobs where bev_id='00000000-0000-4000-8073-000000000004'),'completed','completed jobs remain untouched');
select is((select generated_icon_path from public.bevs where id='00000000-0000-4000-8073-000000000005'),'kept/icon.png','generated artwork stays intact');
select is((select attempt_count from public.bev_icon_jobs where bev_id='00000000-0000-4000-8073-000000000007'),5,'live lease stays intact even on its final attempt');
select is((select count(*)::integer from public.claim_bev_icon_jobs_v2(25) where bev_id in
 ('00000000-0000-4000-8073-000000000001','00000000-0000-4000-8073-000000000002','00000000-0000-4000-8073-000000000003','00000000-0000-4000-8073-000000000012')),4,
 'normal worker claim consumes the backfill without a second queue');
select throws_ok($q$select public.backfill_bev_icon_jobs(26,true)$q$,'22023','BEVI_VALIDATION','unbounded batches are rejected');
select ok(not has_function_privilege('authenticated','public.backfill_bev_icon_jobs(integer,boolean,uuid)','execute'),'app users cannot requeue work');
select ok(not has_function_privilege('anon','public.backfill_bev_icon_jobs(integer,boolean,uuid)','execute'),'anonymous callers cannot requeue work');
select ok(not has_table_privilege('authenticated','public.bev_icon_backfill_candidates','select'),'app users cannot read source paths');
select ok(has_function_privilege('service_role','public.backfill_bev_icon_jobs(integer,boolean,uuid)','execute'),'operators can backfill');

-- Artwork can arrive through a merge/publish after the backfill snapshot.
insert into public.bevs(id,name,brand,category_id,price_tier,status,source,photo_path,created_by)
select ('00000000-0000-4000-8073-'||lpad(i::text,12,'0'))::uuid,
  'Icon ops race '||i,'pgTAP icon ops','coffee',2,'active','user',
  '00000000-0000-4000-8000-0000000fb073/current.jpg','00000000-0000-4000-8000-0000000fb073'::uuid
from generate_series(13,15) i;
select is((select count(*)::integer from public.backfill_bev_icon_jobs(3,true)),3,'race fixtures are initially missing artwork');
insert into public.bev_icons(bev_id,slug,path,sha256,style_version,status)
 values('00000000-0000-4000-8073-000000000013','ops-late-authored','ops-late-authored.'||repeat('1',16)||'.svg',repeat('1',64),'test','needs-review');
create temp table icon_race_claims as select * from public.claim_bev_icon_jobs_v2(25);
select ok(not exists(select 1 from icon_race_claims where bev_id='00000000-0000-4000-8073-000000000013'),'art supplied after enqueue prevents a provider claim');
select is((select status from public.bev_icon_jobs where bev_id='00000000-0000-4000-8073-000000000013'),'completed','supplied art satisfies queued work');
update public.bevs set generated_icon_path='merge/keep.png',icon_status='completed' where id='00000000-0000-4000-8073-000000000014';
insert into public.bev_icons(bev_id,slug,path,sha256,style_version,status)
 values('00000000-0000-4000-8073-000000000015','ops-inflight-authored','ops-inflight-authored.'||repeat('2',16)||'.svg',repeat('2',64),'test','needs-review');
select public.finish_bev_icon_job_v2(bev_id,claim_token,'completed',bev_id::text||'/'||claim_token::text||'/icon-768.png')
 from icon_race_claims;
select is((select generated_icon_path from public.bevs where id='00000000-0000-4000-8073-000000000014'),'merge/keep.png','in-flight completion cannot replace art supplied by a merge');
select ok((select generated_icon_path is null from public.bevs where id='00000000-0000-4000-8073-000000000015'),'in-flight completion cannot supersede newly authored art');
select * from finish();
rollback;
