-- =============================================================================
-- AT MOST ONE OPEN SHIFT PER PERSON
-- -----------------------------------------------------------------------------
-- Bug (2026-12-22): nothing in the database stopped a second open shift
-- (ended_at IS NULL) for the same person — a clock-in on the phone and on the
-- web at the same moment, or the phone + the kiosk tablet, both inserted.
-- Hours then double-count and the app's "my running shift" query
-- (.maybeSingle()) failed.
--
-- 1. Close existing duplicates: per person the NEWEST open shift stays open;
--    every older open one ends when the next newer one started
--    (ended_at = that shift's started_at — no overlap, nothing invented).
--    Two open shifts with the very same start become a 0-minute record.
--    The Activity Log gets the usual automatic clock-out entry for each
--    (audit_clock, 'auto': true) — the trail of what was closed.
-- 2. A partial unique index: one row per user_id WHERE ended_at IS NULL.
--    A second clock-in now fails with 23505 (unique_violation); the app turns
--    that into "You're already clocked in" (shiftService.startShift,
--    kioskService.clock).
--
-- Done in one DO block under a table lock, so no new duplicate can slip in
-- between the clean-up and the index, whatever runs this file.
-- =============================================================================

DO $do$
BEGIN
  -- Blocks writes (not reads) to shifts until the end of this transaction.
  LOCK TABLE public.shifts IN SHARE ROW EXCLUSIVE MODE;

  WITH open_shifts AS (
    SELECT id,
           lag(started_at) OVER (PARTITION BY user_id ORDER BY started_at DESC, id DESC) AS newer_started_at
      FROM public.shifts
     WHERE ended_at IS NULL
  )
  UPDATE public.shifts s
     SET ended_at = o.newer_started_at
    FROM open_shifts o
   WHERE s.id = o.id
     AND o.newer_started_at IS NOT NULL;

  EXECUTE 'CREATE UNIQUE INDEX IF NOT EXISTS shifts_one_open_per_user ON public.shifts (user_id) WHERE ended_at IS NULL';
END
$do$;

COMMENT ON INDEX public.shifts_one_open_per_user IS
  'At most one running shift (ended_at IS NULL) per person; a second clock-in fails with 23505.';
