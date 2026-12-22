-- =============================================================================
-- BILLING — server-side gates for custom roles and the Activity log
-- -----------------------------------------------------------------------------
-- Both were paid features in the UI only (UpgradeGate / GatedPage):
--   • customRoles (Team+): anyone with Roles → change could still add roles,
--     rename / recolour them and change their permissions straight through the
--     API on Free.
--   • activityLog (Business): anyone with Activity → read could still read the
--     whole organization's activity log through the API on Free / Team.
-- Now the database refuses them, like the other gates (20261124120000):
--   • org_roles INSERT / UPDATE and org_role_permissions INSERT / UPDATE by a
--     signed-in user → PLAN_FEATURE:customRoles. Deleting stays allowed (a
--     downgraded organization can tidy up), and so do the SECURITY DEFINER paths
--     (organization seed at sign-up, demo data, move_org_role's own writes run
--     as the function owner) and the Superadmin.
--   • shift_audit_log: the org-wide "activity read" branch of sal_select needs
--     activityLog. A person's own notifications (target_user_id = me) stay
--     readable on every plan — the bell reads them from the same table.
-- During the free beta org_plan() is 'business', so nothing changes today.
-- =============================================================================

-- Does the caller's own organization have a feature right now? Superadmin: always.
-- Only the caller's own organization — clients already see their plan through
-- org_usage(), so this reveals nothing new.
CREATE OR REPLACE FUNCTION public.my_org_has_feature(p_feature text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT public.is_superadmin()
      OR public.plan_has_feature(public.org_plan(public.get_my_org_id()), p_feature)
$$;
REVOKE ALL ON FUNCTION public.my_org_has_feature(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_org_has_feature(text) TO authenticated, service_role;

-- --- 1. Custom roles ------------------------------------------------------------------
-- SECURITY INVOKER on purpose: current_user tells a direct client write
-- ('authenticated') from a SECURITY DEFINER path (the function owner). Signed-in
-- users can write only their own organization's roles (RLS), so "my org" is the
-- row's organization.
CREATE OR REPLACE FUNCTION public.enforce_custom_roles_plan()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF current_user = 'authenticated' AND NOT public.my_org_has_feature('customRoles') THEN
    RAISE EXCEPTION 'PLAN_FEATURE:customRoles: Your plan does not include this feature. Upgrade to use it.'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;
-- Trigger function: EXECUTE is checked only at CREATE TRIGGER (docs/db-security.md).
REVOKE ALL ON FUNCTION public.enforce_custom_roles_plan() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.enforce_custom_roles_plan() TO service_role;

DROP TRIGGER IF EXISTS plan_feature_gate ON public.org_roles;
CREATE TRIGGER plan_feature_gate BEFORE INSERT OR UPDATE ON public.org_roles
  FOR EACH ROW EXECUTE FUNCTION public.enforce_custom_roles_plan();

DROP TRIGGER IF EXISTS plan_feature_gate ON public.org_role_permissions;
CREATE TRIGGER plan_feature_gate BEFORE INSERT OR UPDATE ON public.org_role_permissions
  FOR EACH ROW EXECUTE FUNCTION public.enforce_custom_roles_plan();

-- Reordering roles goes through move_org_role (SECURITY DEFINER, so the trigger
-- above lets its writes through): same gate, checked up front.
CREATE OR REPLACE FUNCTION public.move_org_role(p_role uuid, p_up boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_me   smallint := public.my_role_rank();
  v_role public.org_roles;
  v_nb   public.org_roles;
  v_a    smallint;
BEGIN
  SELECT * INTO v_role FROM public.org_roles WHERE id = p_role FOR UPDATE;
  IF NOT FOUND OR (v_role.organization_id <> public.get_my_org_id() AND NOT public.is_superadmin()) THEN
    RAISE EXCEPTION 'Role not found.' USING ERRCODE = 'no_data_found';
  END IF;
  IF NOT public.is_superadmin() AND NOT public.has_permission('roles', 'write') THEN
    RAISE EXCEPTION 'You are not allowed to reorder roles.' USING ERRCODE = '42501';
  END IF;
  IF NOT public.my_org_has_feature('customRoles') THEN
    RAISE EXCEPTION 'PLAN_FEATURE:customRoles: Your plan does not include this feature. Upgrade to use it.'
      USING ERRCODE = 'check_violation';
  END IF;
  IF v_role.preset_key IN ('head_admin', 'employee') THEN
    RAISE EXCEPTION 'This role keeps its place.' USING ERRCODE = 'check_violation';
  END IF;
  SELECT * INTO v_nb FROM public.org_roles
   WHERE organization_id = v_role.organization_id AND preset_key IS DISTINCT FROM 'head_admin' AND preset_key IS DISTINCT FROM 'employee'
     AND CASE WHEN p_up THEN sort > v_role.sort ELSE sort < v_role.sort END
   ORDER BY CASE WHEN p_up THEN sort END ASC, CASE WHEN NOT p_up THEN sort END DESC
   LIMIT 1 FOR UPDATE;
  IF NOT FOUND THEN RETURN; END IF;
  IF NOT public.is_superadmin() AND (v_role.sort >= v_me OR v_nb.sort >= v_me) THEN
    RAISE EXCEPTION 'You can only move roles below your own.' USING ERRCODE = '42501';
  END IF;
  v_a := v_role.sort;
  UPDATE public.org_roles SET sort = v_nb.sort WHERE id = v_role.id;
  UPDATE public.org_roles SET sort = v_a WHERE id = v_nb.id;
  PERFORM public._log_role(v_role.organization_id, 'role_moved', jsonb_build_object(
    'role_name', v_role.name, 'direction', CASE WHEN p_up THEN 'up' ELSE 'down' END, 'other_name', v_nb.name));
END;
$$;
REVOKE ALL ON FUNCTION public.move_org_role(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.move_org_role(uuid, boolean) TO authenticated;

-- --- 2. Activity log ------------------------------------------------------------------
-- Latest body from 20261125190000_app_feedback.sql; only the plan check is new.
DROP POLICY IF EXISTS sal_select ON public.shift_audit_log;
CREATE POLICY sal_select ON public.shift_audit_log FOR SELECT TO authenticated
USING (
  (SELECT public.is_superadmin())
  OR target_user_id = (SELECT auth.uid())
  OR ((SELECT public.has_permission('activity', 'read'))
      AND (SELECT public.my_org_has_feature('activityLog'))
      AND organization_id = public.get_my_org_id()
      AND action <> 'feedback_new'
      AND (details->>'kind' IS DISTINCT FROM 'complaint'
           OR action NOT LIKE 'request\_%'
           OR (SELECT public.has_permission('requests', 'write'))))
);

NOTIFY pgrst, 'reload schema';
