-- =============================================================================
-- RE-ARM LATE ALERTS WHEN A PLANNED SHIFT MOVES OR CHANGES HANDS
-- -----------------------------------------------------------------------------
-- Bug (2026-12-22): rearm_shift_reminder (20261124170000) reset only
-- reminder_notified, and only when starts_at changed. late15_notified /
-- late60_notified (20260704150000, check_late_shifts) stayed true, so:
--   • a shift moved later after a late alert never alerted again for the new
--     start;
--   • a shift given to someone else (swap, reassignment) kept the previous
--     person's flags — the new person got no reminder and no late alert.
--
-- Now any change of starts_at OR user_id resets all three flags. The trigger
-- fires on UPDATE OF starts_at, user_id. check_late_shifts only looks at starts
-- from the last 3 hours, so editing an old shift can't send a stale alert, and
-- send_shift_reminders only reminds before a start in the future.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.rearm_shift_reminder() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.starts_at IS DISTINCT FROM OLD.starts_at OR NEW.user_id IS DISTINCT FROM OLD.user_id THEN
    NEW.reminder_notified := false;
    NEW.late15_notified := false;
    NEW.late60_notified := false;
  END IF;
  RETURN NEW;
END;
$$;
-- Trigger function: nobody but service_role (docs/db-security.md).
REVOKE ALL ON FUNCTION public.rearm_shift_reminder() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS rearm_shift_reminder ON public.scheduled_shifts;
CREATE TRIGGER rearm_shift_reminder BEFORE UPDATE OF starts_at, user_id ON public.scheduled_shifts
  FOR EACH ROW EXECUTE FUNCTION public.rearm_shift_reminder();
