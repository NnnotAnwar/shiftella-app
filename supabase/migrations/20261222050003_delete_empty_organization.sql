-- =============================================================================
-- Last person out deletes the organization (delete-account Edge Function)
-- -----------------------------------------------------------------------------
-- When the only member of an organization deletes their account, nothing was
-- left to clean up the organization: its locations, rota, settings and
-- subscription row stayed behind with nobody able to reach them. The
-- delete-account function now calls this right after deleting the user.
--
-- Same steps as delete_organization (20261107100300_delete_empty_org.sql) —
-- which only a Superadmin may call — but for the service role, and it never
-- raises: it returns false (and deletes nothing) while any profile is still in
-- the organization. The organization row is locked first so a member joining
-- at the same moment can't end up in a half-deleted organization.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.delete_empty_organization(p_org uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_org IS NULL THEN
    RETURN false;
  END IF;
  PERFORM 1 FROM public.organizations WHERE id = p_org FOR UPDATE;
  IF NOT FOUND THEN
    RETURN false;
  END IF;
  IF EXISTS (SELECT 1 FROM public.profiles WHERE organization_id = p_org) THEN
    RETURN false;
  END IF;
  -- Worked shifts that only remember one of these locations as "moved from".
  UPDATE public.shifts SET previous_location_id = NULL
   WHERE previous_location_id IN (SELECT id FROM public.locations WHERE organization_id = p_org);
  DELETE FROM public.shifts WHERE organization_id = p_org;
  DELETE FROM public.locations WHERE organization_id = p_org;
  DELETE FROM public.organizations WHERE id = p_org;
  RETURN true;
END;
$$;

-- Internal helper: only the delete-account Edge Function (service role) calls it.
REVOKE ALL ON FUNCTION public.delete_empty_organization(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.delete_empty_organization(uuid) TO service_role;
