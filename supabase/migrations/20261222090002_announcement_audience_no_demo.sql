-- =============================================================================
-- Announcement reach: demo people are nobody's audience
-- -----------------------------------------------------------------------------
-- in_announcement_audience (20261124180000) counted the demo people of "Try
-- with sample data" (profiles.demo_batch) — so "N people will see it"
-- (announcement_audience_size), the read / audience counts
-- (announcement_reach) and the readers list (announcement_readers) included
-- people who can never sign in or read anything. They are now left out; the
-- push / Telegram fan-out (announcement_audience_ids) skips them too (they
-- have no devices anyway). Real people are unaffected, so the read policy
-- (am_in_announcement_audience) answers exactly as before.
--
-- Same signature, language, volatility, SECURITY DEFINER + search_path;
-- CREATE OR REPLACE keeps the existing grants, re-stated below unchanged.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.in_announcement_audience(p_user uuid, p_org uuid, p_location uuid, p_role uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
     WHERE p.id = p_user
       AND p.organization_id = p_org
       AND p.demo_batch IS NULL                       -- sample people never count
       AND (p_role IS NULL OR p.org_role_id = p_role)
       AND (p_location IS NULL OR EXISTS (
             SELECT 1 FROM public.location_roster r WHERE r.location_id = p_location AND r.user_id = p_user)))
$$;
-- Internal: asks about ANY person, so only definer functions and the server call it.
REVOKE ALL ON FUNCTION public.in_announcement_audience(uuid, uuid, uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.in_announcement_audience(uuid, uuid, uuid, uuid) TO service_role;
