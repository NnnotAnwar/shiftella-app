-- =============================================================================
-- CLOCK-IN: only at a live location of your own organization
-- -----------------------------------------------------------------------------
-- A member's own clock-in is a direct INSERT into shifts (RLS: own user_id +
-- own organization_id) and a location move a direct UPDATE of location_id.
-- Nothing checked the location itself, so straight through the API a member
-- could clock in — or move a running shift — to an ARCHIVED location, or to a
-- location of ANOTHER organization (its kiosk board would ping and count them).
-- The app now offers live locations only (#425); this is the database side.
--
-- Applies to signed-in members' direct writes (current_user = 'authenticated',
-- not Superadmin) — managers' RPCs, kiosk functions and cron run as definer and
-- keep their own checks. Ending a shift doesn't touch location_id, so a shift at
-- a location archived meanwhile can still be ended. NULL location stays allowed.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.shifts_location_guard()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF current_user <> 'authenticated' OR public.is_superadmin() THEN
    RETURN NEW;
  END IF;
  IF NEW.location_id IS NULL THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' AND NEW.location_id IS NOT DISTINCT FROM OLD.location_id THEN
    RETURN NEW;
  END IF;

  -- Runs as the caller: a location RLS hides (another org's) reads as missing.
  IF NOT EXISTS (
    SELECT 1 FROM public.locations l
    WHERE l.id = NEW.location_id
      AND l.organization_id = NEW.organization_id
      AND l.archived_at IS NULL
  ) THEN
    RAISE EXCEPTION 'LOCATION_UNAVAILABLE: this location is archived or not in your organization.'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

-- Trigger function: EXECUTE is checked only at CREATE TRIGGER (docs/db-security.md).
REVOKE ALL ON FUNCTION public.shifts_location_guard() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.shifts_location_guard() TO service_role;

DROP TRIGGER IF EXISTS shifts_location_guard ON public.shifts;
CREATE TRIGGER shifts_location_guard BEFORE INSERT OR UPDATE OF location_id ON public.shifts
  FOR EACH ROW EXECUTE FUNCTION public.shifts_location_guard();
