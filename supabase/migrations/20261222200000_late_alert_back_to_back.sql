-- =============================================================================
-- No "late" alert while the person is still clocked in from the shift before
-- -----------------------------------------------------------------------------
-- check_late_shifts only accepted a clock-in up to 3 h before the planned
-- start. With back-to-back shifts (06–14 + 14–22) and one clock-in at 06:00,
-- the worker and their manager got "late" for the 14:00 shift although the
-- worker was on site the whole time. The look-back is now 13 h (as long as a
-- shift can stay open before auto-end); the shift must still cover the planned
-- start. Everything else (demo filter, published, 15 / 60 min) is unchanged.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.check_late_shifts()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  r RECORD;
  v_min int;
BEGIN
  FOR r IN
    SELECT ss.id, ss.user_id, ss.organization_id, ss.starts_at,
           ss.late15_notified, ss.late60_notified,
           p.manager_id, l.name AS location_name
    FROM public.scheduled_shifts ss
    JOIN public.profiles p ON p.id = ss.user_id
    LEFT JOIN public.locations l ON l.id = ss.location_id
    WHERE ss.published
      AND NOT ss.all_day
      AND p.demo_batch IS NULL
      AND ss.starts_at <= now() - interval '15 minutes'
      AND ss.starts_at >  now() - interval '3 hours'
      AND (NOT ss.late15_notified OR NOT ss.late60_notified)
      AND NOT EXISTS (
        SELECT 1 FROM public.shifts s
        WHERE s.user_id = ss.user_id
          AND s.started_at <= now()
          -- Still clocked in from an earlier shift (back-to-back 06–14 + 14–22)
          -- counts too: look back as far as a shift can stay open (auto-end, 13 h).
          AND s.started_at >= ss.starts_at - interval '13 hours'
          AND COALESCE(s.ended_at, 'infinity'::timestamptz) > ss.starts_at
      )
  LOOP
    v_min := FLOOR(EXTRACT(EPOCH FROM (now() - r.starts_at)) / 60);
    IF v_min >= 60 AND NOT r.late60_notified THEN
      PERFORM public._notify_late(r.user_id, r.manager_id, r.organization_id, 'late_60',
        public._display_name(r.user_id), r.location_name, r.starts_at, v_min);
      UPDATE public.scheduled_shifts SET late60_notified = true, late15_notified = true WHERE id = r.id;
    ELSIF v_min >= 15 AND v_min < 60 AND NOT r.late15_notified THEN
      PERFORM public._notify_late(r.user_id, r.manager_id, r.organization_id, 'late_15',
        public._display_name(r.user_id), r.location_name, r.starts_at, v_min);
      UPDATE public.scheduled_shifts SET late15_notified = true WHERE id = r.id;
    END IF;
  END LOOP;
END;
$function$;

REVOKE ALL ON FUNCTION public.check_late_shifts() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_late_shifts() TO service_role;
