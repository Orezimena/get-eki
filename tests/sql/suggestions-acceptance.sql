-- Synthetic fixtures only. Run exclusively in the disposable database runner.
CREATE FUNCTION public.test_assert(condition boolean,message text) RETURNS void LANGUAGE plpgsql AS $$ BEGIN IF condition IS DISTINCT FROM true THEN RAISE EXCEPTION 'TEST FAILED: %',message; END IF; END $$;
CREATE FUNCTION public.test_expect_error(statement text,pattern text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE caught boolean:=false; BEGIN
 BEGIN EXECUTE statement; EXCEPTION WHEN others THEN IF SQLERRM !~* pattern THEN RAISE; END IF; caught:=true; END;
 IF NOT caught THEN RAISE EXCEPTION 'TEST FAILED: expected denial/error: %',statement; END IF;
END $$;
CREATE FUNCTION public.test_submit(name text,request uuid,review jsonb DEFAULT NULL,event_day text DEFAULT NULL) RETURNS jsonb LANGUAGE sql AS $$
 SELECT public.submit_market_suggestion(request,jsonb_build_object('name',name,'organiser','Test Events','city','Town','location','Hall','region','London','type','Craft','recurrence',CASE WHEN event_day IS NULL THEN 'recurring' ELSE 'one_off' END,'event_date',event_day),review)
$$;
CREATE FUNCTION public.test_market(name text,slug text,event_day text DEFAULT NULL) RETURNS jsonb LANGUAGE sql AS $$
 SELECT jsonb_build_object('name',name,'slug',slug,'city','Town','location','Hall','region','London','type','Craft','organiser','Test Events','event_date',event_day)
$$;
CREATE FUNCTION public.test_review(comment text DEFAULT 'Private draft') RETURNS jsonb LANGUAGE sql AS $$
 SELECT jsonb_build_object('trading_date','2026-01-01','product_category','Other','would_return','Yes','comment',comment,'footfall_quality',4,'crowd_spend_power',4,'organiser_communication',4,'stall_fee_vs_return',4,'setup_logistics',4)
$$;
INSERT INTO auth.users(id,email) VALUES
 ('11111111-1111-4111-8111-111111111111','admin@example.invalid'),
 ('22222222-2222-4222-8222-222222222222','trader-a@example.invalid'),
 ('33333333-3333-4333-8333-333333333333','trader-b@example.invalid'),
 ('44444444-4444-4444-8444-444444444444','incomplete@example.invalid');
SELECT public.test_assert((SELECT count(*)=0 FROM public.user_roles WHERE role='admin'),'signup granted first-admin access');
INSERT INTO public.user_roles(user_id,role) VALUES ('11111111-1111-4111-8111-111111111111','admin');
UPDATE public.profiles SET onboarded=true,product_category='Other',trading_region='London' WHERE id<>'44444444-4444-4444-8444-444444444444';
SELECT public.test_assert((SELECT count(*)=4 FROM public.profiles),'signup profiles not preserved');
INSERT INTO public.markets(name,slug,city,location,region,type) VALUES ('Existing market','existing','Town','Existing Hall','London','Craft');
INSERT INTO public.reviews(id,market_id,user_id,trading_date,product_category,would_return,footfall_quality,crowd_spend_power,organiser_communication,stall_fee_vs_return,setup_logistics,status) VALUES
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',1,'22222222-2222-4222-8222-222222222222','2026-01-01','Other','Yes',4,4,4,4,4,'approved'),
 ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',1,'22222222-2222-4222-8222-222222222222','2026-01-01','Other','Yes',4,4,4,4,4,'pending');

SET ROLE anon;
SELECT public.test_assert((SELECT count(*)=1 FROM public.markets),'public directory broken');
SELECT public.test_assert((SELECT count(*)=1 FROM public.public_reviews),'public approved view broken');
SELECT public.test_expect_error('SELECT user_id FROM public.public_reviews','does not exist');
SELECT public.test_expect_error('SELECT * FROM public.reviews','permission denied');
SELECT public.test_expect_error('SELECT * FROM public.market_suggestions','permission denied');
SELECT public.test_expect_error($q$SELECT public.test_submit('Denied','00000000-0000-4000-8000-000000000001')$q$,'permission denied');
RESET ROLE;
SET ROLE authenticated;
SET request.jwt.claim.sub='44444444-4444-4444-8444-444444444444';
SELECT public.test_expect_error($q$SELECT public.test_submit('Denied','00000000-0000-4000-8000-000000000001')$q$,'Complete your trader profile');
SET request.jwt.claim.sub='22222222-2222-4222-8222-222222222222';
SELECT public.test_assert((SELECT count(*)=2 FROM public.reviews),'owner cannot read all review statuses');
SELECT public.test_expect_error($q$INSERT INTO public.reviews(market_id,user_id,trading_date,product_category,would_return,footfall_quality,crowd_spend_power,organiser_communication,stall_fee_vs_return,setup_logistics,status) VALUES (1,auth.uid(),'2026-01-01','Other','Yes',4,4,4,4,4,'approved')$q$,'row-level security');
UPDATE public.reviews SET status='approved' WHERE status='pending' AND user_id=auth.uid();
SELECT public.test_assert((SELECT count(*)=1 FROM public.reviews WHERE status='pending'),'trader approved own review');
SELECT public.test_expect_error($q$INSERT INTO public.user_roles(user_id,role) VALUES (auth.uid(),'admin')$q$,'permission denied');
SELECT public.test_expect_error($q$INSERT INTO public.market_suggestions(name) VALUES ('bypass')$q$,'permission denied');
SELECT public.test_expect_error($q$INSERT INTO public.markets(name,slug,city,location,region,type) VALUES ('Denied','denied','Town','Hall','London','Craft')$q$,'row-level security');
SELECT public.test_expect_error($q$SELECT public.test_submit('Bad review','00000000-0000-4000-8000-000000000001',public.test_review()||'{"footfall_quality":0}')$q$,'Invalid rating');
SELECT public.test_expect_error($q$SELECT public.test_submit('Bad review','00000000-0000-4000-8000-000000000001',public.test_review()||'{"user_id":"spoof"}')$q$,'Invalid review fields');
SELECT public.test_assert((SELECT count(*)=0 FROM public.market_suggestions),'failed submission persisted a partial suggestion');
SELECT public.test_submit('Market only','00000000-0000-4000-8000-000000000001');
SELECT public.test_submit('Market only','00000000-0000-4000-8000-000000000001');
SELECT public.test_assert((SELECT count(*)=1 FROM public.market_suggestions),'same-key retry duplicated a suggestion');
SELECT public.test_assert((SELECT count(*)=1 FROM public.markets),'pending suggestion leaked as a listing');
SELECT public.test_expect_error($q$SELECT public.test_submit('Changed','00000000-0000-4000-8000-000000000001')$q$,'different details');
SELECT public.test_expect_error($q$SELECT public.test_submit('Too soon','00000000-0000-4000-8000-000000000099')$q$,'Please wait');
SELECT public.test_expect_error($q$SELECT public.moderate_market_suggestion((SELECT id FROM public.market_suggestions LIMIT 1),'reject')$q$,'Admin access');
SET request.jwt.claim.sub='33333333-3333-4333-8333-333333333333';
SELECT public.test_assert((SELECT count(*)=0 FROM public.market_suggestions),'other trader saw private suggestion');
SELECT public.test_assert((SELECT count(*)=0 FROM public.reviews),'other trader saw private/base reviews');
SELECT public.test_assert((SELECT count(*)=1 FROM public.public_reviews),'other trader cannot read public content');
INSERT INTO public.review_votes(review_id,user_id) VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',auth.uid());
SELECT public.test_assert((SELECT helpful_count=1 FROM public.public_reviews WHERE id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),'helpful-count trigger broken');
SELECT public.test_expect_error($q$INSERT INTO public.review_votes(review_id,user_id) VALUES ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',auth.uid())$q$,'row-level security');
SELECT public.test_expect_error($q$INSERT INTO public.review_flags(review_id,user_id,reason) VALUES ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',auth.uid(),'Spam')$q$,'row-level security');
DELETE FROM public.review_votes WHERE user_id=auth.uid();
SELECT public.test_assert((SELECT helpful_count=0 FROM public.public_reviews WHERE id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),'vote removal trigger broken');
SET request.jwt.claim.sub='11111111-1111-4111-8111-111111111111';
SELECT public.moderate_market_suggestion((SELECT id FROM public.market_suggestions WHERE name='Market only'),'publish','pending',public.test_market('Market only','market-only'));
SELECT public.moderate_market_suggestion((SELECT id FROM public.market_suggestions WHERE name='Market only'),'publish','pending',public.test_market('Market only','market-only'));
SELECT public.test_assert((SELECT count(*)=1 FROM public.markets WHERE slug='market-only'),'moderation retry duplicated market');
SELECT public.test_expect_error($q$SELECT public.moderate_market_suggestion((SELECT id FROM public.market_suggestions WHERE name='Market only'),'reject')$q$,'Already decided');
SELECT public.test_expect_error($q$UPDATE public.markets SET slug='changed' WHERE id=1$q$,'permission denied');
RESET ROLE;
UPDATE public.market_suggestions SET created_at=now()-interval '2 minutes';
SET ROLE authenticated;
SET request.jwt.claim.sub='22222222-2222-4222-8222-222222222222';
SELECT public.test_submit('Review market','00000000-0000-4000-8000-000000000002',public.test_review('Force rollback'),'2026-01-01');
SELECT public.test_assert((SELECT count(*)=2 FROM public.reviews),'attached draft created a public/base review prematurely');
RESET ROLE;
CREATE FUNCTION public.test_fail_review() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.comment='Force rollback' THEN RAISE EXCEPTION 'Forced review write failure'; END IF; RETURN NEW; END $$;
CREATE TRIGGER test_review_failure BEFORE INSERT ON public.reviews FOR EACH ROW EXECUTE FUNCTION public.test_fail_review();
SET ROLE authenticated;
SET request.jwt.claim.sub='11111111-1111-4111-8111-111111111111';
SELECT public.test_expect_error($q$SELECT public.moderate_market_suggestion((SELECT id FROM public.market_suggestions WHERE name='Review market'),'publish','approved',public.test_market('Review market','review-market','2026-01-01'))$q$,'Forced review write failure');
SELECT public.test_assert((SELECT count(*)=0 FROM public.markets WHERE slug='review-market'),'market survived failed associated review write');
SELECT public.test_assert((SELECT status='pending' FROM public.market_suggestions WHERE name='Review market'),'failed atomic decision changed suggestion status');
RESET ROLE;
DROP TRIGGER test_review_failure ON public.reviews;
SET ROLE authenticated;
SET request.jwt.claim.sub='11111111-1111-4111-8111-111111111111';
SELECT public.moderate_market_suggestion((SELECT id FROM public.market_suggestions WHERE name='Review market'),'publish','approved',public.test_market('Review market','review-market','2026-01-01'));
SELECT public.test_assert((SELECT count(*)=2 FROM public.public_reviews),'approve-both did not publish approved review');
RESET ROLE;
UPDATE public.market_suggestions SET created_at=now()-interval '2 minutes';
SET ROLE authenticated;
SET request.jwt.claim.sub='22222222-2222-4222-8222-222222222222';
SELECT public.test_submit('Review market','00000000-0000-4000-8000-000000000003',public.test_review(),'2026-02-01');
SET request.jwt.claim.sub='11111111-1111-4111-8111-111111111111';
SELECT public.moderate_market_suggestion((SELECT id FROM public.market_suggestions WHERE request_id='00000000-0000-4000-8000-000000000003'),'publish','pending',public.test_market('Review market','review-market-second','2026-02-01'));
SELECT public.test_assert((SELECT count(*)=2 FROM public.markets WHERE name='Review market'),'distinct one-off dates incorrectly collided');
SELECT public.test_assert((SELECT count(*)=2 FROM public.public_reviews),'pending attached review leaked publicly');
-- Existing moderation flow still works for a review published later.
UPDATE public.reviews SET status='approved' WHERE id=(SELECT review_id FROM public.market_suggestions WHERE request_id='00000000-0000-4000-8000-000000000003') AND status='pending';
SELECT public.test_assert((SELECT count(*)=3 FROM public.public_reviews),'existing review approval was broken');
RESET ROLE;
UPDATE public.market_suggestions SET created_at=now()-interval '2 minutes';
SET ROLE authenticated;
SET request.jwt.claim.sub='22222222-2222-4222-8222-222222222222';
SELECT public.test_submit('Invalid market','00000000-0000-4000-8000-000000000004',public.test_review());
SET request.jwt.claim.sub='11111111-1111-4111-8111-111111111111';
SELECT public.moderate_market_suggestion((SELECT id FROM public.market_suggestions WHERE name='Invalid market'),'reject','rejected');
SELECT public.test_assert((SELECT status='rejected' AND review_status='rejected' AND review_id IS NULL FROM public.market_suggestions WHERE name='Invalid market'),'reject did not retain rejected suggestion and draft review');
RESET ROLE;
UPDATE public.market_suggestions SET created_at=now()-interval '2 minutes';
SET ROLE authenticated;
SET request.jwt.claim.sub='22222222-2222-4222-8222-222222222222';
SELECT public.test_submit('Duplicate suggestion','00000000-0000-4000-8000-000000000005',public.test_review());
SET request.jwt.claim.sub='11111111-1111-4111-8111-111111111111';
SELECT public.test_expect_error($q$SELECT public.moderate_market_suggestion((SELECT id FROM public.market_suggestions WHERE name='Duplicate suggestion'),'link','pending',NULL,999999)$q$,'Choose an existing market');
SELECT public.moderate_market_suggestion((SELECT id FROM public.market_suggestions WHERE name='Duplicate suggestion'),'link','pending',NULL,1);
SELECT public.test_assert((SELECT status='linked' AND market_id=1 AND review_id IS NOT NULL FROM public.market_suggestions WHERE name='Duplicate suggestion'),'duplicate linking lost the review');
SET request.jwt.claim.sub='22222222-2222-4222-8222-222222222222';
SELECT public.test_assert((SELECT count(*)=5 FROM public.market_suggestions),'owner cannot see all submission statuses');
SELECT public.test_expect_error($q$SELECT public.test_submit('Daily limit','00000000-0000-4000-8000-000000000006')$q$,'Please wait');
SET request.jwt.claim.sub='33333333-3333-4333-8333-333333333333';
SELECT public.test_assert((SELECT count(*)=0 FROM public.market_suggestions),'resolved private history leaked to another trader');
SELECT public.test_submit('Concurrent market','00000000-0000-4000-8000-000000000007');
RESET ROLE;
SELECT public.test_assert((SELECT count(*)=4 FROM auth.users),'existing auth users changed');
SELECT public.test_assert((SELECT count(*)=4 FROM public.profiles),'existing profiles changed');
SELECT public.test_assert((SELECT count(*)=1 FROM public.user_roles WHERE role='admin'),'existing admin assignments changed');
SELECT public.test_assert(NOT has_table_privilege('authenticated','public.reviews','TRUNCATE'),'review TRUNCATE grant remained');

-- A market may be approved while its review is retained as rejected.
UPDATE public.market_suggestions SET created_at=now()-interval '2 minutes' WHERE user_id='33333333-3333-4333-8333-333333333333';
SET ROLE authenticated;
SET request.jwt.claim.sub='33333333-3333-4333-8333-333333333333';
SELECT public.test_expect_error($q$SELECT public.test_submit('Concurrent market','00000000-0000-4000-8000-000000000008')$q$,'duplicate key');
SELECT public.test_expect_error($q$SELECT public.submit_market_suggestion('00000000-0000-4000-8000-000000000009','{"name":"Invalid date","organiser":"Events","city":"Town","event_date":"2026-01-01"}')$q$,'check constraint');
SELECT public.submit_market_suggestion('00000000-0000-4000-8000-000000000010','{"name":"Minimal market","organiser":"Events","city":"Town"}');
SELECT public.test_assert((SELECT location IS NULL AND recurrence IS NULL AND event_date IS NULL FROM public.market_suggestions WHERE name='Minimal market'),'optional market fields are not optional');
SET request.jwt.claim.sub='11111111-1111-4111-8111-111111111111';
SELECT public.moderate_market_suggestion((SELECT id FROM public.market_suggestions WHERE name='Minimal market'),'reject','rejected');
RESET ROLE;
UPDATE public.market_suggestions SET created_at=now()-interval '2 minutes' WHERE user_id='33333333-3333-4333-8333-333333333333';
SET ROLE authenticated;
SET request.jwt.claim.sub='33333333-3333-4333-8333-333333333333';
SELECT public.test_submit('Published without review','00000000-0000-4000-8000-000000000011',public.test_review());
SET request.jwt.claim.sub='11111111-1111-4111-8111-111111111111';
SELECT public.moderate_market_suggestion((SELECT id FROM public.market_suggestions WHERE name='Published without review'),'publish','rejected',public.test_market('Published without review','published-rejected-review'));
SELECT public.test_assert((SELECT r.status='rejected' FROM public.reviews r JOIN public.market_suggestions s ON s.review_id=r.id WHERE s.name='Published without review'),'market approval did not preserve rejected review');
SELECT public.test_assert((SELECT count(*)=3 FROM public.public_reviews),'rejected associated review leaked to public view');
RESET ROLE;
