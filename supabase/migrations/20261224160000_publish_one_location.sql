-- Publish one location at a time (the button under each location's rota), or the
-- whole month as before. p_unassigned publishes the drafts without a location.
-- The old two-argument function is replaced, not overloaded: with defaults the
-- API could not tell the two apart. Installed apps keep calling it with two.
DROP FUNCTION IF EXISTS public.publish_schedule(timestamp with time zone, timestamp with time zone);

CREATE OR REPLACE FUNCTION public.publish_schedule(
  p_from timestamp with time zone,
  p_to timestamp with time zone,
  p_location_id uuid DEFAULT NULL,
  p_unassigned boolean DEFAULT false
)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_total integer;
  v_location text;
BEGIN
  IF NOT public.has_permission('rota', 'write') THEN
    RAISE EXCEPTION 'not allowed';
  END IF;

  IF p_location_id IS NOT NULL THEN
    SELECT l.name INTO v_location FROM public.locations l
     WHERE l.id = p_location_id AND l.organization_id = get_my_org_id();
  END IF;

  WITH upd AS (
    UPDATE public.scheduled_shifts
    SET published = true
    WHERE published = false
      AND starts_at >= p_from AND starts_at < p_to
      AND organization_id = get_my_org_id()
      AND (p_location_id IS NULL OR location_id = p_location_id)
      AND (NOT COALESCE(p_unassigned, false) OR location_id IS NULL)
    RETURNING organization_id, user_id
  ), notif AS (
    INSERT INTO public.shift_audit_log (organization_id, shift_id, actor_id, target_user_id, action, details)
    SELECT organization_id, NULL, auth.uid(),
           CASE WHEN user_id IS DISTINCT FROM auth.uid() THEN user_id END,
           'schedule_published',
           jsonb_strip_nulls(jsonb_build_object(
             'actor_name', COALESCE(public._display_name(auth.uid()), 'System'),
             'target_name', public._display_name(user_id),
             'count', count(*),
             'month_start', p_from,
             'location_name', v_location
           ))
    FROM upd
    GROUP BY organization_id, user_id
    RETURNING 1
  )
  SELECT count(*) INTO v_total FROM upd;
  RETURN COALESCE(v_total, 0);
END;
$function$;

REVOKE ALL ON FUNCTION public.publish_schedule(timestamp with time zone, timestamp with time zone, uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.publish_schedule(timestamp with time zone, timestamp with time zone, uuid, boolean) TO authenticated, service_role;
