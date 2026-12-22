-- =============================================================================
-- A late alert is one entry in the Activity log, about the late person
-- -----------------------------------------------------------------------------
-- _notify_late writes a row for the late member and one per manager / rota
-- planner told about it. None carried subject_id (_audit_subject maps late_*
-- to NULL), so the log listed "Late · Anna" once per recipient, and on a
-- manager's copy the name opened the MANAGER's profile. Every row now has
-- subject_id = the late member; the app folds the copies into one entry
-- (FANOUT keyed by subject — one cron run logs several people at once).
-- Older rows (no subject) are left as they were.
-- =============================================================================

CREATE OR REPLACE FUNCTION public._notify_late(p_user uuid, p_manager uuid, p_org uuid, p_action text, p_name text, p_loc text, p_start timestamp with time zone, p_minutes integer)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_details jsonb := jsonb_build_object(
    'target_name', p_name, 'location_name', p_loc,
    'scheduled_start', p_start, 'minutes', p_minutes
  );
  v_admin uuid;
BEGIN
  INSERT INTO public.shift_audit_log (organization_id, shift_id, actor_id, target_user_id, subject_id, action, details)
  VALUES (p_org, NULL, NULL, p_user, p_user, p_action, v_details);

  IF p_manager IS NOT NULL THEN
    INSERT INTO public.shift_audit_log (organization_id, shift_id, actor_id, target_user_id, subject_id, action, details)
    VALUES (p_org, NULL, NULL, p_manager, p_user, p_action, v_details);
  ELSE
    FOR v_admin IN
      SELECT id FROM public.profiles
      WHERE organization_id = p_org AND public.profile_has_permission(id, 'rota', 'write') AND id <> p_user
    LOOP
      INSERT INTO public.shift_audit_log (organization_id, shift_id, actor_id, target_user_id, subject_id, action, details)
      VALUES (p_org, NULL, NULL, v_admin, p_user, p_action, v_details);
    END LOOP;
  END IF;
END;
$function$;

REVOKE ALL ON FUNCTION public._notify_late(uuid, uuid, uuid, text, text, text, timestamptz, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._notify_late(uuid, uuid, uuid, text, text, text, timestamptz, integer) TO service_role;
