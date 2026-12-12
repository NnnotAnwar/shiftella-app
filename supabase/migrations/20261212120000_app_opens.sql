-- =============================================================================
-- APP OPENS — anonymous daily count of app opens (platform Superadmin view)
-- -----------------------------------------------------------------------------
-- How many devices open the app, per day and platform: the mobile app on every
-- open, the web app only while signed in (the public website is not counted).
--
-- Privacy by design (Privacy Policy → "App opens"):
--   • Nothing is stored on the device: no ID, cookie or localStorage key.
--   • A device is recognised only within one day: visitor = SHA-256(daily random
--     salt ‖ IP ‖ user agent). The IP and user agent themselves are never
--     stored. Yesterday's salt is deleted on the first open of a new day, so
--     old hashes can't be recomputed or linked across days.
--   • No user id is stored, only whether the open was signed in.
--   • Rows older than 400 days (~13 months) are deleted.
--
-- • log_app_open(platform, version) — called by the app (anon too: the mobile
--   app counts opens before sign-in). Public on purpose (docs/db-security.md).
--   IP, user agent and country come from the request headers, not the client.
--   One row per (day, visitor, platform); repeat opens bump `opens`.
--   Flood guard: at most 20 000 new devices per day, `opens` capped.
-- • Read: the platform Superadmin only (RLS), every column except `visitor`.
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.app_open_daily (
  day         date        NOT NULL,
  visitor     text        NOT NULL,
  platform    text        NOT NULL CHECK (platform IN ('android', 'ios', 'web')),
  app_version text,
  os          text,
  country     text,
  signed_in   boolean     NOT NULL DEFAULT false,
  opens       integer     NOT NULL DEFAULT 1,
  first_at    timestamptz NOT NULL DEFAULT now(),
  last_at     timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (day, visitor, platform)
);
ALTER TABLE public.app_open_daily ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS app_open_daily_select ON public.app_open_daily;
CREATE POLICY app_open_daily_select ON public.app_open_daily FOR SELECT TO authenticated
  USING ((SELECT public.is_superadmin()));

REVOKE ALL ON public.app_open_daily FROM PUBLIC, anon, authenticated;
-- No `visitor`: the hash is only for de-duplication, never shown.
GRANT SELECT (day, platform, app_version, os, country, signed_in, opens, first_at, last_at)
  ON public.app_open_daily TO authenticated;
GRANT ALL ON public.app_open_daily TO service_role;

-- Today's salt only (older ones are deleted). Nobody but the function reads it.
CREATE TABLE IF NOT EXISTS public.app_open_salt (
  day  date PRIMARY KEY,
  salt text NOT NULL DEFAULT (gen_random_uuid()::text || gen_random_uuid()::text)
);
ALTER TABLE public.app_open_salt ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.app_open_salt FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.app_open_salt TO service_role;

CREATE OR REPLACE FUNCTION public.log_app_open(p_platform text, p_version text DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_headers json;
  v_ip      text;
  v_ua      text;
  v_day     date := (now() AT TIME ZONE 'Europe/Prague')::date;
  v_salt    text;
  v_visitor text;
BEGIN
  IF p_platform IS NULL OR p_platform NOT IN ('android', 'ios', 'web') THEN RETURN; END IF;

  BEGIN
    v_headers := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::json;
  EXCEPTION WHEN others THEN
    v_headers := '{}'::json;
  END;
  v_ip := coalesce(nullif(v_headers->>'cf-connecting-ip', ''),
                   nullif(btrim(split_part(v_headers->>'x-forwarded-for', ',', 1)), ''), '');
  v_ua := left(coalesce(v_headers->>'user-agent', ''), 400);

  SELECT salt INTO v_salt FROM public.app_open_salt WHERE day = v_day;
  IF v_salt IS NULL THEN
    -- First open of the day: new salt, forget yesterday's, trim old counts.
    INSERT INTO public.app_open_salt (day) VALUES (v_day) ON CONFLICT (day) DO NOTHING;
    SELECT salt INTO v_salt FROM public.app_open_salt WHERE day = v_day;
    DELETE FROM public.app_open_salt WHERE day < v_day;
    DELETE FROM public.app_open_daily WHERE day < v_day - 400;
  END IF;

  v_visitor := encode(sha256(convert_to(v_salt || '|' || v_ip || '|' || v_ua, 'UTF8')), 'hex');

  -- Flood guard: a new device beyond the daily cap is ignored.
  IF NOT EXISTS (SELECT 1 FROM public.app_open_daily
                  WHERE day = v_day AND visitor = v_visitor AND platform = p_platform)
     AND (SELECT count(*) FROM public.app_open_daily WHERE day = v_day) >= 20000 THEN
    RETURN;
  END IF;

  INSERT INTO public.app_open_daily (day, visitor, platform, app_version, os, country, signed_in)
  VALUES (
    v_day, v_visitor, p_platform,
    nullif(left(btrim(coalesce(p_version, '')), 20), ''),
    substring(v_ua from '(Android [0-9]+|iPhone OS [0-9]+|CPU OS [0-9]+|Mac OS X [0-9]+|Windows NT [0-9.]+)'),
    nullif(upper(left(coalesce(v_headers->>'cf-ipcountry', ''), 2)), ''),
    auth.uid() IS NOT NULL)
  ON CONFLICT (day, visitor, platform) DO UPDATE SET
    opens       = least(public.app_open_daily.opens + 1, 10000),
    app_version = coalesce(EXCLUDED.app_version, public.app_open_daily.app_version),
    signed_in   = public.app_open_daily.signed_in OR EXCLUDED.signed_in,
    last_at     = now();
END;
$$;

-- Public on purpose (docs/db-security.md): the mobile app counts opens before sign-in.
REVOKE ALL ON FUNCTION public.log_app_open(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.log_app_open(text, text) TO anon, authenticated, service_role;
