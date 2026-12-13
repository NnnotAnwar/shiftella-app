// =============================================================================
// EDGE FUNCTION: billing-emails
// -----------------------------------------------------------------------------
// The hourly trial emails (day 1, 10 days left, 3 days left, trial ended) to
// each organization's billing managers. Called by pg_cron through
// public.billing_emails_tick() (pg_net, service-role bearer from Vault); see
// supabase/migrations/20261210120000_billing_emails.sql and
// docs/billing-emails.md. Payment-failed emails are sent by stripe-webhook.
//
// Does nothing (and says so) while the free beta is on or while RESEND_API_KEY /
// EMAIL_FROM are not set. Every email is logged in billing_email_log and sent
// at most once per org per trial.
//
// Deploy: supabase functions deploy billing-emails --no-verify-jwt
// (cron calls it server-to-server; only a service-role bearer gets in.)
// =============================================================================

import { isTrustedCaller } from '../_shared/callerAuth.ts';
import { json, serviceClient } from '../_shared/billing.ts';
import { runTrialEmails } from '../_shared/billingEmailSend.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SERVICE_ROLE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

Deno.serve(async (req) => {
    if (req.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);
    if (!(await isTrustedCaller(req, { serviceKey: SERVICE_ROLE, supabaseUrl: SUPABASE_URL }))) {
        return json({ error: 'unauthorized' }, 401);
    }
    try {
        const result = await runTrialEmails(serviceClient());
        console.log('[billing-emails]', JSON.stringify(result));
        return json({ ok: true, ...result });
    } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        console.error('[billing-emails]', message);
        return json({ error: 'Unexpected error.' }, 500);
    }
});
