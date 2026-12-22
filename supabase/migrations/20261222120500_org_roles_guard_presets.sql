-- =============================================================================
-- ROLES: a preset stays a preset, the default role stays at the bottom
-- -----------------------------------------------------------------------------
-- 20261107100000_custom_roles.sql made preset_key immutable in guard_org_roles();
-- 20261107100200_roles_hierarchy.sql rewrote that trigger for the Discord-style
-- hierarchy and dropped the check. Since then anyone with Roles → change could,
-- straight through the API (org_roles_update only looks at the position):
--   • clear preset_key on the default role (Employee) — it stops being the
--     default: deleting a role no longer moves its people anywhere and new
--     members find no default role;
--   • stamp a preset key on a custom role, which sync_profile_org_role then
--     prefers for level-only assignments;
--   • move the default role up (UPDATE … SET sort = 15) — move_org_role()
--     refuses that ("This role keeps its place"), but a direct UPDATE didn't,
--     and propagate_org_role_level() then raised everyone holding it to a
--     higher level.
--
-- The checks apply to direct edits by signed-in users (current_user =
-- 'authenticated'); SECURITY DEFINER paths (move_org_role, the org seed, demo
-- data) and the Superadmin keep working. The trigger stays SECURITY INVOKER on
-- purpose — inside a SECURITY DEFINER function current_user is its owner.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.guard_org_roles()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF OLD.preset_key = 'head_admin' AND NEW.name IS DISTINCT FROM OLD.name THEN
    RAISE EXCEPTION 'The Head Admin role is locked.' USING ERRCODE = 'check_violation';
  END IF;

  IF current_user = 'authenticated' AND NOT public.is_superadmin() THEN
    IF NEW.preset_key IS DISTINCT FROM OLD.preset_key THEN
      RAISE EXCEPTION 'A role''s preset can''t be changed.' USING ERRCODE = 'check_violation';
    END IF;
    IF OLD.preset_key = 'employee' AND NEW.sort IS DISTINCT FROM OLD.sort THEN
      RAISE EXCEPTION 'This role keeps its place.' USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

-- Trigger function: EXECUTE is checked only at CREATE TRIGGER (docs/db-security.md).
REVOKE ALL ON FUNCTION public.guard_org_roles() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.guard_org_roles() TO service_role;

DROP TRIGGER IF EXISTS guard_org_roles ON public.org_roles;
CREATE TRIGGER guard_org_roles BEFORE UPDATE ON public.org_roles
  FOR EACH ROW EXECUTE FUNCTION public.guard_org_roles();
