-- =============================================================================
-- MANAGER BRIEF: "REQUESTS WAITING" BY THE INBOX'S OWN RULES
-- -----------------------------------------------------------------------------
-- manager_brief (20261219150000) showed the requests count to everyone of rank
-- ≥ 30 and counted every pending request of the organization — also the
-- person's own (nobody decides those: four eyes), swaps they take part in, and
-- role requests they may not decide. A manager allowed to decide requests by a
-- custom role got no count at all.
--
-- Now the count uses the same rules as the bot's /requests
-- (telegram_pending_requests): it is there only for people who may decide
-- requests (Superadmin or has_permission('requests', 'write'); NULL otherwise)
-- and counts only what they may decide (can_review_request, the swap taker
-- excluded, _may_review_member_request for member requests).
--
-- Those helpers ask about auth.uid(), so the function acts as p_user for the
-- count (like _telegram_act_as) and puts the caller's claims back afterwards.
-- Everything else is unchanged from 20261219150000, demo filters included.
-- =============================================================================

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
       WHERE c.organization_id = v_org AND c.ended_at IS NULL AND c.started_at < v_from), '[]'::jsonb),
    'requests', v_req
  );
END;
$$;
REVOKE ALL ON FUNCTION public.manager_brief(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.manager_brief(uuid) TO service_role;

NOTIFY pgrst, 'reload schema';
