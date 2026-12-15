-- =============================================================================
-- MEMBER HOURS YEAR-TO-DATE — clocked hours for the rota's labour-law warnings
-- (zákoník práce; see docs/labour-law.md and src/features/schedule/labourRules.ts).
-- -----------------------------------------------------------------------------
-- member_hours_ytd(p_year) → one row per member and ISO week of that calendar
-- year: the net hours clocked (`shifts`, breaks deducted with _net_hours: 30 min
-- per started 6 h; a shift still open counts up to now if it started in the last
-- 24 h — an older one is a forgotten clock-out and is left out). Weeks run Monday–Sunday in
-- Europe/Prague; only shifts that start inside p_year count, so the weeks around
-- New Year hold just that year's days.
-- The rota adds the planned shifts still to come and warns about:
--   • DPP over 300 h in the calendar year (§ 75),
--   • DPČ over 20 h a week on average (§ 76),
--   • HPP overtime over 150 h in the calendar year (§ 93).
-- Who: rota readers (has_permission('rota','read')) and Superadmins, for every
-- member of the active organization (get_my_org_id(), so a Superadmin gets the
-- org they are viewing). Only aggregates leave the server — not the clock times.
-- Demo people are included on purpose: the demo rota shows its warnings like
-- any other rota (the same as the rest rules); nothing here feeds analytics.
-- Read-only; it never blocks anything.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.member_hours_ytd(p_year int)
RETURNS TABLE (user_id uuid, week_start date, worked_hours numeric)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
#variable_conflict use_column
DECLARE
  v_org  uuid := public.get_my_org_id();
  v_from timestamptz;
  v_to   timestamptz;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in.' USING ERRCODE = 'insufficient_privilege'; END IF;
  IF NOT (public.is_superadmin() OR public.has_permission('rota', 'read')) OR v_org IS NULL THEN
    RAISE EXCEPTION 'Not allowed.' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF p_year IS NULL OR p_year < 2000 OR p_year > 2100 THEN
    RAISE EXCEPTION 'YEAR_INVALID' USING ERRCODE = 'check_violation';
  END IF;
  v_from := make_timestamptz(p_year, 1, 1, 0, 0, 0, 'Europe/Prague');
  v_to   := make_timestamptz(p_year + 1, 1, 1, 0, 0, 0, 'Europe/Prague');

  RETURN QUERY
  SELECT s.user_id,
         date_trunc('week', s.started_at AT TIME ZONE 'Europe/Prague')::date,
         round(sum(public._net_hours(extract(epoch FROM (e.ended - s.started_at)) / 3600.0)), 2)
    FROM public.shifts s
    CROSS JOIN LATERAL (SELECT COALESCE(s.ended_at, CASE WHEN s.started_at > now() - interval '24 hours' THEN now() END) AS ended) e
    JOIN public.profiles p ON p.id = s.user_id AND p.organization_id = v_org AND p.role <> 'Superadmin'
   WHERE s.organization_id = v_org
     AND s.started_at >= v_from AND s.started_at < v_to
     AND e.ended > s.started_at
   GROUP BY 1, 2;
END;
$$;
REVOKE ALL ON FUNCTION public.member_hours_ytd(int) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.member_hours_ytd(int) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
