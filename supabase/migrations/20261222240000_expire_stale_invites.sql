-- =============================================================================
-- Invitations nobody accepted are removed after 14 days
-- -----------------------------------------------------------------------------
-- An invite creates the account right away; if the person never opens the link
-- it lingers in the team list (and counts as a member) for ever. A daily job
-- deletes invited accounts that never signed in within p_days.
--
-- Kept (the admin decides — re-send the invite from the same form, or remove):
--   * anyone with a planned shift still ahead (the rota counts on them),
--   * anyone with clock records (kiosk PIN works without signing in) or
--     documents,
--   * demo people.
-- Each removal is logged in the Activity log as "removed" by System, with
-- reason invite_expired. Billing seats catch up at the next Stripe sync.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.expire_stale_invites(p_days integer DEFAULT 14, p_dry_run boolean DEFAULT false)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  r record;
  n integer := 0;
BEGIN
  IF p_days < 1 THEN
    RAISE EXCEPTION 'p_days must be at least 1';
  END IF;

  FOR r IN
    SELECT u.id, u.email, p.organization_id
      FROM auth.users u
      JOIN public.profiles p ON p.id = u.id
     WHERE u.invited_at IS NOT NULL
       AND u.invited_at < now() - make_interval(days => p_days)
       AND u.last_sign_in_at IS NULL
       AND u.email_confirmed_at IS NULL
       AND p.demo_batch IS NULL
       AND coalesce(u.email, '') NOT ILIKE '%@demo.shiftella.invalid'
       AND p.role <> 'Superadmin'
       AND NOT EXISTS (SELECT 1 FROM public.scheduled_shifts s WHERE s.user_id = u.id AND s.ends_at > now())
       AND NOT EXISTS (SELECT 1 FROM public.shifts s WHERE s.user_id = u.id)
       AND NOT EXISTS (SELECT 1 FROM public.member_documents d WHERE d.user_id = u.id)
  LOOP
    n := n + 1;
    IF NOT p_dry_run THEN
      IF r.organization_id IS NOT NULL THEN
        PERFORM public.log_member_event(r.organization_id, 'member_removed', NULL, r.id,
          jsonb_build_object('reason', 'invite_expired', 'email', r.email));
      END IF;
      DELETE FROM public.pending_invites WHERE lower(email) = lower(r.email);
      -- The profile (and anything hanging off it) goes with the auth user (ON DELETE CASCADE).
      DELETE FROM auth.users WHERE id = r.id;
    END IF;
  END LOOP;

  RETURN n;
END;
$$;

REVOKE ALL ON FUNCTION public.expire_stale_invites(integer, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.expire_stale_invites(integer, boolean) TO service_role;

COMMENT ON FUNCTION public.expire_stale_invites(integer, boolean) IS
  'Deletes invited accounts never accepted within p_days (default 14), unless they have planned shifts ahead, clock records or documents. p_dry_run only counts. Runs daily via cron.';

-- Daily at 03:47 UTC (idempotent).
DO $do$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'expire-stale-invites') THEN
    PERFORM cron.unschedule('expire-stale-invites');
  END IF;
END
$do$;
SELECT cron.schedule('expire-stale-invites', '47 3 * * *', 'SELECT public.expire_stale_invites();');

-- -----------------------------------------------------------------------------
-- Who in my organization was invited and hasn't accepted yet (Team list badge +
-- "send again"). Member managers only; ids and when the invite went out.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.org_pending_invites()
RETURNS TABLE (user_id uuid, invited_at timestamptz)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT (public.is_superadmin() OR public.has_permission('members', 'write')) THEN
    RETURN;
  END IF;
  RETURN QUERY
  SELECT p.id, u.invited_at
    FROM public.profiles p
    JOIN auth.users u ON u.id = p.id
   WHERE p.organization_id = public.get_my_org_id()
     AND u.invited_at IS NOT NULL
     AND u.last_sign_in_at IS NULL
     AND u.email_confirmed_at IS NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.org_pending_invites() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.org_pending_invites() TO authenticated, service_role;
