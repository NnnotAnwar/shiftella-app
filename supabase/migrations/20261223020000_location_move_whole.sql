-- =============================================================================
-- LOCATIONS — a Superadmin moves a location to another organization whole, or not at all
-- -----------------------------------------------------------------------------
-- Moving a location (Superadmin, locations.organization_id) took only its
-- settings and coverage rows along (20261222230000). Everything else stayed
-- in the old organization while pointing at a location it no longer owns:
--   • venue Wi-Fi networks and kiosk devices — the new owner couldn't see or
--     manage them, the old one kept a kiosk for a venue it lost;
--   • the old organization's people still on the location's roster and its
--     Wi-Fi exemptions;
--   • clock records, planned and open shifts, shift notes and announcements of
--     the old organization's people — moving those would mix two
--     organizations' data, leaving them pointed at someone else's location.
-- Now:
--   • BEFORE the move: a location with any history (clock records, planned or
--     open shifts, shift notes, announcements aimed at it) can't move —
--     LOCATION_HAS_HISTORY. Create a new location in the other organization
--     instead (the old one can be archived).
--   • AFTER the move: venue networks and kiosk devices go along with it; the old
--     organization's roster entries and Wi-Fi exemptions are removed (they name
--     people who stay behind). Settings and coverage move as before.
-- =============================================================================

CREATE OR REPLACE FUNCTION public._location_move_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path = public
AS $function$
BEGIN
  IF EXISTS (SELECT 1 FROM public.shifts WHERE location_id = OLD.id OR previous_location_id = OLD.id)
     OR EXISTS (SELECT 1 FROM public.scheduled_shifts WHERE location_id = OLD.id)
     OR EXISTS (SELECT 1 FROM public.open_shifts WHERE location_id = OLD.id)
     OR EXISTS (SELECT 1 FROM public.shift_notes WHERE location_id = OLD.id)
     OR EXISTS (SELECT 1 FROM public.announcements WHERE location_id = OLD.id) THEN
    RAISE EXCEPTION 'LOCATION_HAS_HISTORY: this location has shifts or other history in its organization.'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$function$;
-- Trigger function: EXECUTE is checked only at CREATE TRIGGER (docs/db-security.md).
REVOKE ALL ON FUNCTION public._location_move_guard() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._location_move_guard() TO service_role;

DROP TRIGGER IF EXISTS location_move_guard ON public.locations;
CREATE TRIGGER location_move_guard
  BEFORE UPDATE OF organization_id ON public.locations
  FOR EACH ROW WHEN (OLD.organization_id IS DISTINCT FROM NEW.organization_id)
  EXECUTE FUNCTION public._location_move_guard();

-- Same trigger as 20261222230000; now also networks, kiosks, roster, exemptions.
CREATE OR REPLACE FUNCTION public._location_moved_take_rows()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path = public
AS $function$
BEGIN
  UPDATE public.location_settings SET organization_id = NEW.organization_id WHERE location_id = NEW.id;
  UPDATE public.coverage_requirements SET organization_id = NEW.organization_id WHERE location_id = NEW.id;
  UPDATE public.location_networks SET organization_id = NEW.organization_id WHERE location_id = NEW.id;
  UPDATE public.kiosk_devices SET organization_id = NEW.organization_id WHERE location_id = NEW.id;
  DELETE FROM public.location_roster WHERE location_id = NEW.id AND organization_id IS DISTINCT FROM NEW.organization_id;
  DELETE FROM public.location_network_exemptions WHERE location_id = NEW.id AND organization_id IS DISTINCT FROM NEW.organization_id;
  RETURN NULL;
END;
$function$;
REVOKE ALL ON FUNCTION public._location_moved_take_rows() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._location_moved_take_rows() TO service_role;
