-- =============================================================================
-- ROTA — a planned shift's member and location must belong to its organization.
-- -----------------------------------------------------------------------------
-- scheduled_insert / scheduled_update only check that the CALLER may plan in
-- NEW.organization_id. Nothing stopped a planner from writing a row of their
-- own organization that points at another organization's member or location
-- (the row would then show up in that member's "my shifts", notifications and
-- calendar feed). This BEFORE trigger rejects such rows for every writer —
-- clients, SECURITY DEFINER RPCs (swaps, open shifts, demo seed) and the
-- service role alike: a cross-organization shift is never valid data.
--
-- Checked on INSERT, and on UPDATE only when user_id / location_id /
-- organization_id actually change, so publishing or re-timing an old row whose
-- member has since left the organization still works.
-- A NULL location ("no location") stays allowed.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.scheduled_shifts_same_org()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'UPDATE'
     AND NEW.user_id IS NOT DISTINCT FROM OLD.user_id
     AND NEW.location_id IS NOT DISTINCT FROM OLD.location_id
     AND NEW.organization_id IS NOT DISTINCT FROM OLD.organization_id THEN
    RETURN NEW;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = NEW.user_id AND p.organization_id = NEW.organization_id
  ) THEN
    RAISE EXCEPTION 'SCHEDULE_ORG_MISMATCH: the member is not in this organization.'
      USING ERRCODE = 'check_violation';
  END IF;

  IF NEW.location_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.locations l
    WHERE l.id = NEW.location_id AND l.organization_id = NEW.organization_id
  ) THEN
    RAISE EXCEPTION 'SCHEDULE_ORG_MISMATCH: the location is not in this organization.'
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;

-- Trigger function: no client role needs EXECUTE (checked only at CREATE TRIGGER).
REVOKE ALL ON FUNCTION public.scheduled_shifts_same_org() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS scheduled_shifts_same_org ON public.scheduled_shifts;
CREATE TRIGGER scheduled_shifts_same_org
  BEFORE INSERT OR UPDATE OF user_id, location_id, organization_id ON public.scheduled_shifts
  FOR EACH ROW EXECUTE FUNCTION public.scheduled_shifts_same_org();
