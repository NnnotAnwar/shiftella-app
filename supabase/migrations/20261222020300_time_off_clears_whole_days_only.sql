-- =============================================================================
-- APPROVED LEAVE CLEARS THE ROTA — ONLY WHOLE DAYS AWAY
-- -----------------------------------------------------------------------------
-- clear_shifts_for_time_off (20260705100000_time_off_clears_shifts.sql, the
-- only definition) deleted every planned shift on the leave days. That is
-- wrong for:
--   • part of one day — a single-day request with its own hours
--     (hours_auto = false, see time_off_hours in
--     20261124200000_leave_types_and_balances.sql: the app sets hours only for
--     "part of the day"), e.g. a 2 h doctor visit: the rest of the shift is
--     still worked;
--   • home_office and business_trip — the person works, just elsewhere.
-- Those now leave the rota alone. Everything else is unchanged.
-- Mirrored in src/features/schedule/timeOffShared.ts (clearsRota) for the
-- "approving removes N shifts" hint.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.clear_shifts_for_time_off()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.kind IN ('home_office', 'business_trip') THEN RETURN NEW; END IF;
  IF NOT NEW.hours_auto AND NEW.starts_on = NEW.ends_on THEN RETURN NEW; END IF;
  DELETE FROM public.scheduled_shifts
  WHERE user_id = NEW.user_id
    AND (starts_at AT TIME ZONE 'Europe/Prague')::date BETWEEN NEW.starts_on AND NEW.ends_on;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.clear_shifts_for_time_off() FROM PUBLIC, anon, authenticated;
