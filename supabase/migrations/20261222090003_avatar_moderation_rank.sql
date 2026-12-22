-- =============================================================================
-- Profile photos: moderation compares ranks on the same scale
-- -----------------------------------------------------------------------------
-- can_access_avatar_path (delete branch) and remove_avatar (20261219160000)
-- compared role_rank(p.role) — the legacy level only — with my_role_rank(),
-- which follows the organization's role positions (org_roles.sort). With
-- custom roles the two scales differ, so a manager could be refused (or
-- allowed) against the role order the organization set. Both now use
-- is_my_subordinate(), like member documents (can_access_member_documents):
-- same organization, not me, and org_role_rank(...) below my rank.
--
-- Everything else is unchanged: read = anyone in the organization, write =
-- own folder only, own photo / Superadmin always; same signatures, SECURITY
-- DEFINER, search_path and grants (re-stated below).
-- =============================================================================

CREATE OR REPLACE FUNCTION public.can_access_avatar_path(p_name text, p_action text)
RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_parts text[] := string_to_array(p_name, '/');
  v_org   uuid;
  v_user  uuid;
BEGIN
  IF array_length(v_parts, 1) IS DISTINCT FROM 3 OR coalesce(v_parts[3], '') = '' THEN RETURN false; END IF;
  BEGIN
    v_org := v_parts[1]::uuid;
    v_user := v_parts[2]::uuid;
  EXCEPTION WHEN invalid_text_representation THEN
    RETURN false;
  END;
  IF public.is_superadmin() THEN RETURN true; END IF;
  IF v_org IS DISTINCT FROM public.get_my_org_id() THEN RETURN false; END IF;
  IF p_action = 'read' THEN RETURN true; END IF;
  IF v_user = auth.uid() THEN RETURN true; END IF;
  IF p_action = 'delete' THEN
    RETURN public.has_permission('members', 'write')
       AND public.is_my_subordinate(v_user);
  END IF;
  RETURN false;
END;
$$;
REVOKE ALL ON FUNCTION public.can_access_avatar_path(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_access_avatar_path(text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.remove_avatar(p_user uuid)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_old text;
  v_org uuid;
BEGIN
  SELECT avatar_path, organization_id INTO v_old, v_org FROM public.profiles WHERE id = p_user;
  IF NOT FOUND THEN RETURN NULL; END IF;
  IF NOT (p_user = auth.uid()
          OR public.is_superadmin()
          OR (v_org = public.get_my_org_id()
              AND public.has_permission('members', 'write')
              AND public.is_my_subordinate(p_user))) THEN
    RAISE EXCEPTION 'Not allowed' USING ERRCODE = '42501';
  END IF;
  UPDATE public.profiles SET avatar_path = NULL WHERE id = p_user;
  RETURN v_old;
END;
$$;
REVOKE ALL ON FUNCTION public.remove_avatar(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.remove_avatar(uuid) TO authenticated;
