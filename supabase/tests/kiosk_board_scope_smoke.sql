-- =============================================================================
-- KIOSK BOARD SCOPE SMOKE TEST — "Today" for the tablet's location vs. the whole
-- organization. One transaction, rolled back. Local or preprod only (never prod):
--   psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/kiosk_board_scope_smoke.sql
-- A broken rule raises "KIOSK FAIL: …".
-- =============================================================================
BEGIN;

DO $$
DECLARE
  v_head uuid; v_emp uuid; v_loc uuid; v_loc2 uuid; v_org uuid; v_dev uuid; r jsonb; tok text;
BEGIN
  SELECT p.id, p.organization_id INTO v_head, v_org FROM public.profiles p
   WHERE p.role <> 'Superadmin' AND public.profile_rank(p.id) >= 40
     AND EXISTS (SELECT 1 FROM public.locations l WHERE l.organization_id = p.organization_id AND l.archived_at IS NULL)
     AND EXISTS (SELECT 1 FROM public.profiles e WHERE e.organization_id = p.organization_id AND public.profile_rank(e.id) < 40)
   LIMIT 1;
  IF v_head IS NULL THEN RAISE EXCEPTION 'KIOSK SKIP: need a Head Admin with a location and a member below them'; END IF;
  SELECT id INTO v_emp FROM public.profiles WHERE organization_id = v_org AND public.profile_rank(id) < 40
   ORDER BY public.profile_rank(id) LIMIT 1;
  SELECT id INTO v_loc FROM public.locations WHERE organization_id = v_org AND archived_at IS NULL ORDER BY name LIMIT 1;
  -- A second location ("AAA…" sorts first by name — the own one must still lead) + an archived one.
  INSERT INTO public.locations (organization_id, name) VALUES (v_org, 'AAA Kiosk Scope Test') RETURNING id INTO v_loc2;
  INSERT INTO public.locations (organization_id, name, archived_at) VALUES (v_org, 'AAA Archived Scope Test', now());
  INSERT INTO public.scheduled_shifts (user_id, organization_id, location_id, starts_at, ends_at, published)
  VALUES (v_emp, v_org, v_loc2, now() + interval '1 hour', now() + interval '5 hours', true),
         (v_head, v_org, v_loc2, now() + interval '2 hours', now() + interval '6 hours', false);

  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_head, 'role', 'authenticated')::text, true);
  r := public.kiosk_create(v_loc, 'Scope test');
  v_dev := (r->>'id')::uuid;
  PERFORM set_config('request.jwt.claims', '{"role":"anon"}', true);
  PERFORM set_config('request.headers', '{"x-forwarded-for":"192.0.2.77"}', true);
  tok := public.kiosk_pair(r->>'code')->>'token';
  IF tok IS NULL THEN RAISE EXCEPTION 'KIOSK FAIL: pairing'; END IF;

  -- Default: own location only.
  r := public.kiosk_board(tok);
  RAISE NOTICE 'location scope %', r->>'scope';
  IF r->>'scope' <> 'location' OR jsonb_array_length(r->'locations') <> 1
     OR (r->'locations'->0->>'id')::uuid <> v_loc OR NOT (r->'locations'->0->>'own')::boolean
     OR NOT (r ? 'present' AND r ? 'today') THEN
    RAISE EXCEPTION 'KIOSK FAIL: location scope %', r;
  END IF;

  -- Only Locations "change" may switch it; only known values.
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_emp, 'role', 'authenticated')::text, true);
  BEGIN
    PERFORM public.kiosk_set_board_scope(v_dev, 'organization');
    RAISE EXCEPTION 'KIOSK FAIL: an employee changed the board scope';
  EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'ok: employee cannot change scope';
  END;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_head, 'role', 'authenticated')::text, true);
  BEGIN
    PERFORM public.kiosk_set_board_scope(v_dev, 'planet');
    RAISE EXCEPTION 'KIOSK FAIL: unknown scope accepted';
  EXCEPTION WHEN invalid_parameter_value THEN RAISE NOTICE 'ok: unknown scope refused';
  END;
  PERFORM public.kiosk_set_board_scope(v_dev, 'organization');
  IF (SELECT board_scope FROM public.kiosk_devices_list(v_loc) WHERE id = v_dev) <> 'organization' THEN
    RAISE EXCEPTION 'KIOSK FAIL: list misses board_scope';
  END IF;

  -- Organization: every live location, own first; published rota only; no archived one.
  PERFORM set_config('request.jwt.claims', '{"role":"anon"}', true);
  r := public.kiosk_board(tok);
  RAISE NOTICE 'organization scope: % sections, first %', jsonb_array_length(r->'locations'), r->'locations'->0->>'name';
  IF r->>'scope' <> 'organization'
     OR (r->'locations'->0->>'id')::uuid <> v_loc
     OR jsonb_array_length(r->'locations') <> (SELECT count(*) FROM public.locations WHERE organization_id = v_org AND archived_at IS NULL)
     OR EXISTS (SELECT 1 FROM jsonb_array_elements(r->'locations') e WHERE e->>'name' = 'AAA Archived Scope Test') THEN
    RAISE EXCEPTION 'KIOSK FAIL: organization sections %', r->'locations';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM jsonb_array_elements(r->'locations') e
                  WHERE (e->>'id')::uuid = v_loc2
                    AND e->'today' @> jsonb_build_array(jsonb_build_object('user_id', v_emp, 'status', 'upcoming'))
                    AND NOT e->'today' @> jsonb_build_array(jsonb_build_object('user_id', v_head))) THEN
    RAISE EXCEPTION 'KIOSK FAIL: other location rota %', r->'locations';
  END IF;
  IF r::text ~* 'email|@' THEN RAISE EXCEPTION 'KIOSK FAIL: board leaks more than names'; END IF;

  -- show_board off still hides everything.
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_head, 'role', 'authenticated')::text, true);
  PERFORM public.kiosk_set_show_board(v_dev, false);
  PERFORM set_config('request.jwt.claims', '{"role":"anon"}', true);
  r := public.kiosk_board(tok);
  IF r ? 'locations' OR r ? 'today' THEN RAISE EXCEPTION 'KIOSK FAIL: board shown while hidden %', r; END IF;

  IF has_function_privilege('anon', 'public.kiosk_set_board_scope(uuid,text)', 'execute') THEN
    RAISE EXCEPTION 'KIOSK FAIL: anon may change the scope';
  END IF;
  RAISE NOTICE 'KIOSK BOARD SCOPE SMOKE OK';
END $$;

ROLLBACK;
