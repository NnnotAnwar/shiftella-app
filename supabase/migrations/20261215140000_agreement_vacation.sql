-- =============================================================================
-- VACATION ON DPP / DPČ — since 1 Jan 2024 (zákon 281/2023 Sb. amending the
-- zákoník práce, 262/2006 Sb.). See docs/labour-law.md for the rule, the
-- paragraphs and what is not verified.
-- -----------------------------------------------------------------------------
-- 1. _weekly_hours(user): member override → 20 h for DPP / DPČ (the fictitious
--    week of § 77(5)) → org default → 40. So for agreement people a working
--    weekday without a shift takes 20 / 5 = 4 h of vacation in _leave_hours,
--    and an all-day mark counts 4 h in the analytics, instead of the org's
--    8 h. An explicit member_leave.weekly_hours still wins. HPP unchanged.
-- 2. _worked_hours_year(user, year): clocked shifts (net of breaks, the same
--    _net_hours as everywhere) that started in that calendar year, Prague time.
-- 3. _agreement_vacation_hours(worked, weeks): 0 below 80 h (4 × 20 h);
--    otherwise 1/52 of the yearly vacation (weeks × 20 h) for every whole 20 h
--    worked, at most 52 of them, rounded UP to whole hours (the Labour Code
--    rounds vacation hours up — the employee is never short-changed).
--    Mirrored in src/shared/labourLaw.ts (agreementVacationHours) and tested
--    there.
-- 4. leave_balances(year) gains contract_type, worked_hours_ytd,
--    vacation_status ('standard' | 'custom' | 'agreement' |
--    'agreement_not_yet_eligible') and vacation_hours_missing (hours still
--    to work before the 80 h threshold). For DPP / DPČ without an explicit
--    vacation_hours override the entitlement comes from (3); an override
--    replaces it ('custom'). The return type changes, so the function is
--    dropped and created again.
-- Shiftella only shows the numbers — nothing here blocks a request.
-- =============================================================================

-- --- 1. Weekly hours: the fictitious 20 h week for agreements -------------------------
-- Based on 20261124200000_leave_types_and_balances.sql (the latest definition).
CREATE OR REPLACE FUNCTION public._weekly_hours(p_user uuid)
RETURNS numeric LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT COALESCE(
    (SELECT ml.weekly_hours FROM public.member_leave ml WHERE ml.user_id = p_user),
    (SELECT 20::numeric FROM public.member_leave ml WHERE ml.user_id = p_user AND ml.contract_type IN ('dpp', 'dpc')),
    (SELECT s.weekly_hours FROM public.org_leave_settings s
       JOIN public.profiles p ON p.organization_id = s.organization_id WHERE p.id = p_user),
    40)
$$;
REVOKE ALL ON FUNCTION public._weekly_hours(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._weekly_hours(uuid) TO service_role;

-- --- 2. Hours worked in a calendar year ---------------------------------------------------
CREATE OR REPLACE FUNCTION public._worked_hours_year(p_user uuid, p_year integer)
RETURNS numeric LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT COALESCE(sum(public._net_hours(extract(epoch FROM (s.ended_at - s.started_at)) / 3600.0)), 0)::numeric(8,2)
    FROM public.shifts s
   WHERE s.user_id = p_user
     AND s.ended_at IS NOT NULL
     AND s.started_at >= make_date(p_year, 1, 1)::timestamp AT TIME ZONE 'Europe/Prague'
     AND s.started_at <  make_date(p_year + 1, 1, 1)::timestamp AT TIME ZONE 'Europe/Prague'
$$;
REVOKE ALL ON FUNCTION public._worked_hours_year(uuid, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._worked_hours_year(uuid, integer) TO service_role;

-- --- 3. The DPP / DPČ formula -------------------------------------------------------------
-- Integer maths first (blocks × weeks × 20 / 52) so a full year gives exactly
-- weeks × 20 h; the tiny epsilon keeps numeric noise from rounding up a whole hour.
CREATE OR REPLACE FUNCTION public._agreement_vacation_hours(p_worked numeric, p_weeks numeric)
RETURNS numeric LANGUAGE sql IMMUTABLE SET search_path TO 'public'
AS $$
  SELECT CASE WHEN COALESCE(p_worked, 0) < 80 OR COALESCE(p_weeks, 0) <= 0 THEN 0::numeric
              ELSE ceil(least(floor(p_worked / 20), 52) * p_weeks * 20 / 52 - 0.000001)::numeric END
$$;
REVOKE ALL ON FUNCTION public._agreement_vacation_hours(numeric, numeric) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._agreement_vacation_hours(numeric, numeric) TO service_role;

-- --- 4. Balances ----------------------------------------------------------------------------
-- Based on 20261124200000_leave_types_and_balances.sql (the latest definition;
-- it has no demo_batch filter — demo people get balances like anyone else).
DROP FUNCTION IF EXISTS public.leave_balances(integer);
CREATE FUNCTION public.leave_balances(p_year integer DEFAULT NULL)
RETURNS TABLE (
  user_id uuid, name text, weekly_hours numeric, vacation_entitlement numeric, vacation_custom boolean,
  vacation_adjust numeric, vacation_used numeric, vacation_pending numeric, vacation_left numeric,
  comp_earned numeric, comp_adjust numeric, comp_used numeric, comp_pending numeric, comp_left numeric,
  contract_type text, worked_hours_ytd numeric, vacation_status text, vacation_hours_missing numeric)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  v_me    uuid := auth.uid();
  v_org   uuid := public.get_my_org_id();
  v_year  integer := COALESCE(p_year, extract(year FROM (now() AT TIME ZONE 'Europe/Prague'))::int);
  v_all   boolean := public.is_superadmin() OR public.has_permission('requests', 'read');
  v_set   public.org_leave_settings;
  v_weeks numeric;
BEGIN
  IF v_me IS NULL THEN RAISE EXCEPTION 'Not signed in.' USING ERRCODE = 'insufficient_privilege'; END IF;
  SELECT * INTO v_set FROM public.org_leave_settings WHERE organization_id = v_org;
  v_weeks := COALESCE(v_set.vacation_weeks, 4);
  RETURN QUERY
  WITH people AS (
    SELECT p.id, public._display_name(p.id) AS name,
           public._weekly_hours(p.id) AS wk,
           ml.vacation_hours AS custom,
           COALESCE(ml.contract_type, 'hpp') AS ct,
           public._worked_hours_year(p.id, v_year) AS worked
      FROM public.profiles p
      LEFT JOIN public.member_leave ml ON ml.user_id = p.id
     WHERE p.organization_id = v_org AND p.role <> 'Superadmin'
       AND (v_all OR p.id = v_me)
  ), b AS (
    SELECT pe.id, pe.name, pe.wk, pe.ct, pe.worked,
           CASE WHEN pe.custom IS NOT NULL THEN pe.custom
                WHEN pe.ct IN ('dpp', 'dpc') THEN public._agreement_vacation_hours(pe.worked, v_weeks)
                ELSE pe.wk * v_weeks END AS ent,
           pe.custom IS NOT NULL AS is_custom,
           CASE WHEN pe.custom IS NOT NULL THEN 'custom'
                WHEN pe.ct IN ('dpp', 'dpc') AND pe.worked < 80 THEN 'agreement_not_yet_eligible'
                WHEN pe.ct IN ('dpp', 'dpc') THEN 'agreement'
                ELSE 'standard' END AS status,
           COALESCE((SELECT sum(a.hours) FROM public.leave_adjustments a
                      WHERE a.user_id = pe.id AND a.bucket = 'vacation' AND a.year = v_year), 0) AS v_adj,
           COALESCE((SELECT sum(t.hours) FROM public.time_off t
                      WHERE t.user_id = pe.id AND t.kind = 'vacation' AND t.status = 'approved'
                        AND extract(year FROM t.starts_on) = v_year), 0) AS v_used,
           COALESCE((SELECT sum(t.hours) FROM public.time_off t
                      WHERE t.user_id = pe.id AND t.kind = 'vacation' AND t.status = 'pending'
                        AND extract(year FROM t.starts_on) = v_year), 0) AS v_pend,
           CASE WHEN COALESCE(v_set.holiday_comp_time, true) THEN public._holiday_hours_worked(pe.id) ELSE 0 END AS c_earn,
           COALESCE((SELECT sum(a.hours) FROM public.leave_adjustments a
                      WHERE a.user_id = pe.id AND a.bucket = 'comp_time'), 0) AS c_adj,
           COALESCE((SELECT sum(t.hours) FROM public.time_off t
                      WHERE t.user_id = pe.id AND t.kind = 'comp_time' AND t.status = 'approved'), 0) AS c_used,
           COALESCE((SELECT sum(t.hours) FROM public.time_off t
                      WHERE t.user_id = pe.id AND t.kind = 'comp_time' AND t.status = 'pending'), 0) AS c_pend
      FROM people pe
  )
  SELECT b.id, b.name, b.wk, b.ent, b.is_custom, b.v_adj, b.v_used, b.v_pend,
         (b.ent + b.v_adj - b.v_used)::numeric,
         b.c_earn, b.c_adj, b.c_used, b.c_pend,
         (b.c_earn + b.c_adj - b.c_used)::numeric,
         b.ct, b.worked, b.status,
         CASE WHEN b.status = 'agreement_not_yet_eligible' THEN (80 - b.worked)::numeric ELSE 0::numeric END
    FROM b
   ORDER BY b.name;
END;
$$;
REVOKE ALL ON FUNCTION public.leave_balances(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.leave_balances(integer) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
