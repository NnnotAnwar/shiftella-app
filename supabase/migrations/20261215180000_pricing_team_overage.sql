-- =============================================================================
-- PRICING 2026-12-15: TEAM OVERAGE, REST RULES ON TEAM, PUSH + HOURS ON FREE,
-- ATTENDANCE CONTROL (KIOSK + VENUE WI-FI) STAYS TEAM
-- -----------------------------------------------------------------------------
-- The owner changed the catalog. Mirrors LIMITS / PLAN_FEATURES in
-- src/features/billing/plans.ts:
-- 1. plan_member_limit('team') is NULL: Team includes 15 people in its base
--    price and bills every person above that (one graduated Stripe price), so
--    it no longer refuses the 16th member. Free stays at 5. The location limit
--    (plan_location_limit: Free 1, Team 3) is unchanged and not redefined.
-- 2. plan_has_feature():
--      • 'restRules' (rest-rule + labour-law rota warnings) moves Business → Team;
--      • 'push' is no longer a feature: device push reaches every plan (the
--        send-push Edge Function drops its Free check). The Telegram bot keeps
--        its own Team gate ('telegram'; the bot RPCs check org_plan() <> 'free'
--        directly and are unchanged);
--      • 'earlyAccess' is gone; Business adds 'onboardingHelp' (a 30-min setup
--        call, requested through the feedback inbox);
--      • 'timesheets' is split: viewing hours is Free (the key answers true for
--        every plan, so nothing that still asks for it locks Free out);
--        'timesheetEdits' (manual corrections, a UI-only gate) and
--        'attendanceControl' (kiosk + venue Wi-Fi clock-in check) are Team.
-- 3. The kiosk and venue-network functions switch their plan gate from
--    'timesheets' to 'attendanceControl', so both stay Team. Their bodies are
--    the latest definitions (20261215110000_venue_network_clock_in.sql,
--    20261215120000_kiosk_clock_in.sql, 20261215170000_kiosk_board_scope.sql)
--    with only the gate key changed; grants are re-stated as there
--    (docs/db-security.md: the kiosk RPCs are public on purpose).
-- 4. app_feedback.priority: set on insert (never by the client) when the
--    sender's organization has a real Business subscription — a Stripe
--    subscription on Business (active, past_due or a Stripe trial) or an active
--    Superadmin Business grant. The free beta (org_plan() says 'business' for
--    everyone), the no-card 30-day trial and grandfathered orgs do NOT count.
--    The Superadmin alert carries the flag; the inbox sorts it first.
-- Billing is not live (free beta, org_plan() = 'business' for everyone), so no
-- organization gains or loses anything today.
-- plan_member_limit is based on 20261121120000_billing_subscriptions.sql,
-- plan_has_feature on 20261125200000_analytics_business_plan.sql.
-- =============================================================================

-- --- 1. Member limits -------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.plan_member_limit(p_plan text)
RETURNS integer LANGUAGE sql IMMUTABLE SET search_path TO 'public'
AS $$ SELECT CASE p_plan WHEN 'free' THEN 5 ELSE NULL END $$;

REVOKE ALL ON FUNCTION public.plan_member_limit(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.plan_member_limit(text) TO authenticated, service_role;

-- --- 2. Features per plan ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.plan_has_feature(p_plan text, p_feature text)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path TO 'public'
AS $$
  SELECT CASE
    -- No longer gated (kept so an old caller never locks Free out).
    WHEN p_feature IN ('timesheets', 'push')
      THEN p_plan IN ('free', 'team', 'business')
    WHEN p_feature IN ('timesheetEdits', 'attendanceControl', 'exports', 'wages', 'customRoles', 'swaps',
                       'openShifts', 'templates', 'telegram', 'restRules')
      THEN p_plan IN ('team', 'business')
    WHEN p_feature IN ('activityLog', 'analytics', 'coverage', 'prioritySupport', 'onboardingHelp')
      THEN p_plan = 'business'
    ELSE false
  END
$$;

REVOKE ALL ON FUNCTION public.plan_has_feature(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.plan_has_feature(text, text) TO authenticated, service_role;

-- --- 3. Kiosk + venue Wi-Fi stay Team ('attendanceControl') ---------------------------

-- venue_network_status: latest body from 20261215110000_venue_network_clock_in.sql, only the plan gate changed.
CREATE OR REPLACE FUNCTION public.venue_network_status(p_location_id uuid)
RETURNS text
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_org uuid;
  v_ip  inet;
BEGIN
  SELECT l.organization_id INTO v_org
    FROM public.locations l
    JOIN public.location_settings s ON s.location_id = l.id
   WHERE l.id = p_location_id
     AND l.organization_id = public.get_my_org_id()
     AND s.network_check;
  IF v_org IS NULL THEN RETURN NULL; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.location_networks WHERE location_id = p_location_id) THEN
    RETURN NULL;
  END IF;
  IF NOT public.plan_has_feature(public.org_plan(v_org), 'attendanceControl') THEN RETURN NULL; END IF;

  v_ip := public.venue_ip_network(public.request_client_ip());
  IF v_ip IS NOT NULL AND EXISTS (SELECT 1 FROM public.location_networks
                                   WHERE location_id = p_location_id AND network = v_ip) THEN
    RETURN 'on';
  END IF;
  IF EXISTS (SELECT 1 FROM public.location_network_exemptions
              WHERE location_id = p_location_id AND user_id = auth.uid()) THEN
    RETURN 'exempt';
  END IF;
  RETURN 'off';
END;
$$;

-- location_network_add: latest body from 20261215110000_venue_network_clock_in.sql, only the plan gate changed.
CREATE OR REPLACE FUNCTION public.location_network_add(p_location_id uuid, p_label text DEFAULT NULL)
RETURNS public.location_networks
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_org   uuid := public._venue_network_location(p_location_id);
  v_net   inet;
  v_label text := nullif(left(btrim(coalesce(p_label, '')), 40), '');
  v_row   public.location_networks;
BEGIN
  PERFORM public.require_plan_feature(v_org, 'attendanceControl');

  v_net := public.venue_ip_network(public.request_client_ip());
  IF v_net IS NULL THEN
    RAISE EXCEPTION 'VENUE_NETWORK_NO_IP: Could not read the address of your network.' USING ERRCODE = 'P0001';
  END IF;

  SELECT * INTO v_row FROM public.location_networks
   WHERE location_id = p_location_id AND network = v_net;
  IF FOUND THEN
    IF v_label IS NOT NULL THEN
      UPDATE public.location_networks SET label = v_label WHERE id = v_row.id RETURNING * INTO v_row;
    END IF;
    RETURN v_row;
  END IF;

  -- Lock the location so two taps can't both squeeze past the limit.
  PERFORM 1 FROM public.locations WHERE id = p_location_id FOR UPDATE;
  IF (SELECT count(*) FROM public.location_networks WHERE location_id = p_location_id) >= 3 THEN
    RAISE EXCEPTION 'VENUE_NETWORK_LIMIT: A location can have at most 3 networks.' USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO public.location_networks (organization_id, location_id, network, label, created_by)
  VALUES (v_org, p_location_id, v_net, v_label, auth.uid())
  RETURNING * INTO v_row;
  PERFORM public._audit(v_org, 'venue_network_added', NULL, jsonb_build_object(
    'subject_name', public._loc_name(p_location_id), 'network', abbrev(v_net), 'network_label', v_label));
  RETURN v_row;
END;
$$;

-- location_network_set_check: latest body from 20261215110000_venue_network_clock_in.sql, only the plan gate changed.
CREATE OR REPLACE FUNCTION public.location_network_set_check(p_location_id uuid, p_enabled boolean)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_org uuid := public._venue_network_location(p_location_id);
  v_was boolean;
BEGIN
  SELECT network_check INTO v_was FROM public.location_settings WHERE location_id = p_location_id;
  IF coalesce(p_enabled, false) THEN
    PERFORM public.require_plan_feature(v_org, 'attendanceControl');
    IF NOT EXISTS (SELECT 1 FROM public.location_networks WHERE location_id = p_location_id) THEN
      RAISE EXCEPTION 'VENUE_NETWORK_NONE: Save the venue network first.' USING ERRCODE = 'P0001';
    END IF;
  END IF;

  INSERT INTO public.location_settings (location_id, organization_id, network_check, updated_at)
  VALUES (p_location_id, v_org, coalesce(p_enabled, false), now())
  ON CONFLICT (location_id) DO UPDATE
    SET network_check = EXCLUDED.network_check, updated_at = now();
  IF coalesce(v_was, false) IS DISTINCT FROM coalesce(p_enabled, false) THEN
    PERFORM public._audit(v_org, CASE WHEN p_enabled THEN 'venue_check_on' ELSE 'venue_check_off' END, NULL,
      jsonb_build_object('subject_name', public._loc_name(p_location_id)));
  END IF;
END;
$$;

-- kiosk_create: latest body from 20261215120000_kiosk_clock_in.sql, only the plan gate changed.
CREATE OR REPLACE FUNCTION public.kiosk_create(p_location uuid, p_label text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_me    uuid := auth.uid();
  v_org   uuid := public.get_my_org_id();
  v_loc   public.locations%ROWTYPE;
  v_code  text := public._kiosk_new_code();
  v_exp   timestamptz := now() + interval '10 minutes';
  v_id    uuid;
  v_label text;
BEGIN
  IF v_me IS NULL THEN
    RAISE EXCEPTION 'Not signed in.' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF NOT public.has_permission('locations', 'write') THEN
    RAISE EXCEPTION 'You are not allowed to manage locations.' USING ERRCODE = 'insufficient_privilege';
  END IF;
  SELECT * INTO v_loc FROM public.locations WHERE id = p_location;
  IF NOT FOUND OR v_loc.organization_id IS DISTINCT FROM v_org OR v_loc.archived_at IS NOT NULL THEN
    RAISE EXCEPTION 'Location not found.' USING ERRCODE = 'no_data_found';
  END IF;
  PERFORM public.require_plan_feature(v_org, 'attendanceControl');
  IF (SELECT count(*) FROM public.kiosk_devices WHERE organization_id = v_org AND revoked_at IS NULL) >= 20 THEN
    RAISE EXCEPTION 'Too many kiosk devices — remove one first.' USING ERRCODE = 'check_violation';
  END IF;

  v_label := left(COALESCE(NULLIF(btrim(p_label), ''), v_loc.name), 60);
  INSERT INTO public.kiosk_devices (organization_id, location_id, label, pair_code_hash, pair_code_expires_at, created_by)
  VALUES (v_org, p_location, v_label, public._kiosk_token_hash(v_code), v_exp, v_me)
  RETURNING id INTO v_id;

  PERFORM public._audit(v_org, 'kiosk_paired', NULL,
    jsonb_build_object('location_name', v_loc.name, 'kiosk', v_label));
  RETURN jsonb_build_object('id', v_id, 'code', v_code, 'expires_at', v_exp);
END;
$$;

-- kiosk_info: latest body from 20261215120000_kiosk_clock_in.sql, only the plan gate changed.
CREATE OR REPLACE FUNCTION public.kiosk_info(p_token text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_dev    public.kiosk_devices%ROWTYPE;
  v_loc    public.locations%ROWTYPE;
  v_roster boolean;
  v_on     boolean;
BEGIN
  SELECT * INTO v_dev FROM public.kiosk_devices
   WHERE token_hash = public._kiosk_token_hash(p_token) AND revoked_at IS NULL;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'error', 'unpaired'); END IF;
  SELECT * INTO v_loc FROM public.locations WHERE id = v_dev.location_id;
  IF NOT FOUND OR v_loc.archived_at IS NOT NULL OR v_loc.organization_id <> v_dev.organization_id THEN
    RETURN jsonb_build_object('ok', false, 'error', 'unpaired');
  END IF;
  IF NOT public.plan_has_feature(public.org_plan(v_dev.organization_id), 'attendanceControl') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'plan');
  END IF;
  -- Bound to the venue network when the location checks it: a token copied off
  -- the tablet shows nothing elsewhere (not even the names).
  v_on := public._kiosk_on_site(v_dev.location_id);
  IF v_on = false OR v_dev.last_seen_on_site IS DISTINCT FROM v_on
     OR v_dev.last_seen_at IS NULL OR v_dev.last_seen_at < now() - interval '1 minute' THEN
    PERFORM public._kiosk_seen(v_dev.id, v_on);
  END IF;
  IF v_on = false THEN RETURN jsonb_build_object('ok', false, 'error', 'network_required'); END IF;

  -- The location's roster; an organization without one shows everybody.
  v_roster := EXISTS (SELECT 1 FROM public.location_roster WHERE location_id = v_loc.id);
  RETURN jsonb_build_object(
    'ok', true,
    'device', jsonb_build_object('id', v_dev.id, 'label', v_dev.label, 'show_board', v_dev.show_board),
    'location', jsonb_build_object('id', v_loc.id, 'name', v_loc.name),
    'organization', (SELECT name FROM public.organizations WHERE id = v_dev.organization_id),
    'members', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
               'id', p.id,
               'name', public._kiosk_name(p.first_name, p.last_name, p.username),
               'has_pin', EXISTS (SELECT 1 FROM public.member_kiosk_pin k WHERE k.user_id = p.id))
             ORDER BY lower(public._kiosk_name(p.first_name, p.last_name, p.username)))
        FROM public.profiles p
       WHERE p.organization_id = v_dev.organization_id
         AND p.role <> 'Superadmin'
         AND (NOT v_roster
              OR EXISTS (SELECT 1 FROM public.location_roster r WHERE r.location_id = v_loc.id AND r.user_id = p.id)
              OR EXISTS (SELECT 1 FROM public.shifts s WHERE s.user_id = p.id AND s.ended_at IS NULL AND s.location_id = v_loc.id))
    ), '[]'::jsonb));
END;
$$;

-- kiosk_clock: latest body from 20261215120000_kiosk_clock_in.sql, only the plan gate changed.
CREATE OR REPLACE FUNCTION public.kiosk_clock(p_token text, p_user uuid, p_pin text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_dev     public.kiosk_devices%ROWTYPE;
  v_loc     public.locations%ROWTYPE;
  v_member  public.profiles%ROWTYPE;
  v_hash    text;
  v_att     public.kiosk_pin_attempts%ROWTYPE;
  v_ok      boolean;
  v_open    public.shifts%ROWTYPE;
  v_new     public.shifts%ROWTYPE;
  v_claims  text;
  v_sub     text;
  v_now     timestamptz := now();
  v_on      boolean;
BEGIN
  SELECT * INTO v_dev FROM public.kiosk_devices
   WHERE token_hash = public._kiosk_token_hash(p_token) AND revoked_at IS NULL
   FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'error', 'unpaired'); END IF;
  SELECT * INTO v_loc FROM public.locations WHERE id = v_dev.location_id;
  IF NOT FOUND OR v_loc.archived_at IS NOT NULL OR v_loc.organization_id <> v_dev.organization_id THEN
    RETURN jsonb_build_object('ok', false, 'error', 'unpaired');
  END IF;
  IF NOT public.plan_has_feature(public.org_plan(v_dev.organization_id), 'attendanceControl') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'plan');
  END IF;

  -- Venue-network binding: off the network nothing is clocked (and no PIN is checked).
  v_on := public._kiosk_on_site(v_dev.location_id);
  IF v_on = false THEN
    PERFORM public._kiosk_seen(v_dev.id, false);
    RETURN jsonb_build_object('ok', false, 'error', 'network_required');
  END IF;

  -- Device-wide rate limit: 30 attempts a minute.
  IF v_dev.rl_window_start < v_now - interval '1 minute' THEN
    v_dev.rl_window_start := v_now;
    v_dev.rl_count := 0;
  END IF;
  v_dev.rl_count := v_dev.rl_count + 1;
  UPDATE public.kiosk_devices
     SET rl_window_start = v_dev.rl_window_start, rl_count = v_dev.rl_count, last_seen_at = v_now,
         last_seen_on_site = v_on
   WHERE id = v_dev.id;
  IF v_dev.rl_count > 30 THEN RETURN jsonb_build_object('ok', false, 'error', 'rate_limited'); END IF;
  IF v_dev.locked_until > v_now THEN
    RETURN jsonb_build_object('ok', false, 'error', 'device_locked', 'locked_until', v_dev.locked_until);
  END IF;

  SELECT * INTO v_member FROM public.profiles WHERE id = p_user;
  IF NOT FOUND OR v_member.organization_id IS DISTINCT FROM v_dev.organization_id OR v_member.role = 'Superadmin' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_member');
  END IF;

  SELECT * INTO v_att FROM public.kiosk_pin_attempts WHERE device_id = v_dev.id AND user_id = p_user FOR UPDATE;
  IF FOUND AND v_att.locked_until > v_now THEN
    RETURN jsonb_build_object('ok', false, 'error', 'locked', 'locked_until', v_att.locked_until);
  END IF;

  SELECT pin_hash INTO v_hash FROM public.member_kiosk_pin WHERE user_id = p_user;
  IF v_hash IS NULL THEN
    -- No PIN: spend the same bcrypt time anyway, so timing can't tell "no PIN" from "wrong PIN".
    PERFORM extensions.crypt(COALESCE(p_pin, ''), extensions.gen_salt('bf', 8));
    v_ok := false;
  ELSE
    v_ok := COALESCE(p_pin, '') ~ '^[0-9]{4,6}$' AND extensions.crypt(p_pin, v_hash) = v_hash;
  END IF;

  IF NOT v_ok THEN
    -- Member counter (5 in 15 min → locked 15 min).
    INSERT INTO public.kiosk_pin_attempts AS a (device_id, user_id, fails, window_start)
    VALUES (v_dev.id, p_user, 1, v_now)
    ON CONFLICT (device_id, user_id) DO UPDATE SET
      fails        = CASE WHEN a.window_start < v_now - interval '15 minutes' THEN 1 ELSE a.fails + 1 END,
      window_start = CASE WHEN a.window_start < v_now - interval '15 minutes' THEN v_now ELSE a.window_start END,
      locked_until = NULL
    RETURNING * INTO v_att;
    IF v_att.fails >= 5 THEN
      UPDATE public.kiosk_pin_attempts SET locked_until = v_now + interval '15 minutes'
       WHERE device_id = v_dev.id AND user_id = p_user;
      PERFORM public._audit(v_dev.organization_id, 'kiosk_pin_locked', p_user,
        jsonb_build_object('fails', v_att.fails, 'kiosk', v_dev.label));
    END IF;
    -- Device counter (20 in 15 min → PIN entry locked 15 min).
    IF v_dev.fail_window_start < v_now - interval '15 minutes' THEN
      v_dev.fail_window_start := v_now;
      v_dev.fail_count := 0;
    END IF;
    v_dev.fail_count := v_dev.fail_count + 1;
    UPDATE public.kiosk_devices
       SET fail_window_start = v_dev.fail_window_start, fail_count = v_dev.fail_count,
           locked_until = CASE WHEN v_dev.fail_count >= 20 THEN v_now + interval '15 minutes' ELSE locked_until END
     WHERE id = v_dev.id;
    IF v_att.fails >= 5 THEN
      RETURN jsonb_build_object('ok', false, 'error', 'locked', 'locked_until', v_now + interval '15 minutes');
    END IF;
    RETURN jsonb_build_object('ok', false, 'error', 'wrong_pin');
  END IF;

  DELETE FROM public.kiosk_pin_attempts WHERE device_id = v_dev.id AND user_id = p_user;

  SELECT * INTO v_open FROM public.shifts
   WHERE user_id = p_user AND ended_at IS NULL
   ORDER BY started_at DESC LIMIT 1
   FOR UPDATE;
  -- A second tap right after clocking in is a double tap, not a clock-out.
  IF FOUND AND v_open.started_at > v_now - interval '2 minutes' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'too_soon', 'started_at', v_open.started_at,
      'name', COALESCE(NULLIF(btrim(v_member.first_name), ''), public._kiosk_name(v_member.first_name, v_member.last_name, v_member.username)));
  END IF;

  -- Act as the member for the write, so every trigger on `shifts` (audit_clock,
  -- …) sees the same auth.uid() as an app clock-in. Transaction-local; restored below.
  v_claims := current_setting('request.jwt.claims', true);
  v_sub := current_setting('request.jwt.claim.sub', true);
  PERFORM set_config('request.jwt.claims', jsonb_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', p_user::text, true);

  -- clock_in/out_on_site: what the venue-network check would record (NULL when
  -- the location doesn't check). Its trigger skips this definer write.
  IF v_open.id IS NOT NULL THEN
    UPDATE public.shifts SET ended_at = v_now, clock_out_on_site = v_on WHERE id = v_open.id RETURNING * INTO v_new;
  ELSE
    INSERT INTO public.shifts (user_id, location_id, organization_id, started_at, ended_at, role, clock_source, kiosk_device_id, clock_in_on_site)
    VALUES (p_user, v_dev.location_id, v_dev.organization_id, v_now, NULL, v_member.role, 'kiosk', v_dev.id, v_on)
    RETURNING * INTO v_new;
  END IF;

  PERFORM set_config('request.jwt.claims', COALESCE(v_claims, ''), true);
  PERFORM set_config('request.jwt.claim.sub', COALESCE(v_sub, ''), true);

  -- Mark the Activity Log entry audit_clock() just wrote as made at this kiosk.
  UPDATE public.shift_audit_log
     SET details = details || jsonb_build_object('kiosk', v_dev.label)
   WHERE organization_id = v_dev.organization_id AND subject_id = p_user
     AND action IN ('clock_in', 'clock_out') AND created_at = v_now;

  RETURN jsonb_build_object(
    'ok', true,
    'action', CASE WHEN v_open.id IS NOT NULL THEN 'out' ELSE 'in' END,
    'name', COALESCE(NULLIF(btrim(v_member.first_name), ''), public._kiosk_name(v_member.first_name, v_member.last_name, v_member.username)),
    'at', v_now,
    'started_at', v_new.started_at,
    'worked_minutes', CASE WHEN v_open.id IS NOT NULL
                           THEN floor(extract(epoch FROM (v_now - v_new.started_at)) / 60)::int END);
END;
$$;

-- kiosk_board: latest body from 20261215170000_kiosk_board_scope.sql, only the plan gate changed.
CREATE OR REPLACE FUNCTION public.kiosk_board(p_token text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_dev      public.kiosk_devices%ROWTYPE;
  v_on       boolean;
  v_sections jsonb;
  v_own      jsonb;
BEGIN
  SELECT * INTO v_dev FROM public.kiosk_devices
   WHERE token_hash = public._kiosk_token_hash(p_token) AND revoked_at IS NULL;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'error', 'unpaired'); END IF;
  IF NOT public.plan_has_feature(public.org_plan(v_dev.organization_id), 'attendanceControl') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'plan');
  END IF;
  v_on := public._kiosk_on_site(v_dev.location_id);
  IF v_on = false OR v_dev.last_seen_on_site IS DISTINCT FROM v_on
     OR v_dev.last_seen_at IS NULL OR v_dev.last_seen_at < now() - interval '1 minute' THEN
    PERFORM public._kiosk_seen(v_dev.id, v_on);
  END IF;
  IF v_on = false THEN RETURN jsonb_build_object('ok', false, 'error', 'network_required'); END IF;
  IF NOT v_dev.show_board THEN RETURN jsonb_build_object('ok', true, 'show_board', false); END IF;

  -- One section per location in scope; each uses its own day (location timezone).
  SELECT COALESCE(jsonb_agg(q.sec ORDER BY q.own DESC, q.lname, q.lid), '[]'::jsonb)
    INTO v_sections
    FROM (
      SELECT l.id AS lid, l.name AS lname, (l.id = v_dev.location_id) AS own,
             jsonb_build_object(
               'id', l.id,
               'name', l.name,
               'own', l.id = v_dev.location_id,
               'present', COALESCE((
                 SELECT jsonb_agg(jsonb_build_object(
                          'id', s.user_id,
                          'name', public._kiosk_name(p.first_name, p.last_name, p.username),
                          'since', s.started_at) ORDER BY s.started_at)
                   FROM public.shifts s
                   JOIN public.profiles p ON p.id = s.user_id AND p.organization_id = v_dev.organization_id
                  WHERE s.location_id = l.id AND s.ended_at IS NULL
               ), '[]'::jsonb),
               'today', COALESCE((
                 SELECT jsonb_agg(x.row ORDER BY x.row->>'starts_at', x.row->>'name')
                   FROM (
                     SELECT jsonb_build_object(
                              'user_id', ss.user_id,
                              'name', public._kiosk_name(p.first_name, p.last_name, p.username),
                              'starts_at', ss.starts_at,
                              'ends_at', ss.ends_at,
                              'arrived_at', a.started_at,
                              'status', CASE WHEN a.started_at IS NOT NULL THEN 'arrived'
                                             WHEN now() >= ss.starts_at + interval '5 minutes' THEN 'late'
                                             ELSE 'upcoming' END) AS row
                       FROM public.scheduled_shifts ss
                       JOIN public.profiles p ON p.id = ss.user_id
                       LEFT JOIN LATERAL (
                         SELECT s.started_at FROM public.shifts s
                          WHERE s.user_id = ss.user_id
                            AND s.started_at >= ss.starts_at - interval '3 hours'
                            AND s.started_at < ss.ends_at
                          ORDER BY s.started_at LIMIT 1) a ON true
                      WHERE ss.organization_id = v_dev.organization_id
                        AND ss.location_id = l.id
                        AND ss.published
                        AND ss.starts_at >= d.day_from AND ss.starts_at < d.day_from + interval '1 day'
                   ) x
               ), '[]'::jsonb)) AS sec
        FROM public.locations l
        CROSS JOIN LATERAL (
          SELECT (date_trunc('day', now() AT TIME ZONE z.tz)) AT TIME ZONE z.tz AS day_from
            FROM (SELECT COALESCE((SELECT ls.timezone FROM public.location_settings ls WHERE ls.location_id = l.id),
                                  'Europe/Prague') AS tz) z
        ) d
       WHERE l.organization_id = v_dev.organization_id
         AND (l.id = v_dev.location_id
              OR (v_dev.board_scope = 'organization' AND l.archived_at IS NULL))
    ) q;

  SELECT e INTO v_own FROM jsonb_array_elements(v_sections) e WHERE (e->>'own')::boolean LIMIT 1;

  RETURN jsonb_build_object(
    'ok', true,
    'show_board', true,
    'scope', v_dev.board_scope,
    -- Own location, the shape the first kiosk build reads (tiles + Today).
    'present', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', e->'id', 'since', e->'since'))
                           FROM jsonb_array_elements(v_own->'present') e), '[]'::jsonb),
    'today', COALESCE(v_own->'today', '[]'::jsonb),
    'locations', v_sections);
END;
$$;

-- Grants as in 20261215110000 / 20261215120000 / 20261215170000.
REVOKE ALL ON FUNCTION public.venue_network_status(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.venue_network_status(uuid) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.location_network_add(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.location_network_add(uuid, text) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.location_network_set_check(uuid, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.location_network_set_check(uuid, boolean) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.kiosk_create(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kiosk_create(uuid, text) TO authenticated, service_role;
-- Public on purpose (the kiosk tablet has no session; docs/db-security.md).
REVOKE ALL ON FUNCTION public.kiosk_info(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kiosk_info(text) TO anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.kiosk_clock(text, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kiosk_clock(text, uuid, text) TO anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.kiosk_board(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kiosk_board(text) TO anon, authenticated, service_role;

-- --- 4. Business priority support: app_feedback.priority ------------------------------
ALTER TABLE public.app_feedback ADD COLUMN IF NOT EXISTS priority boolean NOT NULL DEFAULT false;
-- The inbox lists open priority items first.
CREATE INDEX IF NOT EXISTS app_feedback_priority_idx ON public.app_feedback (priority, created_at DESC) WHERE status <> 'done';

-- A real Business subscription (see the header): not the free beta, not the
-- no-card trial, not grandfathered. Internal helper → service_role only.
CREATE OR REPLACE FUNCTION public._org_priority_support(p_org uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.subscriptions s
     WHERE s.organization_id = p_org
       AND public._effective_plan(s) = 'business'
       AND (s.stripe_subscription_id IS NOT NULL
            OR (s.manual_plan = 'business' AND (s.manual_until IS NULL OR s.manual_until > now()))))
$$;
REVOKE ALL ON FUNCTION public._org_priority_support(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._org_priority_support(uuid) TO service_role;

-- Same as 20261125190000_app_feedback.sql, plus NEW.priority (server-side).
CREATE OR REPLACE FUNCTION public._app_feedback_before_insert() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_uid uuid := auth.uid();
BEGIN
  -- Service role / SQL editor inserts keep the user_id they pass.
  IF v_uid IS NOT NULL THEN NEW.user_id := v_uid; END IF;
  IF NEW.user_id IS NULL THEN RAISE EXCEPTION 'Not signed in.' USING ERRCODE = 'insufficient_privilege'; END IF;

  IF (SELECT count(*) FROM public.app_feedback
       WHERE user_id = NEW.user_id AND created_at > now() - interval '1 hour') >= 20 THEN
    RAISE EXCEPTION 'feedback_rate_limited' USING ERRCODE = 'P0001';
  END IF;

  NEW.organization_id := (SELECT organization_id FROM public.profiles WHERE id = NEW.user_id);
  NEW.priority    := NEW.organization_id IS NOT NULL AND public._org_priority_support(NEW.organization_id);
  NEW.message     := btrim(NEW.message);
  NEW.route       := NULLIF(left(btrim(NEW.route), 300), '');
  NEW.app_version := NULLIF(left(btrim(NEW.app_version), 40), '');
  NEW.language    := NULLIF(left(btrim(NEW.language), 10), '');
  NEW.user_agent  := NULLIF(left(btrim(NEW.user_agent), 400), '');
  NEW.status      := 'new';
  NEW.created_at  := now();
  NEW.updated_at  := now();
  -- One owner alert per sender per hour (a Business sender is always alerted).
  NEW.notified_at := CASE WHEN NOT NEW.priority AND EXISTS (
      SELECT 1 FROM public.app_feedback
       WHERE user_id = NEW.user_id AND notified_at > now() - interval '1 hour')
    THEN NULL ELSE now() END;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public._app_feedback_before_insert() FROM PUBLIC, anon, authenticated;

-- Same as 20261125190000_app_feedback.sql, plus 'priority' in the alert details.
CREATE OR REPLACE FUNCTION public._app_feedback_notify() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  a     record;
  v_det jsonb;
BEGIN
  IF NEW.notified_at IS NULL THEN RETURN NULL; END IF;
  v_det := jsonb_build_object(
    'feedback_id', NEW.id,
    'kind', NEW.kind,
    'priority', NEW.priority,
    'target_name', public._display_name(NEW.user_id),
    'subject_name', (SELECT name FROM public.organizations WHERE id = NEW.organization_id),
    'note', CASE WHEN char_length(NEW.message) > 140 THEN left(NEW.message, 139) || '…' ELSE NEW.message END);
  FOR a IN
    SELECT p.id, p.organization_id FROM public.profiles p
     WHERE p.role = 'Superadmin' AND p.organization_id IS NOT NULL AND p.id <> NEW.user_id
  LOOP
    INSERT INTO public.shift_audit_log (organization_id, shift_id, actor_id, target_user_id, subject_id, action, details)
    VALUES (a.organization_id, NULL, NULL, a.id, a.id, 'feedback_new', v_det);
  END LOOP;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public._app_feedback_notify() FROM PUBLIC, anon, authenticated;

NOTIFY pgrst, 'reload schema';
