-- =============================================================================
-- ANONYMOUS COMPLAINTS: THE NOTICE NO LONGER POINTS AT THE SENDER
-- -----------------------------------------------------------------------------
-- submit_member_request fanned the 'request_submitted' notice out to every
-- reviewer EXCEPT the sender. When the sender of an anonymous complaint was a
-- reviewer themself, the one reviewer without a notice was the sender — a
-- glance at the activity log named them.
-- Now, for an anonymous request, the recipients are every reviewer, the sender
-- included when they are one: the set no longer depends on who sent it. (A
-- sender who is not a reviewer is not added — that would name them too.)
-- Nothing else on the row carries the sender: _request_log already writes
-- actor_id = NULL, subject_id = NULL, actor_name 'Anonymous' and no
-- target_name for anonymous requests.
-- Based on 20261107100600_member_requests.sql (the only definition).
-- =============================================================================

CREATE OR REPLACE FUNCTION public.submit_member_request(
  p_kind text, p_subject text DEFAULT NULL, p_body text DEFAULT NULL,
  p_org_role uuid DEFAULT NULL, p_anonymous boolean DEFAULT false)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid  uuid := auth.uid();
  v_me   public.profiles;
  v_role public.org_roles;
  v_req  public.member_requests;
  v_reviewers uuid[];
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Not signed in.' USING ERRCODE = 'insufficient_privilege'; END IF;
  SELECT * INTO v_me FROM public.profiles WHERE id = v_uid;
  IF v_me.organization_id IS NULL THEN RAISE EXCEPTION 'You are not in an organization.' USING ERRCODE = 'check_violation'; END IF;
  IF p_kind NOT IN ('role', 'other', 'complaint') THEN RAISE EXCEPTION 'Unknown request type.' USING ERRCODE = 'check_violation'; END IF;

  p_subject := NULLIF(btrim(p_subject), '');
  p_body := NULLIF(btrim(p_body), '');

  IF p_kind = 'role' THEN
    SELECT * INTO v_role FROM public.org_roles WHERE id = p_org_role;
    IF NOT FOUND OR v_role.organization_id <> v_me.organization_id THEN
      RAISE EXCEPTION 'Pick a role from your organization.' USING ERRCODE = 'check_violation';
    END IF;
    IF v_role.preset_key = 'head_admin' THEN
      RAISE EXCEPTION 'request_role_top' USING ERRCODE = 'check_violation';
    END IF;
    IF v_role.id = v_me.org_role_id THEN
      RAISE EXCEPTION 'request_role_same' USING ERRCODE = 'check_violation';
    END IF;
    IF EXISTS (SELECT 1 FROM public.member_requests WHERE user_id = v_uid AND kind = 'role' AND status = 'pending') THEN
      RAISE EXCEPTION 'request_role_pending' USING ERRCODE = 'unique_violation';
    END IF;
    p_anonymous := false;
  ELSE
    IF p_subject IS NULL AND p_body IS NULL THEN
      RAISE EXCEPTION 'request_empty' USING ERRCODE = 'check_violation';
    END IF;
    IF (SELECT count(*) FROM public.member_requests WHERE user_id = v_uid AND kind <> 'role' AND status = 'pending') >= 5 THEN
      RAISE EXCEPTION 'request_too_many' USING ERRCODE = 'check_violation';
    END IF;
    p_org_role := NULL;
    p_anonymous := p_kind = 'complaint' AND COALESCE(p_anonymous, false);
  END IF;

  INSERT INTO public.member_requests (organization_id, user_id, kind, subject, body, org_role_id, anonymous)
  VALUES (v_me.organization_id, v_uid, p_kind, p_subject, p_body, p_org_role, p_anonymous)
  RETURNING * INTO v_req;

  -- Named requests skip the sender (they know what they sent). Anonymous ones
  -- go to every reviewer alike, so a missing notice can't single anyone out.
  SELECT array_agg(id ORDER BY id) INTO v_reviewers FROM public.profiles
  WHERE organization_id = v_req.organization_id
    AND (v_req.anonymous OR id <> v_uid)
    AND public.profile_has_permission(id, 'requests', 'write');
  PERFORM public._request_log(v_req, 'request_submitted', COALESCE(v_reviewers, '{}'), v_uid);
  RETURN v_req.id;
END;
$$;
REVOKE ALL ON FUNCTION public.submit_member_request(text, text, text, uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_member_request(text, text, text, uuid, boolean) TO authenticated;
