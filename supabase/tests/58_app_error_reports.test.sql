begin;
select no_plan();
insert into auth.users(id,email,raw_user_meta_data,aud,role) values
 ('00000000-0000-4000-8000-000000003631','pgtaperroruser@users.bevi.app','{}','authenticated','authenticated'),
 ('00000000-0000-4000-8000-000000003632','pgtaperroradmin@users.bevi.app','{}','authenticated','authenticated');
set local bevi.rpc_bypass='true';
update public.profiles set role='admin' where id='00000000-0000-4000-8000-000000003632';
set local bevi.rpc_bypass='false';
set local role authenticated;
set local request.jwt.claims='{"sub":"00000000-0000-4000-8000-000000003631","role":"authenticated"}';
select is(public.record_app_error('{"id":"test-report-123","name":"Error","message":"password=example https://example.com/a?token=example","source":"test","platform":"ios","extra":{"password":"never keep"}}'), 'test-report-123','reports have an observable receipt');
select public.record_app_error('{"id":"test-report-123","name":"Error","message":"second","source":"test","platform":"ios"}');
select is((select count(*)::int from public.app_error_reports),0,'ordinary users cannot read diagnostics');
select throws_ok($$select public.record_app_error('{"id":"invalid-input","name":"Error","message":"x","source":"anything","platform":"ios"}')$$,'22023','BEVI_VALIDATION: invalid error report','sources are allowlisted');
set local request.jwt.claims='{"sub":"00000000-0000-4000-8000-000000003632","role":"authenticated"}';
select is((select count(*)::int from public.app_error_reports),1,'retries with the same ID are deduplicated');
select is((select report->>'message' from public.app_error_reports),'password=[redacted] https://example.com/a','server scrubs credentials and URL parameters');
select ok((select not report ? 'extra' from public.app_error_reports),'unapproved fields are never persisted');
reset role;
select ok(not has_table_privilege('authenticated','public.app_error_reports','INSERT'),'writes require the RPC');
select ok(not has_function_privilege('authenticated','private.scrub_app_error_text(text)','EXECUTE'),'the private scrubber grants clients no read oracle');
delete from auth.users where id='00000000-0000-4000-8000-000000003631';
select is((select count(*)::int from public.app_error_reports),0,'account deletion removes diagnostics');
select ok(exists(select 1 from cron.job where jobname='purge-app-error-reports'),'30-day purge is scheduled');
select * from finish(); rollback;
