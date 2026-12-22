-- =============================================================================
-- SWAPS: ONLY THE OFFERED SHIFT, ONLY BEFORE IT STARTS
-- -----------------------------------------------------------------------------
-- A swap points at a rota shift by id. If a planner reassigned that shift to
-- someone else after it was offered, approving the swap moved the OTHER
-- person's shift to the taker. And a swap could be taken or approved after the
-- shift had already started.
-- take_shift_swap and review_shift_swap (approve) now require the shift to
-- still exist, still belong to the person who offered it, and start in the
-- future. Otherwise they refuse with
--   swap_stale:moved — the shift is gone or now belongs to someone else
--   swap_stale:past  — the shift has already started
-- (ERRCODE no_data_found: telegram_decide answers "no longer exists").
-- Declining is still allowed, so a stale swap can be cleared from the inbox.
-- Based on 20261107100100_custom_roles_rls.sql (take_shift_swap) and
-- 20261107100700_requests_four_eyes.sql (review_shift_swap), the latest
-- definitions. Grants are kept (CREATE OR REPLACE), and restated below.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.take_shift_swap(p_id uuid)
RETURNS public.shift_swaps
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_uid    uuid := auth.uid();
  v_swap   public.shift_swaps;
  v_shift  public.scheduled_shifts;
  v_reason text;
  v_admins uuid[];
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Not signed in.' USING ERRCODE = 'insufficient_privilege'; END IF;
  SELECT * INTO v_swap FROM public.shift_swaps WHERE id = p_id FOR UPDATE;
  IF NOT FOUND OR v_swap.organization_id <> get_my_org_id() THEN
    RAISE EXCEPTION 'Swap not found.' USING ERRCODE = 'no_data_found';
  END IF;
  IF v_swap.status <> 'open' THEN RAISE EXCEPTION 'Someone already took this shift.' USING ERRCODE = 'check_violation'; END IF;
  IF v_swap.from_user = v_uid THEN RAISE EXCEPTION 'You can''t take your own shift.' USING ERRCODE = 'check_violation'; END IF;
  IF v_swap.to_user IS NOT NULL AND v_swap.to_user <> v_uid THEN
    RAISE EXCEPTION 'This shift was offered to someone else.' USING ERRCODE = 'insufficient_privilege';
  END IF;
  SELECT * INTO v_shift FROM public.scheduled_shifts WHERE id = v_swap.shift_id;
  IF NOT FOUND OR v_shift.user_id IS DISTINCT FROM v_swap.from_user THEN
    RAISE EXCEPTION 'swap_stale:moved' USING ERRCODE = 'no_data_found';
  END IF;
  IF v_shift.starts_at <= now() THEN
    RAISE EXCEPTION 'swap_stale:past' USING ERRCODE = 'no_data_found';
  END IF;
  v_reason := public._swap_block_reason(v_uid, v_shift);
  IF v_reason IS NOT NULL THEN
    RAISE EXCEPTION 'swap_blocked:%', v_reason USING ERRCODE = 'check_violation';
  END IF;

  UPDATE public.shift_swaps SET taker_id = v_uid, status = 'taken', updated_at = now()
  WHERE id = p_id RETURNING * INTO v_swap;

  SELECT array_agg(id) INTO v_admins FROM public.profiles
  WHERE organization_id = v_swap.organization_id AND public.profile_has_permission(id, 'requests', 'write')
    AND id NOT IN (v_swap.from_user, v_uid);
  PERFORM public._swap_notify(v_swap, 'swap_taken', ARRAY[v_swap.from_user]);
  PERFORM public._swap_notify(v_swap, 'swap_requested', COALESCE(v_admins, '{}'));
  RETURN v_swap;
END;
$$;

CREATE OR REPLACE FUNCTION public.review_shift_swap(p_id uuid, p_approve boolean, p_note text DEFAULT NULL::text)
RETURNS shift_swaps LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid    uuid := auth.uid();
  v_swap   public.shift_swaps;
  v_shift  public.scheduled_shifts;
  v_reason text;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Not signed in.' USING ERRCODE = 'insufficient_privilege'; END IF;
  SELECT * INTO v_swap FROM public.shift_swaps WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Swap not found.' USING ERRCODE = 'no_data_found'; END IF;
  IF NOT public.can_review_request(v_swap.from_user, v_swap.organization_id) OR v_swap.taker_id = v_uid THEN
    RAISE EXCEPTION 'You are not allowed to review this swap.' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF v_swap.status <> 'taken' THEN RAISE EXCEPTION 'This swap is no longer waiting for a decision.' USING ERRCODE = 'check_violation'; END IF;
  IF p_approve THEN
    SELECT * INTO v_shift FROM public.scheduled_shifts WHERE id = v_swap.shift_id FOR UPDATE;
    IF NOT FOUND OR v_shift.user_id IS DISTINCT FROM v_swap.from_user THEN
      RAISE EXCEPTION 'swap_stale:moved' USING ERRCODE = 'no_data_found';
    END IF;
    IF v_shift.starts_at <= now() THEN
      RAISE EXCEPTION 'swap_stale:past' USING ERRCODE = 'no_data_found';
    END IF;
    v_reason := public._swap_block_reason(v_swap.taker_id, v_shift);
    IF v_reason IS NOT NULL THEN
      RAISE EXCEPTION 'swap_blocked:%', v_reason USING ERRCODE = 'check_violation';
    END IF;
    PERFORM set_config('app.suppress_schedule_audit', 'on', true);
    UPDATE public.scheduled_shifts SET user_id = v_swap.taker_id WHERE id = v_swap.shift_id;
    PERFORM set_config('app.suppress_schedule_audit', 'off', true);
  END IF;
  UPDATE public.shift_swaps
     SET status = CASE WHEN p_approve THEN 'approved' ELSE 'declined' END,
         review_note = NULLIF(btrim(p_note), ''), reviewed_by = v_uid, reviewed_at = now(), updated_at = now()
   WHERE id = p_id RETURNING * INTO v_swap;
  PERFORM public._swap_notify(v_swap, CASE WHEN p_approve THEN 'swap_approved' ELSE 'swap_declined' END,
                              ARRAY[v_swap.from_user, v_swap.taker_id]);
  RETURN v_swap;
END;
$$;

REVOKE ALL ON FUNCTION public.take_shift_swap(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.review_shift_swap(uuid, boolean, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.take_shift_swap(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.review_shift_swap(uuid, boolean, text) TO authenticated;
