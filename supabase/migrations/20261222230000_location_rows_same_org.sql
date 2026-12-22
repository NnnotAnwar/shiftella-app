-- =============================================================================
-- A location's settings / coverage rows belong to the location's organization
-- -----------------------------------------------------------------------------
-- location_settings (PK location_id) and coverage_requirements (unique on
-- location_id, day_of_week) were checked only against the caller's own org, not
-- against the location's. A manager who knew another org's location id could
-- insert a row for it under their own org: the real owner could then neither
-- read (RLS) nor save (conflict) that location's hours / break / timezone.
-- • BEFORE INSERT / UPDATE: the row's organization_id must be its location's.
-- • A location moved to another organization (Superadmin) takes these rows along.
-- Same idea as scheduled_shifts_same_org (20261222030002).
-- =============================================================================

CREATE OR REPLACE FUNCTION public._location_row_same_org()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path = public
AS $function$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.locations l
     WHERE l.id = NEW.location_id AND l.organization_id = NEW.organization_id
  ) THEN
    RAISE EXCEPTION 'LOCATION_OTHER_ORG' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$function$;
REVOKE ALL ON FUNCTION public._location_row_same_org() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._location_row_same_org() TO service_role;

DROP TRIGGER IF EXISTS location_settings_same_org ON public.location_settings;
CREATE TRIGGER location_settings_same_org
  BEFORE INSERT OR UPDATE OF location_id, organization_id ON public.location_settings
  FOR EACH ROW EXECUTE FUNCTION public._location_row_same_org();

DROP TRIGGER IF EXISTS coverage_requirements_same_org ON public.coverage_requirements;
CREATE TRIGGER coverage_requirements_same_org
  BEFORE INSERT OR UPDATE OF location_id, organization_id ON public.coverage_requirements
  FOR EACH ROW EXECUTE FUNCTION public._location_row_same_org();

CREATE OR REPLACE FUNCTION public._location_moved_take_rows()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path = public
AS $function$
BEGIN
  UPDATE public.location_settings SET organization_id = NEW.organization_id WHERE location_id = NEW.id;
  UPDATE public.coverage_requirements SET organization_id = NEW.organization_id WHERE location_id = NEW.id;
  RETURN NULL;
END;
$function$;
REVOKE ALL ON FUNCTION public._location_moved_take_rows() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._location_moved_take_rows() TO service_role;

DROP TRIGGER IF EXISTS location_moved_take_rows ON public.locations;
CREATE TRIGGER location_moved_take_rows
  AFTER UPDATE OF organization_id ON public.locations
  FOR EACH ROW WHEN (OLD.organization_id IS DISTINCT FROM NEW.organization_id)
  EXECUTE FUNCTION public._location_moved_take_rows();
