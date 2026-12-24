-- =============================================================================
-- OPS MONITORING — uptime, app errors and a security self-check
-- -----------------------------------------------------------------------------
-- For the operator only. Nothing here is shown in Shiftella: the owner's own
-- dashboard (anwar-os) reads ops_health() through the usage-export function
-- (?view=health, bearer token). See docs/ops-monitoring.md.
--
-- • Uptime: pg_cron calls the site-monitor edge function every 5 minutes; it
--   checks the targets and stores the round with record_uptime(). An outage is
--   one row in uptime_incidents, alerted to Telegram once down, once back.
-- • App errors: log_client_error() counts crashes and unexpected errors of the
--   app. Anonymous by design (Privacy Policy → "Error reports"): no user,
--   organization, IP address or device id; e-mails, ids, tokens and long
--   numbers are removed from the text here as well as in the app.
-- • Security: ops_security_check() compares what a signed-out caller can reach
--   with the short list that is public on purpose (docs/db-security.md).
-- Kept 90 days; ops-cleanup deletes older rows every night.
-- =============================================================================

-- --- 1. Uptime ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.uptime_checks (
  id     bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  at     timestamptz NOT NULL DEFAULT now(),
  target text        NOT NULL CHECK (char_length(target) BETWEEN 1 AND 40),
  ok     boolean     NOT NULL,
  status integer,
  ms     integer,
  error  text
);
CREATE INDEX IF NOT EXISTS uptime_checks_target_at_idx ON public.uptime_checks (target, at DESC);
CREATE INDEX IF NOT EXISTS uptime_checks_at_idx ON public.uptime_checks (at);

CREATE TABLE IF NOT EXISTS public.uptime_incidents (
  id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  target          text        NOT NULL,
  started_at      timestamptz NOT NULL DEFAULT now(),
  ended_at        timestamptz,
  error           text,
  down_alerted_at timestamptz,
  up_alerted_at   timestamptz
);
-- At most one open outage per target, also when two rounds overlap.
CREATE UNIQUE INDEX IF NOT EXISTS uptime_incidents_open_idx ON public.uptime_incidents (target) WHERE ended_at IS NULL;

ALTER TABLE public.uptime_checks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.uptime_incidents ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.uptime_checks, public.uptime_incidents FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.uptime_checks, public.uptime_incidents TO service_role;

-- Stores one round ([{target, ok, status, ms, error}]), opens / closes outages and
-- returns the messages still to be sent (a failed send is returned again next round).
CREATE OR REPLACE FUNCTION public.record_uptime(p_results jsonb)
RETURNS TABLE (id bigint, target text, kind text, error text, started_at timestamptz, ended_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
#variable_conflict use_column
BEGIN
  INSERT INTO uptime_checks (target, ok, status, ms, error)
  SELECT r.target, r.ok, r.status, r.ms, left(r.error, 300)
    FROM jsonb_to_recordset(p_results) AS r(target text, ok boolean, status integer, ms integer, error text);

  INSERT INTO uptime_incidents (target, error)
  SELECT r.target, left(r.error, 300)
    FROM jsonb_to_recordset(p_results) AS r(target text, ok boolean, error text)
   WHERE NOT r.ok
  ON CONFLICT (target) WHERE ended_at IS NULL DO NOTHING;

  UPDATE uptime_incidents i SET ended_at = now()
    FROM jsonb_to_recordset(p_results) AS r(target text, ok boolean)
   WHERE r.ok AND i.target = r.target AND i.ended_at IS NULL;

  RETURN QUERY
  SELECT i.id, i.target, CASE WHEN i.ended_at IS NULL THEN 'down' ELSE 'up' END, i.error, i.started_at, i.ended_at
    FROM uptime_incidents i
   WHERE (i.ended_at IS NULL AND i.down_alerted_at IS NULL)
      OR (i.ended_at IS NOT NULL AND i.down_alerted_at IS NOT NULL AND i.up_alerted_at IS NULL)
   ORDER BY i.id;
END;
$$;

CREATE OR REPLACE FUNCTION public.mark_uptime_alerted(p_id bigint, p_kind text)
RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE uptime_incidents SET
    down_alerted_at = CASE WHEN p_kind = 'down' THEN now() ELSE down_alerted_at END,
    up_alerted_at   = CASE WHEN p_kind = 'up'   THEN now() ELSE up_alerted_at END
  WHERE id = p_id;
$$;

-- --- 2. App errors -----------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.app_error_daily (
  day         date        NOT NULL,
  fingerprint text        NOT NULL,
  platform    text        NOT NULL CHECK (platform IN ('android', 'ios', 'web')),
  app_version text        NOT NULL DEFAULT '',
  kind        text        NOT NULL CHECK (kind IN ('render', 'uncaught', 'rejection', 'action')),
  name        text        NOT NULL DEFAULT '',
  message     text        NOT NULL DEFAULT '',
  stack       text        NOT NULL DEFAULT '',
  route       text        NOT NULL DEFAULT '',
  os          text,
  count       integer     NOT NULL DEFAULT 1,
  first_at    timestamptz NOT NULL DEFAULT now(),
  last_at     timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (day, fingerprint, platform, app_version)
);
ALTER TABLE public.app_error_daily ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.app_error_daily FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.app_error_daily TO service_role;

-- E-mails, tokens, ids and query strings out of free text.
CREATE OR REPLACE FUNCTION public.scrub_error_text(p_text text)
RETURNS text
LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(
           coalesce(p_text, ''),
           '[^\s@"''<>()]+@[^\s@"''<>()]+\.[A-Za-z]{2,}', '<email>', 'g'),
           'eyJ[A-Za-z0-9_-]{10,}(\.[A-Za-z0-9_-]+)*', '<token>', 'g'),
           '[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}', '<id>', 'g'),
           '[?#][^\s"'')]*=[^\s"'')]*', '', 'g'),
           '[A-Za-z0-9_]{32,}', '<token>', 'g');
$$;

CREATE OR REPLACE FUNCTION public.log_client_error(
  p_kind text, p_name text, p_message text, p_stack text, p_route text, p_platform text, p_version text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_day     date := (now() AT TIME ZONE 'Europe/Prague')::date;
  v_name    text := left(btrim(scrub_error_text(left(p_name, 200))), 80);
  v_message text;
  v_stack   text;
  v_route   text;
  v_version text := left(btrim(coalesce(p_version, '')), 20);
  v_ua      text;
  v_print   text;
BEGIN
  IF p_kind IS NULL OR p_kind NOT IN ('render', 'uncaught', 'rejection', 'action') THEN RETURN; END IF;
  IF p_platform IS NULL OR p_platform NOT IN ('android', 'ios', 'web') THEN RETURN; END IF;

  -- Numbers of 5+ digits (phones, personal numbers) go from the message.
  v_message := left(btrim(regexp_replace(scrub_error_text(left(p_message, 2000)), '\d{5,}', '<n>', 'g')), 500);
  IF v_name = '' AND v_message = '' THEN RETURN; END IF;

  -- Stack: code positions only ("file:line:column"), never the repeated message.
  SELECT left(coalesce(string_agg(btrim(l), E'\n' ORDER BY n), ''), 2000) INTO v_stack
    FROM (SELECT l, n FROM regexp_split_to_table(scrub_error_text(left(p_stack, 8000)), '\n') WITH ORDINALITY AS t(l, n)
           WHERE l ~ ':\d+:\d+\)?\s*$' ORDER BY n LIMIT 15) s;

  -- Path only, ids replaced.
  v_route := left(regexp_replace(scrub_error_text(split_part(split_part(left(coalesce(p_route, ''), 300), '?', 1), '#', 1)),
                                 '/\d+(?=/|$)', '/<n>', 'g'), 120);

  BEGIN
    v_ua := left(coalesce(nullif(current_setting('request.headers', true), '')::json->>'user-agent', ''), 400);
  EXCEPTION WHEN others THEN
    v_ua := '';
  END;

  -- The same error across builds: numbers and hashed file names don't count.
  v_print := left(encode(sha256(convert_to(concat_ws('|', p_kind, v_name,
               regexp_replace(regexp_replace(v_message, '-[A-Za-z0-9_-]{8}\.(js|css)', '.\1', 'g'), '\d+', '#', 'g')), 'UTF8')), 'hex'), 16);

  -- Flood guard: beyond 2 000 different rows a day, only known ones are counted.
  IF NOT EXISTS (SELECT 1 FROM app_error_daily
                  WHERE day = v_day AND fingerprint = v_print AND platform = p_platform AND app_version = v_version)
     AND (SELECT count(*) FROM app_error_daily WHERE day = v_day) >= 2000 THEN
    RETURN;
  END IF;

  INSERT INTO app_error_daily AS e (day, fingerprint, platform, app_version, kind, name, message, stack, route, os)
  VALUES (v_day, v_print, p_platform, v_version, p_kind, v_name, v_message, v_stack, v_route,
          substring(v_ua from '(Android [0-9]+|iPhone OS [0-9]+|CPU OS [0-9]+|Mac OS X [0-9]+|Windows NT [0-9.]+)'))
  ON CONFLICT (day, fingerprint, platform, app_version) DO UPDATE SET
    count   = least(e.count + 1, 100000),
    route   = EXCLUDED.route,
    os      = coalesce(EXCLUDED.os, e.os),
    last_at = now();
END;
$$;

-- --- 3. Security self-check ----------------------------------------------------------------
-- Each check lists what should not be there; an empty list = fine.
CREATE OR REPLACE FUNCTION public.ops_security_check()
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH fn AS (
    SELECT p.oid, p.proname, p.prosecdef, p.proconfig, p.oid::regprocedure::text AS sig
      FROM pg_proc p
     WHERE p.pronamespace = 'public'::regnamespace
       AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.classid = 'pg_proc'::regclass AND d.objid = p.oid AND d.deptype = 'e')
  ), rel AS (
    SELECT c.oid, c.relname, c.relkind, c.relrowsecurity, c.reloptions
      FROM pg_class c
     WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'p', 'v', 'm')
       AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.classid = 'pg_class'::regclass AND d.objid = c.oid AND d.deptype = 'e')
  ), checks(n, id, label, findings) AS (
    SELECT 1, 'anon_functions', 'Functions callable without signing in',
           (SELECT array_agg(sig ORDER BY sig) FROM fn
             WHERE has_function_privilege('anon', oid, 'EXECUTE')
               -- Public on purpose: docs/db-security.md.
               AND proname NOT IN ('billing_free_beta', 'log_app_open', 'log_client_error',
                                   'kiosk_pair', 'kiosk_info', 'kiosk_board', 'kiosk_clock'))
    UNION ALL
    SELECT 2, 'anon_tables', 'Tables open to signed-out callers',
           (SELECT array_agg(relname::text ORDER BY relname) FROM rel
             WHERE has_table_privilege('anon', oid, 'INSERT, UPDATE, DELETE, TRUNCATE')
                OR (relname <> 'app_updates' AND has_any_column_privilege('anon', oid, 'SELECT')))
    UNION ALL
    SELECT 3, 'rls_off', 'Tables without row-level security',
           (SELECT array_agg(relname::text ORDER BY relname) FROM rel WHERE relkind IN ('r', 'p') AND NOT relrowsecurity)
    UNION ALL
    SELECT 4, 'anon_policies', 'Row policies that apply to signed-out callers',
           (SELECT array_agg(tablename || ': ' || policyname ORDER BY tablename, policyname) FROM pg_policies
             WHERE schemaname = 'public' AND roles && ARRAY['anon', 'public']::name[]
               AND NOT (tablename = 'app_updates' AND cmd = 'SELECT'))
    UNION ALL
    SELECT 5, 'search_path', 'SECURITY DEFINER functions without a fixed search_path',
           (SELECT array_agg(sig ORDER BY sig) FROM fn
             WHERE prosecdef AND NOT EXISTS (SELECT 1 FROM unnest(proconfig) c WHERE c LIKE 'search_path=%'))
    UNION ALL
    SELECT 6, 'views', 'Views that bypass row-level security',
           (SELECT array_agg(relname::text ORDER BY relname) FROM rel
             WHERE relkind IN ('v', 'm') AND has_any_column_privilege('authenticated', oid, 'SELECT')
               AND NOT coalesce(reloptions && ARRAY['security_invoker=true', 'security_invoker=on'], false))
    UNION ALL
    SELECT 7, 'public_buckets', 'Public file buckets',
           (SELECT array_agg(id ORDER BY id) FROM storage.buckets WHERE public)
  )
  SELECT jsonb_build_object(
    'checked_at', now(),
    'ok', bool_and(findings IS NULL),
    'checks', jsonb_agg(jsonb_build_object('id', id, 'label', label, 'ok', findings IS NULL,
                                           'findings', to_jsonb(coalesce(findings, '{}'))) ORDER BY n))
  FROM checks;
$$;

-- --- 4. Everything in one answer (usage-export ?view=health) ---------------------------------
CREATE OR REPLACE FUNCTION public.ops_health(p_days integer DEFAULT 30)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_days  integer := least(greatest(coalesce(p_days, 30), 1), 90);
  v_today date := (now() AT TIME ZONE 'Europe/Prague')::date;
  v_from  date := v_today - (v_days - 1);
  v_since timestamptz := v_from::timestamp AT TIME ZONE 'Europe/Prague';
BEGIN
  RETURN jsonb_build_object(
    'generated_at', now(), 'from', v_from, 'to', v_today,
    'uptime', jsonb_build_object(
      'interval_minutes', 5,
      'targets', (
        SELECT coalesce(jsonb_agg(jsonb_build_object(
                 'target', l.target, 'up', o.id IS NULL, 'down_since', o.started_at,
                 'last_at', l.at, 'last_ms', l.ms, 'last_error', l.error, 'days', d.days) ORDER BY l.target), '[]')
          FROM (SELECT DISTINCT ON (target) * FROM uptime_checks WHERE at >= v_since ORDER BY target, at DESC, id DESC) l
          LEFT JOIN uptime_incidents o ON o.target = l.target AND o.ended_at IS NULL
          CROSS JOIN LATERAL (
            SELECT jsonb_agg(jsonb_build_object('day', x.day, 'checks', x.checks, 'failed', x.failed, 'avg_ms', x.avg_ms) ORDER BY x.day) AS days
              FROM (SELECT (c.at AT TIME ZONE 'Europe/Prague')::date AS day, count(*) AS checks,
                           count(*) FILTER (WHERE NOT c.ok) AS failed, round(avg(c.ms) FILTER (WHERE c.ok))::int AS avg_ms
                      FROM uptime_checks c WHERE c.target = l.target AND c.at >= v_since GROUP BY 1) x) d),
      'incidents', (
        SELECT coalesce(jsonb_agg(jsonb_build_object('target', i.target, 'started_at', i.started_at,
                 'ended_at', i.ended_at, 'error', i.error) ORDER BY i.started_at DESC), '[]')
          FROM (SELECT * FROM uptime_incidents WHERE ended_at IS NULL OR ended_at >= v_since
                 ORDER BY started_at DESC LIMIT 50) i)),
    'errors', jsonb_build_object(
      'days', (
        SELECT coalesce(jsonb_agg(jsonb_build_object('day', x.day, 'count', x.n) ORDER BY x.day), '[]')
          FROM (SELECT day, sum(count)::int AS n FROM app_error_daily WHERE day >= v_from GROUP BY day) x),
      'groups', (
        SELECT coalesce(jsonb_agg(to_jsonb(g) ORDER BY g.last_at DESC), '[]')
          FROM (SELECT fingerprint, kind, name,
                       (array_agg(message ORDER BY last_at DESC))[1] AS message,
                       (array_agg(stack ORDER BY last_at DESC))[1] AS stack,
                       (array_agg(route ORDER BY last_at DESC))[1] AS route,
                       array_agg(DISTINCT platform) AS platforms,
                       array_agg(DISTINCT app_version) AS versions,
                       array_agg(DISTINCT os) FILTER (WHERE os IS NOT NULL) AS systems,
                       sum(count)::int AS count, min(first_at) AS first_at, max(last_at) AS last_at
                  FROM app_error_daily WHERE day >= v_from
                 GROUP BY fingerprint, kind, name
                 ORDER BY max(last_at) DESC LIMIT 100) g)),
    'jobs', (
      SELECT coalesce(jsonb_agg(jsonb_build_object('name', j.jobname, 'schedule', j.schedule, 'active', j.active,
               'last_at', r.start_time, 'last_status', r.status, 'failed_24h', f.n) ORDER BY j.jobname), '[]')
        FROM cron.job j
        LEFT JOIN LATERAL (SELECT start_time, status FROM cron.job_run_details d
                            WHERE d.jobid = j.jobid ORDER BY d.runid DESC LIMIT 1) r ON true
        CROSS JOIN LATERAL (SELECT count(*)::int AS n FROM cron.job_run_details d
                             WHERE d.jobid = j.jobid AND d.status = 'failed' AND d.start_time > now() - interval '24 hours') f),
    'security', ops_security_check());
END;
$$;

-- --- 5. Schedules --------------------------------------------------------------------------
-- Uses the same two Vault secrets as billing-emails (project_url, service_role_key).
CREATE OR REPLACE FUNCTION public.site_monitor_tick()
RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_url text;
  v_key text;
BEGIN
  SELECT decrypted_secret INTO v_url FROM vault.decrypted_secrets WHERE name = 'project_url' LIMIT 1;
  SELECT decrypted_secret INTO v_key FROM vault.decrypted_secrets WHERE name = 'service_role_key' LIMIT 1;
  IF COALESCE(v_url, '') = '' OR COALESCE(v_key, '') = '' THEN
    RAISE LOG 'site_monitor_tick: Vault secrets project_url / service_role_key are not set; nothing checked';
    RETURN NULL;
  END IF;
  RETURN net.http_post(
    url := rtrim(v_url, '/') || '/functions/v1/site-monitor',
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_key),
    body := jsonb_build_object('source', 'cron'),
    timeout_milliseconds := 120000
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.ops_cleanup()
RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  DELETE FROM uptime_checks    WHERE at < now() - interval '90 days';
  DELETE FROM uptime_incidents WHERE ended_at < now() - interval '90 days';
  DELETE FROM app_error_daily  WHERE day < current_date - 90;
  -- pg_cron never trims its own run history.
  DELETE FROM cron.job_run_details WHERE end_time < now() - interval '30 days';
$$;

-- --- 6. Grants -----------------------------------------------------------------------------
REVOKE ALL ON FUNCTION
  public.record_uptime(jsonb), public.mark_uptime_alerted(bigint, text), public.scrub_error_text(text),
  public.log_client_error(text, text, text, text, text, text, text), public.ops_security_check(),
  public.ops_health(integer), public.site_monitor_tick(), public.ops_cleanup()
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION
  public.record_uptime(jsonb), public.mark_uptime_alerted(bigint, text), public.scrub_error_text(text),
  public.ops_security_check(), public.ops_health(integer), public.site_monitor_tick(), public.ops_cleanup()
  TO service_role;
-- Public on purpose (docs/db-security.md): the app can crash before anyone signs in.
GRANT EXECUTE ON FUNCTION public.log_client_error(text, text, text, text, text, text, text) TO anon, authenticated, service_role;

DO $do$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'site-monitor') THEN PERFORM cron.unschedule('site-monitor'); END IF;
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'ops-cleanup') THEN PERFORM cron.unschedule('ops-cleanup'); END IF;
END
$do$;
SELECT cron.schedule('site-monitor', '*/5 * * * *', 'SELECT public.site_monitor_tick();');
SELECT cron.schedule('ops-cleanup', '23 3 * * *', 'SELECT public.ops_cleanup();');
