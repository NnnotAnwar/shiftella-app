-- =============================================================================
-- KIOSK BOARD SCOPE — the "Today" tab of a kiosk tablet can show every location
-- -----------------------------------------------------------------------------
-- Per device (kiosk_devices.board_scope):
--   'location'     (default) — today's rota + who is at work at the tablet's
--                  own location only, as before;
--   'organization' — the same for every non-archived location of the
--                  organization, grouped by location, the tablet's own first
--                  (like the app's home screen).
-- Same minimal data as before: first name + last initial, times, status
-- (arrived / late / upcoming), "at work since". Still only while show_board is
-- on, and still bound to the venue network of the tablet's location
-- (20261215120000_kiosk_clock_in). Changed by kiosk_set_board_scope, gated like
-- kiosk_set_show_board (Locations "change"); no Activity Log entry.
--
-- kiosk_board keeps its old top-level `present` / `today` (own location) so a
-- tablet still running the previous build keeps working, and adds `scope` and
-- `locations: [{ id, name, own, present: [{ id, name, since }], today: [...] }]`.
-- Based on the latest definitions in 20261215120000_kiosk_clock_in.sql.
-- =============================================================================

ALTER TABLE public.kiosk_devices
  ADD COLUMN IF NOT EXISTS board_scope text NOT NULL DEFAULT 'location';
ALTER TABLE public.kiosk_devices DROP CONSTRAINT IF EXISTS kiosk_devices_board_scope_check;
ALTER TABLE public.kiosk_devices
  ADD CONSTRAINT kiosk_devices_board_scope_check CHECK (board_scope IN ('location', 'organization'));
COMMENT ON COLUMN public.kiosk_devices.board_scope IS
  'Today tab on the tablet: location = its own location only; organization = every location of the org.';

-- --- Manager: switch the scope (Locations "change", own organization) ---------------
CREATE OR REPLACE FUNCTION public.kiosk_set_board_scope(p_device uuid, p_scope text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_permission('locations', 'write') THEN
    RAISE EXCEPTION 'You are not allowed to manage locations.' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF p_scope IS NULL OR p_scope NOT IN ('location', 'organization') THEN
    RAISE EXCEPTION 'Unknown board scope.' USING ERRCODE = 'invalid_parameter_value';
  END IF;
  UPDATE public.kiosk_devices SET board_scope = p_scope
   WHERE id = p_device AND organization_id = public.get_my_org_id() AND revoked_at IS NULL;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Device not found.' USING ERRCODE = 'no_data_found';
  END IF;
END;
$$;

-- --- Manager list: + board_scope (the result type changes → drop and recreate) ------
DROP FUNCTION IF EXISTS public.kiosk_devices_list(uuid);
CREATE FUNCTION public.kiosk_devices_list(p_location uuid DEFAULT NULL)
RETURNS TABLE (id uuid, location_id uuid, location_name text, label text, created_at timestamptz,
               created_by_name text, paired_at timestamptz, last_seen_at timestamptz, code_expires_at timestamptz,
               show_board boolean, last_seen_on_site boolean, last_off_site_at timestamptz, board_scope text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_permission('locations', 'write') THEN
    RAISE EXCEPTION 'You are not allowed to manage locations.' USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN QUERY
    SELECT d.id, d.location_id, l.name, d.label, d.created_at, public._display_name(d.created_by),
           d.paired_at, d.last_seen_at, d.pair_code_expires_at, d.show_board,
           d.last_seen_on_site, d.last_off_site_at, d.board_scope
      FROM public.kiosk_devices d
      JOIN public.locations l ON l.id = d.location_id
     WHERE d.organization_id = public.get_my_org_id()
       AND d.revoked_at IS NULL
       AND (p_location IS NULL OR d.location_id = p_location)
     ORDER BY d.created_at DESC;
END;
$$;

-- --- The tablet's board ----------------------------------------------------------
CREATE OR REPLACE FUNCTION public.kiosk_board(p_token text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_dev      public.kiosk_devices%ROWTYPE;
  v_on       boolean;
  v_sections jsonb;
  v_own      jsonb;
BEGIN
  SELECT * INTO v_dev FROM public.kiosk_devices
   WHERE token_hash = public._kiosk_token_hash(p_token) AND revoked_at IS NULL;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'error', 'unpaired'); END IF;
  IF NOT public.plan_has_feature(public.org_plan(v_dev.organization_id), 'timesheets') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'plan');
  END IF;
  v_on := public._kiosk_on_site(v_dev.location_id);
  IF v_on = false OR v_dev.last_seen_on_site IS DISTINCT FROM v_on
     OR v_dev.last_seen_at IS NULL OR v_dev.last_seen_at < now() - interval '1 minute' THEN
    PERFORM public._kiosk_seen(v_dev.id, v_on);
  END IF;
  IF v_on = false THEN RETURN jsonb_build_object('ok', false, 'error', 'network_required'); END IF;
  IF NOT v_dev.show_board THEN RETURN jsonb_build_object('ok', true, 'show_board', false); END IF;

  -- One section per location in scope; each uses its own day (location timezone).
  SELECT COALESCE(jsonb_agg(q.sec ORDER BY q.own DESC, q.lname, q.lid), '[]'::jsonb)
    INTO v_sections
    FROM (
      SELECT l.id AS lid, l.name AS lname, (l.id = v_dev.location_id) AS own,
             jsonb_build_object(
               'id', l.id,
               'name', l.name,
               'own', l.id = v_dev.location_id,
               'present', COALESCE((
                 SELECT jsonb_agg(jsonb_build_object(
                          'id', s.user_id,
                          'name', public._kiosk_name(p.first_name, p.last_name, p.username),
                          'since', s.started_at) ORDER BY s.started_at)
                   FROM public.shifts s
                   JOIN public.profiles p ON p.id = s.user_id AND p.organization_id = v_dev.organization_id
                  WHERE s.location_id = l.id AND s.ended_at IS NULL
               ), '[]'::jsonb),
               'today', COALESCE((
                 SELECT jsonb_agg(x.row ORDER BY x.row->>'starts_at', x.row->>'name')
                   FROM (
                     SELECT jsonb_build_object(
                              'user_id', ss.user_id,
                              'name', public._kiosk_name(p.first_name, p.last_name, p.username),
                              'starts_at', ss.starts_at,
                              'ends_at', ss.ends_at,
                              'arrived_at', a.started_at,
                              'status', CASE WHEN a.started_at IS NOT NULL THEN 'arrived'
                                             WHEN now() >= ss.starts_at + interval '5 minutes' THEN 'late'
                                             ELSE 'upcoming' END) AS row
                       FROM public.scheduled_shifts ss
                       JOIN public.profiles p ON p.id = ss.user_id
                       LEFT JOIN LATERAL (
                         SELECT s.started_at FROM public.shifts s
                          WHERE s.user_id = ss.user_id
                            AND s.started_at >= ss.starts_at - interval '3 hours'
                            AND s.started_at < ss.ends_at
                          ORDER BY s.started_at LIMIT 1) a ON true
                      WHERE ss.organization_id = v_dev.organization_id
                        AND ss.location_id = l.id
                        AND ss.published
                        AND ss.starts_at >= d.day_from AND ss.starts_at < d.day_from + interval '1 day'
                   ) x
               ), '[]'::jsonb)) AS sec
        FROM public.locations l
        CROSS JOIN LATERAL (
          SELECT (date_trunc('day', now() AT TIME ZONE z.tz)) AT TIME ZONE z.tz AS day_from
            FROM (SELECT COALESCE((SELECT ls.timezone FROM public.location_settings ls WHERE ls.location_id = l.id),
                                  'Europe/Prague') AS tz) z
        ) d
       WHERE l.organization_id = v_dev.organization_id
         AND (l.id = v_dev.location_id
              OR (v_dev.board_scope = 'organization' AND l.archived_at IS NULL))
    ) q;

  SELECT e INTO v_own FROM jsonb_array_elements(v_sections) e WHERE (e->>'own')::boolean LIMIT 1;

  RETURN jsonb_build_object(
    'ok', true,
    'show_board', true,
    'scope', v_dev.board_scope,
    -- Own location, the shape the first kiosk build reads (tiles + Today).
    'present', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', e->'id', 'since', e->'since'))
                           FROM jsonb_array_elements(v_own->'present') e), '[]'::jsonb),
    'today', COALESCE(v_own->'today', '[]'::jsonb),
    'locations', v_sections);
END;
$$;

-- --- Grants (docs/db-security.md) ------------------------------------------------
REVOKE ALL ON FUNCTION public.kiosk_set_board_scope(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kiosk_set_board_scope(uuid, text) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.kiosk_devices_list(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kiosk_devices_list(uuid) TO authenticated, service_role;
-- Public on purpose (the tablet has no signed-in user) — unchanged.
REVOKE ALL ON FUNCTION public.kiosk_board(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kiosk_board(text) TO anon, authenticated, service_role;
