-- =============================================================================
-- CLOCK-IN ON THE VENUE NETWORK
-- -----------------------------------------------------------------------------
-- A location can require that clock-ins happen on the venue's own internet
-- connection (its Wi-Fi). Browsers can't read the Wi-Fi name (SSID), so the
-- venue is recognised by its PUBLIC IP address, which works the same on the
-- web, Android and iPhone.
--
--   • A manager standing in the venue, on its Wi-Fi, taps "Use the network I'm
--     connected to now" → location_network_add() stores the address the request
--     came from (taken from the request headers, never from the client).
--     Up to 3 networks per location (a venue may have two ISPs).
--   • location_settings.network_check switches the check on. It can only be
--     switched on while the location has at least one saved network; removing
--     the last network switches it off.
--   • Clock-IN (a member's own INSERT into shifts) at a checked location from
--     any other network is REFUSED with VENUE_NETWORK_REQUIRED.
--     Clock-OUT from another network is allowed (people who forget to clock
--     out can still close the shift) but flagged: shifts.clock_out_on_site =
--     false, shown to the manager in Timesheets.
--   • Exceptions (location_network_exemptions): listed members may clock in
--     from another network — not refused, but flagged (clock_in_on_site = false).
--   • shifts.clock_in_on_site / clock_out_on_site: true = on the venue network,
--     false = off it, NULL = not checked (check off, no networks, the plan has
--     no timesheets, a manager's edit via admin_create_shift /
--     admin_update_shift, a cron auto-end). Set only by the trigger below.
--
-- Matching (venue_ip_network): IPv4 = exact address; IPv6 = the /64 prefix
-- (a home/business line gets a /64 or larger, and devices pick their own
-- addresses inside it); an IPv4-mapped IPv6 address (::ffff:a.b.c.d) counts
-- as its IPv4 address. Mirrored in src/features/locations/venueNetwork/ipMatch.ts.
--
-- Privacy / retention: only the VENUE's network is stored (a business line,
-- an IPv6 address already cut to its /64) — kept until a manager removes it
-- or the location is deleted (ON DELETE CASCADE). The employee's address is
-- never stored: it is compared inside the trigger and forgotten.
--
-- Where the address comes from: request_client_ip() reads `cf-connecting-ip`
-- (set by Cloudflare in front of Supabase, a client can't forge it), then the
-- first `x-forwarded-for` hop — the same parsing as log_app_open().
-- If no address can be read, a clock-in at a checked location is refused
-- (fail closed) and the manager can't save a network either.
--
-- Plan: same as timesheets (Team). Permissions: has_permission('locations',
-- 'write') — the role area "Locations → change", like location_settings.
--
-- Activity Log (_audit, group "places"): venue_network_added / _removed,
-- venue_check_on / _off, venue_exemptions_changed.
-- =============================================================================

-- ── 1. Schema ────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.location_networks (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  location_id     uuid NOT NULL REFERENCES public.locations(id) ON DELETE CASCADE,
  -- IPv4: the address (/32). IPv6: the /64 network.
  network         inet NOT NULL,
  label           text CHECK (label IS NULL OR char_length(label) <= 40),
  created_by      uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (location_id, network)
);
CREATE INDEX IF NOT EXISTS location_networks_org_idx ON public.location_networks (organization_id);
CREATE INDEX IF NOT EXISTS location_networks_created_by_idx ON public.location_networks (created_by);

ALTER TABLE public.location_networks ENABLE ROW LEVEL SECURITY;

-- Read: whoever may change locations (role area Locations → change). Writes go
-- only through the SECURITY DEFINER functions below (the address must come
-- from the server), so there are no write policies.
DROP POLICY IF EXISTS location_networks_select ON public.location_networks;
CREATE POLICY location_networks_select ON public.location_networks FOR SELECT TO authenticated
  USING (is_superadmin() OR ((SELECT has_permission('locations', 'write')) AND organization_id = get_my_org_id()));

REVOKE ALL ON public.location_networks FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.location_networks TO authenticated;
GRANT ALL ON public.location_networks TO service_role;

-- Exceptions: members who may clock in at this location from another network
-- (e.g. someone delivering from the warehouse). Their clock-in is not refused
-- but still flagged (clock_in_on_site = false) so the manager sees it.
CREATE TABLE IF NOT EXISTS public.location_network_exemptions (
  location_id     uuid NOT NULL REFERENCES public.locations(id) ON DELETE CASCADE,
  user_id         uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  created_by      uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (location_id, user_id)
);
CREATE INDEX IF NOT EXISTS location_network_exemptions_user_idx ON public.location_network_exemptions (user_id);
CREATE INDEX IF NOT EXISTS location_network_exemptions_org_idx ON public.location_network_exemptions (organization_id);
CREATE INDEX IF NOT EXISTS location_network_exemptions_created_by_idx ON public.location_network_exemptions (created_by);

ALTER TABLE public.location_network_exemptions ENABLE ROW LEVEL SECURITY;
-- Same readers as the networks; writes only via location_network_set_exemptions().
DROP POLICY IF EXISTS location_network_exemptions_select ON public.location_network_exemptions;
CREATE POLICY location_network_exemptions_select ON public.location_network_exemptions FOR SELECT TO authenticated
  USING (is_superadmin() OR ((SELECT has_permission('locations', 'write')) AND organization_id = get_my_org_id()));

REVOKE ALL ON public.location_network_exemptions FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.location_network_exemptions TO authenticated;
GRANT ALL ON public.location_network_exemptions TO service_role;

ALTER TABLE public.location_settings
  ADD COLUMN IF NOT EXISTS network_check boolean NOT NULL DEFAULT false;

ALTER TABLE public.shifts
  ADD COLUMN IF NOT EXISTS clock_in_on_site  boolean,
  ADD COLUMN IF NOT EXISTS clock_out_on_site boolean;
COMMENT ON COLUMN public.shifts.clock_in_on_site IS
  'Clock-in came from the venue network (true/false); NULL = not checked. Set by trigger shifts_venue_network.';
COMMENT ON COLUMN public.shifts.clock_out_on_site IS
  'Clock-out came from the venue network (true/false); NULL = not checked. Set by trigger shifts_venue_network.';

-- ── 2. Pure helpers ──────────────────────────────────────────────────────────
-- The network an address belongs to, for storing and comparing:
-- IPv4 → the /32 address; IPv4-mapped IPv6 → its IPv4; IPv6 → the /64.
CREATE OR REPLACE FUNCTION public.venue_ip_network(p_ip inet)
RETURNS inet
LANGUAGE plpgsql IMMUTABLE SET search_path = public AS $$
DECLARE
  v    inet := p_ip;
  tail text;
BEGIN
  IF v IS NULL THEN RETURN NULL; END IF;
  IF family(v) = 6 AND v << '::ffff:0:0/96'::inet THEN
    -- host() prints a mapped address as ::ffff:a.b.c.d
    tail := substring(host(v) from '(\d+\.\d+\.\d+\.\d+)$');
    IF tail IS NOT NULL THEN v := tail::inet; END IF;
  END IF;
  IF family(v) = 4 THEN
    RETURN set_masklen(host(v)::inet, 32);
  END IF;
  RETURN network(set_masklen(host(v)::inet, 64));
END;
$$;

-- The caller's public IP from the request headers, or NULL. Same parsing as
-- log_app_open(); a malformed value counts as unknown.
CREATE OR REPLACE FUNCTION public.request_client_ip()
RETURNS inet
LANGUAGE plpgsql STABLE SET search_path = public AS $$
DECLARE
  v_headers json;
  v_ip      text;
BEGIN
  BEGIN
    v_headers := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::json;
  EXCEPTION WHEN others THEN
    v_headers := '{}'::json;
  END;
  v_ip := coalesce(nullif(btrim(v_headers->>'cf-connecting-ip'), ''),
                   nullif(btrim(split_part(v_headers->>'x-forwarded-for', ',', 1)), ''));
  IF v_ip IS NULL THEN RETURN NULL; END IF;
  BEGIN
    RETURN v_ip::inet;
  EXCEPTION WHEN others THEN
    RETURN NULL;
  END;
END;
$$;

-- Where is the caller, as far as this location's network check goes?
--   NULL     = not checked here (check off, no saved network, plan without
--              timesheets, or not a location of the caller's organization);
--   'on'     = on one of the saved networks;
--   'exempt' = elsewhere, but listed in the location's exceptions;
--   'off'    = elsewhere (or the address couldn't be read).
-- Called by the shifts trigger (which runs as the member), so it is a
-- SECURITY DEFINER helper the member may execute. Calling it directly only
-- tells the caller where THEY stand at their own organization's location.
CREATE OR REPLACE FUNCTION public.venue_network_status(p_location_id uuid)
RETURNS text
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_org uuid;
  v_ip  inet;
BEGIN
  SELECT l.organization_id INTO v_org
    FROM public.locations l
    JOIN public.location_settings s ON s.location_id = l.id
   WHERE l.id = p_location_id
     AND l.organization_id = public.get_my_org_id()
     AND s.network_check;
  IF v_org IS NULL THEN RETURN NULL; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.location_networks WHERE location_id = p_location_id) THEN
    RETURN NULL;
  END IF;
  IF NOT public.plan_has_feature(public.org_plan(v_org), 'timesheets') THEN RETURN NULL; END IF;

  v_ip := public.venue_ip_network(public.request_client_ip());
  IF v_ip IS NOT NULL AND EXISTS (SELECT 1 FROM public.location_networks
                                   WHERE location_id = p_location_id AND network = v_ip) THEN
    RETURN 'on';
  END IF;
  IF EXISTS (SELECT 1 FROM public.location_network_exemptions
              WHERE location_id = p_location_id AND user_id = auth.uid()) THEN
    RETURN 'exempt';
  END IF;
  RETURN 'off';
END;
$$;

-- ── 3. Clock-in / clock-out trigger ──────────────────────────────────────────
-- Runs as the caller (SECURITY INVOKER) so `current_user` tells a member's own
-- PostgREST write ('authenticated') from the managers' SECURITY DEFINER RPCs
-- (admin_create_shift / admin_update_shift run as the function owner) and
-- cron jobs — those are never checked and leave the flags as they are.
-- Fires after shifts_server_clock (triggers fire in name order).
CREATE OR REPLACE FUNCTION public.shifts_venue_network() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE v_status text;
BEGIN
  IF current_user <> 'authenticated' THEN
    RETURN NEW;
  END IF;

  -- A tablet kiosk clock-in is trusted through its paired device, not the
  -- network: it goes through a SECURITY DEFINER RPC, so current_user is not
  -- 'authenticated' and the check above already skips it. Never exempt by a
  -- column value (e.g. clock_source) — a member could set it on their own write.

  IF TG_OP = 'INSERT' THEN
    NEW.clock_out_on_site := NULL;
    NEW.clock_in_on_site := NULL;
    -- Only the member's own clock-in is checked.
    IF NEW.user_id IS DISTINCT FROM auth.uid() THEN
      RETURN NEW;
    END IF;
    v_status := public.venue_network_status(NEW.location_id);
    IF v_status = 'off' THEN
      RAISE EXCEPTION 'VENUE_NETWORK_REQUIRED: Clock-in at this location is only possible on its network.'
        USING ERRCODE = 'P0001';
    END IF;
    -- 'exempt' is let in, but flagged like any off-network clock-in.
    NEW.clock_in_on_site := CASE v_status WHEN 'on' THEN true WHEN 'exempt' THEN false END;
    RETURN NEW;
  END IF;

  -- UPDATE: the flags are the server's; a member can't rewrite them.
  NEW.clock_in_on_site := OLD.clock_in_on_site;
  NEW.clock_out_on_site := OLD.clock_out_on_site;
  IF OLD.ended_at IS NULL AND NEW.ended_at IS NOT NULL AND NEW.user_id = auth.uid() THEN
    -- Clock-out: never refused, only flagged.
    v_status := public.venue_network_status(NEW.location_id);
    NEW.clock_out_on_site := CASE WHEN v_status IS NULL THEN NULL ELSE v_status = 'on' END;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS shifts_venue_network ON public.shifts;
CREATE TRIGGER shifts_venue_network BEFORE INSERT OR UPDATE ON public.shifts
  FOR EACH ROW EXECUTE FUNCTION public.shifts_venue_network();

-- ── 4. Manager RPCs ──────────────────────────────────────────────────────────
-- The location, if it is in the caller's organization and they may change
-- locations (role area Locations → change). Raises otherwise.
CREATE OR REPLACE FUNCTION public._venue_network_location(p_location_id uuid)
RETURNS uuid
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_org uuid;
BEGIN
  SELECT organization_id INTO v_org FROM public.locations
   WHERE id = p_location_id AND organization_id = public.get_my_org_id();
  IF v_org IS NULL THEN
    RAISE EXCEPTION 'Location not found.' USING ERRCODE = 'no_data_found';
  END IF;
  IF NOT (public.is_superadmin() OR public.has_permission('locations', 'write')) THEN
    RAISE EXCEPTION 'You are not allowed to change locations.' USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN v_org;
END;
$$;

-- Save the network the caller is connected to now. Idempotent: the same
-- network again returns the saved row (with the new label, if one is given).
CREATE OR REPLACE FUNCTION public.location_network_add(p_location_id uuid, p_label text DEFAULT NULL)
RETURNS public.location_networks
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_org   uuid := public._venue_network_location(p_location_id);
  v_net   inet;
  v_label text := nullif(left(btrim(coalesce(p_label, '')), 40), '');
  v_row   public.location_networks;
BEGIN
  PERFORM public.require_plan_feature(v_org, 'timesheets');

  v_net := public.venue_ip_network(public.request_client_ip());
  IF v_net IS NULL THEN
    RAISE EXCEPTION 'VENUE_NETWORK_NO_IP: Could not read the address of your network.' USING ERRCODE = 'P0001';
  END IF;

  SELECT * INTO v_row FROM public.location_networks
   WHERE location_id = p_location_id AND network = v_net;
  IF FOUND THEN
    IF v_label IS NOT NULL THEN
      UPDATE public.location_networks SET label = v_label WHERE id = v_row.id RETURNING * INTO v_row;
    END IF;
    RETURN v_row;
  END IF;

  -- Lock the location so two taps can't both squeeze past the limit.
  PERFORM 1 FROM public.locations WHERE id = p_location_id FOR UPDATE;
  IF (SELECT count(*) FROM public.location_networks WHERE location_id = p_location_id) >= 3 THEN
    RAISE EXCEPTION 'VENUE_NETWORK_LIMIT: A location can have at most 3 networks.' USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO public.location_networks (organization_id, location_id, network, label, created_by)
  VALUES (v_org, p_location_id, v_net, v_label, auth.uid())
  RETURNING * INTO v_row;
  PERFORM public._audit(v_org, 'venue_network_added', NULL, jsonb_build_object(
    'subject_name', public._loc_name(p_location_id), 'network', abbrev(v_net), 'network_label', v_label));
  RETURN v_row;
END;
$$;

-- Remove a saved network. Removing the last one switches the check off.
CREATE OR REPLACE FUNCTION public.location_network_remove(p_id uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_row public.location_networks;
  v_org uuid;
BEGIN
  SELECT * INTO v_row FROM public.location_networks WHERE id = p_id;
  IF NOT FOUND THEN RETURN; END IF;
  v_org := public._venue_network_location(v_row.location_id);

  DELETE FROM public.location_networks WHERE id = p_id;
  PERFORM public._audit(v_org, 'venue_network_removed', NULL, jsonb_build_object(
    'subject_name', public._loc_name(v_row.location_id), 'network', abbrev(v_row.network), 'network_label', v_row.label));
  IF NOT EXISTS (SELECT 1 FROM public.location_networks WHERE location_id = v_row.location_id) THEN
    UPDATE public.location_settings SET network_check = false, updated_at = now()
     WHERE location_id = v_row.location_id AND network_check;
    IF FOUND THEN
      PERFORM public._audit(v_org, 'venue_check_off', NULL,
        jsonb_build_object('subject_name', public._loc_name(v_row.location_id)));
    END IF;
  END IF;
END;
$$;

-- Switch the check on or off. On needs at least one saved network.
CREATE OR REPLACE FUNCTION public.location_network_set_check(p_location_id uuid, p_enabled boolean)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_org uuid := public._venue_network_location(p_location_id);
  v_was boolean;
BEGIN
  SELECT network_check INTO v_was FROM public.location_settings WHERE location_id = p_location_id;
  IF coalesce(p_enabled, false) THEN
    PERFORM public.require_plan_feature(v_org, 'timesheets');
    IF NOT EXISTS (SELECT 1 FROM public.location_networks WHERE location_id = p_location_id) THEN
      RAISE EXCEPTION 'VENUE_NETWORK_NONE: Save the venue network first.' USING ERRCODE = 'P0001';
    END IF;
  END IF;

  INSERT INTO public.location_settings (location_id, organization_id, network_check, updated_at)
  VALUES (p_location_id, v_org, coalesce(p_enabled, false), now())
  ON CONFLICT (location_id) DO UPDATE
    SET network_check = EXCLUDED.network_check, updated_at = now();
  IF coalesce(v_was, false) IS DISTINCT FROM coalesce(p_enabled, false) THEN
    PERFORM public._audit(v_org, CASE WHEN p_enabled THEN 'venue_check_on' ELSE 'venue_check_off' END, NULL,
      jsonb_build_object('subject_name', public._loc_name(p_location_id)));
  END IF;
END;
$$;

-- Replace the location's exceptions with this list of members (of the same
-- organization; anyone else is ignored).
CREATE OR REPLACE FUNCTION public.location_network_set_exemptions(p_location_id uuid, p_user_ids uuid[])
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_org     uuid := public._venue_network_location(p_location_id);
  v_removed text;
  v_added   text;
BEGIN
  WITH gone AS (
    DELETE FROM public.location_network_exemptions
     WHERE location_id = p_location_id
       AND NOT (user_id = ANY (coalesce(p_user_ids, '{}')))
    RETURNING user_id
  )
  SELECT string_agg(public._display_name(user_id), ', ') INTO v_removed FROM gone;

  WITH added AS (
    INSERT INTO public.location_network_exemptions (location_id, user_id, organization_id, created_by)
    SELECT p_location_id, p.id, v_org, auth.uid()
      FROM public.profiles p
     WHERE p.id = ANY (coalesce(p_user_ids, '{}'))
       AND p.organization_id = v_org
    ON CONFLICT (location_id, user_id) DO NOTHING
    RETURNING user_id
  )
  SELECT string_agg(public._display_name(user_id), ', ') INTO v_added FROM added;

  IF v_added IS NOT NULL OR v_removed IS NOT NULL THEN
    PERFORM public._audit(v_org, 'venue_exemptions_changed', NULL, jsonb_build_object(
      'subject_name', public._loc_name(p_location_id),
      'changes',
        CASE WHEN v_added IS NULL THEN '[]'::jsonb
             ELSE jsonb_build_array(jsonb_build_object('field', 'exempt_added', 'new', v_added)) END
        || CASE WHEN v_removed IS NULL THEN '[]'::jsonb
             ELSE jsonb_build_array(jsonb_build_object('field', 'exempt_removed', 'new', v_removed)) END));
  END IF;
END;
$$;

-- ── 5. Grants (docs/db-security.md) ──────────────────────────────────────────
-- Internal helpers: only SECURITY DEFINER functions call them.
REVOKE ALL ON FUNCTION public.venue_ip_network(inet) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.venue_ip_network(inet) TO service_role;
REVOKE ALL ON FUNCTION public.request_client_ip() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.request_client_ip() TO service_role;
REVOKE ALL ON FUNCTION public._venue_network_location(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._venue_network_location(uuid) TO service_role;

-- Helper used by a SECURITY INVOKER trigger → the member must be able to run it.
REVOKE ALL ON FUNCTION public.venue_network_status(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.venue_network_status(uuid) TO authenticated, service_role;

-- Trigger function.
REVOKE ALL ON FUNCTION public.shifts_venue_network() FROM PUBLIC, anon, authenticated;

-- Client RPCs.
REVOKE ALL ON FUNCTION public.location_network_add(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.location_network_add(uuid, text) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.location_network_remove(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.location_network_remove(uuid) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.location_network_set_check(uuid, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.location_network_set_check(uuid, boolean) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.location_network_set_exemptions(uuid, uuid[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.location_network_set_exemptions(uuid, uuid[]) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
