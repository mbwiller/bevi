begin;
select no_plan();
insert into auth.users(id,email,raw_user_meta_data,aud,role) values
 ('00000000-0000-4000-8000-000000003561','pgtapfeedbackme@users.bevi.app','{}','authenticated','authenticated'),
 ('00000000-0000-4000-8000-000000003562','pgtapfeedbackother@users.bevi.app','{}','authenticated','authenticated');
insert into public.bevs(id,name,category_id,photo_path,price_tier) values
 ('00000000-0000-4000-8000-000000356001','Feedback fixture soda','soda','test.jpg',1);
create temporary table feedback_request(id uuid); grant select,insert on feedback_request to authenticated;
set local role authenticated;
set local request.jwt.claims='{"sub":"00000000-0000-4000-8000-000000003561","role":"authenticated"}';
select public.set_recommendation_hidden('00000000-0000-4000-8000-000000356001',true);
select public.set_recommendation_hidden('00000000-0000-4000-8000-000000356001',true);
select is(cardinality(public.get_hidden_recommendations()),1,'dismissal is idempotent and persistent');
select is((select count(*)::int from public.rankings where user_id=auth.uid()),0,'dismissal never writes a ranking or dislike');
select public.set_recommendation_hidden('00000000-0000-4000-8000-000000356001',false);
select is(cardinality(public.get_hidden_recommendations()),0,'undo restores eligibility');
insert into feedback_request select public.begin_recommendation_request('ranking-1.10/feedback-1','soda',now(),
 '[{"bevId":"00000000-0000-4000-8000-000000356001","position":0}]');
select is((select count(*)::int from public.recommendation_impressions),0,'a served list is not an actual impression');
select public.record_recommendation_impressions((select id from feedback_request),
 '[{"bevId":"00000000-0000-4000-8000-000000356001","position":0}]');
select public.record_recommendation_impressions((select id from feedback_request),
 '[{"bevId":"00000000-0000-4000-8000-000000356001","position":0}]');
select is((select count(*)::int from public.recommendation_impressions),1,'duplicate viewability callbacks are idempotent');
select public.add_want_to_try('00000000-0000-4000-8000-000000356001',null::uuid,null::uuid);
select public.add_want_to_try('00000000-0000-4000-8000-000000356001',null::uuid,null::uuid);
select is((select count(*)::int from public.recommendation_outcomes where kind='saved'),1,'an idempotent save creates one outcome');
select is((select request_id from public.recommendation_outcomes where kind='saved'),(select id from feedback_request),'save relates to its served/exposure identity');
select public.remove_want_to_try('00000000-0000-4000-8000-000000356001');
select is((select count(*)::int from public.recommendation_outcomes where kind='unsaved'),1,'a reversal persists independently of current saved rows');
select * from public.submit_ranking('00000000-0000-4000-8000-000000356001',3::smallint,0,0,'[]'::jsonb,null);
select is((select count(*)::int from public.recommendation_outcomes where kind='ranked'),1,'ranking conversion is recorded');
select * from public.rerank_bev('00000000-0000-4000-8000-000000356001',2::smallint,0,0,'[]'::jsonb,null);
select is((select count(*)::int from public.recommendation_outcomes where kind='reranked'),1,'delete/reinsert reranking records a preference change');
select is((select count(*)::int from public.recommendation_outcomes where kind='ranking_removed'),0,'reranking does not look like a separate removal/conversion');
set local request.jwt.claims='{"sub":"00000000-0000-4000-8000-000000003562","role":"authenticated"}';
select is((select count(*)::int from public.recommendation_requests),0,'another user cannot read requests');
select throws_ok($$ select public.record_recommendation_impressions((select id from feedback_request),'[]') $$,'P0002','BEVI_NOT_FOUND','another user cannot claim an impression');
select is(cardinality(public.get_hidden_recommendations()),0,'hidden suggestions are account-private');
reset role;
select ok(not has_table_privilege('authenticated','public.recommendation_outcomes','INSERT'),'direct outcome writes are refused');
select ok(not has_function_privilege('anon','public.reset_hidden_recommendations()','EXECUTE'),'anonymous feedback is refused');
select * from finish(); rollback;
