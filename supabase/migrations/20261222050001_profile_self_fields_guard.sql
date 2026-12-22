-- =============================================================================
-- PROFILES: a member can't re-point their own manager, e-mail or photo
-- -----------------------------------------------------------------------------
-- profiles_update (20261107100200_roles_hierarchy.sql) lets everyone update
-- their own row; the guard triggers enforce_profile_privilege (role / org) and
-- enforce_profile_self_edit (names / username) don't look at the other columns,
-- so a member could, straight through the API:
--   • manager_id  — move themselves into another manager's team (rota scope,
--                   late alerts, request routing);
--   • email       — make the profile (what the team and the admins see) show an
--                   address that isn't their login (auth.users keeps the real one);
--   • avatar_path — point at any file, skipping set_my_avatar's checks.
--
-- This trigger blocks those three columns in a self-edit made by the signed-in
-- user directly (current_user = 'authenticated'). It is SECURITY INVOKER on
-- purpose: inside SECURITY DEFINER functions current_user is their owner, so
-- the trusted paths keep working — set_my_avatar / remove_avatar, claim_member,
-- the sign-up / invite provisioning, Edge Functions (service_role). Admins editing
-- someone else (members:write, below them) and the Superadmin are not affected.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.enforce_profile_self_fields()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  IF current_user <> 'authenticated' THEN
    RETURN NEW;
  END IF;
  IF OLD.id IS DISTINCT FROM auth.uid() THEN
    RETURN NEW;
  END IF;
  IF public.is_superadmin() THEN
    RETURN NEW;
  END IF;

  IF NEW.manager_id IS DISTINCT FROM OLD.manager_id THEN
    RAISE EXCEPTION 'Your manager is assigned by an administrator.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF NEW.email IS DISTINCT FROM OLD.email THEN
    RAISE EXCEPTION 'Your e-mail can''t be changed here.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF NEW.avatar_path IS DISTINCT FROM OLD.avatar_path THEN
    RAISE EXCEPTION 'Change your photo with set_my_avatar.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  RETURN NEW;
END;
$$;

-- Trigger function: EXECUTE is checked only at CREATE TRIGGER (docs/db-security.md).
REVOKE ALL ON FUNCTION public.enforce_profile_self_fields() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.enforce_profile_self_fields() TO service_role;

DROP TRIGGER IF EXISTS enforce_profile_self_fields_trigger ON public.profiles;
CREATE TRIGGER enforce_profile_self_fields_trigger
  BEFORE UPDATE OF manager_id, email, avatar_path ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.enforce_profile_self_fields();
