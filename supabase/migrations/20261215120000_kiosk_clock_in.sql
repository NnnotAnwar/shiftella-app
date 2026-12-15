-- =============================================================================
-- KIOSK CLOCK-IN — a shared tablet at the venue entrance
-- -----------------------------------------------------------------------------
-- Employees clock in / out on a tablet without their own phone: tap your name,
-- type your kiosk PIN.
--
-- 1. kiosk_devices — a tablet paired to ONE location. The manager never signs
--    in on the tablet:
--      • on their own phone / computer, someone holding the Locations "change"
--        permission (has_permission('locations','write') — the same check as
--        editing a location; the owner can delegate it via Roles) calls
--        kiosk_create(location, label): a pending device + a one-time pairing
--        code (8 characters, valid 10 minutes, single use, stored as SHA-256);
--      • on the tablet, /kiosk?code=… (QR) or typing the code calls the anon
--        kiosk_pair(code): it activates the device and returns a long random
--        device token ONCE (only its SHA-256 hash is stored). Wrong codes are
--        rate-limited per IP (login_attempts, key kiosk:<ip hash>: 10 per 15 min).
--    Revoking (kiosk_revoke) stops a device immediately.
-- 2. member_kiosk_pin — each member's 4–6 digit PIN as a bcrypt hash
--    (pgcrypto crypt/gen_salt('bf')). Set by the member (set_kiosk_pin),
--    cleared by the member or by someone holding Team "change"
--    (has_permission('members','write')) who out-ranks them (clear_kiosk_pin).
--    Nobody reads a hash from the client; only "has a PIN" is exposed.
-- 3. kiosk_pair() / kiosk_info() / kiosk_board() / kiosk_clock() are PUBLIC
--    ON PURPOSE (anon): the tablet has no signed-in user. Their only
--    credentials are the one-time code, then the device token (256 random
--    bits). See docs/db-security.md. What they reveal is kept to the kiosk's
--    needs: first name + last initial, "has a PIN", and — only while the
--    device's show_board is on (default) — who is at work at this location
--    since when and today's PUBLISHED rota there (times + arrived / late).
--    No emails, wages, notes or other screens.
--    kiosk_clock() clocks in if the member has no open shift, else clocks the
--    open one out. It writes `shifts` like the app does (server time; the
--    Activity Log entry is made by audit_clock() exactly as for an app clock,
--    with the kiosk's label added) and stamps clock_source = 'kiosk' plus the
--    device id. It is a SECURITY DEFINER write, so the venue-network trigger
--    of 20261215110000 (members' own writes only) skips it; the kiosk does
--    its own network check instead (below).
-- 3b. Venue-network binding (needs 20261215110000_venue_network_clock_in):
--    when the kiosk's location has the network check on (and a saved network),
--    kiosk_info / kiosk_board / kiosk_clock answer { error: 'network_required' }
--    to requests from anywhere else — a token copied off the tablet is useless
--    away from the venue. The person exemptions of that check don't apply to
--    tablets. kiosk_pair is NOT bound (a manager may pair at home). Each call
--    records last_seen_at / last_seen_on_site / last_off_site_at (never the
--    IP) so the manager's list can warn about off-site use; kiosk clocks fill
--    shifts.clock_in_on_site / clock_out_on_site like app clocks.
-- 4. Brute force: 5 wrong PINs for a member within 15 min on one device lock
--    that member at that device for 15 min; 20 wrong PINs on a device within
--    15 min lock all PIN entry there for 15 min; more than 30 clock attempts a
--    minute are refused. Only counters are kept — never a PIN. "No PIN set"
--    and "wrong PIN" give the same answer.
-- 5. shifts.clock_source ('app' | 'kiosk' | 'manager') + shifts.kiosk_device_id.
--    Can't be forged: every direct PostgREST write (current_user =
--    'authenticated') inserts 'app' with no device and keeps both on update;
--    only kiosk_clock sets 'kiosk', and a shift written for someone else by a
--    SECURITY DEFINER admin RPC becomes 'manager'.
-- 6. Plan: Team+ (same as timesheets) — kiosk_create raises PLAN_FEATURE:timesheets,
--    the kiosk answers { error: 'plan' }.
-- =============================================================================

-- --- Tables ----------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.kiosk_devices (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id   uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  location_id       uuid NOT NULL REFERENCES public.locations(id) ON DELETE CASCADE,
  label             text NOT NULL CHECK (char_length(btrim(label)) BETWEEN 1 AND 60),
  -- NULL until the tablet pairs with the one-time code.
  token_hash        text UNIQUE CHECK (token_hash ~ '^[a-f0-9]{64}$'),
  pair_code_hash    text UNIQUE CHECK (pair_code_hash ~ '^[a-f0-9]{64}$'),
  pair_code_expires_at timestamptz,
  paired_at         timestamptz,
  -- "Show who is at work": live status on the name tiles + today's rota.
  show_board        boolean NOT NULL DEFAULT true,
  created_by        uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at        timestamptz NOT NULL DEFAULT now(),
  last_seen_at      timestamptz,
  -- Venue-network binding (see _kiosk_on_site): was the last call from one of
  -- the location's saved networks? NULL = the location doesn't check. The raw
  -- IP is never stored.
  last_seen_on_site boolean,
  last_off_site_at  timestamptz,
  revoked_at        timestamptz,
  revoked_by        uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  -- Rate limits (counters only).
  rl_window_start   timestamptz NOT NULL DEFAULT now(),
  rl_count          integer NOT NULL DEFAULT 0,
  fail_window_start timestamptz NOT NULL DEFAULT now(),
  fail_count        integer NOT NULL DEFAULT 0,
  locked_until      timestamptz
);
CREATE INDEX IF NOT EXISTS kiosk_devices_org_idx ON public.kiosk_devices (organization_id);
CREATE INDEX IF NOT EXISTS kiosk_devices_location_idx ON public.kiosk_devices (location_id);
CREATE INDEX IF NOT EXISTS kiosk_devices_created_by_idx ON public.kiosk_devices (created_by);
CREATE INDEX IF NOT EXISTS kiosk_devices_revoked_by_idx ON public.kiosk_devices (revoked_by);

CREATE TABLE IF NOT EXISTS public.member_kiosk_pin (
  user_id         uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  pin_hash        text NOT NULL,
  updated_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS member_kiosk_pin_org_idx ON public.member_kiosk_pin (organization_id);

CREATE TABLE IF NOT EXISTS public.kiosk_pin_attempts (
  device_id    uuid NOT NULL REFERENCES public.kiosk_devices(id) ON DELETE CASCADE,
  user_id      uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  fails        integer NOT NULL DEFAULT 0,
  window_start timestamptz NOT NULL DEFAULT now(),
  locked_until timestamptz,
  PRIMARY KEY (device_id, user_id)
);
CREATE INDEX IF NOT EXISTS kiosk_pin_attempts_user_idx ON public.kiosk_pin_attempts (user_id);

-- All three: RLS on, no policies, no grants — reachable only through the
-- SECURITY DEFINER functions below (and the service role).
ALTER TABLE public.kiosk_devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.member_kiosk_pin ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kiosk_pin_attempts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.kiosk_devices FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.member_kiosk_pin FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.kiosk_pin_attempts FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.kiosk_devices TO service_role;
GRANT ALL ON public.member_kiosk_pin TO service_role;
GRANT ALL ON public.kiosk_pin_attempts TO service_role;

-- --- shifts: how the shift was clocked --------------------------------------------
ALTER TABLE public.shifts ADD COLUMN IF NOT EXISTS clock_source text NOT NULL DEFAULT 'app';
ALTER TABLE public.shifts DROP CONSTRAINT IF EXISTS shifts_clock_source_check;
ALTER TABLE public.shifts ADD CONSTRAINT shifts_clock_source_check CHECK (clock_source IN ('app', 'kiosk', 'manager'));
ALTER TABLE public.shifts ADD COLUMN IF NOT EXISTS kiosk_device_id uuid REFERENCES public.kiosk_devices(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS shifts_kiosk_device_idx ON public.shifts (kiosk_device_id);
COMMENT ON COLUMN public.shifts.clock_source IS
  'How the shift was started: app (own phone), kiosk (shared tablet, see kiosk_clock), manager (created for someone else).';

-- clock_source can't be forged: any direct PostgREST write (current_user =
-- 'authenticated') inserts as 'app' with no device and never changes the source
-- on update. Only SECURITY DEFINER RPCs set 'kiosk' (kiosk_clock) or 'manager'
-- (admin_create_shift & co., detected below as "written for someone else").
CREATE OR REPLACE FUNCTION public.shifts_clock_source() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF current_user = 'authenticated' THEN
    IF TG_OP = 'INSERT' THEN
      NEW.kiosk_device_id := NULL;
      NEW.clock_source := 'app';
    ELSE
      NEW.clock_source := OLD.clock_source;
      NEW.kiosk_device_id := OLD.kiosk_device_id;
    END IF;
    RETURN NEW;
  END IF;
  -- SECURITY DEFINER RPCs: admin_create_shift for someone else → 'manager';
  -- kiosk_clock sets 'kiosk' itself.
  IF TG_OP = 'INSERT' AND COALESCE(NEW.clock_source, 'app') = 'app'
     AND auth.uid() IS NOT NULL AND auth.uid() <> NEW.user_id THEN
    NEW.clock_source := 'manager';
  END IF;
  NEW.clock_source := COALESCE(NEW.clock_source, 'app');
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.shifts_clock_source() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS shifts_clock_source ON public.shifts;
CREATE TRIGGER shifts_clock_source BEFORE INSERT OR UPDATE ON public.shifts
  FOR EACH ROW EXECUTE FUNCTION public.shifts_clock_source();

-- --- Helpers (internal) -------------------------------------------------------------
CREATE OR REPLACE FUNCTION public._kiosk_token_hash(p_token text) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT encode(sha256(convert_to(COALESCE(p_token, ''), 'UTF8')), 'hex')
$$;
REVOKE ALL ON FUNCTION public._kiosk_token_hash(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._kiosk_token_hash(text) TO service_role;

-- The kiosk's short name for a member: "Jana N."
CREATE OR REPLACE FUNCTION public._kiosk_name(p_first text, p_last text, p_username text) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT CASE
    WHEN NULLIF(btrim(p_first), '') IS NOT NULL
      THEN btrim(p_first) || COALESCE(' ' || upper(left(NULLIF(btrim(p_last), ''), 1)) || '.', '')
    WHEN NULLIF(btrim(p_last), '') IS NOT NULL THEN btrim(p_last)
    ELSE split_part(COALESCE(p_username, '?'), '@', 1)
  END
$$;
REVOKE ALL ON FUNCTION public._kiosk_name(text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._kiosk_name(text, text, text) TO service_role;

-- --- Pairing --------------------------------------------------------------------------
-- A fresh one-time code: 8 characters without look-alikes (no 0/O, 1/I/L).
CREATE OR REPLACE FUNCTION public._kiosk_new_code() RETURNS text
LANGUAGE plpgsql VOLATILE SET search_path = public AS $$
DECLARE
  c_abc   constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  v_bytes bytea := extensions.gen_random_bytes(8);
  v_code  text := '';
BEGIN
  FOR i IN 0 .. 7 LOOP
    v_code := v_code || substr(c_abc, (get_byte(v_bytes, i) % length(c_abc)) + 1, 1);
  END LOOP;
  RETURN v_code;
END;
$$;
REVOKE ALL ON FUNCTION public._kiosk_new_code() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._kiosk_new_code() TO service_role;

-- "abcd-2345 " → "ABCD2345" (what people type, or what the QR link carries).
CREATE OR REPLACE FUNCTION public._kiosk_code_norm(p_code text) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT upper(regexp_replace(COALESCE(p_code, ''), '[^A-Za-z0-9]', '', 'g'))
$$;
REVOKE ALL ON FUNCTION public._kiosk_code_norm(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._kiosk_code_norm(text) TO service_role;

-- Managers, on their own device: a pending kiosk + its one-time code.
-- Returns { id, code, expires_at }. The code is shown once and stored hashed.
-- Venue-network binding, reusing the helpers of 20261215110000_venue_network_clock_in:
-- NULL  = this location doesn't check its network (check off or no saved network);
-- true  = the request comes from one of the location's saved networks;
-- false = it doesn't (or the address couldn't be read).
-- The per-person exemptions of that check are for people's phones, not for a
-- tablet, so they never apply here.
CREATE OR REPLACE FUNCTION public._kiosk_on_site(p_location uuid) RETURNS boolean
LANGUAGE plpgsql STABLE SET search_path = public AS $$
DECLARE
  v_ip inet;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.location_settings WHERE location_id = p_location AND network_check)
     OR NOT EXISTS (SELECT 1 FROM public.location_networks WHERE location_id = p_location) THEN
    RETURN NULL;
  END IF;
  v_ip := public.venue_ip_network(public.request_client_ip());
  RETURN v_ip IS NOT NULL
     AND EXISTS (SELECT 1 FROM public.location_networks WHERE location_id = p_location AND network = v_ip);
END;
$$;
REVOKE ALL ON FUNCTION public._kiosk_on_site(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._kiosk_on_site(uuid) TO service_role;

-- Record that the tablet called in, and from where (on / off the venue network).
CREATE OR REPLACE FUNCTION public._kiosk_seen(p_device uuid, p_on_site boolean) RETURNS void
LANGUAGE sql SET search_path = public AS $$
  UPDATE public.kiosk_devices
     SET last_seen_at = now(),
         last_seen_on_site = p_on_site,
         last_off_site_at = CASE WHEN p_on_site = false THEN now() ELSE last_off_site_at END
   WHERE id = p_device;
$$;
REVOKE ALL ON FUNCTION public._kiosk_seen(uuid, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._kiosk_seen(uuid, boolean) TO service_role;

CREATE OR REPLACE FUNCTION public.kiosk_create(p_location uuid, p_label text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_me    uuid := auth.uid();
  v_org   uuid := public.get_my_org_id();
  v_loc   public.locations%ROWTYPE;
  v_code  text := public._kiosk_new_code();
  v_exp   timestamptz := now() + interval '10 minutes';
  v_id    uuid;
  v_label text;
BEGIN
  IF v_me IS NULL THEN
    RAISE EXCEPTION 'Not signed in.' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF NOT public.has_permission('locations', 'write') THEN
    RAISE EXCEPTION 'You are not allowed to manage locations.' USING ERRCODE = 'insufficient_privilege';
  END IF;
  SELECT * INTO v_loc FROM public.locations WHERE id = p_location;
  IF NOT FOUND OR v_loc.organization_id IS DISTINCT FROM v_org OR v_loc.archived_at IS NOT NULL THEN
    RAISE EXCEPTION 'Location not found.' USING ERRCODE = 'no_data_found';
  END IF;
  PERFORM public.require_plan_feature(v_org, 'timesheets');
  IF (SELECT count(*) FROM public.kiosk_devices WHERE organization_id = v_org AND revoked_at IS NULL) >= 20 THEN
    RAISE EXCEPTION 'Too many kiosk devices — remove one first.' USING ERRCODE = 'check_violation';
  END IF;

  v_label := left(COALESCE(NULLIF(btrim(p_label), ''), v_loc.name), 60);
  INSERT INTO public.kiosk_devices (organization_id, location_id, label, pair_code_hash, pair_code_expires_at, created_by)
  VALUES (v_org, p_location, v_label, public._kiosk_token_hash(v_code), v_exp, v_me)
  RETURNING id INTO v_id;

  PERFORM public._audit(v_org, 'kiosk_paired', NULL,
    jsonb_build_object('location_name', v_loc.name, 'kiosk', v_label));
  RETURN jsonb_build_object('id', v_id, 'code', v_code, 'expires_at', v_exp);
END;
$$;

-- A new code for a kiosk that hasn't paired yet (the first one expired).
CREATE OR REPLACE FUNCTION public.kiosk_new_code(p_device uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_code text := public._kiosk_new_code();
  v_exp  timestamptz := now() + interval '10 minutes';
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_permission('locations', 'write') THEN
    RAISE EXCEPTION 'You are not allowed to manage locations.' USING ERRCODE = 'insufficient_privilege';
  END IF;
  UPDATE public.kiosk_devices
     SET pair_code_hash = public._kiosk_token_hash(v_code), pair_code_expires_at = v_exp
   WHERE id = p_device AND organization_id = public.get_my_org_id()
     AND revoked_at IS NULL AND paired_at IS NULL;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Device not found.' USING ERRCODE = 'no_data_found';
  END IF;
  RETURN jsonb_build_object('id', p_device, 'code', v_code, 'expires_at', v_exp);
END;
$$;

-- The tablet (anon): trade the one-time code for the device token.
-- { ok: true, token, label, location } | { ok: false, error: 'invalid' | 'rate_limited' }.
-- Never raises for a wrong code, so the attempt counter is kept.
CREATE OR REPLACE FUNCTION public.kiosk_pair(p_code text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  -- request_client_ip() prefers cf-connecting-ip, which a client can't forge
  -- (the first x-forwarded-for hop can be, and would reset the limit).
  v_ip      text := coalesce(host(public.request_client_ip()), 'unknown');
  v_key     text := 'kiosk:' || encode(sha256(convert_to(v_ip, 'UTF8')), 'hex');
  v_code    text := public._kiosk_code_norm(p_code);
  v_dev     public.kiosk_devices%ROWTYPE;
  v_token   text;
BEGIN
  IF public.login_locked(ARRAY[v_key]) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'rate_limited');
  END IF;
  SELECT * INTO v_dev FROM public.kiosk_devices
   WHERE length(v_code) = 8 AND pair_code_hash = public._kiosk_token_hash(v_code)
     AND pair_code_expires_at > now() AND revoked_at IS NULL AND paired_at IS NULL
   FOR UPDATE;
  IF NOT FOUND THEN
    PERFORM public.login_failed(ARRAY[v_key], ARRAY[10]);
    RETURN jsonb_build_object('ok', false, 'error', 'invalid');
  END IF;

  v_token := encode(extensions.gen_random_bytes(32), 'hex');
  UPDATE public.kiosk_devices
     SET token_hash = public._kiosk_token_hash(v_token), paired_at = now(), last_seen_at = now(),
         pair_code_hash = NULL, pair_code_expires_at = NULL
   WHERE id = v_dev.id;
  RETURN jsonb_build_object('ok', true, 'token', v_token, 'label', v_dev.label,
                            'location', public._loc_name(v_dev.location_id));
END;
$$;

-- Active devices of the caller's organization (optionally one location). No hashes.
CREATE OR REPLACE FUNCTION public.kiosk_devices_list(p_location uuid DEFAULT NULL)
RETURNS TABLE (id uuid, location_id uuid, location_name text, label text, created_at timestamptz,
               created_by_name text, paired_at timestamptz, last_seen_at timestamptz, code_expires_at timestamptz,
               show_board boolean, last_seen_on_site boolean, last_off_site_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_permission('locations', 'write') THEN
    RAISE EXCEPTION 'You are not allowed to manage locations.' USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN QUERY
    SELECT d.id, d.location_id, l.name, d.label, d.created_at, public._display_name(d.created_by),
           d.paired_at, d.last_seen_at, d.pair_code_expires_at, d.show_board,
           d.last_seen_on_site, d.last_off_site_at
      FROM public.kiosk_devices d
      JOIN public.locations l ON l.id = d.location_id
     WHERE d.organization_id = public.get_my_org_id()
       AND d.revoked_at IS NULL
       AND (p_location IS NULL OR d.location_id = p_location)
     ORDER BY d.created_at DESC;
END;
$$;

CREATE OR REPLACE FUNCTION public.kiosk_revoke(p_device uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_dev public.kiosk_devices%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_permission('locations', 'write') THEN
    RAISE EXCEPTION 'You are not allowed to manage locations.' USING ERRCODE = 'insufficient_privilege';
  END IF;
  SELECT * INTO v_dev FROM public.kiosk_devices WHERE id = p_device AND organization_id = public.get_my_org_id();
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Device not found.' USING ERRCODE = 'no_data_found';
  END IF;
  IF v_dev.revoked_at IS NOT NULL THEN RETURN; END IF;
  UPDATE public.kiosk_devices
     SET revoked_at = now(), revoked_by = auth.uid(), pair_code_hash = NULL, pair_code_expires_at = NULL
   WHERE id = p_device;
  PERFORM public._audit(v_dev.organization_id, 'kiosk_revoked', NULL,
    jsonb_build_object('location_name', public._loc_name(v_dev.location_id), 'kiosk', v_dev.label));
END;
$$;

-- Per device: show who is at work (live tiles + today's rota) or names only.
CREATE OR REPLACE FUNCTION public.kiosk_set_show_board(p_device uuid, p_on boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_permission('locations', 'write') THEN
    RAISE EXCEPTION 'You are not allowed to manage locations.' USING ERRCODE = 'insufficient_privilege';
  END IF;
  UPDATE public.kiosk_devices SET show_board = COALESCE(p_on, true)
   WHERE id = p_device AND organization_id = public.get_my_org_id() AND revoked_at IS NULL;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Device not found.' USING ERRCODE = 'no_data_found';
  END IF;
END;
$$;

-- --- PINs (members) -------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_kiosk_pin(p_pin text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_me  uuid := auth.uid();
  v_org uuid;
BEGIN
  IF v_me IS NULL THEN
    RAISE EXCEPTION 'Not signed in.' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF p_pin IS NULL OR p_pin !~ '^[0-9]{4,6}$' THEN
    RAISE EXCEPTION 'The PIN must be 4 to 6 digits.' USING ERRCODE = 'check_violation';
  END IF;
  SELECT organization_id INTO v_org FROM public.profiles WHERE id = v_me;
  IF v_org IS NULL THEN
    RAISE EXCEPTION 'No organization.' USING ERRCODE = 'insufficient_privilege';
  END IF;
  INSERT INTO public.member_kiosk_pin (user_id, organization_id, pin_hash, updated_at)
  VALUES (v_me, v_org, extensions.crypt(p_pin, extensions.gen_salt('bf', 8)), now())
  ON CONFLICT (user_id) DO UPDATE
    SET pin_hash = EXCLUDED.pin_hash, organization_id = EXCLUDED.organization_id, updated_at = now();
  -- A fresh PIN lifts the member's lockouts.
  DELETE FROM public.kiosk_pin_attempts WHERE user_id = v_me;
END;
$$;

-- Self, or Team "change" over a member below you in the same organization.
CREATE OR REPLACE FUNCTION public.clear_kiosk_pin(p_user uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_me     uuid := auth.uid();
  v_target public.profiles%ROWTYPE;
BEGIN
  IF v_me IS NULL THEN
    RAISE EXCEPTION 'Not signed in.' USING ERRCODE = 'insufficient_privilege';
  END IF;
  SELECT * INTO v_target FROM public.profiles WHERE id = p_user;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Member not found.' USING ERRCODE = 'no_data_found';
  END IF;
  IF p_user <> v_me AND NOT public.is_superadmin() AND NOT (
       public.has_permission('members', 'write')
       AND v_target.organization_id = public.get_my_org_id()
       AND public.profile_rank(p_user) < public.my_role_rank()) THEN
    RAISE EXCEPTION 'You are not allowed to reset this PIN.' USING ERRCODE = 'insufficient_privilege';
  END IF;
  DELETE FROM public.member_kiosk_pin WHERE user_id = p_user;
  DELETE FROM public.kiosk_pin_attempts WHERE user_id = p_user;
  IF p_user <> v_me THEN
    PERFORM public._audit(v_target.organization_id, 'kiosk_pin_reset', p_user, '{}'::jsonb);
  END IF;
END;
$$;

-- Has the member set a PIN? Self, or Team "view" in the same organization.
CREATE OR REPLACE FUNCTION public.kiosk_pin_status(p_user uuid)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL THEN RETURN false; END IF;
  IF p_user <> auth.uid() AND NOT public.is_superadmin() AND NOT (
       public.has_permission('members', 'read')
       AND EXISTS (SELECT 1 FROM public.profiles WHERE id = p_user AND organization_id = public.get_my_org_id())) THEN
    RETURN false;
  END IF;
  RETURN EXISTS (SELECT 1 FROM public.member_kiosk_pin WHERE user_id = p_user);
END;
$$;

-- --- The kiosk (anon; the device token is the credential) -----------------------------
-- What the tablet shows: its location and the people who clock there.
-- { ok, device: {id,label,show_board}, location, organization, members: [{id,name,has_pin}] }
-- or { ok: false, error: 'unpaired' | 'plan' }.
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
  IF NOT public.plan_has_feature(public.org_plan(v_dev.organization_id), 'timesheets') THEN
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
               'has_pin', EXISTS (SELECT 1 FROM public.member_kiosk_pin k WHERE k.user_id = p.id))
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

-- Who is at work here, and today's published rota for this location.
-- { ok, show_board: false } when the device hides it; else
-- { ok, show_board: true, present: [{id, since}],
--   today: [{user_id, name, starts_at, ends_at, arrived_at, status}] }
-- status: arrived | late (no clock-in 5 min after the start) | upcoming.
-- "Today" is the location's calendar day (location_settings.timezone).
CREATE OR REPLACE FUNCTION public.kiosk_board(p_token text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_dev   public.kiosk_devices%ROWTYPE;
  v_on    boolean;
  v_tz    text;
  v_from  timestamptz;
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

  SELECT COALESCE((SELECT timezone FROM public.location_settings WHERE location_id = v_dev.location_id), 'Europe/Prague')
    INTO v_tz;
  v_from := (date_trunc('day', now() AT TIME ZONE v_tz)) AT TIME ZONE v_tz;

  RETURN jsonb_build_object(
    'ok', true,
    'show_board', true,
    'present', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('id', s.user_id, 'since', s.started_at) ORDER BY s.started_at)
        FROM public.shifts s
        JOIN public.profiles p ON p.id = s.user_id AND p.organization_id = v_dev.organization_id
       WHERE s.location_id = v_dev.location_id AND s.ended_at IS NULL
    ), '[]'::jsonb),
    'today', COALESCE((
      SELECT jsonb_agg(row ORDER BY row->>'starts_at', row->>'name')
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
             AND ss.location_id = v_dev.location_id
             AND ss.published
             AND ss.starts_at >= v_from AND ss.starts_at < v_from + interval '1 day'
        ) x
    ), '[]'::jsonb));
END;
$$;

-- Clock a member in or out. Never raises for a bad PIN (the attempt counters
-- must be saved); answers { ok: false, error } instead:
--   unpaired | plan | rate_limited | device_locked | locked (+ locked_until) |
--   wrong_pin | not_member | too_soon (a second tap within 2 min of clocking in)
-- Success: { ok: true, action: 'in' | 'out', name, at, started_at, worked_minutes }.
CREATE OR REPLACE FUNCTION public.kiosk_clock(p_token text, p_user uuid, p_pin text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_dev     public.kiosk_devices%ROWTYPE;
  v_loc     public.locations%ROWTYPE;
  v_member  public.profiles%ROWTYPE;
  v_hash    text;
  v_att     public.kiosk_pin_attempts%ROWTYPE;
  v_ok      boolean;
  v_open    public.shifts%ROWTYPE;
  v_new     public.shifts%ROWTYPE;
  v_claims  text;
  v_sub     text;
  v_now     timestamptz := now();
  v_on      boolean;
BEGIN
  SELECT * INTO v_dev FROM public.kiosk_devices
   WHERE token_hash = public._kiosk_token_hash(p_token) AND revoked_at IS NULL
   FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'error', 'unpaired'); END IF;
  SELECT * INTO v_loc FROM public.locations WHERE id = v_dev.location_id;
  IF NOT FOUND OR v_loc.archived_at IS NOT NULL OR v_loc.organization_id <> v_dev.organization_id THEN
    RETURN jsonb_build_object('ok', false, 'error', 'unpaired');
  END IF;
  IF NOT public.plan_has_feature(public.org_plan(v_dev.organization_id), 'timesheets') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'plan');
  END IF;

  -- Venue-network binding: off the network nothing is clocked (and no PIN is checked).
  v_on := public._kiosk_on_site(v_dev.location_id);
  IF v_on = false THEN
    PERFORM public._kiosk_seen(v_dev.id, false);
    RETURN jsonb_build_object('ok', false, 'error', 'network_required');
  END IF;

  -- Device-wide rate limit: 30 attempts a minute.
  IF v_dev.rl_window_start < v_now - interval '1 minute' THEN
    v_dev.rl_window_start := v_now;
    v_dev.rl_count := 0;
  END IF;
  v_dev.rl_count := v_dev.rl_count + 1;
  UPDATE public.kiosk_devices
     SET rl_window_start = v_dev.rl_window_start, rl_count = v_dev.rl_count, last_seen_at = v_now,
         last_seen_on_site = v_on
   WHERE id = v_dev.id;
  IF v_dev.rl_count > 30 THEN RETURN jsonb_build_object('ok', false, 'error', 'rate_limited'); END IF;
  IF v_dev.locked_until > v_now THEN
    RETURN jsonb_build_object('ok', false, 'error', 'device_locked', 'locked_until', v_dev.locked_until);
  END IF;

  SELECT * INTO v_member FROM public.profiles WHERE id = p_user;
  IF NOT FOUND OR v_member.organization_id IS DISTINCT FROM v_dev.organization_id OR v_member.role = 'Superadmin' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_member');
  END IF;

  SELECT * INTO v_att FROM public.kiosk_pin_attempts WHERE device_id = v_dev.id AND user_id = p_user FOR UPDATE;
  IF FOUND AND v_att.locked_until > v_now THEN
    RETURN jsonb_build_object('ok', false, 'error', 'locked', 'locked_until', v_att.locked_until);
  END IF;

  SELECT pin_hash INTO v_hash FROM public.member_kiosk_pin WHERE user_id = p_user;
  IF v_hash IS NULL THEN
    -- No PIN: spend the same bcrypt time anyway, so timing can't tell "no PIN" from "wrong PIN".
    PERFORM extensions.crypt(COALESCE(p_pin, ''), extensions.gen_salt('bf', 8));
    v_ok := false;
  ELSE
    v_ok := COALESCE(p_pin, '') ~ '^[0-9]{4,6}$' AND extensions.crypt(p_pin, v_hash) = v_hash;
  END IF;

  IF NOT v_ok THEN
    -- Member counter (5 in 15 min → locked 15 min).
    INSERT INTO public.kiosk_pin_attempts AS a (device_id, user_id, fails, window_start)
    VALUES (v_dev.id, p_user, 1, v_now)
    ON CONFLICT (device_id, user_id) DO UPDATE SET
      fails        = CASE WHEN a.window_start < v_now - interval '15 minutes' THEN 1 ELSE a.fails + 1 END,
      window_start = CASE WHEN a.window_start < v_now - interval '15 minutes' THEN v_now ELSE a.window_start END,
      locked_until = NULL
    RETURNING * INTO v_att;
    IF v_att.fails >= 5 THEN
      UPDATE public.kiosk_pin_attempts SET locked_until = v_now + interval '15 minutes'
       WHERE device_id = v_dev.id AND user_id = p_user;
      PERFORM public._audit(v_dev.organization_id, 'kiosk_pin_locked', p_user,
        jsonb_build_object('fails', v_att.fails, 'kiosk', v_dev.label));
    END IF;
    -- Device counter (20 in 15 min → PIN entry locked 15 min).
    IF v_dev.fail_window_start < v_now - interval '15 minutes' THEN
      v_dev.fail_window_start := v_now;
      v_dev.fail_count := 0;
    END IF;
    v_dev.fail_count := v_dev.fail_count + 1;
    UPDATE public.kiosk_devices
       SET fail_window_start = v_dev.fail_window_start, fail_count = v_dev.fail_count,
           locked_until = CASE WHEN v_dev.fail_count >= 20 THEN v_now + interval '15 minutes' ELSE locked_until END
     WHERE id = v_dev.id;
    IF v_att.fails >= 5 THEN
      RETURN jsonb_build_object('ok', false, 'error', 'locked', 'locked_until', v_now + interval '15 minutes');
    END IF;
    RETURN jsonb_build_object('ok', false, 'error', 'wrong_pin');
  END IF;

  DELETE FROM public.kiosk_pin_attempts WHERE device_id = v_dev.id AND user_id = p_user;

  SELECT * INTO v_open FROM public.shifts
   WHERE user_id = p_user AND ended_at IS NULL
   ORDER BY started_at DESC LIMIT 1
   FOR UPDATE;
  -- A second tap right after clocking in is a double tap, not a clock-out.
  IF FOUND AND v_open.started_at > v_now - interval '2 minutes' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'too_soon', 'started_at', v_open.started_at,
      'name', COALESCE(NULLIF(btrim(v_member.first_name), ''), public._kiosk_name(v_member.first_name, v_member.last_name, v_member.username)));
  END IF;

  -- Act as the member for the write, so every trigger on `shifts` (audit_clock,
  -- …) sees the same auth.uid() as an app clock-in. Transaction-local; restored below.
  v_claims := current_setting('request.jwt.claims', true);
  v_sub := current_setting('request.jwt.claim.sub', true);
  PERFORM set_config('request.jwt.claims', jsonb_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', p_user::text, true);

  -- clock_in/out_on_site: what the venue-network check would record (NULL when
  -- the location doesn't check). Its trigger skips this definer write.
  IF v_open.id IS NOT NULL THEN
    UPDATE public.shifts SET ended_at = v_now, clock_out_on_site = v_on WHERE id = v_open.id RETURNING * INTO v_new;
  ELSE
    INSERT INTO public.shifts (user_id, location_id, organization_id, started_at, ended_at, role, clock_source, kiosk_device_id, clock_in_on_site)
    VALUES (p_user, v_dev.location_id, v_dev.organization_id, v_now, NULL, v_member.role, 'kiosk', v_dev.id, v_on)
    RETURNING * INTO v_new;
  END IF;

  PERFORM set_config('request.jwt.claims', COALESCE(v_claims, ''), true);
  PERFORM set_config('request.jwt.claim.sub', COALESCE(v_sub, ''), true);

  -- Mark the Activity Log entry audit_clock() just wrote as made at this kiosk.
  UPDATE public.shift_audit_log
     SET details = details || jsonb_build_object('kiosk', v_dev.label)
   WHERE organization_id = v_dev.organization_id AND subject_id = p_user
     AND action IN ('clock_in', 'clock_out') AND created_at = v_now;

  RETURN jsonb_build_object(
    'ok', true,
    'action', CASE WHEN v_open.id IS NOT NULL THEN 'out' ELSE 'in' END,
    'name', COALESCE(NULLIF(btrim(v_member.first_name), ''), public._kiosk_name(v_member.first_name, v_member.last_name, v_member.username)),
    'at', v_now,
    'started_at', v_new.started_at,
    'worked_minutes', CASE WHEN v_open.id IS NOT NULL
                           THEN floor(extract(epoch FROM (v_now - v_new.started_at)) / 60)::int END);
END;
$$;

-- --- Grants (docs/db-security.md) ---------------------------------------------------------
REVOKE ALL ON FUNCTION public.kiosk_create(uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.kiosk_new_code(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.kiosk_pair(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.kiosk_devices_list(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.kiosk_revoke(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.set_kiosk_pin(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.clear_kiosk_pin(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.kiosk_pin_status(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.kiosk_info(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.kiosk_clock(text, uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.kiosk_board(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.kiosk_set_show_board(uuid, boolean) FROM PUBLIC, anon, authenticated;
-- Client RPCs (signed in).
GRANT EXECUTE ON FUNCTION public.kiosk_create(uuid, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.kiosk_new_code(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.kiosk_devices_list(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.kiosk_revoke(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.kiosk_set_show_board(uuid, boolean) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.set_kiosk_pin(text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.clear_kiosk_pin(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.kiosk_pin_status(uuid) TO authenticated, service_role;
-- Public on purpose: the kiosk tablet has no signed-in user; the one-time code
-- (kiosk_pair) and then the device token are its only credentials.
GRANT EXECUTE ON FUNCTION public.kiosk_pair(text) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.kiosk_info(text) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.kiosk_clock(text, uuid, text) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.kiosk_board(text) TO anon, authenticated, service_role;
