-- Sign-ups that never confirmed their e-mail are removed after 7 days.
--
-- Someone who mistypes their address (gmail.vom) or makes one up (aaa@gmail.com)
-- never gets the confirmation link and can never sign in, yet leaves an auth user,
-- a profile and an empty organization behind. A daily job deletes them.
--
-- Never touched:
--   * invited people (invited_at is set): their invite is the admin's to manage;
--   * demo people (demo_batch / @demo.shiftella.invalid): unconfirmed by design;
--   * anyone who ever signed in, or who shares the organization with someone else;
--   * an organization with a Stripe subscription.
-- The organization goes too, but only when nobody is left in it.

CREATE OR REPLACE FUNCTION public.cleanup_unconfirmed_signups(p_days integer DEFAULT 7, p_dry_run boolean DEFAULT false)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_users uuid[];
  v_orgs  uuid[];
BEGIN
  IF p_days < 1 THEN
    RAISE EXCEPTION 'p_days must be at least 1';
  END IF;

  SELECT coalesce(array_agg(u.id), '{}'), coalesce(array_agg(DISTINCT p.organization_id) FILTER (WHERE p.organization_id IS NOT NULL), '{}')
    INTO v_users, v_orgs
  FROM auth.users u
  LEFT JOIN public.profiles p ON p.id = u.id
  WHERE u.email_confirmed_at IS NULL
    AND u.invited_at IS NULL
    AND u.last_sign_in_at IS NULL
    AND u.created_at < now() - make_interval(days => p_days)
    AND coalesce(u.email, '') NOT ILIKE '%@demo.shiftella.invalid'
    AND p.demo_batch IS NULL
    AND NOT EXISTS (
      SELECT 1 FROM public.profiles other
      WHERE other.organization_id = p.organization_id AND other.id <> u.id
    )
    AND NOT EXISTS (
      SELECT 1 FROM public.subscriptions s
      WHERE s.organization_id = p.organization_id AND s.stripe_subscription_id IS NOT NULL
    );

  IF p_dry_run OR cardinality(v_users) = 0 THEN
    RETURN cardinality(v_users);
  END IF;

  -- The profile goes with the auth user (ON DELETE CASCADE).
  DELETE FROM auth.users WHERE id = ANY (v_users);

  -- Their organization, now empty (its subscription row, roles etc. cascade).
  DELETE FROM public.organizations o
  WHERE o.id = ANY (v_orgs)
    AND NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.organization_id = o.id);

  RETURN cardinality(v_users);
END;
$$;

REVOKE ALL ON FUNCTION public.cleanup_unconfirmed_signups(integer, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cleanup_unconfirmed_signups(integer, boolean) TO service_role;

COMMENT ON FUNCTION public.cleanup_unconfirmed_signups(integer, boolean) IS
  'Deletes sign-ups that never confirmed their e-mail within p_days (and their then-empty organization). p_dry_run only counts. Runs daily via cron.';

-- Daily at 03:41 UTC (idempotent).
DO $do$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'cleanup-unconfirmed-signups') THEN
    PERFORM cron.unschedule('cleanup-unconfirmed-signups');
  END IF;
END
$do$;
SELECT cron.schedule('cleanup-unconfirmed-signups', '41 3 * * *', 'SELECT public.cleanup_unconfirmed_signups();');
