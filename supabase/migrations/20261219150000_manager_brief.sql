-- =============================================================================
-- MANAGER MORNING BRIEF
-- -----------------------------------------------------------------------------
-- The 07:00 digest (20261124170000) only gave numbers. Now:
--
--   • Managers (rank ≥ 20) get it too, not only admins (≥ 30). The requests
--     count stays with the people who decide them (≥ 30).
--   • It also fires when someone is away today or left a clock-in open since
--     before today (forgot to clock out) — both worth a morning look.
--   • manager_brief(user) returns today's detail for the Telegram message and
--     the bot's /brief: who is on (times, place), who is away (leave kind),
--     open shifts nobody took, clock-ins left open, requests waiting.
--
-- Push and the bell keep the short numbers; Telegram shows the detail.
-- Demo people / places never appear (kept from 20261125140000).
-- =============================================================================

CREATE OR REPLACE FUNCTION public.send_daily_digests(p_force boolean DEFAULT false)
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_local  timestamp := now() AT TIME ZONE 'Europe/Prague';
  v_day    date := v_local::date;
  v_from   timestamptz := (v_day::timestamp) AT TIME ZONE 'Europe/Prague';
  v_to     timestamptz := ((v_day + 1)::timestamp) AT TIME ZONE 'Europe/Prague';
  o        RECORD;
  a        RECORD;
  v_shifts integer;
  v_people integer;
  v_open   integer;
  v_req    integer;
  v_away   integer;
  v_forgot integer;
  v_n      integer := 0;
BEGIN
  IF NOT p_force AND extract(hour FROM v_local) <> 7 THEN RETURN 0; END IF;

  FOR o IN SELECT id FROM public.organizations LOOP
    SELECT count(*), count(DISTINCT ss.user_id) INTO v_shifts, v_people
      FROM public.scheduled_shifts ss
      JOIN public.profiles p ON p.id = ss.user_id AND p.demo_batch IS NULL
     WHERE ss.organization_id = o.id AND ss.published AND ss.starts_at < v_to AND ss.ends_at > v_from;
    SELECT count(*) INTO v_open
      FROM public.open_shifts os
      JOIN public.locations l ON l.id = os.location_id AND l.demo_batch IS NULL
     WHERE os.organization_id = o.id AND os.claimed_by IS NULL AND os.starts_at < v_to AND os.ends_at > now();
    SELECT (SELECT count(*) FROM public.time_off t JOIN public.profiles p ON p.id = t.user_id AND p.demo_batch IS NULL
             WHERE t.organization_id = o.id AND t.status = 'pending')
         + (SELECT count(*) FROM public.shift_swaps s JOIN public.profiles p ON p.id = s.from_user AND p.demo_batch IS NULL
             WHERE s.organization_id = o.id AND s.status = 'taken')
         + (SELECT count(*) FROM public.name_change_requests n JOIN public.profiles p ON p.id = n.user_id AND p.demo_batch IS NULL
             WHERE n.organization_id = o.id AND n.status = 'pending')
         + (SELECT count(*) FROM public.member_requests m JOIN public.profiles p ON p.id = m.user_id AND p.demo_batch IS NULL
             WHERE m.organization_id = o.id AND m.status = 'pending')
      INTO v_req;
    SELECT count(*) INTO v_away
      FROM public.time_off t JOIN public.profiles p ON p.id = t.user_id AND p.demo_batch IS NULL
     WHERE t.organization_id = o.id AND t.status = 'approved' AND v_day BETWEEN t.starts_on AND t.ends_on;
    SELECT count(*) INTO v_forgot
      FROM public.shifts c JOIN public.profiles p ON p.id = c.user_id AND p.demo_batch IS NULL
     WHERE c.organization_id = o.id AND c.ended_at IS NULL AND c.started_at < v_from;

    CONTINUE WHEN v_shifts = 0 AND v_open = 0 AND v_req = 0 AND v_away = 0 AND v_forgot = 0;

    FOR a IN
      SELECT p.id, public.role_rank(p.role) AS rank FROM public.profiles p
       WHERE p.organization_id = o.id AND public.role_rank(p.role) >= 20 AND p.role <> 'Superadmin'
         AND p.demo_batch IS NULL
    LOOP
      -- Managers can't decide requests: theirs is the day, not the queue.
      CONTINUE WHEN a.rank < 30 AND v_shifts = 0 AND v_open = 0 AND v_away = 0 AND v_forgot = 0;
      INSERT INTO public.daily_digest_sent (user_id, day) VALUES (a.id, v_day) ON CONFLICT DO NOTHING;
      CONTINUE WHEN NOT FOUND;   -- already sent today
      INSERT INTO public.shift_audit_log (organization_id, shift_id, actor_id, target_user_id, subject_id, action, details)
      VALUES (o.id, NULL, NULL, a.id, NULL, 'daily_digest',
              jsonb_build_object('shifts', v_shifts, 'people', v_people, 'open', v_open,
                                 'requests', CASE WHEN a.rank >= 30 THEN v_req ELSE 0 END,
                                 'away', v_away, 'forgot', v_forgot, 'day', v_day));
      v_n := v_n + 1;
    END LOOP;
  END LOOP;

  DELETE FROM public.daily_digest_sent WHERE day < v_day - 7;
  RETURN v_n;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.send_daily_digests(boolean) FROM PUBLIC, anon, authenticated;

-- Today in the user's organization, for a manager (rank ≥ 20); NULL for anyone else.
CREATE OR REPLACE FUNCTION public.manager_brief(p_user uuid)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_local timestamp := now() AT TIME ZONE 'Europe/Prague';
  v_day   date := v_local::date;
  v_from  timestamptz := (v_day::timestamp) AT TIME ZONE 'Europe/Prague';
  v_to    timestamptz := ((v_day + 1)::timestamp) AT TIME ZONE 'Europe/Prague';
  v_org   uuid;
  v_rank  integer;
BEGIN
  SELECT p.organization_id, public.role_rank(p.role) INTO v_org, v_rank
    FROM public.profiles p WHERE p.id = p_user AND p.demo_batch IS NULL;
  IF v_org IS NULL OR v_rank IS NULL OR v_rank < 20 THEN RETURN NULL; END IF;

  RETURN jsonb_build_object(
    'day', v_day,
    'shifts', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('name', public._display_name(ss.user_id), 'starts_at', ss.starts_at,
                                          'ends_at', ss.ends_at, 'all_day', ss.all_day, 'location', l.name)
                       ORDER BY ss.all_day DESC, ss.starts_at, public._display_name(ss.user_id))
        FROM public.scheduled_shifts ss
        JOIN public.profiles p ON p.id = ss.user_id AND p.demo_batch IS NULL
        LEFT JOIN public.locations l ON l.id = ss.location_id
       WHERE ss.organization_id = v_org AND ss.published AND ss.starts_at < v_to AND ss.ends_at > v_from), '[]'::jsonb),
    'away', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('name', public._display_name(t.user_id), 'kind', t.kind, 'until', t.ends_on)
                       ORDER BY public._display_name(t.user_id))
        FROM public.time_off t
        JOIN public.profiles p ON p.id = t.user_id AND p.demo_batch IS NULL
       WHERE t.organization_id = v_org AND t.status = 'approved' AND v_day BETWEEN t.starts_on AND t.ends_on), '[]'::jsonb),
    'open', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('starts_at', os.starts_at, 'ends_at', os.ends_at, 'location', l.name, 'role', os.role)
                       ORDER BY os.starts_at)
        FROM public.open_shifts os
        JOIN public.locations l ON l.id = os.location_id AND l.demo_batch IS NULL
       WHERE os.organization_id = v_org AND os.claimed_by IS NULL AND os.starts_at < v_to AND os.ends_at > now()), '[]'::jsonb),
    'forgot', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('name', public._display_name(c.user_id), 'started_at', c.started_at)
                       ORDER BY c.started_at)
        FROM public.shifts c
        JOIN public.profiles p ON p.id = c.user_id AND p.demo_batch IS NULL
       WHERE c.organization_id = v_org AND c.ended_at IS NULL AND c.started_at < v_from), '[]'::jsonb),
    'requests', CASE WHEN v_rank >= 30 THEN (
        (SELECT count(*) FROM public.time_off t JOIN public.profiles p ON p.id = t.user_id AND p.demo_batch IS NULL
          WHERE t.organization_id = v_org AND t.status = 'pending')
      + (SELECT count(*) FROM public.shift_swaps s JOIN public.profiles p ON p.id = s.from_user AND p.demo_batch IS NULL
          WHERE s.organization_id = v_org AND s.status = 'taken')
      + (SELECT count(*) FROM public.name_change_requests n JOIN public.profiles p ON p.id = n.user_id AND p.demo_batch IS NULL
          WHERE n.organization_id = v_org AND n.status = 'pending')
      + (SELECT count(*) FROM public.member_requests m JOIN public.profiles p ON p.id = m.user_id AND p.demo_batch IS NULL
          WHERE m.organization_id = v_org AND m.status = 'pending')) END
  );
END;
$$;
REVOKE ALL ON FUNCTION public.manager_brief(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.manager_brief(uuid) TO service_role;

NOTIFY pgrst, 'reload schema';
