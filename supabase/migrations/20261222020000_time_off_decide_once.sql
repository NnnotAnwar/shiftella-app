-- =============================================================================
-- TIME OFF: A DECISION IS MADE ONCE
-- -----------------------------------------------------------------------------
-- The timeoff_update policy (20261106120000_requests_inbox.sql) lets any
-- reviewer change any status. So admin B approving a request admin A had just
-- declined flipped it to approved — and the clears-the-rota trigger deleted
-- the member's shifts — without the member hearing about it (notify_time_off
-- only reports a decision taken from 'pending').
-- Now a status change is accepted only while the row is still 'pending'. The
-- app updates with `.eq('status', 'pending')` and reports "already decided"
-- when no row comes back; this trigger is the guarantee behind it, for every
-- path (the app, the Telegram bot's telegram_decide, anything else).
-- Raises check_violation 'TIMEOFF_ALREADY_DECIDED' (telegram_decide maps
-- check_violation to 'already').
-- Edits that keep the status (hours, dates, notes) are unaffected.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.time_off_decide_once()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status AND OLD.status <> 'pending' THEN
    RAISE EXCEPTION 'TIMEOFF_ALREADY_DECIDED' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.time_off_decide_once() FROM PUBLIC, anon, authenticated;

-- "a0_" so it runs before the other BEFORE UPDATE triggers (time_off_hours).
DROP TRIGGER IF EXISTS a0_time_off_decide_once ON public.time_off;
CREATE TRIGGER a0_time_off_decide_once
  BEFORE UPDATE OF status ON public.time_off
  FOR EACH ROW EXECUTE FUNCTION public.time_off_decide_once();
