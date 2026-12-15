-- =============================================================================
-- KIOSK SMOKE TEST — pairing code, device token, PIN, clock in/out, lockouts,
-- revoke, clock_source (incl. forging), venue-network binding, the PIN nudge. Everything runs in one transaction that is rolled back.
-- Run against a local or preprod database (never prod):
--   psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/kiosk_smoke.sql
-- Read the NOTICE lines; a broken rule raises "KIOSK FAIL: …".
-- =============================================================================
BEGIN;

DO $$
DECLARE
  v_head uuid; v_emp uuid; v_loc uuid; v_org uuid; r jsonb; tok text; i int; v_shift record; code text;
BEGIN
  -- A Head Admin (rank 40) whose organization has a live location and a lower member.
  SELECT p.id, p.organization_id INTO v_head, v_org FROM public.profiles p
   WHERE p.role <> 'Superadmin' AND public.profile_rank(p.id) >= 40
     AND EXISTS (SELECT 1 FROM public.locations l WHERE l.organization_id = p.organization_id AND l.archived_at IS NULL)
     AND EXISTS (SELECT 1 FROM public.profiles e WHERE e.organization_id = p.organization_id AND public.profile_rank(e.id) < 40)
   LIMIT 1;
  IF v_head IS NULL THEN RAISE EXCEPTION 'KIOSK SKIP: need a Head Admin with a location and a member below them'; END IF;
  SELECT id INTO v_emp FROM public.profiles WHERE organization_id = v_org AND public.profile_rank(id) < 40
   ORDER BY public.profile_rank(id) LIMIT 1;
  SELECT id INTO v_loc FROM public.locations WHERE organization_id = v_org AND archived_at IS NULL LIMIT 1;
  RAISE NOTICE 'org % head % emp % loc % plan %', v_org, v_head, v_emp, v_loc, public.org_plan(v_org);
  DELETE FROM public.shifts WHERE user_id = v_emp AND ended_at IS NULL;

  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_emp, 'role', 'authenticated')::text, true);
  BEGIN
    PERFORM public.kiosk_create(v_loc, 'x');
    RAISE EXCEPTION 'KIOSK FAIL: an employee created a kiosk';
  EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'ok: emp cannot pair';
  END;
  PERFORM public.set_kiosk_pin('4321');
  RAISE NOTICE 'status self %', public.kiosk_pin_status(v_emp);

  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_head, 'role', 'authenticated')::text, true);
  r := public.kiosk_create(v_loc, 'Tablet u vchodu');
  RAISE NOTICE 'created %', r;
  code := r->>'code';
  RAISE NOTICE 'list %', (SELECT jsonb_agg(to_jsonb(x)) FROM public.kiosk_devices_list(v_loc) x);
  RAISE NOTICE 'status by head %', public.kiosk_pin_status(v_emp);

  PERFORM set_config('request.jwt.claims', '{"role":"anon"}', true);
  PERFORM set_config('request.headers', '{"x-forwarded-for":"203.0.113.7"}', true);
  RAISE NOTICE 'wrong code %', public.kiosk_pair('AAAA-BBBB');
  r := public.kiosk_pair(lower(substr(code, 1, 4)) || '-' || substr(code, 5));
  tok := r->>'token';
  RAISE NOTICE 'paired % len %', r->>'location', length(tok);
  RAISE NOTICE 'code reuse %', public.kiosk_pair(code);
  FOR i IN 1..10 LOOP r := public.kiosk_pair('ZZZZZZZZ'); END LOOP;
  RAISE NOTICE 'after 10 wrong codes %', r;
  r := public.kiosk_info(tok);
  RAISE NOTICE 'info ok % members % first %', r->>'ok', jsonb_array_length(r->'members'), r->'members'->0;
  RAISE NOTICE 'bad token %', public.kiosk_info('nope');
  IF (SELECT last_seen_on_site FROM public.kiosk_devices WHERE token_hash = public._kiosk_token_hash(tok)) IS NOT NULL THEN
    RAISE EXCEPTION 'KIOSK FAIL: on-site flag without a network check';
  END IF;

  -- Venue-network binding: check on, the venue is 203.0.113.7 → elsewhere is refused.
  INSERT INTO public.location_networks (organization_id, location_id, network) VALUES (v_org, v_loc, '203.0.113.7/32');
  INSERT INTO public.location_settings (location_id, organization_id, network_check, updated_at)
  VALUES (v_loc, v_org, true, now())
  ON CONFLICT (location_id) DO UPDATE SET network_check = true;
  PERFORM set_config('request.headers', '{"x-forwarded-for":"198.51.100.9"}', true);
  IF public.kiosk_info(tok)->>'error' IS DISTINCT FROM 'network_required'
     OR public.kiosk_board(tok)->>'error' IS DISTINCT FROM 'network_required'
     OR public.kiosk_clock(tok, v_emp, '4321')->>'error' IS DISTINCT FROM 'network_required' THEN
    RAISE EXCEPTION 'KIOSK FAIL: a copied token works off the venue network';
  END IF;
  IF EXISTS (SELECT 1 FROM public.shifts WHERE user_id = v_emp AND ended_at IS NULL) THEN
    RAISE EXCEPTION 'KIOSK FAIL: clocked in off the venue network';
  END IF;
  IF (SELECT last_seen_on_site IS DISTINCT FROM false OR last_off_site_at IS NULL
        FROM public.kiosk_devices WHERE token_hash = public._kiosk_token_hash(tok)) THEN
    RAISE EXCEPTION 'KIOSK FAIL: off-site use not recorded';
  END IF;
  PERFORM set_config('request.headers', '{"x-forwarded-for":"203.0.113.7"}', true);
  r := public.kiosk_info(tok);
  IF (r->>'ok')::boolean IS NOT TRUE
     OR (SELECT last_seen_on_site FROM public.kiosk_devices WHERE token_hash = public._kiosk_token_hash(tok)) IS NOT TRUE THEN
    RAISE EXCEPTION 'KIOSK FAIL: on the venue network the kiosk is refused';
  END IF;
  IF EXISTS (SELECT 1 FROM public.kiosk_devices WHERE organization_id = v_org
              AND (to_jsonb(kiosk_devices)::text LIKE '%203.0.113%' OR to_jsonb(kiosk_devices)::text LIKE '%198.51.100%')) THEN
    RAISE EXCEPTION 'KIOSK FAIL: an IP was stored';
  END IF;
  RAISE NOTICE 'ok: network binding';
  r := public.kiosk_clock(tok, v_emp, '0000'); RAISE NOTICE 'wrong %', r;
  r := public.kiosk_clock(tok, v_emp, '4321'); RAISE NOTICE 'in %', r;
  SELECT * INTO v_shift FROM public.shifts WHERE user_id = v_emp AND ended_at IS NULL;
  RAISE NOTICE 'shift source % dev %', v_shift.clock_source, v_shift.kiosk_device_id;
  -- Today's rota: the member (arrived) and the head (late, no clock-in).
  INSERT INTO public.scheduled_shifts (user_id, organization_id, location_id, starts_at, ends_at, published)
  VALUES (v_emp, v_org, v_loc, now() - interval '10 minutes', now() + interval '6 hours', true),
         (v_head, v_org, v_loc, now() - interval '30 minutes', now() + interval '6 hours', true);
  r := public.kiosk_board(tok);
  RAISE NOTICE 'board %', r;
  IF jsonb_array_length(r->'today') < 2 OR NOT (r->'today') @> jsonb_build_array(jsonb_build_object('user_id', v_emp, 'status', 'arrived'))
     OR NOT (r->'today') @> jsonb_build_array(jsonb_build_object('user_id', v_head, 'status', 'late')) THEN
    RAISE EXCEPTION 'KIOSK FAIL: today %', r->'today';
  END IF;
  IF NOT (r->'present') @> jsonb_build_array(jsonb_build_object('id', v_emp)) THEN RAISE EXCEPTION 'KIOSK FAIL: board misses the clocked-in member'; END IF;
  IF v_shift.clock_source IS DISTINCT FROM 'kiosk' THEN RAISE EXCEPTION 'KIOSK FAIL: clock_source %', v_shift.clock_source; END IF;
  IF v_shift.clock_in_on_site IS NOT TRUE THEN RAISE EXCEPTION 'KIOSK FAIL: kiosk clock-in not flagged on site'; END IF;
  IF auth.uid() IS NOT NULL THEN RAISE EXCEPTION 'KIOSK FAIL: impersonation not restored'; END IF;
  RAISE NOTICE 'claims restored: [%] uid [%]', current_setting('request.jwt.claims', true), auth.uid();
  RAISE NOTICE 'audit %', (SELECT jsonb_agg(jsonb_build_object('a', action, 'actor', actor_id = v_emp, 'd', details)) FROM public.shift_audit_log WHERE subject_id = v_emp AND created_at = now());
  r := public.kiosk_clock(tok, v_emp, '4321'); RAISE NOTICE 'too soon %', r; UPDATE public.shifts SET started_at = now() - interval '8 hours 29 minutes' WHERE user_id = v_emp AND ended_at IS NULL; r := public.kiosk_clock(tok, v_emp, '4321'); RAISE NOTICE 'out %', r;
  FOR i IN 1..5 LOOP r := public.kiosk_clock(tok, v_emp, '1111'); END LOOP;
  RAISE NOTICE 'after 5 wrong %', r;
  r := public.kiosk_clock(tok, v_emp, '4321'); RAISE NOTICE 'correct while locked %', r;
  RAISE NOTICE 'audit locked %', (SELECT count(*) FROM public.shift_audit_log WHERE subject_id = v_emp AND action = 'kiosk_pin_locked');

  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_head, 'role', 'authenticated')::text, true);
  PERFORM public.clear_kiosk_pin(v_emp);
  PERFORM public.kiosk_set_show_board((SELECT id FROM public.kiosk_devices WHERE location_id = v_loc ORDER BY created_at DESC LIMIT 1), false);
  r := public.kiosk_board(tok);
  RAISE NOTICE 'board hidden %', r;
  IF r ? 'present' THEN RAISE EXCEPTION 'KIOSK FAIL: board shown while hidden'; END IF;
  RAISE NOTICE 'status after reset %', public.kiosk_pin_status(v_emp);

  -- "Set your kiosk PIN" nudge (20261215190000): only our tablet counts here.
  UPDATE public.kiosk_devices SET revoked_at = now()
   WHERE organization_id = v_org AND revoked_at IS NULL AND token_hash IS DISTINCT FROM public._kiosk_token_hash(tok);
  IF EXISTS (SELECT 1 FROM public.location_roster WHERE location_id = v_loc) THEN
    INSERT INTO public.location_roster (location_id, user_id, organization_id) VALUES (v_loc, v_emp, v_org) ON CONFLICT DO NOTHING;
  END IF;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_emp, 'role', 'authenticated')::text, true);
  IF public.kiosk_pin_needed() IS DISTINCT FROM public.plan_has_feature(public.org_plan(v_org), 'attendanceControl') THEN
    RAISE EXCEPTION 'KIOSK FAIL: nudge % without a PIN next to a paired tablet (plan %)', public.kiosk_pin_needed(), public.org_plan(v_org);
  END IF;
  PERFORM public.set_kiosk_pin('2580');
  IF public.kiosk_pin_needed() THEN RAISE EXCEPTION 'KIOSK FAIL: nudge with a PIN set'; END IF;
  PERFORM public.clear_kiosk_pin(v_emp);
  -- A roster at the tablet's location without the member: they're not on that tablet.
  INSERT INTO public.location_roster (location_id, user_id, organization_id) VALUES (v_loc, v_head, v_org) ON CONFLICT DO NOTHING;
  DELETE FROM public.location_roster WHERE location_id = v_loc AND user_id = v_emp;
  IF public.kiosk_pin_needed() THEN RAISE EXCEPTION 'KIOSK FAIL: nudge for a member off the location roster'; END IF;
  INSERT INTO public.location_roster (location_id, user_id, organization_id) VALUES (v_loc, v_emp, v_org);
  PERFORM set_config('request.jwt.claims', '{"role":"anon"}', true);
  IF public.kiosk_pin_needed() THEN RAISE EXCEPTION 'KIOSK FAIL: nudge without a session'; END IF;
  IF has_function_privilege('anon', 'public.kiosk_pin_needed()', 'execute') THEN RAISE EXCEPTION 'KIOSK FAIL: anon may call kiosk_pin_needed'; END IF;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_head, 'role', 'authenticated')::text, true);
  RAISE NOTICE 'ok: pin nudge';

  PERFORM public.kiosk_revoke((SELECT id FROM public.kiosk_devices WHERE location_id = v_loc ORDER BY created_at DESC LIMIT 1));
  RAISE NOTICE 'after revoke %', public.kiosk_info(tok);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_emp, 'role', 'authenticated')::text, true);
  IF public.kiosk_pin_needed() THEN RAISE EXCEPTION 'KIOSK FAIL: nudge with every tablet revoked'; END IF;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_head, 'role', 'authenticated')::text, true);

  -- admin_create_shift → manager
  PERFORM public.admin_create_shift(v_emp, v_loc, now() - interval '400 days', now() - interval '399 days 20 hours', NULL);
  RAISE NOTICE 'admin source %', (SELECT clock_source FROM public.shifts WHERE user_id = v_emp ORDER BY created_at DESC, started_at LIMIT 1);
  IF (SELECT clock_source FROM public.shifts WHERE user_id = v_emp AND started_at < now() - interval '399 days') <> 'manager' THEN
    RAISE EXCEPTION 'KIOSK FAIL: admin_create_shift not marked manager';
  END IF;

  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_emp, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  INSERT INTO public.shifts (user_id, location_id, organization_id, role, clock_source) VALUES (v_emp, v_loc, v_org, 'Employee', 'kiosk');
  RESET ROLE;
  RAISE NOTICE 'direct insert source %', (SELECT clock_source FROM public.shifts WHERE user_id = v_emp AND ended_at IS NULL);
  IF (SELECT clock_source FROM public.shifts WHERE user_id = v_emp AND ended_at IS NULL) <> 'app' THEN
    RAISE EXCEPTION 'KIOSK FAIL: a member claimed a kiosk clock-in';
  END IF;
  -- …nor relabel by update: own open shift → 'kiosk', own kiosk shift → 'app'.
  SET LOCAL ROLE authenticated;
  UPDATE public.shifts SET clock_source = 'kiosk' WHERE user_id = v_emp AND ended_at IS NULL;
  BEGIN
    UPDATE public.shifts SET clock_source = 'app', kiosk_device_id = NULL WHERE user_id = v_emp AND clock_source = 'kiosk';
  EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'ok: finished kiosk shift not editable by the member (%)', SQLERRM;
  END;
  RESET ROLE;
  IF (SELECT clock_source FROM public.shifts WHERE user_id = v_emp AND ended_at IS NULL) <> 'app'
     OR NOT EXISTS (SELECT 1 FROM public.shifts WHERE user_id = v_emp AND clock_source = 'kiosk' AND kiosk_device_id IS NOT NULL) THEN
    RAISE EXCEPTION 'KIOSK FAIL: a member relabelled clock_source by update';
  END IF;
  -- A manager's direct insert for someone else is still just 'app' (only RPCs say 'manager').
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_head, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  UPDATE public.shifts SET ended_at = now() WHERE user_id = v_emp AND ended_at IS NULL;
  BEGIN
    INSERT INTO public.shifts (user_id, location_id, organization_id, role, clock_source) VALUES (v_emp, v_loc, v_org, 'Employee', 'manager');
  EXCEPTION WHEN insufficient_privilege OR check_violation OR raise_exception THEN
    RAISE NOTICE 'manager direct insert refused (RLS/trigger) — fine';
  END;
  RESET ROLE;
  IF EXISTS (SELECT 1 FROM public.shifts WHERE user_id = v_emp AND ended_at IS NULL AND clock_source <> 'app') THEN
    RAISE EXCEPTION 'KIOSK FAIL: a direct insert kept a forged source';
  END IF;
  IF has_function_privilege('anon', 'public.kiosk_create(uuid,text)', 'execute')
     OR has_table_privilege('anon', 'public.member_kiosk_pin', 'select')
     OR has_table_privilege('authenticated', 'public.member_kiosk_pin', 'select') THEN
    RAISE EXCEPTION 'KIOSK FAIL: grants too wide';
  END IF;
  RAISE NOTICE 'KIOSK SMOKE OK';
  RAISE NOTICE 'anon grants: clock %, create %, info %', has_function_privilege('anon', 'public.kiosk_clock(text,uuid,text)', 'execute'),
    has_function_privilege('anon', 'public.kiosk_create(uuid,text)', 'execute'), has_function_privilege('anon', 'public.kiosk_info(text)', 'execute');
  RAISE NOTICE 'anon/auth table select: %, %', has_table_privilege('anon', 'public.member_kiosk_pin', 'select'), has_table_privilege('authenticated', 'public.kiosk_devices', 'select');
END $$;

ROLLBACK;
