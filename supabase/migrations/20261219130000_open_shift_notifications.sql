-- =============================================================================
-- OPEN SHIFTS — notifications + "Take it" from Telegram
-- -----------------------------------------------------------------------------
-- Until now nobody heard about a posted open shift unless they opened the
-- Schedule, and the manager never heard that someone took it.
--
--   • Posted (unclaimed, still ahead) → one open_shift_posted row per member
--     who could take it: not a manager (rank < 20), not the poster, on that
--     location's roster (or everyone when the location has no roster), and
--     not already on a published shift at that time.
--   • Claimed → one open_shift_claimed row for the poster (or, when the poster
--     is gone, the organization's managers), with the claimer as subject.
--
-- The rows target a person, so they reach the bell, push and Telegram through
-- the existing shift_audit_log webhook (send-push). The audit trigger's own
-- org-wide row (target NULL) stays; the activity log shows the event once
-- (FANOUT in src/features/timesheets/auditCatalog.ts). Demo data never
-- notifies: rows made while seeding are skipped, as are demo locations/people.
--
-- Telegram: telegram_open_shifts lists upcoming unclaimed open shifts and
-- telegram_claim_open_shift takes one as the linked member — the same rule as
-- the app (first come, members only), plus "not while you're already on a
-- shift then".
-- =============================================================================

CREATE OR REPLACE FUNCTION public._open_shift_notify() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_det jsonb;
  v_has_roster boolean;
  r uuid;
BEGIN
  IF public._demo_seeding(NEW.organization_id) IS NOT NULL THEN RETURN NULL; END IF;
  IF EXISTS (SELECT 1 FROM public.locations l WHERE l.id = NEW.location_id AND l.demo_batch IS NOT NULL) THEN RETURN NULL; END IF;

  v_det := jsonb_strip_nulls(jsonb_build_object(
    'actor_name', COALESCE(public._display_name(auth.uid()), 'System'),
    'open_shift_id', NEW.id,
    'starts_at', NEW.starts_at,
    'ends_at', NEW.ends_at,
    'location_name', public._loc_name(NEW.location_id),
    'shift_role', NEW.role));

  IF TG_OP = 'INSERT' THEN
    IF NEW.claimed_by IS NOT NULL OR NEW.starts_at <= now() THEN RETURN NULL; END IF;
    v_has_roster := EXISTS (SELECT 1 FROM public.location_roster lr WHERE lr.location_id = NEW.location_id);
    FOR r IN
      SELECT p.id
        FROM public.profiles p
        JOIN public.roles ro ON ro.name = p.role
       WHERE p.organization_id = NEW.organization_id
         AND p.demo_batch IS NULL
         AND ro.rank < 20
         AND p.id IS DISTINCT FROM NEW.created_by
         AND p.id IS DISTINCT FROM auth.uid()
         AND (NOT v_has_roster
              OR EXISTS (SELECT 1 FROM public.location_roster lr WHERE lr.location_id = NEW.location_id AND lr.user_id = p.id))
         AND NOT EXISTS (
              SELECT 1 FROM public.scheduled_shifts s
               WHERE s.user_id = p.id AND s.published
                 AND s.starts_at < NEW.ends_at AND s.ends_at > NEW.starts_at)
    LOOP
      INSERT INTO public.shift_audit_log (organization_id, shift_id, actor_id, target_user_id, action, details)
      VALUES (NEW.organization_id, NULL, auth.uid(), r, 'open_shift_posted', v_det);
    END LOOP;

  ELSIF OLD.claimed_by IS NULL AND NEW.claimed_by IS NOT NULL THEN
    v_det := v_det || jsonb_build_object('taker_name', COALESCE(public._display_name(NEW.claimed_by), '—'));
    FOR r IN
      SELECT p.id
        FROM public.profiles p
       WHERE p.organization_id = NEW.organization_id
         AND p.demo_batch IS NULL
         AND p.id IS DISTINCT FROM NEW.claimed_by
         AND (p.id = NEW.created_by
              OR (NOT EXISTS (SELECT 1 FROM public.profiles c WHERE c.id = NEW.created_by AND c.organization_id = NEW.organization_id)
                  AND EXISTS (SELECT 1 FROM public.roles ro WHERE ro.name = p.role AND ro.rank >= 20)))
    LOOP
      INSERT INTO public.shift_audit_log (organization_id, shift_id, actor_id, target_user_id, subject_id, action, details)
      VALUES (NEW.organization_id, NULL, auth.uid(), r, NEW.claimed_by, 'open_shift_claimed', v_det);
    END LOOP;
  END IF;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public._open_shift_notify() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS notify_open_shift ON public.open_shifts;
CREATE TRIGGER notify_open_shift AFTER INSERT OR UPDATE OF claimed_by ON public.open_shifts
  FOR EACH ROW EXECUTE FUNCTION public._open_shift_notify();

-- --- Telegram -------------------------------------------------------------------

-- Upcoming unclaimed open shifts in the linked member's organization (soonest first).
CREATE OR REPLACE FUNCTION public.telegram_open_shifts(p_chat_id bigint)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid uuid := public._telegram_act_as(p_chat_id);
  v_org uuid;
BEGIN
  IF v_uid IS NULL THEN RETURN '[]'::jsonb; END IF;
  v_org := public.get_my_org_id();
  RETURN COALESCE((
    SELECT jsonb_agg(x ORDER BY x.starts_at)
      FROM (
        SELECT o.id, o.starts_at, o.ends_at, o.role, o.note, l.name AS location,
               EXISTS (SELECT 1 FROM public.scheduled_shifts s
                        WHERE s.user_id = v_uid AND s.published
                          AND s.starts_at < o.ends_at AND s.ends_at > o.starts_at) AS busy
          FROM public.open_shifts o
          JOIN public.locations l ON l.id = o.location_id
         WHERE o.organization_id = v_org
           AND o.claimed_by IS NULL
           AND o.starts_at > now()
         ORDER BY o.starts_at
         LIMIT 10
      ) x), '[]'::jsonb);
END;
$$;

-- Take an open shift as the linked member.
-- 'ok' | 'taken' (someone was faster) | 'not_found' | 'past' | 'busy' (already
-- on a published shift then) | 'not_allowed' (managers assign, they don't take).
CREATE OR REPLACE FUNCTION public.telegram_claim_open_shift(p_chat_id bigint, p_id uuid)
RETURNS text LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid uuid := public._telegram_act_as(p_chat_id);
  v_org uuid;
  o     public.open_shifts;
BEGIN
  IF v_uid IS NULL THEN RETURN 'not_allowed'; END IF;
  v_org := public.get_my_org_id();
  SELECT * INTO o FROM public.open_shifts WHERE id = p_id AND organization_id = v_org;
  IF NOT FOUND THEN RETURN 'not_found'; END IF;
  IF o.claimed_by = v_uid THEN RETURN 'ok'; END IF;
  IF o.claimed_by IS NOT NULL THEN RETURN 'taken'; END IF;
  IF o.starts_at <= now() THEN RETURN 'past'; END IF;
  IF public.my_role_rank() >= 20 THEN RETURN 'not_allowed'; END IF;
  IF EXISTS (SELECT 1 FROM public.scheduled_shifts s
              WHERE s.user_id = v_uid AND s.published
                AND s.starts_at < o.ends_at AND s.ends_at > o.starts_at) THEN
    RETURN 'busy';
  END IF;
  -- First come: only while still open (the plan gate + audit triggers run as usual).
  UPDATE public.open_shifts SET claimed_by = v_uid, claimed_at = now()
   WHERE id = p_id AND claimed_by IS NULL;
  RETURN CASE WHEN FOUND THEN 'ok' ELSE 'taken' END;
END;
$$;

DO $$
DECLARE f text;
BEGIN
  FOREACH f IN ARRAY ARRAY[
    'public.telegram_open_shifts(bigint)',
    'public.telegram_claim_open_shift(bigint, uuid)'
  ] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f);
  END LOOP;
END $$;

NOTIFY pgrst, 'reload schema';
