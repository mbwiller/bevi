begin;
select no_plan();

select ok(not has_table_privilege('authenticated', 'public.ranking_preferences', 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE')
  and not has_table_privilege('anon', 'public.ranking_preferences', 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE'),
  'private answers have no client table surface');
select ok(not has_function_privilege('anon', 'public.set_taste_feedback(uuid,uuid,text,boolean)', 'EXECUTE')
  and has_function_privilege('authenticated', 'public.set_taste_feedback(uuid,uuid,text,boolean)', 'EXECUTE'),
  'only signed-in clients can call the feedback RPC');
select ok((public.get_app_config()).taste_feedback_enabled, 'app config confirms support');

insert into auth.users(id, email, raw_user_meta_data, aud, role) values
  ('00000000-0000-4000-8000-00000000a791','tasteowner@users.bevi.app','{}','authenticated','authenticated'),
  ('00000000-0000-4000-8000-00000000a792','tasteother@users.bevi.app','{}','authenticated','authenticated');
set local bevi.rpc_bypass = 'true';
update public.profiles set onboarded = true, timezone = 'Asia/Kolkata', birth_date = (current_date - interval '17 years')::date
  where id in ('00000000-0000-4000-8000-00000000a791','00000000-0000-4000-8000-00000000a792');
set local bevi.rpc_bypass = 'false';
insert into public.bevs(id, name, category_id, photo_path, price_tier, status, merged_into) values
 ('00000000-0000-4000-8000-00000000b791','Tea one','boba','cup.jpg',1,'active',null),
 ('00000000-0000-4000-8000-00000000b792','Tea two','tea','cup.jpg',2,'active',null),
 ('00000000-0000-4000-8000-00000000b793','Tea three','tea','cup.jpg',3,'active',null),
 ('00000000-0000-4000-8000-00000000b794','Tea merged','tea','cup.jpg',3,'merged','00000000-0000-4000-8000-00000000b793'),
 ('00000000-0000-4000-8000-00000000b795','Tea hidden','tea','cup.jpg',3,'hidden',null),
 ('00000000-0000-4000-8000-00000000b796','Gated beer','beer','cup.jpg',3,'active',null);
insert into public.bev_flavor_profiles(bev_id, base, carbonated, caffeine, sweetness, dairy, alcohol, serve)
  select id, 'tea', false, 1, 3, false, category_id = 'beer', 'cold'
    from public.bevs where id in ('00000000-0000-4000-8000-00000000b793','00000000-0000-4000-8000-00000000b795','00000000-0000-4000-8000-00000000b796');
update public.bevs set upc = '9876543210123' where id = '00000000-0000-4000-8000-00000000b793';

create temp table taste_case(liked uuid, disliked uuid, event_id bigint, snap jsonb);
grant select, insert, update on taste_case to authenticated;
set local role authenticated;
set local request.jwt.claims = '{}';
select throws_ok($$ select public.set_taste_feedback(null,null,null,null) $$,
  '42501','BEVI_UNAUTHORIZED','auth is checked before validation');
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-00000000a791","role":"authenticated"}';
select throws_ok($$ select public.set_taste_feedback('00000000-0000-4000-8000-00000000b796',null,'just_this',null) $$,
  'P0002','BEVI_NOT_FOUND','age-restricted drinks cannot take feedback');
select throws_ok($$ select public.set_taste_feedback('00000000-0000-4000-8000-00000000b795',null,'just_this',null) $$,
  'P0002','BEVI_NOT_FOUND','hidden catalog entries are unavailable');
select throws_ok($$ select public.set_taste_feedback('00000000-0000-4000-8000-00000000b793',null,'free text',null) $$,
  '22023','BEVI_VALIDATION','reasons are strictly allowlisted');
select throws_ok($$ select public.set_taste_feedback('00000000-0000-4000-8000-00000000b793',null,null,false) $$,
  '22023','BEVI_VALIDATION','a hide cannot take a repeat answer');
select public.set_recommendation_hidden('00000000-0000-4000-8000-00000000b794', true);
select is(public.get_prediction_snapshot() #> '{taste,profiles}', '[]'::jsonb,
  'no profile payload before a relevant category signal');
select public.set_taste_feedback('00000000-0000-4000-8000-00000000b794',null,'too_sweet',null);
select ok((public.get_prediction_snapshot() #> '{taste,profiles}') @>
  '[["00000000-0000-4000-8000-00000000b793",null,false,"tea",false,1,3,false,"cold"]]',
  'a sweetness reason can use a new category without inventing a ranking');
select public.set_taste_feedback('00000000-0000-4000-8000-00000000b794',null,'too_expensive',null);
select ok(public.get_prediction_snapshot() #> '{taste,reasons}' @> '[["00000000-0000-4000-8000-00000000b793","too_expensive"]]',
  'feedback resolves a merged drink');
select public.set_recommendation_hidden('00000000-0000-4000-8000-00000000b793', false);
select throws_ok($$ select public.set_taste_feedback('00000000-0000-4000-8000-00000000b793',null,'too_sweet',null) $$,
  '23505','BEVI_STALE_TASTE','a late answer after undo cannot recreate a hide');
select is(public.get_prediction_snapshot() #> '{taste,reasons}', '[]'::jsonb, 'undo removes the reason');
select public.set_recommendation_hidden('00000000-0000-4000-8000-00000000b793', true);
select public.set_taste_feedback('00000000-0000-4000-8000-00000000b793',null,'just_this',null);
select public.reset_hidden_recommendations();
select is(public.get_prediction_snapshot() #> '{taste,reasons}', '[]'::jsonb, 'reset removes hide reasons');

select * from public.rank_with_order('00000000-0000-4000-8000-00000000b791',3::smallint,0,0,
  '{"milk":"Oat","sweetness":0,"ice":"none","extras":"never copied","size":"large","toppings":"pearls"}',false);
select * from public.submit_ranking('00000000-0000-4000-8000-00000000b792',1::smallint,0,0,'[]'::jsonb,null);
insert into taste_case(liked, disliked, event_id)
 select a.id, b.id, e.id from public.rankings a join public.rankings b on b.user_id = a.user_id
 join public.feed_events e on e.ranking_id = a.id where a.user_id = auth.uid() and a.bucket = 3 and b.bucket = 1;
select public.log_tasting_with_order('00000000-0000-4000-8000-00000000b791','taste-quick-log','{"milk":"Soy"}');
select public.save_drink_usual('00000000-0000-4000-8000-00000000b791','{"milk":"Almond"}');
select throws_ok($$select public.set_taste_feedback('00000000-0000-4000-8000-00000000b791',(select liked from taste_case),'preparation',null)$$,
  '22023','BEVI_VALIDATION','a Loved ranking cannot carry a dislike reason');
select throws_ok($$select public.set_taste_feedback('00000000-0000-4000-8000-00000000b792',(select disliked from taste_case),'preparation',true)$$,
  '22023','BEVI_VALIDATION','conflicting answers are rejected');
select throws_ok($$select public.set_taste_feedback('00000000-0000-4000-8000-00000000b792',(select disliked from taste_case),null,true)$$,
  '22023','BEVI_VALIDATION','a Disliked ranking cannot carry a repeat answer');
select public.set_taste_feedback('00000000-0000-4000-8000-00000000b791',(select liked from taste_case),null,false);
select public.set_taste_feedback('00000000-0000-4000-8000-00000000b792',(select disliked from taste_case),'too_bitter',null);
update taste_case set snap = public.get_prediction_snapshot();
select is((select snap #> '{taste,orders}' from taste_case),
  '[["00000000-0000-4000-8000-00000000b791",{"milk":"Oat","sweetness":0,"ice":"none"},false]]'::jsonb,
  'orders are limited to three fields on the current ranking post, including zero and no ice');
select is((select snap #> '{taste,reasons}' from taste_case),
  '[["00000000-0000-4000-8000-00000000b792","too_bitter"]]'::jsonb, 'a Disliked ranking has a separate reason');
select ok((select snap #> '{taste,profiles}' from taste_case) @>
  '[["00000000-0000-4000-8000-00000000b793",null,false,"tea",false,1,3,false,"cold"]]',
  'curated perception survives and a barcode excludes order hints');
select ok(not exists (select 1 from taste_case, jsonb_array_elements(snap #> '{taste,profiles}') as t
  where t->>0 in ('00000000-0000-4000-8000-00000000b795','00000000-0000-4000-8000-00000000b796')),
  'profile hints respect catalog and age filters');
select ok(not exists (select 1 from taste_case, jsonb_array_elements(snap->'bevs') as b where jsonb_array_length(b) <> 14),
  'old clients retain the same fourteen-element Bev tuples');

set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-00000000a792","role":"authenticated"}';
select is(public.get_prediction_snapshot() #> '{taste,orders}', '[]'::jsonb, 'other viewers receive no private orders');
select is(public.get_prediction_snapshot() #> '{taste,reasons}', '[]'::jsonb, 'other viewers receive no private reasons');
select throws_ok($$select public.set_taste_feedback('00000000-0000-4000-8000-00000000b791',(select liked from taste_case),null,true)$$,
  '23505','BEVI_STALE_TASTE','another viewer cannot change an answer');
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-00000000a791","role":"authenticated"}';
select public.set_taste_feedback('00000000-0000-4000-8000-00000000b792',(select disliked from taste_case),null,null);
select is(public.get_prediction_snapshot() #> '{taste,reasons}', '[]'::jsonb, 'null clears a ranking answer');
select public.set_taste_feedback('00000000-0000-4000-8000-00000000b792',(select disliked from taste_case),'preparation',null);
select * from public.rerank_bev('00000000-0000-4000-8000-00000000b792',2::smallint,0,0,'[]'::jsonb,null);
select is(public.get_prediction_snapshot() #> '{taste,reasons}', '[]'::jsonb, 're-ranking retires the prior reason');
select throws_ok($$select public.set_taste_feedback('00000000-0000-4000-8000-00000000b792',(select disliked from taste_case),'too_sweet',null)$$,
  '23505','BEVI_STALE_TASTE','the previous ranking id cannot change a replacement');
select throws_ok($$select public.set_taste_feedback('00000000-0000-4000-8000-00000000b792',
  (select id from public.rankings where user_id = auth.uid() and bucket = 2),null,true)$$,
  '23505','BEVI_STALE_TASTE','no repeat answer without a customized ranking post');

reset role;
delete from public.feed_events where id = (select event_id from taste_case);
select is((select count(*)::int from public.ranking_preferences),0,'post deletion retires its repeat answer');
select is((select count(*)::int from public.rankings where id = (select liked from taste_case)),1,'deleting the post keeps the ranking');
-- Previous local dates count once per drink. Today, old views and another account do not count.
with requests as (
  insert into public.recommendation_requests(user_id, policy, scope, snapshot_at, items, created_at)
  select ('00000000-0000-4000-8000-00000000a79' || who)::uuid, 'personal-test', ago::text, now(), '[]',
    (((now() at time zone 'Asia/Kolkata')::date - ago)::timestamp at time zone 'Asia/Kolkata')
  from (values (1,0),(1,1),(1,7),(1,8),(2,2)) as x(who,ago)
  returning id, created_at, scope, user_id
)
insert into public.recommendation_impressions(request_id, bev_id, position, observed_at)
select id, case when scope in ('1','7','0') then '00000000-0000-4000-8000-00000000b793'::uuid
  else '00000000-0000-4000-8000-00000000b792'::uuid end, 0, created_at from requests;
set local role authenticated;
select is(public.get_prediction_snapshot() #> '{taste,seen}',
  '[["00000000-0000-4000-8000-00000000b793",1]]'::jsonb,'only actual views from the preceding seven local days affect rotation');
select is(public.get_prediction_snapshot() #> '{taste,orders}', '[]'::jsonb,'quick logs and private presets cannot replace a deleted preparation');

reset role;
update public.app_config set taste_feedback_enabled = false;
set local role authenticated;
select is(public.get_prediction_snapshot()->'taste', 'null'::jsonb, 'turning the feature off removes private inputs from the snapshot');
select throws_ok($$select public.set_taste_feedback('00000000-0000-4000-8000-00000000b791',(select liked from taste_case),null,true)$$,
  'P0002','BEVI_TASTE_UNAVAILABLE','stale controls cannot submit answers after rollback');
select * from finish();
rollback;
