-- SCRUM-17/18: review in isolation before applying. No production data backfill.
BEGIN;

-- Separate one-off events at the same venue can have distinct dates.
ALTER TABLE public.markets ADD COLUMN event_date date;
DROP INDEX IF EXISTS public.markets_creation_identity_key;
CREATE UNIQUE INDEX markets_identity_event_key ON public.markets (
 lower(btrim(regexp_replace(name, '[[:space:]]+', ' ', 'g'))),
 lower(btrim(regexp_replace(city, '[[:space:]]+', ' ', 'g'))),
 lower(btrim(regexp_replace(location, '[[:space:]]+', ' ', 'g'))),
 coalesce(event_date, DATE '0001-01-01')
);
GRANT UPDATE (event_date) ON public.markets TO authenticated;

CREATE TABLE public.market_suggestions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
 request_id uuid NOT NULL,
 submission_hash text NOT NULL,
 name text NOT NULL CHECK (length(name) BETWEEN 1 AND 160),
 organiser text NOT NULL CHECK (length(organiser) BETWEEN 1 AND 160),
 city text NOT NULL CHECK (length(city) BETWEEN 1 AND 160),
 location text CHECK (length(location) <= 300),
 region text CHECK (region = ANY (ARRAY['North West','North East','Yorkshire','Midlands','East of England','London','South East','South West','Scotland','Wales','Northern Ireland']::text[])),
 postcode text CHECK (length(postcode) <= 30),
 type text CHECK (length(type) <= 80),
 recurrence text CHECK (recurrence IN ('recurring','one_off')),
 event_date date,
 review jsonb CHECK (review IS NULL OR jsonb_typeof(review) = 'object'),
 review_region text,
 review_status text CHECK (review_status IN ('pending','approved','rejected')),
 status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','linked')),
 market_id integer REFERENCES public.markets(id),
 review_id uuid UNIQUE REFERENCES public.reviews(id),
 decision_payload jsonb,
 moderated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
 moderated_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (user_id, request_id),
 CHECK (event_date IS NULL OR coalesce(recurrence = 'one_off',false)),
 CHECK ((review IS NULL AND review_status IS NULL AND review_id IS NULL)
     OR (review IS NOT NULL AND review_status IS NOT NULL)),
 CHECK ((status IN ('approved','linked') AND market_id IS NOT NULL)
     OR (status IN ('pending','rejected') AND market_id IS NULL))
);
CREATE INDEX market_suggestions_owner_idx ON public.market_suggestions(user_id, created_at DESC);
CREATE INDEX market_suggestions_pending_idx ON public.market_suggestions(created_at) WHERE status='pending';
CREATE UNIQUE INDEX market_suggestions_pending_identity_key ON public.market_suggestions (
 user_id, lower(btrim(regexp_replace(name,'[[:space:]]+',' ','g'))),
 lower(btrim(regexp_replace(organiser,'[[:space:]]+',' ','g'))),
 lower(btrim(regexp_replace(city,'[[:space:]]+',' ','g'))),
 lower(btrim(regexp_replace(coalesce(location,''),'[[:space:]]+',' ','g'))), coalesce(recurrence,''), coalesce(event_date,DATE '0001-01-01')
) WHERE status='pending';
ALTER TABLE public.market_suggestions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.market_suggestions FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.market_suggestions TO authenticated;
CREATE POLICY suggestions_owner_or_admin_read ON public.market_suggestions FOR SELECT TO authenticated
 USING (user_id=auth.uid() OR public.has_role(auth.uid(),'admin'::public.app_role));
-- No direct INSERT/UPDATE/DELETE grants or policies. All writes use checked RPCs.

CREATE FUNCTION public.checked_suggestion_review(p_review jsonb) RETURNS jsonb
LANGUAGE plpgsql SET search_path='' AS $$
DECLARE dimension text; score numeric; traded date;
BEGIN
 IF p_review IS NULL THEN RETURN NULL; END IF;
 IF jsonb_typeof(p_review)<>'object' OR length(p_review::text)>4000 OR
    (p_review - ARRAY['trading_date','product_category','would_return','comment','footfall_quality',
     'crowd_spend_power','organiser_communication','stall_fee_vs_return','setup_logistics']) <> '{}'::jsonb THEN
   RAISE EXCEPTION 'Invalid review fields';
 END IF;
 traded := (p_review->>'trading_date')::date;
 IF traded IS NULL OR traded>CURRENT_DATE OR
    NOT coalesce((p_review->>'product_category')=ANY(ARRAY['Food and drink','Craft and art','Clothing and accessories','Homeware and gifts','Plants and flowers','Health and beauty','Jewellery','Other']::text[]),false) OR
    NOT coalesce((p_review->>'would_return') IN ('Yes','Maybe','No'),false) OR
    length(coalesce(p_review->>'comment',''))>500 THEN RAISE EXCEPTION 'Invalid review details'; END IF;
 FOREACH dimension IN ARRAY ARRAY['footfall_quality','crowd_spend_power','organiser_communication','stall_fee_vs_return','setup_logistics'] LOOP
   IF jsonb_typeof(p_review->dimension) IS DISTINCT FROM 'number' THEN RAISE EXCEPTION 'Rate all five dimensions'; END IF;
   score := (p_review->>dimension)::numeric;
   IF score<1 OR score>5 OR score<>trunc(score) THEN RAISE EXCEPTION 'Invalid rating'; END IF;
 END LOOP;
 RETURN p_review || jsonb_build_object('comment',nullif(btrim(coalesce(p_review->>'comment','')),''));
END $$;
REVOKE ALL ON FUNCTION public.checked_suggestion_review(jsonb) FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.submit_market_suggestion(p_request_id uuid, p_market jsonb, p_review jsonb DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE uid uuid:=auth.uid(); existing public.market_suggestions; saved public.market_suggestions;
        profile public.profiles; fingerprint text; checked_review jsonb;
BEGIN
 IF uid IS NULL THEN RAISE EXCEPTION 'Sign in to suggest a market'; END IF;
 SELECT * INTO profile FROM public.profiles WHERE id=uid FOR SHARE;
 IF NOT coalesce(profile.onboarded,false) OR
    NOT coalesce(profile.product_category=ANY(ARRAY['Food and drink','Craft and art','Clothing and accessories','Homeware and gifts','Plants and flowers','Health and beauty','Jewellery','Other']::text[]),false) OR
    NOT coalesce(profile.trading_region=ANY(ARRAY['North West','North East','Yorkshire','Midlands','East of England','London','South East','South West','Scotland','Wales','Northern Ireland']::text[]),false) THEN
   RAISE EXCEPTION 'Complete your trader profile first';
 END IF;
 IF p_request_id IS NULL OR p_market IS NULL OR jsonb_typeof(p_market)<>'object' OR length(p_market::text)>5000
    OR (p_market - ARRAY['name','organiser','city','location','region','postcode','type','recurrence','event_date']) <> '{}'::jsonb THEN
   RAISE EXCEPTION 'Invalid market details';
 END IF;
 fingerprint := md5(jsonb_build_object('market',p_market,'review',p_review)::text);
 PERFORM pg_advisory_xact_lock(hashtextextended('eki-suggestion:'||uid::text,0));
 SELECT * INTO existing FROM public.market_suggestions WHERE user_id=uid AND request_id=p_request_id;
 IF FOUND THEN
   IF existing.submission_hash<>fingerprint THEN RAISE EXCEPTION 'This request already contains different details; check My Contributions'; END IF;
   RETURN jsonb_build_object('id',existing.id,'status',existing.status);
 END IF;
 IF EXISTS (SELECT 1 FROM public.market_suggestions WHERE user_id=uid AND created_at>now()-interval '60 seconds') OR
    (SELECT count(*) FROM public.market_suggestions WHERE user_id=uid AND created_at>now()-interval '24 hours')>=5 OR
    (SELECT count(*) FROM public.market_suggestions WHERE user_id=uid AND status='pending')>=5 THEN
   RAISE EXCEPTION 'Please wait before suggesting another market; you can check My Contributions';
 END IF;
 IF length(btrim(coalesce(p_market->>'name',''))) NOT BETWEEN 1 AND 160 OR
    length(btrim(coalesce(p_market->>'organiser',''))) NOT BETWEEN 1 AND 160 OR
    length(btrim(coalesce(p_market->>'city',''))) NOT BETWEEN 1 AND 160 THEN
   RAISE EXCEPTION 'Market name, organiser and city are required';
 END IF;
 checked_review:=public.checked_suggestion_review(p_review);
 INSERT INTO public.market_suggestions(user_id,request_id,submission_hash,name,organiser,city,location,region,postcode,type,recurrence,event_date,review,review_region,review_status)
 VALUES (uid,p_request_id,fingerprint,
   btrim(p_market->>'name'),btrim(p_market->>'organiser'),btrim(p_market->>'city'),
   nullif(btrim(p_market->>'location'),''),nullif(p_market->>'region',''),nullif(btrim(p_market->>'postcode'),''),
   nullif(btrim(p_market->>'type'),''),nullif(p_market->>'recurrence',''),nullif(p_market->>'event_date','')::date,
   checked_review,CASE WHEN checked_review IS NOT NULL THEN profile.trading_region END,CASE WHEN checked_review IS NOT NULL THEN 'pending' END)
 RETURNING * INTO saved;
 RETURN jsonb_build_object('id',saved.id,'status',saved.status);
END $$;
REVOKE ALL ON FUNCTION public.submit_market_suggestion(uuid,jsonb,jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_market_suggestion(uuid,jsonb,jsonb) TO authenticated;

CREATE FUNCTION public.moderate_market_suggestion(p_id uuid, p_action text, p_review_status text DEFAULT 'pending',
 p_market jsonb DEFAULT NULL, p_target_market_id integer DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE s public.market_suggestions; payload jsonb; v_market_id integer; v_review_id uuid;
        min_fee integer; max_fee integer; region text; category text; event_day date;
BEGIN
 IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(),'admin'::public.app_role) THEN RAISE EXCEPTION 'Admin access required'; END IF;
 IF p_action IS NULL OR p_action NOT IN ('publish','reject','link') OR p_review_status IS NULL OR p_review_status NOT IN ('pending','approved','rejected') THEN
   RAISE EXCEPTION 'Invalid moderation decision';
 END IF;
 payload:=jsonb_build_object('action',p_action,'review_status',p_review_status,'market',p_market,'target',p_target_market_id);
 SELECT * INTO s FROM public.market_suggestions WHERE id=p_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Suggestion not found'; END IF;
 IF s.status<>'pending' THEN
   IF s.decision_payload IS DISTINCT FROM payload THEN RAISE EXCEPTION 'Already decided; refresh the queue'; END IF;
   RETURN jsonb_build_object('id',s.id,'status',s.status,'market_id',s.market_id,'review_id',s.review_id);
 END IF;
 IF p_action='reject' THEN
   UPDATE public.market_suggestions SET status='rejected',review_status=CASE WHEN review IS NOT NULL THEN 'rejected' END,
    moderated_by=auth.uid(),moderated_at=now(),decision_payload=payload WHERE id=s.id;
   RETURN jsonb_build_object('id',s.id,'status','rejected','market_id',NULL,'review_id',NULL);
 ELSIF p_action='link' THEN
   PERFORM 1 FROM public.markets WHERE id=p_target_market_id FOR KEY SHARE;
   IF NOT FOUND THEN RAISE EXCEPTION 'Choose an existing market'; END IF;
   v_market_id:=p_target_market_id;
 ELSE
   IF p_market IS NULL OR jsonb_typeof(p_market)<>'object' OR length(p_market::text)>15000 THEN RAISE EXCEPTION 'Complete the market details'; END IF;
   IF length(btrim(coalesce(p_market->>'name',''))) NOT BETWEEN 1 AND 160 OR
      length(btrim(coalesce(p_market->>'city',''))) NOT BETWEEN 1 AND 160 OR
      length(btrim(coalesce(p_market->>'location',''))) NOT BETWEEN 1 AND 300 OR
      length(btrim(coalesce(p_market->>'type',''))) NOT BETWEEN 1 AND 80 OR
      NOT coalesce((p_market->>'region')=ANY(ARRAY['North West','North East','Yorkshire','Midlands','East of England','London','South East','South West','Scotland','Wales','Northern Ireland']::text[]),false) OR
      NOT coalesce((p_market->>'slug') ~ '^[a-z0-9]+(-[a-z0-9]+)*$',false) OR length(p_market->>'slug')>160 OR
      length(coalesce(p_market->>'organiser',''))>160 OR length(coalesce(p_market->>'description',''))>2000 OR
      length(coalesce(p_market->>'postcode',''))>30 OR length(coalesce(p_market->>'hours',''))>160 OR
      length(coalesce(p_market->>'frequency',''))>160 OR length(coalesce(p_market->>'typical_days',''))>160 THEN
      RAISE EXCEPTION 'Complete the mandatory market fields';
   END IF;
   IF (nullif(p_market->>'stall_fee_min','') IS NOT NULL AND (p_market->>'stall_fee_min') !~ '^[0-9]+$') OR
      (nullif(p_market->>'stall_fee_max','') IS NOT NULL AND (p_market->>'stall_fee_max') !~ '^[0-9]+$') THEN RAISE EXCEPTION 'Use whole-pound fees'; END IF;
   min_fee:=nullif(p_market->>'stall_fee_min','')::integer; max_fee:=nullif(p_market->>'stall_fee_max','')::integer;
   IF (min_fee IS NULL)<>(max_fee IS NULL) OR min_fee>max_fee OR min_fee>100000 OR max_fee>100000 THEN RAISE EXCEPTION 'Invalid fee range'; END IF;
   IF p_market->'categories_accepted' IS NOT NULL AND jsonb_typeof(p_market->'categories_accepted')<>'array' THEN RAISE EXCEPTION 'Invalid categories'; END IF;
   IF jsonb_array_length(coalesce(p_market->'categories_accepted','[]'::jsonb))>50 THEN RAISE EXCEPTION 'Too many categories'; END IF;
   FOR category IN SELECT jsonb_array_elements_text(coalesce(p_market->'categories_accepted','[]'::jsonb)) LOOP
     IF length(btrim(category)) NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'Invalid category'; END IF;
   END LOOP;
   event_day:=nullif(p_market->>'event_date','')::date;
   INSERT INTO public.markets(name,slug,city,location,region,type,organiser,postcode,description,frequency,hours,typical_days,
    categories_accepted,stall_fee_min,stall_fee_max,event_date)
   VALUES (btrim(p_market->>'name'),p_market->>'slug',btrim(p_market->>'city'),btrim(p_market->>'location'),p_market->>'region',btrim(p_market->>'type'),
    nullif(btrim(p_market->>'organiser'),''),nullif(btrim(p_market->>'postcode'),''),nullif(btrim(p_market->>'description'),''),
    nullif(btrim(p_market->>'frequency'),''),nullif(btrim(p_market->>'hours'),''),nullif(btrim(p_market->>'typical_days'),''),
    ARRAY(SELECT jsonb_array_elements_text(coalesce(p_market->'categories_accepted','[]'::jsonb))),min_fee,max_fee,event_day)
   RETURNING id INTO v_market_id;
 END IF;
 IF s.review IS NOT NULL THEN
   region:=s.review_region;
   INSERT INTO public.reviews(market_id,user_id,trading_date,product_category,trading_region,would_return,comment,
    footfall_quality,crowd_spend_power,organiser_communication,stall_fee_vs_return,setup_logistics,status,created_at)
   VALUES (v_market_id,s.user_id,(s.review->>'trading_date')::date,s.review->>'product_category',region,s.review->>'would_return',
    s.review->>'comment',(s.review->>'footfall_quality')::smallint,(s.review->>'crowd_spend_power')::smallint,
    (s.review->>'organiser_communication')::smallint,(s.review->>'stall_fee_vs_return')::smallint,
    (s.review->>'setup_logistics')::smallint,p_review_status,s.created_at) RETURNING id INTO v_review_id;
 END IF;
 UPDATE public.market_suggestions SET status=CASE WHEN p_action='link' THEN 'linked' ELSE 'approved' END,
   market_id=v_market_id,review_id=v_review_id,
   review_status=CASE WHEN review IS NOT NULL THEN p_review_status END,
   moderated_by=auth.uid(),moderated_at=now(),decision_payload=payload WHERE id=s.id;
 RETURN jsonb_build_object('id',s.id,'status',CASE WHEN p_action='link' THEN 'linked' ELSE 'approved' END,'market_id',v_market_id,'review_id',v_review_id);
END $$;
REVOKE ALL ON FUNCTION public.moderate_market_suggestion(uuid,text,text,jsonb,integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.moderate_market_suggestion(uuid,text,text,jsonb,integer) TO authenticated;

-- Review privacy also requires removing dangerous non-RLS table privileges.
REVOKE TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON public.reviews FROM PUBLIC,anon,authenticated;
REVOKE DELETE ON public.reviews FROM PUBLIC,anon;
-- Approved public content never exposes reviewer identifiers or private metadata.
CREATE VIEW public.public_reviews WITH (security_barrier=true, security_invoker=false) AS
 SELECT id,market_id,trading_date,product_category,trading_region,footfall_quality,crowd_spend_power,
 organiser_communication,stall_fee_vs_return,setup_logistics,would_return,comment,helpful_count,status
 FROM public.reviews WHERE status='approved';
ALTER VIEW public.public_reviews OWNER TO postgres;
REVOKE ALL ON public.public_reviews FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.public_reviews TO anon,authenticated;
REVOKE SELECT ON public.reviews FROM PUBLIC,anon,authenticated;
DO $$ DECLARE columns text; BEGIN
 SELECT string_agg(quote_ident(attname),',') INTO columns FROM pg_attribute
 WHERE attrelid='public.reviews'::regclass AND attnum>0 AND NOT attisdropped;
 EXECUTE format('REVOKE SELECT (%s) ON public.reviews FROM PUBLIC, anon, authenticated',columns);
END $$;
GRANT SELECT ON public.reviews TO authenticated;
CREATE POLICY reviews_private_read_guard ON public.reviews AS RESTRICTIVE FOR SELECT TO authenticated
 USING (user_id=auth.uid() OR public.has_role(auth.uid(),'admin'::public.app_role));
CREATE POLICY reviews_owner_admin_read ON public.reviews FOR SELECT TO authenticated
 USING (user_id=auth.uid() OR public.has_role(auth.uid(),'admin'::public.app_role));
-- Restrictive write guards prevent a legacy permissive policy from allowing
-- traders to bypass pending moderation or approve their own existing reviews.
CREATE POLICY reviews_pending_submission_guard ON public.reviews AS RESTRICTIVE FOR INSERT TO PUBLIC
 WITH CHECK (auth.uid() IS NOT NULL AND
   ((user_id=auth.uid() AND status='pending') OR public.has_role(auth.uid(),'admin'::public.app_role)));
CREATE POLICY reviews_admin_update_guard ON public.reviews AS RESTRICTIVE FOR UPDATE TO PUBLIC
 USING (public.has_role(auth.uid(),'admin'::public.app_role))
 WITH CHECK (public.has_role(auth.uid(),'admin'::public.app_role));
CREATE POLICY votes_approved_review_guard ON public.review_votes AS RESTRICTIVE FOR INSERT TO authenticated
 WITH CHECK (EXISTS (SELECT 1 FROM public.public_reviews r WHERE r.id=review_id));
CREATE POLICY flags_approved_review_guard ON public.review_flags AS RESTRICTIVE FOR INSERT TO authenticated
 WITH CHECK (EXISTS (SELECT 1 FROM public.public_reviews r WHERE r.id=review_id));
COMMIT;
