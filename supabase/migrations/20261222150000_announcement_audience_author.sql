-- =============================================================================
-- ANNOUNCEMENTS: "N recipients" counts the right people when editing
-- -----------------------------------------------------------------------------
-- announcement_audience_size() left out the caller — right while writing a new
-- notice (the author doesn't get their own), but when an admin edits someone
-- else's notice the real recipients leave out the AUTHOR, not the editor: the
-- count was one off (the editor wrongly left out, the author wrongly counted).
--
-- New optional p_author: the notice's author when editing (NULL = the caller,
-- as before). Old calls with (p_location, p_role) keep working. The body is
-- otherwise the same as the live one (20261222090002 kept it; the demo filter
-- lives in in_announcement_audience). Same grants as before.
-- =============================================================================

DROP FUNCTION IF EXISTS public.announcement_audience_size(uuid, uuid);

CREATE FUNCTION public.announcement_audience_size(
  p_location uuid DEFAULT NULL,
  p_role uuid DEFAULT NULL,
  p_author uuid DEFAULT NULL
)
RETURNS integer
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_org uuid := public.get_my_org_id();
BEGIN
  IF NOT public._may_see_reach(v_org) THEN
    RAISE EXCEPTION 'Not allowed.' USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN (SELECT count(*) FROM public.profiles p
           WHERE p.organization_id = v_org AND p.id <> COALESCE(p_author, auth.uid())
             AND public.in_announcement_audience(p.id, v_org, p_location, p_role));
END;
$$;

REVOKE ALL ON FUNCTION public.announcement_audience_size(uuid, uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.announcement_audience_size(uuid, uuid, uuid) TO authenticated;
