-- =============================================================================
-- BILLING EMAILS SMOKE TEST — log table, recipients, trial candidates, cron tick.
-- Read-only in effect: one transaction, rolled back (a pg_net request queued by
-- billing_emails_tick() is rolled back with it, so nothing is sent).
-- Run after 20261210120000_billing_emails.sql:
--   psql "$PREPROD_DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/billing_emails_smoke.sql
-- or paste into the SQL editor. Any broken rule raises "BILLING EMAILS FAIL: …".
-- Success ends with "BILLING EMAILS SMOKE OK".
-- =============================================================================
BEGIN;

DO $$
DECLARE
  org uuid;
  owner uuid := gen_random_uuid();
  worker uuid := gen_random_uuid();
  ghost uuid := gen_random_uuid();
  k text;
  n int;
  r record;
  fails text := '';
BEGIN
  -- ---- Lockdown: the table and the functions are server-only ------------------
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.billing_email_log'::regclass) THEN
    fails := fails || ' log(rls off)';
  END IF;
  IF has_table_privilege('anon', 'public.billing_email_log', 'SELECT')
     OR has_table_privilege('authenticated', 'public.billing_email_log', 'SELECT')
     OR has_table_privilege('authenticated', 'public.billing_email_log', 'INSERT') THEN
    fails := fails || ' log(client access)';
  END IF;
  IF has_function_privilege('anon', 'public.billing_email_recipients(uuid)', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.billing_email_recipients(uuid)', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.billing_trial_email_candidates()', 'EXECUTE')
     OR has_function_privilege('anon', 'public.billing_emails_tick()', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.billing_emails_tick()', 'EXECUTE') THEN
    fails := fails || ' functions(client execute)';
  END IF;
  IF NOT has_function_privilege('service_role', 'public.billing_trial_email_candidates()', 'EXECUTE') THEN
    fails := fails || ' functions(service_role)';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'billing-emails' AND command ILIKE '%billing_emails_tick%') THEN
    fails := fails || ' cron(missing)';
  END IF;

  -- ---- A throw-away org in its trial, with the beta off (all rolled back) ------
  UPDATE public.app_settings SET free_beta = false;
  INSERT INTO public.organizations (name, slug) VALUES ('Email smoke', 'email-smoke-' || substr(md5(random()::text), 1, 8))
  RETURNING id INTO org;
  SELECT trial_key, logged INTO r FROM public.billing_trial_email_candidates() WHERE organization_id = org;
  IF NOT FOUND THEN fails := fails || ' candidates(new trial missing)';
  ELSE
    k := r.trial_key;
    IF r.logged <> '{}'::text[] THEN fails := fails || ' candidates(logged not empty)'; END IF;
    IF k !~ '^\d{4}-\d{2}-\d{2}$' THEN fails := fails || ' candidates(bad key)'; END IF;
  END IF;

  -- ---- Log: once per (org, kind, key); kinds are checked ------------------------
  INSERT INTO public.billing_email_log (organization_id, kind, key, status) VALUES (org, 'trial_day1', k, 'sent');
  BEGIN
    INSERT INTO public.billing_email_log (organization_id, kind, key) VALUES (org, 'trial_day1', k);
    fails := fails || ' log(duplicate allowed)';
  EXCEPTION WHEN unique_violation THEN NULL; END;
  BEGIN
    INSERT INTO public.billing_email_log (organization_id, kind, key) VALUES (org, 'newsletter', k);
    fails := fails || ' log(unknown kind allowed)';
  EXCEPTION WHEN check_violation THEN NULL; END;
  INSERT INTO public.billing_email_log (organization_id, kind, key) VALUES (org, 'payment_failed', 'in_smoke');

  SELECT logged INTO r FROM public.billing_trial_email_candidates() WHERE organization_id = org;
  IF r.logged IS DISTINCT FROM ARRAY['trial_day1'] THEN fails := fails || ' candidates(logged=' || COALESCE(r.logged::text, 'null') || ')'; END IF;

  -- ---- Who is not a trial candidate ----------------------------------------------
  INSERT INTO public.billing_email_log (organization_id, kind, key, status) VALUES (org, 'trial_ended', k, 'sent');
  IF EXISTS (SELECT 1 FROM public.billing_trial_email_candidates() WHERE organization_id = org) THEN
    fails := fails || ' candidates(trial_ended logged but still listed)';
  END IF;
  DELETE FROM public.billing_email_log WHERE organization_id = org AND kind = 'trial_ended';

  UPDATE public.subscriptions SET manual_plan = 'team', manual_until = NULL WHERE organization_id = org;
  IF EXISTS (SELECT 1 FROM public.billing_trial_email_candidates() WHERE organization_id = org) THEN fails := fails || ' candidates(gift)'; END IF;
  UPDATE public.subscriptions SET manual_plan = 'team', manual_until = now() - interval '1 day' WHERE organization_id = org;
  IF NOT EXISTS (SELECT 1 FROM public.billing_trial_email_candidates() WHERE organization_id = org) THEN fails := fails || ' candidates(expired gift)'; END IF;
  UPDATE public.subscriptions SET manual_plan = NULL, manual_until = NULL, source = 'grandfathered' WHERE organization_id = org;
  IF EXISTS (SELECT 1 FROM public.billing_trial_email_candidates() WHERE organization_id = org) THEN fails := fails || ' candidates(grandfathered)'; END IF;
  UPDATE public.subscriptions SET source = 'stripe', stripe_subscription_id = 'sub_smoke_' || org WHERE organization_id = org;
  IF EXISTS (SELECT 1 FROM public.billing_trial_email_candidates() WHERE organization_id = org) THEN fails := fails || ' candidates(paid)'; END IF;
  UPDATE public.subscriptions SET source = 'trial', stripe_subscription_id = NULL, trial_ends_at = now() - interval '1 day' WHERE organization_id = org;
  IF NOT EXISTS (SELECT 1 FROM public.billing_trial_email_candidates() WHERE organization_id = org) THEN fails := fails || ' candidates(just ended)'; END IF;
  UPDATE public.subscriptions SET trial_ends_at = now() - interval '5 days' WHERE organization_id = org;
  IF EXISTS (SELECT 1 FROM public.billing_trial_email_candidates() WHERE organization_id = org) THEN fails := fails || ' candidates(long ended)'; END IF;
  UPDATE public.subscriptions SET trial_ends_at = now() + interval '20 days' WHERE organization_id = org;

  -- ---- Recipients: Head Admins who signed in; not employees, invites or .invalid --
  INSERT INTO auth.users (id, email, raw_app_meta_data, raw_user_meta_data, aud, role, last_sign_in_at)
  VALUES (owner, 'email-smoke-owner-' || substr(md5(random()::text), 1, 6) || '@example.com',
          jsonb_build_object('organization_id', org, 'role', 'Head Admin'), '{}'::jsonb, 'authenticated', 'authenticated', now()),
         (worker, 'email-smoke-worker-' || substr(md5(random()::text), 1, 6) || '@example.com',
          jsonb_build_object('organization_id', org, 'role', 'Employee'), '{}'::jsonb, 'authenticated', 'authenticated', now()),
         (ghost, 'email-smoke-ghost-' || substr(md5(random()::text), 1, 6) || '@example.com',
          jsonb_build_object('organization_id', org, 'role', 'Head Admin'), '{}'::jsonb, 'authenticated', 'authenticated', NULL);
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = owner AND organization_id = org) THEN
    RAISE NOTICE 'billing emails smoke: invite provisioning did not create the profiles — recipient checks skipped';
  ELSE
    INSERT INTO public.notification_preferences (user_id, language) VALUES (owner, 'sk')
      ON CONFLICT (user_id) DO UPDATE SET language = 'sk';
    SELECT count(*) INTO n FROM public.billing_email_recipients(org);
    IF n <> 1 THEN fails := fails || ' recipients(count=' || n || ')'; END IF;
    IF NOT EXISTS (SELECT 1 FROM public.billing_email_recipients(org) WHERE user_id = owner AND language = 'sk') THEN
      fails := fails || ' recipients(owner/language)';
    END IF;
    UPDATE auth.users SET email = 'email-smoke-owner@example.invalid' WHERE id = owner;
    IF EXISTS (SELECT 1 FROM public.billing_email_recipients(org)) THEN fails := fails || ' recipients(.invalid)'; END IF;
  END IF;

  -- ---- Free beta: no candidates, the tick does nothing --------------------------
  UPDATE public.app_settings SET free_beta = true;
  IF EXISTS (SELECT 1 FROM public.billing_trial_email_candidates()) THEN fails := fails || ' beta(candidates)'; END IF;
  IF public.billing_emails_tick() IS NOT NULL THEN fails := fails || ' beta(tick called out)'; END IF;

  IF fails <> '' THEN RAISE EXCEPTION 'BILLING EMAILS FAIL:%', fails; END IF;
  RAISE NOTICE 'BILLING EMAILS SMOKE OK';
END
$$;

ROLLBACK;
