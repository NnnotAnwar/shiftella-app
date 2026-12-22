-- =============================================================================
-- LEAVE BALANCES: VACATION OVER NEW YEAR COUNTS IN EACH YEAR
-- -----------------------------------------------------------------------------
-- leave_balances(year) counted a vacation row entirely in the year it starts
-- in, so 29 Dec – 2 Jan took all its hours from the old year and none from
-- the new one.
-- Now a row whose dates cross a year boundary counts, in each year, only the
-- share of its hours that falls inside that year: its stored hours split in
-- the ratio of _leave_hours over the in-year part to _leave_hours over the
-- whole range (working days at today's rota — weekends and public holidays
-- weigh 0), or by calendar days when that is 0. The shares add up to the
-- stored hours (rounded to 0.01 h).
-- Rows with their own hours (hours_auto = false) stay as they were: counted
-- whole in the year they start in. Rows inside one year are unchanged.
-- Based on 20261215140000_agreement_vacation.sql (the latest definition); the
-- return type is the same, so CREATE OR REPLACE keeps the grants (restated).
-- =============================================================================

-- Hours of one leave row that fall in calendar year p_year.
CREATE OR REPLACE FUNCTION public._leave_hours_in_year(
  p_user uuid, p_from date, p_to date, p_hours numeric, p_auto boolean, p_year integer)
RETURNS numeric LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  v_y0    date := make_date(p_year, 1, 1);
  v_y1    date := make_date(p_year, 12, 31);
  v_from  date := greatest(p_from, v_y0);
  v_to    date := least(p_to, v_y1);
  v_whole numeric;
  v_part  numeric;
BEGIN
  IF p_hours IS NULL OR p_from IS NULL OR p_to IS NULL THEN RETURN 0; END IF;
  -- One year, or hours set by hand: all of it in the start year.
  IF NOT COALESCE(p_auto, true) OR extract(year FROM p_from) = extract(year FROM p_to) THEN
    RETURN CASE WHEN extract(year FROM p_from) = p_year THEN p_hours ELSE 0 END;
  END IF;
  IF v_from > v_to THEN RETURN 0; END IF;
  v_whole := public._leave_hours(p_user, p_from, p_to);
  IF v_whole > 0 THEN
    v_part := public._leave_hours(p_user, v_from, v_to);
    RETURN round(p_hours * v_part / v_whole, 2);
  END IF;
  RETURN round(p_hours * ((v_to - v_from) + 1)::numeric / ((p_to - p_from) + 1), 2);
END;
$$;
REVOKE ALL ON FUNCTION public._leave_hours_in_year(uuid, date, date, numeric, boolean, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._leave_hours_in_year(uuid, date, date, numeric, boolean, integer) TO service_role;

CREATE OR REPLACE FUNCTION public.leave_balances(p_year integer DEFAULT NULL)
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
           COALESCE((SELECT sum(public._leave_hours_in_year(t.user_id, t.starts_on, t.ends_on, t.hours, t.hours_auto, v_year))
                       FROM public.time_off t
                      WHERE t.user_id = pe.id AND t.kind = 'vacation' AND t.status = 'approved'
                        AND extract(year FROM t.starts_on) <= v_year AND extract(year FROM t.ends_on) >= v_year), 0) AS v_used,
           COALESCE((SELECT sum(public._leave_hours_in_year(t.user_id, t.starts_on, t.ends_on, t.hours, t.hours_auto, v_year))
                       FROM public.time_off t
                      WHERE t.user_id = pe.id AND t.kind = 'vacation' AND t.status = 'pending'
                        AND extract(year FROM t.starts_on) <= v_year AND extract(year FROM t.ends_on) >= v_year), 0) AS v_pend,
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
