-- =============================================================================
-- AUTO-END: RECORD A SENSIBLE END, NOT ALWAYS MIDNIGHT
-- -----------------------------------------------------------------------------
-- 20261222080000 closes a shift left open for 13 h. The recorded end stayed
-- "the first Prague midnight after the start" — fine for a forgotten day shift,
-- wrong for a night shift: a 19:00 worker who forgot to clock out at 07:00 was
-- recorded 19:00–00:00 (5 h instead of 12 h).
--
-- The end is now, in order:
--   1. the end of this person's published planned (timed, not all-day) shift that starts within
--      3 h of the clock-in (the rota knows when they were meant to finish);
--   2. otherwise the start + 12 h (the Labour Code's longest shift, § 83);
-- never later than now() and never before the start. Managers still correct
-- the record in Timesheets as before.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.auto_end_open_shifts()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
BEGIN
  UPDATE public.shifts s
     SET ended_at = GREATEST(
           s.started_at,
           LEAST(
             now(),
             COALESCE(
               (SELECT ss.ends_at
                  FROM public.scheduled_shifts ss
                 WHERE ss.user_id = s.user_id
                   AND ss.published
                   AND NOT ss.all_day
                   AND ss.ends_at > s.started_at
                   AND ss.starts_at BETWEEN s.started_at - interval '3 hours' AND s.started_at + interval '3 hours'
                 ORDER BY abs(extract(epoch FROM ss.starts_at - s.started_at))
                 LIMIT 1),
               s.started_at + interval '12 hours'
             )))
   WHERE s.ended_at IS NULL
     AND s.started_at <= now() - interval '13 hours';
END;
$fn$;

-- Internal (pg_cron only), as before.
REVOKE EXECUTE ON FUNCTION public.auto_end_open_shifts() FROM PUBLIC, anon, authenticated;
