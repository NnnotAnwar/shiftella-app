-- =============================================================================
-- FOLLOW-UPS TO TONIGHT'S FIXES (review of #401–#408, 2026-12-22)
-- -----------------------------------------------------------------------------
-- 1. admin_update_shift: a manager who opened a RUNNING shift (End empty) and
--    saved after the member had clocked out sent p_ended_at = NULL and wiped
--    the clock-out — the shift ran again. A shift that has ended can't be
--    reopened: SHIFT_ALREADY_ENDED (the app asks to reload).
-- 2. auto_end_open_shifts: 16 h left a forgotten afternoon shift (15:00) open
--    until 07:05 the next day, so the next morning's tap clocked OUT instead
--    of in. The Labour Code caps a shift at 12 h (§ 83), so a shift open for
--    13 h is forgotten. A real 12 h night shift (19:00–07:00) stays untouched.
-- 3. manager_brief 'forgot': "started before today" listed night shifts that
--    are legitimately running at the morning digest. Now: open for 12 h+.
-- =============================================================================

-- 1 ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_update_shift(
  p_shift_id    uuid,
  p_started_at  timestamptz,
  p_ended_at    timestamptz,
  p_location_id uuid
) RETURNS public.shifts
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_actor    uuid := auth.uid();
  v_old      public.shifts%ROWTYPE;
  v_target   public.profiles%ROWTYPE;
  v_old_loc  text;
  v_new_loc  text;
  v_shift    public.shifts%ROWTYPE;
BEGIN
  SELECT * INTO v_old FROM public.shifts WHERE id = p_shift_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Shift not found.' USING ERRCODE = 'no_data_found';
  END IF;

  v_target := public._authorize_shift_admin(v_old.user_id);

  IF p_started_at IS NULL THEN
    RAISE EXCEPTION 'A start time is required.' USING ERRCODE = 'check_violation';
  END IF;
  IF v_old.ended_at IS NOT NULL AND p_ended_at IS NULL THEN
    RAISE EXCEPTION 'SHIFT_ALREADY_ENDED: This shift has already ended.' USING ERRCODE = 'check_violation';
  END IF;
  IF p_ended_at IS NOT NULL AND p_ended_at <= p_started_at THEN
    RAISE EXCEPTION 'The end time must be after the start time.' USING ERRCODE = 'check_violation';
  END IF;
  IF p_ended_at IS NOT NULL AND p_ended_at > now() + interval '5 minutes' THEN
    RAISE EXCEPTION 'SHIFT_END_IN_FUTURE: The end time can''t be in the future.' USING ERRCODE = 'check_violation';
  END IF;

  -- Reject overlap with this member's OTHER shifts.
  IF EXISTS (
    SELECT 1 FROM public.shifts s
    WHERE s.user_id = v_old.user_id
      AND s.id <> p_shift_id
      AND tstzrange(s.started_at, COALESCE(s.ended_at, 'infinity'::timestamptz), '[)')
          && tstzrange(p_started_at, COALESCE(p_ended_at, 'infinity'::timestamptz), '[)')
  ) THEN
    RAISE EXCEPTION 'This shift overlaps an existing shift for this member.'
      USING ERRCODE = 'check_violation';
  END IF;

  v_new_loc := public._shift_location_name(p_location_id, v_old.organization_id);
  SELECT name INTO v_old_loc FROM public.locations WHERE id = v_old.location_id;

  UPDATE public.shifts
     SET started_at  = p_started_at,
         ended_at    = p_ended_at,
         location_id = p_location_id
   WHERE id = p_shift_id
   RETURNING * INTO v_shift;

  INSERT INTO public.shift_audit_log (organization_id, shift_id, actor_id, target_user_id, action, details)
  VALUES (
    v_old.organization_id, p_shift_id, v_actor, v_old.user_id, 'update',
    jsonb_build_object(
      'actor_name',  public._display_name(v_actor),
      'target_name', public._display_name(v_old.user_id),
      'old', jsonb_build_object(
        'started_at', v_old.started_at, 'ended_at', v_old.ended_at,
        'location_id', v_old.location_id, 'location_name', v_old_loc
      ),
      'new', jsonb_build_object(
        'started_at', p_started_at, 'ended_at', p_ended_at,
        'location_id', p_location_id, 'location_name', v_new_loc
      )
    )
  );

  RETURN v_shift;
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_update_shift(uuid, timestamptz, timestamptz, uuid) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.admin_update_shift(uuid, timestamptz, timestamptz, uuid) FROM PUBLIC, anon;

-- 2 ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.auto_end_open_shifts()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
BEGIN
  UPDATE public.shifts
     SET ended_at = GREATEST(
           started_at,
           LEAST(
             now(),
             -- the first Prague midnight after the start
             (date_trunc('day', started_at AT TIME ZONE 'Europe/Prague') + interval '1 day') AT TIME ZONE 'Europe/Prague'
           ))
   WHERE ended_at IS NULL
     AND started_at <= now() - interval '13 hours';
END;
$fn$;

-- Internal (pg_cron only), as in 20260623120000.
REVOKE EXECUTE ON FUNCTION public.auto_end_open_shifts() FROM PUBLIC, anon, authenticated;

-- 3 ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.manager_brief(p_user uuid)
RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_local  timestamp := now() AT TIME ZONE 'Europe/Prague';
  v_day    date := v_local::date;
  v_from   timestamptz := (v_day::timestamp) AT TIME ZONE 'Europe/Prague';
  v_to     timestamptz := ((v_day + 1)::timestamp) AT TIME ZONE 'Europe/Prague';
  v_org    uuid;
  v_rank   integer;
  v_req    integer;  -- NULL = this person doesn't decide requests
  v_claims text := current_setting('request.jwt.claims', true);
  v_sub    text := current_setting('request.jwt.claim.sub', true);
  v_role   text := current_setting('request.jwt.claim.role', true);
BEGIN
  SELECT p.organization_id, public.role_rank(p.role) INTO v_org, v_rank
    FROM public.profiles p WHERE p.id = p_user AND p.demo_batch IS NULL;
  IF v_org IS NULL OR v_rank IS NULL OR v_rank < 20 THEN RETURN NULL; END IF;

  -- Act as p_user for the permission helpers below (this transaction only).
  PERFORM set_config('request.jwt.claims', jsonb_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', p_user::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);

  IF public.is_superadmin() OR public.has_permission('requests', 'write') THEN
    v_req :=
        (SELECT count(*) FROM public.time_off t JOIN public.profiles p ON p.id = t.user_id AND p.demo_batch IS NULL
          WHERE t.organization_id = v_org AND t.status = 'pending'
            AND public.can_review_request(t.user_id, t.organization_id))
      + (SELECT count(*) FROM public.name_change_requests n JOIN public.profiles p ON p.id = n.user_id AND p.demo_batch IS NULL
          WHERE n.organization_id = v_org AND n.status = 'pending'
            AND public.can_review_request(n.user_id, n.organization_id))
      + (SELECT count(*) FROM public.shift_swaps s JOIN public.profiles p ON p.id = s.from_user AND p.demo_batch IS NULL
          WHERE s.organization_id = v_org AND s.status = 'taken'
            AND public.can_review_request(s.from_user, s.organization_id)
            AND s.taker_id IS DISTINCT FROM p_user)
      + (SELECT count(*) FROM public.member_requests m JOIN public.profiles p ON p.id = m.user_id AND p.demo_batch IS NULL
          WHERE m.organization_id = v_org AND m.status = 'pending'
            AND public._may_review_member_request(m));
  END IF;

  -- Back to the caller's identity.
  PERFORM set_config('request.jwt.claims', COALESCE(v_claims, ''), true);
  PERFORM set_config('request.jwt.claim.sub', COALESCE(v_sub, ''), true);
  PERFORM set_config('request.jwt.claim.role', COALESCE(v_role, ''), true);

  RETURN jsonb_build_object(
    'day', v_day,
    'shifts', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('name', public._display_name(ss.user_id), 'starts_at', ss.starts_at,
                                          'ends_at', ss.ends_at, 'all_day', ss.all_day, 'location', l.name)
                       ORDER BY ss.all_day DESC, ss.starts_at, public._display_name(ss.user_id))
        FROM public.scheduled_shifts ss
        JOIN public.profiles p ON p.id = ss.user_id AND p.demo_batch IS NULL
        LEFT JOIN public.locations l ON l.id = ss.location_id
       WHERE ss.organization_id = v_org AND ss.published AND ss.starts_at < v_to AND ss.ends_at > v_from), '[]'::jsonb),
    'away', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('name', public._display_name(t.user_id), 'kind', t.kind, 'until', t.ends_on)
                       ORDER BY public._display_name(t.user_id))
        FROM public.time_off t
        JOIN public.profiles p ON p.id = t.user_id AND p.demo_batch IS NULL
       WHERE t.organization_id = v_org AND t.status = 'approved' AND v_day BETWEEN t.starts_on AND t.ends_on), '[]'::jsonb),
    'open', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('starts_at', os.starts_at, 'ends_at', os.ends_at, 'location', l.name, 'role', os.role)
                       ORDER BY os.starts_at)
        FROM public.open_shifts os
        JOIN public.locations l ON l.id = os.location_id AND l.demo_batch IS NULL
       WHERE os.organization_id = v_org AND os.claimed_by IS NULL AND os.starts_at < v_to AND os.ends_at > now()), '[]'::jsonb),
    'forgot', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('name', public._display_name(c.user_id), 'started_at', c.started_at)
                       ORDER BY c.started_at)
        FROM public.shifts c
        JOIN public.profiles p ON p.id = c.user_id AND p.demo_batch IS NULL
       WHERE c.organization_id = v_org AND c.ended_at IS NULL AND c.started_at <= now() - interval '12 hours'), '[]'::jsonb),
    'requests', v_req
  );
END;
$$;
REVOKE ALL ON FUNCTION public.manager_brief(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.manager_brief(uuid) TO service_role;
