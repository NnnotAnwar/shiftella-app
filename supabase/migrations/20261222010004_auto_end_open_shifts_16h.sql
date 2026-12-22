-- =============================================================================
-- AUTO-END FORGOTTEN SHIFTS: NOT NIGHT SHIFTS
-- -----------------------------------------------------------------------------
-- Bug (2026-12-22): auto_end_open_shifts (20260623100000) closed EVERY shift
-- still open at Prague midnight, at 00:00. A night worker clocked in at 22:00
-- was clocked out at 00:00 behind their back; at 06:00 their kiosk tap then
-- clocked them IN again (a new shift) instead of out.
--
-- New rule: only a shift open for at least 16 hours counts as forgotten. No
-- real shift runs that long, and a night shift (22:00–06:00, even 18:00–08:00)
-- is closed by its owner well before.
--
-- The recorded end stays what it was for a forgotten day shift: midnight
-- (Europe/Prague, DST-safe) at the end of the day the shift started. Only a
-- shift that started right after midnight would get a midnight still in the
-- future — then the end is now() (16 h, not a whole day). The end is never
-- before the start.
--
-- Schedule: the job ran once a day at 23:00 UTC (20260623160000) — enough while
-- it closed everything at midnight. With the 16 h rule a once-a-day run would
-- leave a forgotten 09:00 day shift open until the NEXT midnight (39 h), and
-- the next morning's tap would clock out instead of in. It now runs every hour
-- (at :05) so a forgotten shift is closed 16–17 h after its start, with the
-- same end time as before. Same job, same command; only the schedule changes.
-- =============================================================================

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
     AND started_at <= now() - interval '16 hours';
END;
$fn$;

-- Internal (pg_cron only), as in 20260623120000.
REVOKE EXECUTE ON FUNCTION public.auto_end_open_shifts() FROM PUBLIC, anon, authenticated;

-- Hourly instead of once a day (see the header). Idempotent.
DO $do$
DECLARE v_job bigint;
BEGIN
  SELECT jobid INTO v_job FROM cron.job WHERE command LIKE '%auto_end_open_shifts%' ORDER BY jobid LIMIT 1;
  IF v_job IS NULL THEN
    PERFORM cron.schedule('auto-end-open-shifts', '5 * * * *', 'SELECT public.auto_end_open_shifts();');
  ELSE
    PERFORM cron.alter_job(v_job, schedule => '5 * * * *');
  END IF;
END
$do$;
