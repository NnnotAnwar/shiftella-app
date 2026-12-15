-- =============================================================================
-- CONTRACT TYPE + KONTO PRACOVNÍ DOBY — foundation of the Czech labour-law
-- checks (zákoník práce, 262/2006 Sb.). See docs/labour-law.md and
-- src/shared/labourLaw.ts for the rules that build on this.
-- -----------------------------------------------------------------------------
-- 1. member_leave.contract_type: 'hpp' (pracovní smlouva), 'dpp' (dohoda o
--    provedení práce) or 'dpc' (dohoda o pracovní činnosti). A member without a
--    member_leave row is HPP.
-- 2. org_leave_settings.working_time_account: the org uses konto pracovní doby
--    (§ 86–87) → the rota has to be announced 1 week ahead instead of 2 (§ 84).
-- 3. Reads: member_contract_types() — every member of the active org
--    (get_my_org_id(), so a Superadmin sees the org they are viewing) with
--    'hpp' for those without a row. Rota planners, Team / Timesheets /
--    Requests viewers see everyone; anyone else only themself. member_leave's
--    own RLS is unchanged (weekly / vacation hours stay with request viewers).
-- 4. Writes: set_member_contract(p_user, p_type) — the same rule as the other
--    member HR field (set_member_personal_number): Team CHANGE (members.write)
--    over members below you, a Head Admin also for themself, Superadmin always.
--    `contract_changed` lands in the Activity Log (subject = the member).
--    set_org_leave_settings gains p_working_time_account (NULL = keep).
-- 5. seed_demo_data: two demo students on DPP, one on DPČ.
-- Shiftella only WARNS about the limits — nothing here blocks a save.
-- =============================================================================

-- --- 1. Columns -----------------------------------------------------------------------
ALTER TABLE public.member_leave
  ADD COLUMN IF NOT EXISTS contract_type text NOT NULL DEFAULT 'hpp';
ALTER TABLE public.member_leave DROP CONSTRAINT IF EXISTS member_leave_contract_type_check;
ALTER TABLE public.member_leave
  ADD CONSTRAINT member_leave_contract_type_check CHECK (contract_type IN ('hpp', 'dpp', 'dpc'));
COMMENT ON COLUMN public.member_leave.contract_type IS
  'Employment contract: hpp = pracovní smlouva, dpp = dohoda o provedení práce (§ 75 ZP), dpc = dohoda o pracovní činnosti (§ 76 ZP). No row = hpp.';

ALTER TABLE public.org_leave_settings
  ADD COLUMN IF NOT EXISTS working_time_account boolean NOT NULL DEFAULT false;
COMMENT ON COLUMN public.org_leave_settings.working_time_account IS
  'Konto pracovní doby (§ 86–87 ZP): the rota may be announced 1 week ahead instead of 2 (§ 84 ZP).';

-- --- 2. Read: everyone's contract type in the active org ---------------------------------
CREATE OR REPLACE FUNCTION public.member_contract_types()
RETURNS TABLE (user_id uuid, contract_type text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_me  uuid := auth.uid();
  v_org uuid := public.get_my_org_id();
  v_all boolean;
BEGIN
  IF v_me IS NULL THEN RAISE EXCEPTION 'Not signed in.' USING ERRCODE = 'insufficient_privilege'; END IF;
  v_all := public.is_superadmin()
        OR public.has_permission('rota', 'read')
        OR public.has_permission('members', 'read')
        OR public.has_permission('timesheets', 'read')
        OR public.has_permission('requests', 'read');
  RETURN QUERY
  SELECT p.id, COALESCE(ml.contract_type, 'hpp')
    FROM public.profiles p
    LEFT JOIN public.member_leave ml ON ml.user_id = p.id
   WHERE p.organization_id = v_org
     AND p.role <> 'Superadmin'
     AND (v_all OR p.id = v_me);
END;
$$;
REVOKE ALL ON FUNCTION public.member_contract_types() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.member_contract_types() TO authenticated, service_role;

-- --- 3. Write: one member's contract type ------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_member_contract(p_user uuid, p_type text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_org  uuid;
  v_type text := lower(btrim(COALESCE(p_type, '')));
  v_prev text;
BEGIN
  SELECT organization_id INTO v_org FROM public.profiles WHERE id = p_user;
  IF v_org IS NULL OR NOT (
       public.is_superadmin()
       OR (public.has_permission('members', 'write') AND v_org = public.get_my_org_id()
           AND (public.is_my_subordinate(p_user) OR (p_user = auth.uid() AND public.my_role_rank() >= 40)))
     ) THEN
    RAISE EXCEPTION 'Not allowed.' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF v_type NOT IN ('hpp', 'dpp', 'dpc') THEN
    RAISE EXCEPTION 'CONTRACT_TYPE_INVALID' USING ERRCODE = 'check_violation';
  END IF;

  SELECT COALESCE((SELECT contract_type FROM public.member_leave WHERE user_id = p_user), 'hpp') INTO v_prev;
  IF v_prev = v_type THEN RETURN; END IF;

  -- Weekly / vacation hours of an existing row stay as they are.
  INSERT INTO public.member_leave AS m (user_id, organization_id, contract_type)
  VALUES (p_user, v_org, v_type)
  ON CONFLICT (user_id) DO UPDATE
     SET contract_type = EXCLUDED.contract_type, organization_id = EXCLUDED.organization_id, updated_at = now();

  PERFORM public._audit(v_org, 'contract_changed', p_user,
    jsonb_build_object('contract_type', v_type, 'previous', v_prev));
END;
$$;
REVOKE ALL ON FUNCTION public.set_member_contract(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_member_contract(uuid, text) TO authenticated, service_role;

-- --- 4. Org settings: + konto pracovní doby -----------------------------------------------
-- Based on 20261124200000_leave_types_and_balances.sql (the latest definition).
-- New trailing parameter with a default; the old 4-argument signature is dropped
-- so a call with the four named arguments (an older client) still resolves
-- to this one and keeps the stored flag.
DROP FUNCTION IF EXISTS public.set_org_leave_settings(text[], numeric, numeric, boolean);
CREATE OR REPLACE FUNCTION public.set_org_leave_settings(
  p_enabled_kinds text[], p_weekly_hours numeric, p_vacation_weeks numeric, p_holiday_comp_time boolean,
  p_working_time_account boolean DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE v_org uuid := public.get_my_org_id();
BEGIN
  IF NOT (public.is_superadmin() OR public.has_permission('requests', 'write')) OR v_org IS NULL THEN
    RAISE EXCEPTION 'Not allowed.' USING ERRCODE = 'insufficient_privilege';
  END IF;
  INSERT INTO public.org_leave_settings AS s
    (organization_id, enabled_kinds, weekly_hours, vacation_weeks, holiday_comp_time, working_time_account)
  VALUES (v_org, (SELECT array_agg(DISTINCT k) FROM unnest(p_enabled_kinds) k), p_weekly_hours, p_vacation_weeks,
          p_holiday_comp_time, COALESCE(p_working_time_account, false))
  ON CONFLICT (organization_id) DO UPDATE
     SET enabled_kinds = EXCLUDED.enabled_kinds, weekly_hours = EXCLUDED.weekly_hours,
         vacation_weeks = EXCLUDED.vacation_weeks, holiday_comp_time = EXCLUDED.holiday_comp_time,
         working_time_account = COALESCE(p_working_time_account, s.working_time_account),
         updated_at = now();
END;
$$;
REVOKE ALL ON FUNCTION public.set_org_leave_settings(text[], numeric, numeric, boolean, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_org_leave_settings(text[], numeric, numeric, boolean, boolean) TO authenticated, service_role;

-- --- 5. Demo data: two students on DPP, one on DPČ ----------------------------------------
-- Based on 20261125180000_shift_notes.sql (the latest definition). The rows
-- cascade away with the demo profiles in clear_demo_data.
CREATE OR REPLACE FUNCTION public.seed_demo_data(p_lang text DEFAULT 'cs')
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_res   jsonb;
  v_batch uuid;
  v_org   uuid;
BEGIN
  v_res   := public._seed_demo_data_base(p_lang);   -- checks the caller is the owner
  v_batch := (v_res ->> 'batch')::uuid;
  v_org   := public.get_my_org_id();
  PERFORM set_config('shiftella.demo_seed', v_batch::text, true);
  PERFORM public._demo_seed_shift_notes(v_org, v_batch, lower(coalesce(p_lang, 'cs')) = 'en');
  INSERT INTO public.member_leave (user_id, organization_id, contract_type)
  SELECT x.id, v_org, CASE WHEN x.rn <= 2 THEN 'dpp' ELSE 'dpc' END
    FROM (SELECT p.id, row_number() OVER (ORDER BY p.username) AS rn
            FROM public.profiles p
           WHERE p.organization_id = v_org AND p.demo_batch = v_batch AND p.role = 'Employee') x
   WHERE x.rn <= 3
  ON CONFLICT (user_id) DO UPDATE SET contract_type = EXCLUDED.contract_type, updated_at = now();
  PERFORM set_config('shiftella.demo_seed', '', true);
  RETURN v_res;
END;
$$;
REVOKE ALL ON FUNCTION public.seed_demo_data(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.seed_demo_data(text) TO authenticated;

NOTIFY pgrst, 'reload schema';
