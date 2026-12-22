-- =============================================================================
-- Approving a name-change request works for everyone who may approve it
-- -----------------------------------------------------------------------------
-- review_name_change_request lets anyone with the requests right (write)
-- decide a request, but its profile UPDATE then ran into
-- enforce_profile_self_edit as the reviewer, which also wanted the members
-- right and a strictly higher rank — so a custom role with requests but not
-- members saw Approve and got an error. The RPC now marks the one profile it
-- renames (transaction-local app.name_request_for), and the trigger accepts
-- exactly that change. Direct name edits keep the old rule.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.enforce_profile_self_edit()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_actor uuid := auth.uid();
  v_rank  smallint := public.my_role_rank();
  v_edit  boolean := public.has_permission('members', 'write');
BEGIN
  IF (NEW.first_name IS DISTINCT FROM OLD.first_name)
     OR (NEW.last_name IS DISTINCT FROM OLD.last_name) THEN
    IF OLD.first_name IS NULL AND OLD.last_name IS NULL THEN
      NULL;
    ELSIF public.is_superadmin() THEN
      NULL;
    -- An approved name-change request (review_name_change_request): the
    -- reviewer's requests right decided it, for this one profile only.
    ELSIF current_setting('app.name_request_for', true) = NEW.id::text THEN
      NULL;
    ELSIF v_actor = NEW.id AND v_edit THEN
      NULL;
    ELSIF v_actor <> NEW.id AND v_edit
          AND OLD.organization_id = public.get_my_org_id()
          AND public.org_role_rank(OLD.org_role_id, OLD.role) < v_rank THEN
      NULL;
    ELSE
      RAISE EXCEPTION 'Name changes must be requested from an administrator.'
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  IF NEW.username IS DISTINCT FROM OLD.username THEN
    IF OLD.username_changed_at IS NOT NULL
       AND now() - OLD.username_changed_at < interval '7 days' THEN
      RAISE EXCEPTION
        'You can only change your username once every 7 days. Next change available after %.',
        to_char(OLD.username_changed_at + interval '7 days', 'YYYY-MM-DD HH24:MI UTC')
        USING ERRCODE = 'check_violation';
    END IF;
    NEW.username_changed_at := now();
  END IF;

  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.review_name_change_request(p_id uuid, p_approve boolean, p_review_note text DEFAULT NULL::text)
 RETURNS name_change_requests
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_uid  uuid := auth.uid();
  v_req  public.name_change_requests;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Not authenticated.' USING ERRCODE = 'insufficient_privilege'; END IF;
  SELECT * INTO v_req FROM public.name_change_requests WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Request not found.' USING ERRCODE = 'no_data_found'; END IF;
  IF v_req.status <> 'pending' THEN RAISE EXCEPTION 'This request has already been reviewed.' USING ERRCODE = 'check_violation'; END IF;
  IF NOT public.can_review_request(v_req.user_id, v_req.organization_id) THEN
    RAISE EXCEPTION 'You are not allowed to review this request.' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF p_approve THEN
    PERFORM set_config('app.suppress_profile_audit', 'on', true);
    PERFORM set_config('app.name_request_for', v_req.user_id::text, true);
    UPDATE public.profiles SET first_name = v_req.requested_first_name, last_name = v_req.requested_last_name WHERE id = v_req.user_id;
    PERFORM set_config('app.name_request_for', '', true);
  END IF;
  UPDATE public.name_change_requests
     SET status = CASE WHEN p_approve THEN 'approved' ELSE 'rejected' END,
         review_note = NULLIF(btrim(p_review_note), ''), reviewed_by = v_uid, reviewed_at = now()
   WHERE id = p_id RETURNING * INTO v_req;
  INSERT INTO public.shift_audit_log (organization_id, shift_id, actor_id, target_user_id, action, details)
  VALUES (v_req.organization_id, NULL, v_uid, v_req.user_id,
    CASE WHEN p_approve THEN 'name_request_approved' ELSE 'name_request_rejected' END,
    jsonb_build_object('actor_name', public._display_name(v_uid), 'target_name', public._display_name(v_req.user_id),
      'old_name', btrim(concat_ws(' ', v_req.current_first_name, v_req.current_last_name)),
      'new_name', btrim(concat_ws(' ', v_req.requested_first_name, v_req.requested_last_name)),
      'note', NULLIF(btrim(p_review_note), '')));
  RETURN v_req;
END;
$function$;

REVOKE ALL ON FUNCTION public.enforce_profile_self_edit() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.enforce_profile_self_edit() TO service_role;
REVOKE ALL ON FUNCTION public.review_name_change_request(uuid, boolean, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.review_name_change_request(uuid, boolean, text) TO authenticated;
