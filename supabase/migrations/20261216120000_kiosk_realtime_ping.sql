-- Kiosk: live updates of who is at work.
--
-- The kiosk tablet has no signed-in user, so it cannot read table changes
-- through Realtime (RLS hides every row from anon). Instead these triggers send
-- an EMPTY broadcast ("changed") on the public topic kiosk:<location_id> of each
-- location that has a paired tablet, and the tablet refetches kiosk_info /
-- kiosk_board (which check its device token as before). The message carries no
-- data: a listener who knows a location's UUID learns only that something
-- changed there, never who or what.
--
-- Fired by: clock in / out (shifts), the rota (scheduled_shifts, Today tab) and
-- kiosk PINs (member_kiosk_pin: the "has PIN" state on the name grid).
-- A failing send never blocks the write that fired it.

CREATE OR REPLACE FUNCTION public._kiosk_ping_location(p_location uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF p_location IS NULL THEN RETURN; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.kiosk_devices d WHERE d.location_id = p_location AND d.revoked_at IS NULL) THEN
    RETURN;
  END IF;
  PERFORM realtime.send('{}'::jsonb, 'changed', 'kiosk:' || p_location::text, false);
EXCEPTION WHEN OTHERS THEN
  RETURN;
END;
$$;
REVOKE ALL ON FUNCTION public._kiosk_ping_location(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._kiosk_ping_location(uuid) TO service_role;

-- shifts / scheduled_shifts: the row's location (both old and new on a move).
CREATE OR REPLACE FUNCTION public.kiosk_ping_by_location() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP IN ('INSERT', 'UPDATE') THEN
    PERFORM public._kiosk_ping_location(NEW.location_id);
  END IF;
  IF TG_OP = 'DELETE' OR (TG_OP = 'UPDATE' AND OLD.location_id IS DISTINCT FROM NEW.location_id) THEN
    PERFORM public._kiosk_ping_location(OLD.location_id);
  END IF;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.kiosk_ping_by_location() FROM PUBLIC, anon, authenticated;

-- member_kiosk_pin: every tablet of the member's organization.
CREATE OR REPLACE FUNCTION public.kiosk_ping_by_org() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_org uuid := CASE WHEN TG_OP = 'DELETE' THEN OLD.organization_id ELSE NEW.organization_id END;
  v_loc uuid;
BEGIN
  FOR v_loc IN
    SELECT DISTINCT d.location_id FROM public.kiosk_devices d
     WHERE d.organization_id = v_org AND d.revoked_at IS NULL
  LOOP
    PERFORM public._kiosk_ping_location(v_loc);
  END LOOP;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.kiosk_ping_by_org() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS kiosk_ping ON public.shifts;
CREATE TRIGGER kiosk_ping AFTER INSERT OR UPDATE OR DELETE ON public.shifts
  FOR EACH ROW EXECUTE FUNCTION public.kiosk_ping_by_location();

DROP TRIGGER IF EXISTS kiosk_ping ON public.scheduled_shifts;
CREATE TRIGGER kiosk_ping AFTER INSERT OR UPDATE OR DELETE ON public.scheduled_shifts
  FOR EACH ROW EXECUTE FUNCTION public.kiosk_ping_by_location();

DROP TRIGGER IF EXISTS kiosk_ping ON public.member_kiosk_pin;
CREATE TRIGGER kiosk_ping AFTER INSERT OR UPDATE OR DELETE ON public.member_kiosk_pin
  FOR EACH ROW EXECUTE FUNCTION public.kiosk_ping_by_org();
