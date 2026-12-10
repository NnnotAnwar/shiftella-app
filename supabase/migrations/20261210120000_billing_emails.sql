-- =============================================================================
-- BILLING EMAILS — trial reminders, trial ended, payment failed
-- -----------------------------------------------------------------------------
-- Transactional emails to the people who manage billing for an organization
-- (Head Admins, rank >= 40 — mirrors canManageBilling() in
-- src/features/billing/useBilling.ts; the platform Superadmin is not a
-- customer and gets none). Sent by Edge Functions through Resend; see
-- docs/billing-emails.md.
--
--   trial_day1 / trial_day20 / trial_day27 / trial_ended
--       hourly pg_cron → billing_emails_tick() → pg_net POST to the
--       billing-emails function (service-role bearer from Vault), which picks
--       the latest due stage per org (_shared/billingEmails.ts) and sends it.
--   payment_failed
--       stripe-webhook (invoice.payment_failed) sends it directly.
--
-- billing_email_log makes every email at-most-once per (org, kind, key):
-- key = the trial's end date (YYYY-MM-DD, UTC) for trial emails, the Stripe
-- invoice id for payment_failed. Stages that were due but superseded by a later
-- one (catch-up) are logged as 'skipped' and never sent.
--
-- Nothing here sends while the free beta is on (except payment_failed, which
-- only a real paying subscription can trigger), and nothing is sent until the
-- owner sets RESEND_API_KEY + EMAIL_FROM and the two Vault secrets.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pg_net;

-- --- 1. Log ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.billing_email_log (
  id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  kind            text NOT NULL CHECK (kind IN ('trial_day1', 'trial_day20', 'trial_day27', 'trial_ended', 'payment_failed')),
  key             text NOT NULL CHECK (char_length(key) BETWEEN 1 AND 200),
  -- sending: claimed, Resend call in flight (a crash leaves it here = never resent)
  -- sent:    delivered to Resend for >= 1 recipient
  -- skipped: superseded by a later stage, or nobody to send to
  status          text NOT NULL DEFAULT 'sending' CHECK (status IN ('sending', 'sent', 'skipped')),
  recipients      integer NOT NULL DEFAULT 0 CHECK (recipients >= 0),
  detail          text CHECK (detail IS NULL OR char_length(detail) <= 500),
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT billing_email_log_once UNIQUE (organization_id, kind, key)   -- also the FK index
);

ALTER TABLE public.billing_email_log ENABLE ROW LEVEL SECURITY;   -- no policies: server only
REVOKE ALL ON public.billing_email_log FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.billing_email_log TO service_role;

CREATE OR REPLACE FUNCTION public.touch_billing_email_log()
RETURNS trigger LANGUAGE plpgsql SET search_path = public
AS $$ BEGIN NEW.updated_at := now(); RETURN NEW; END; $$;
REVOKE ALL ON FUNCTION public.touch_billing_email_log() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS touch_billing_email_log ON public.billing_email_log;
CREATE TRIGGER touch_billing_email_log BEFORE UPDATE ON public.billing_email_log
  FOR EACH ROW EXECUTE FUNCTION public.touch_billing_email_log();

-- --- 2. Who gets them ----------------------------------------------------------------------
-- Head Admins of the org who have signed in at least once (no pending invites),
-- with a real address: never demo people (.invalid, demo_batch) or banned /
-- deleted accounts. language = their app UI language (cs/en/sk/uk) or NULL.
CREATE OR REPLACE FUNCTION public.billing_email_recipients(p_org uuid)
RETURNS TABLE (user_id uuid, email text, first_name text, language text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT p.id, u.email::text, p.first_name, np.language
    FROM public.profiles p
    JOIN auth.users u ON u.id = p.id
    LEFT JOIN public.notification_preferences np ON np.user_id = p.id
   WHERE p.organization_id = p_org
     AND p.role <> 'Superadmin'
     AND p.demo_batch IS NULL
     AND public.org_role_rank(p.org_role_id, p.role) >= 40
     AND u.email IS NOT NULL AND u.email <> '' AND u.email NOT ILIKE '%.invalid'
     AND u.last_sign_in_at IS NOT NULL
     AND u.deleted_at IS NULL
     AND (u.banned_until IS NULL OR u.banned_until < now())
   ORDER BY p.created_at NULLS LAST, p.id
$$;
REVOKE ALL ON FUNCTION public.billing_email_recipients(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.billing_email_recipients(uuid) TO service_role;

-- --- 3. Orgs in (or just out of) the no-card trial ---------------------------------------
-- Our own trial only: source 'trial', no Stripe subscription, no active gift.
-- Grandfathered, gifted ('manual' / manual_plan) and paying orgs never get trial
-- emails. Trials that ended more than 3 days ago are left alone (so turning
-- this on never mails old orgs), as are trials whose 'trial_ended' is logged.
-- logged = the trial kinds already in the log for this trial (sent or skipped).
-- Empty while the free beta is on.
CREATE OR REPLACE FUNCTION public.billing_trial_email_candidates()
RETURNS TABLE (organization_id uuid, org_name text, trial_ends_at timestamptz, trial_key text, logged text[])
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  WITH t AS (
    SELECT s.organization_id, o.name AS org_name, s.trial_ends_at,
           to_char(s.trial_ends_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS trial_key
      FROM public.subscriptions s
      JOIN public.organizations o ON o.id = s.organization_id
     WHERE NOT public.billing_free_beta()
       AND s.source = 'trial'
       AND s.status = 'trialing'
       AND s.stripe_subscription_id IS NULL
       AND s.trial_ends_at IS NOT NULL
       AND s.trial_ends_at > now() - interval '3 days'
       AND NOT (s.manual_plan IS NOT NULL AND (s.manual_until IS NULL OR s.manual_until > now()))
  )
  SELECT t.organization_id, t.org_name, t.trial_ends_at, t.trial_key,
         COALESCE(ARRAY(SELECT l.kind FROM public.billing_email_log l
                         WHERE l.organization_id = t.organization_id AND l.key = t.trial_key
                           AND l.kind LIKE 'trial\_%'
                         ORDER BY l.kind), '{}'::text[])
    FROM t
   WHERE NOT EXISTS (SELECT 1 FROM public.billing_email_log l
                      WHERE l.organization_id = t.organization_id AND l.kind = 'trial_ended' AND l.key = t.trial_key)
   ORDER BY t.trial_ends_at
$$;
REVOKE ALL ON FUNCTION public.billing_trial_email_candidates() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.billing_trial_email_candidates() TO service_role;

-- --- 4. Hourly tick: call the billing-emails function ------------------------------------
-- Reads two Vault secrets the owner creates once per project (docs/billing-emails.md):
--   project_url       https://<project-ref>.supabase.co
--   service_role_key  the project's service-role (secret) key
-- Returns the pg_net request id, or NULL when it did nothing (free beta on,
-- secrets missing, or no org has a trial email due — then no HTTP call at all).
CREATE OR REPLACE FUNCTION public.billing_emails_tick()
RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_url text;
  v_key text;
BEGIN
  IF public.billing_free_beta() THEN RETURN NULL; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.billing_trial_email_candidates()) THEN RETURN NULL; END IF;

  SELECT decrypted_secret INTO v_url FROM vault.decrypted_secrets WHERE name = 'project_url' LIMIT 1;
  SELECT decrypted_secret INTO v_key FROM vault.decrypted_secrets WHERE name = 'service_role_key' LIMIT 1;
  IF COALESCE(v_url, '') = '' OR COALESCE(v_key, '') = '' THEN
    RAISE LOG 'billing_emails_tick: Vault secrets project_url / service_role_key are not set; nothing sent';
    RETURN NULL;
  END IF;

  RETURN net.http_post(
    url := rtrim(v_url, '/') || '/functions/v1/billing-emails',
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_key),
    body := jsonb_build_object('source', 'cron'),
    timeout_milliseconds := 30000
  );
END;
$$;
REVOKE ALL ON FUNCTION public.billing_emails_tick() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.billing_emails_tick() TO service_role;

-- --- 5. Schedule (idempotent) -----------------------------------------------------------------
DO $do$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'billing-emails') THEN PERFORM cron.unschedule('billing-emails'); END IF;
END
$do$;
SELECT cron.schedule('billing-emails', '17 * * * *', 'SELECT public.billing_emails_tick();');
