-- =============================================================================
-- PROFILE PHOTOS
-- -----------------------------------------------------------------------------
-- A member picks a ready-made picture (preset:<key>, drawn by the app — no
-- file) or uploads a photo; everyone in the organization sees it. Without a
-- choice the app shows a ready-made picture derived from the person's id. Files live in the private `avatars` bucket at
-- <org>/<user>/<random>.webp (the client crops + shrinks to 256 px WebP).
-- Readable by members of that organization only — the app downloads them
-- with the session (no public URLs, no CSP change).
--
--   • set_my_avatar(path)    — a ready-made picture or a photo I uploaded; returns
--                              the old path so the client can delete it.
--   • remove_avatar(user)    — clear a photo: my own, or (moderation) one of
--                              someone I may edit (members:write, ranked below
--                              me). Returns the old path.
--
-- Account / employee deletion removes the files (delete-account,
-- delete-employee → _shared/documents.ts).
-- =============================================================================

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS avatar_path text
    CHECK (avatar_path IS NULL
           OR avatar_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[A-Za-z0-9_-]{1,64}\.(webp|jpg|png)$'
           OR avatar_path ~ '^preset:[a-z0-9-]{1,32}$');
COMMENT ON COLUMN public.profiles.avatar_path IS
  'Profile picture: a photo in the private avatars bucket (<org>/<user>/<file>) or a ready-made one (preset:<key>, drawn by the app). NULL = a ready-made one picked from the id.';

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('avatars', 'avatars', false, 524288, ARRAY['image/webp', 'image/jpeg', 'image/png'])
ON CONFLICT (id) DO UPDATE
  SET public = false, file_size_limit = EXCLUDED.file_size_limit, allowed_mime_types = EXCLUDED.allowed_mime_types;

-- May the caller do p_action on avatars/<org>/<user>/<file>?
--   read   — anyone in that organization
--   write  — only into their own folder
--   delete — their own, or someone they may edit (members:write, ranked below)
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
       AND EXISTS (SELECT 1 FROM public.profiles p
                    WHERE p.id = v_user AND p.organization_id = v_org
                      AND public.role_rank(p.role) < public.my_role_rank());
  END IF;
  RETURN false;
END;
$$;
REVOKE ALL ON FUNCTION public.can_access_avatar_path(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_access_avatar_path(text, text) TO authenticated;

DROP POLICY IF EXISTS avatars_objects_select ON storage.objects;
CREATE POLICY avatars_objects_select ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'avatars' AND public.can_access_avatar_path(name, 'read'));
DROP POLICY IF EXISTS avatars_objects_insert ON storage.objects;
CREATE POLICY avatars_objects_insert ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'avatars' AND public.can_access_avatar_path(name, 'write'));
DROP POLICY IF EXISTS avatars_objects_delete ON storage.objects;
CREATE POLICY avatars_objects_delete ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'avatars' AND public.can_access_avatar_path(name, 'delete'));
-- No UPDATE policy: a new photo is a new file (its random name busts caches).

CREATE OR REPLACE FUNCTION public.set_my_avatar(p_path text)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_org uuid := public.get_my_org_id();
  v_old text;
BEGIN
  IF v_uid IS NULL OR v_org IS NULL THEN RAISE EXCEPTION 'Not signed in' USING ERRCODE = '42501'; END IF;
  IF p_path ~ '^preset:[a-z0-9-]{1,32}$' THEN
    NULL;  -- a ready-made picture: nothing stored
  ELSIF p_path IS NULL OR left(p_path, 74) <> v_org::text || '/' || v_uid::text || '/' THEN
    RAISE EXCEPTION 'Not your photo' USING ERRCODE = '42501';
  ELSIF NOT EXISTS (SELECT 1 FROM storage.objects WHERE bucket_id = 'avatars' AND name = p_path) THEN
    RAISE EXCEPTION 'Photo not uploaded' USING ERRCODE = 'P0002';
  END IF;
  SELECT avatar_path INTO v_old FROM public.profiles WHERE id = v_uid;
  UPDATE public.profiles SET avatar_path = p_path WHERE id = v_uid;
  RETURN NULLIF(v_old, p_path);
END;
$$;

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
              AND public.role_rank((SELECT role FROM public.profiles WHERE id = p_user)) < public.my_role_rank())) THEN
    RAISE EXCEPTION 'Not allowed' USING ERRCODE = '42501';
  END IF;
  UPDATE public.profiles SET avatar_path = NULL WHERE id = p_user;
  RETURN v_old;
END;
$$;

REVOKE ALL ON FUNCTION public.set_my_avatar(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.remove_avatar(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_my_avatar(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.remove_avatar(uuid) TO authenticated;

-- --- Kiosk: the name grid shows photos too ------------------------------------------
-- kiosk_info (as in 20261215180000) + each member's 'avatar' path. The tablet has no
-- session, so it gets short-lived links from the kiosk-avatars function, which only
-- signs paths of the tablet's own organization (the random paths come from here,
-- i.e. only after this function's venue-network check).
CREATE OR REPLACE FUNCTION public.kiosk_info(p_token text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_dev    public.kiosk_devices%ROWTYPE;
  v_loc    public.locations%ROWTYPE;
  v_roster boolean;
  v_on     boolean;
BEGIN
  SELECT * INTO v_dev FROM public.kiosk_devices
   WHERE token_hash = public._kiosk_token_hash(p_token) AND revoked_at IS NULL;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'error', 'unpaired'); END IF;
  SELECT * INTO v_loc FROM public.locations WHERE id = v_dev.location_id;
  IF NOT FOUND OR v_loc.archived_at IS NOT NULL OR v_loc.organization_id <> v_dev.organization_id THEN
    RETURN jsonb_build_object('ok', false, 'error', 'unpaired');
  END IF;
  IF NOT public.plan_has_feature(public.org_plan(v_dev.organization_id), 'attendanceControl') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'plan');
  END IF;
  -- Bound to the venue network when the location checks it: a token copied off
  -- the tablet shows nothing elsewhere (not even the names).
  v_on := public._kiosk_on_site(v_dev.location_id);
  IF v_on = false OR v_dev.last_seen_on_site IS DISTINCT FROM v_on
     OR v_dev.last_seen_at IS NULL OR v_dev.last_seen_at < now() - interval '1 minute' THEN
    PERFORM public._kiosk_seen(v_dev.id, v_on);
  END IF;
  IF v_on = false THEN RETURN jsonb_build_object('ok', false, 'error', 'network_required'); END IF;

  -- The location's roster; an organization without one shows everybody.
  v_roster := EXISTS (SELECT 1 FROM public.location_roster WHERE location_id = v_loc.id);
  RETURN jsonb_build_object(
    'ok', true,
    'device', jsonb_build_object('id', v_dev.id, 'label', v_dev.label, 'show_board', v_dev.show_board),
    'location', jsonb_build_object('id', v_loc.id, 'name', v_loc.name),
    'organization', (SELECT name FROM public.organizations WHERE id = v_dev.organization_id),
    'members', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
               'id', p.id,
               'name', public._kiosk_name(p.first_name, p.last_name, p.username),
               'has_pin', EXISTS (SELECT 1 FROM public.member_kiosk_pin k WHERE k.user_id = p.id),
               'avatar', p.avatar_path)
             ORDER BY lower(public._kiosk_name(p.first_name, p.last_name, p.username)))
        FROM public.profiles p
       WHERE p.organization_id = v_dev.organization_id
         AND p.role <> 'Superadmin'
         AND (NOT v_roster
              OR EXISTS (SELECT 1 FROM public.location_roster r WHERE r.location_id = v_loc.id AND r.user_id = p.id)
              OR EXISTS (SELECT 1 FROM public.shifts s WHERE s.user_id = p.id AND s.ended_at IS NULL AND s.location_id = v_loc.id))
    ), '[]'::jsonb));
END;
$$;
REVOKE ALL ON FUNCTION public.kiosk_info(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kiosk_info(text) TO anon, authenticated, service_role;

NOTIFY pgrst, 'reload schema';
