-- =============================================================================
-- Last person out: demo people don't keep the organization alive
-- -----------------------------------------------------------------------------
-- delete_empty_organization (20261222050003) refused while ANY profile was in
-- the organization — including the demo people of "Try with sample data"
-- (profiles.demo_batch, auth e-mails @demo.shiftella.invalid). A sole owner
-- who had loaded demo data deleted their account and the organization stayed
-- behind with nobody able to reach it. The delete-account Edge Function now
-- ignores demo people when it looks for other members; this function removes
-- them the same way clear_demo_data does (their auth rows → profile → all their
-- records cascade) and then deletes the organization.
--
-- Still safe: it returns false and deletes NOTHING while any real person is in
-- the organization — a profile counts as demo only when it carries a demo
-- batch AND its auth user has the demo e-mail domain (same double check as
-- clear_demo_data). The organization row is locked first, as before.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.delete_empty_organization(p_org uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_batch uuid;
BEGIN
  IF p_org IS NULL THEN
    RETURN false;
  END IF;
  SELECT demo_batch INTO v_batch FROM public.organizations WHERE id = p_org FOR UPDATE;
  IF NOT FOUND THEN
    RETURN false;
  END IF;
  -- Anyone who isn't clearly a demo person keeps the organization.
  IF EXISTS (
    SELECT 1
      FROM public.profiles p
      LEFT JOIN auth.users u ON u.id = p.id
     WHERE p.organization_id = p_org
       AND (p.demo_batch IS NULL
            OR u.id IS NULL
            OR u.email IS NULL
            OR u.email NOT LIKE '%@demo.shiftella.invalid')
  ) THEN
    RETURN false;
  END IF;

  -- Demo people: side-effect audit rows of these deletes are dropped (see
  -- _demo_audit_guard), exactly like clear_demo_data.
  IF v_batch IS NOT NULL THEN
    PERFORM set_config('shiftella.demo_seed', v_batch::text, true);
  END IF;
  DELETE FROM auth.users u
   USING public.profiles p
   WHERE p.id = u.id AND p.organization_id = p_org AND p.demo_batch IS NOT NULL
     AND u.email LIKE '%@demo.shiftella.invalid';
  IF v_batch IS NOT NULL THEN
    PERFORM set_config('shiftella.demo_seed', '', true);
  END IF;

  -- Belt and braces: nothing may be left (the checks above should guarantee it).
  IF EXISTS (SELECT 1 FROM public.profiles WHERE organization_id = p_org) THEN
    RAISE EXCEPTION 'delete_empty_organization: organization % still has members', p_org
      USING ERRCODE = 'check_violation';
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
