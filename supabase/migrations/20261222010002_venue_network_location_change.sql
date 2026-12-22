-- =============================================================================
-- VENUE NETWORK: ALSO CHECK "CHANGE LOCATION" DURING A SHIFT
-- -----------------------------------------------------------------------------
-- Bug (2026-12-22): shifts_venue_network (20261215110000) checked only the
-- clock-in INSERT. A member could clock in at a location without the check,
-- then move the running shift to a Wi-Fi-only location from anywhere
-- (Dashboard → change location is a plain UPDATE of location_id) — the Wi-Fi
-- rule bypassed.
--
-- Now a member's own UPDATE that changes location_id is checked like a clock-in
-- at the new location:
--   • 'off'    → refused with VENUE_NETWORK_REQUIRED (the app shows the same
--                translated sentence as for a refused clock-in);
--   • 'exempt' → let through, flagged off-site (clock_in_on_site := false);
--   • 'on' / NULL (no check there) → as before.
-- Managers' RPCs, the kiosk and cron jobs are still skipped (current_user is
-- not 'authenticated'), exactly as before.
--
-- Body: the latest definition, 20261215110000_venue_network_clock_in.sql (no
-- later migration redefines it), plus the location-change block. The trigger
-- itself is unchanged (BEFORE INSERT OR UPDATE); CREATE OR REPLACE keeps it.
-- =============================================================================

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

  -- Moving the shift to another location = arriving there: checked like a clock-in.
  IF NEW.location_id IS DISTINCT FROM OLD.location_id AND NEW.user_id = auth.uid() THEN
    v_status := public.venue_network_status(NEW.location_id);
    IF v_status = 'off' THEN
      RAISE EXCEPTION 'VENUE_NETWORK_REQUIRED: Clock-in at this location is only possible on its network.'
        USING ERRCODE = 'P0001';
    END IF;
    IF v_status = 'exempt' THEN
      NEW.clock_in_on_site := false;
    END IF;
  END IF;

  IF OLD.ended_at IS NULL AND NEW.ended_at IS NOT NULL AND NEW.user_id = auth.uid() THEN
    -- Clock-out: never refused, only flagged.
    v_status := public.venue_network_status(NEW.location_id);
    NEW.clock_out_on_site := CASE WHEN v_status IS NULL THEN NULL ELSE v_status = 'on' END;
  END IF;
  RETURN NEW;
END;
$$;

-- Trigger function: nobody but service_role (docs/db-security.md), as before.
REVOKE ALL ON FUNCTION public.shifts_venue_network() FROM PUBLIC, anon, authenticated;
