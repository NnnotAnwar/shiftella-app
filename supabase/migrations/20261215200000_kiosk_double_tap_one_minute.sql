-- =============================================================================
-- KIOSK: double-tap guard 2 min → 1 min (owner, 2026-12-15)
-- -----------------------------------------------------------------------------
-- A second PIN right after a clock-in is still treated as a double tap, not a
-- clock-out — but only within 1 minute now. Same function as in
-- 20261215180000_pricing_team_overage.sql otherwise; CREATE OR REPLACE keeps
-- its grants (anon + authenticated + service_role).
-- =============================================================================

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
  IF FOUND AND v_open.started_at > v_now - interval '1 minute' THEN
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
