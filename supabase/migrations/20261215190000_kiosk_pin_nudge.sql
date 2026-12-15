-- =============================================================================
-- KIOSK PIN NUDGE — "Set your kiosk PIN" on Home.
--
-- Members only learned they need a PIN when they stood at the tablet ("No PIN —
-- set it in the app"). kiosk_pin_needed() tells the signed-in member whether
-- they should set one now: true only when ALL hold
--   • they have no PIN (member_kiosk_pin),
--   • they are not a Superadmin (Superadmins never appear on a kiosk),
--   • their organization's plan has 'attendanceControl' (the kiosk is Team+),
--   • a paired, non-revoked tablet stands at a live location where they would
--     appear on it — the people rule of kiosk_info (20261215180000): the
--     location's roster if it has one, otherwise everybody in the organization.
--
-- No parameters, auth.uid() only: nobody can ask about someone else. The tables
-- behind it (kiosk_devices, member_kiosk_pin) keep RLS on with no policies.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.kiosk_pin_needed()
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_me  uuid := auth.uid();
  v_org uuid;
  v_role text;
BEGIN
  IF v_me IS NULL THEN RETURN false; END IF;
  SELECT organization_id, role INTO v_org, v_role FROM public.profiles WHERE id = v_me;
  IF v_org IS NULL OR v_role = 'Superadmin' THEN RETURN false; END IF;
  IF EXISTS (SELECT 1 FROM public.member_kiosk_pin WHERE user_id = v_me) THEN RETURN false; END IF;
  IF NOT public.plan_has_feature(public.org_plan(v_org), 'attendanceControl') THEN RETURN false; END IF;
  RETURN EXISTS (
    SELECT 1
      FROM public.kiosk_devices d
      JOIN public.locations l ON l.id = d.location_id
     WHERE d.organization_id = v_org
       AND d.paired_at IS NOT NULL
       AND d.revoked_at IS NULL
       AND l.organization_id = v_org
       AND l.archived_at IS NULL
       AND (NOT EXISTS (SELECT 1 FROM public.location_roster r WHERE r.location_id = l.id)
            OR EXISTS (SELECT 1 FROM public.location_roster r WHERE r.location_id = l.id AND r.user_id = v_me)));
END;
$$;

REVOKE ALL ON FUNCTION public.kiosk_pin_needed() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kiosk_pin_needed() TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
