-- Kiosk: no demo data on the tablet.
--
-- "Try with sample data" (20261125140000_demo_data) puts demo people, demo
-- locations and a demo rota into a real organization. The kiosk name grid and
-- the board showed them too (demo people have no PIN, so they were only noise
-- on a real venue's tablet). Same functions as their latest definitions, plus
-- demo_batch IS NULL filters:
--   • kiosk_info  (latest: 20261219160000_avatars.sql) — members: no demo people.
--   • kiosk_board (latest: 20261215180000_pricing_team_overage.sql) — present:
--     no demo people; today: no demo people / demo rota rows; organization-wide
--     scope: no demo locations (the device's own location always shows).
-- Grants unchanged: public on purpose (the tablet has no session; docs/db-security.md).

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
         AND p.demo_batch IS NULL
         AND (NOT v_roster
              OR EXISTS (SELECT 1 FROM public.location_roster r WHERE r.location_id = v_loc.id AND r.user_id = p.id)
              OR EXISTS (SELECT 1 FROM public.shifts s WHERE s.user_id = p.id AND s.ended_at IS NULL AND s.location_id = v_loc.id))
    ), '[]'::jsonb));
END;
$$;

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
  IF NOT public.plan_has_feature(public.org_plan(v_dev.organization_id), 'attendanceControl') THEN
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
                                         AND p.demo_batch IS NULL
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
                       JOIN public.profiles p ON p.id = ss.user_id AND p.demo_batch IS NULL
                       LEFT JOIN LATERAL (
                         SELECT s.started_at FROM public.shifts s
                          WHERE s.user_id = ss.user_id
                            AND s.started_at >= ss.starts_at - interval '3 hours'
                            AND s.started_at < ss.ends_at
                          ORDER BY s.started_at LIMIT 1) a ON true
                      WHERE ss.organization_id = v_dev.organization_id
                        AND ss.location_id = l.id
                        AND ss.published
                        AND ss.demo_batch IS NULL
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
              OR (v_dev.board_scope = 'organization' AND l.archived_at IS NULL AND l.demo_batch IS NULL))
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

REVOKE ALL ON FUNCTION public.kiosk_info(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kiosk_info(text) TO anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.kiosk_board(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kiosk_board(text) TO anon, authenticated, service_role;

NOTIFY pgrst, 'reload schema';
