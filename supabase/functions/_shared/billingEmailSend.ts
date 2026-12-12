// =============================================================================
// SHARED: billing emails — recipients, idempotency log, Resend delivery.
// -----------------------------------------------------------------------------
// Used by the billing-emails function (hourly trial emails, called by pg_cron)
// and by stripe-webhook (payment_failed). Copy and stage selection are in
// billingEmails.ts (pure, tested); this file does the I/O.
//
// Secrets: RESEND_API_KEY, EMAIL_FROM (e.g. "Shiftella <billing@shiftella.app>"),
// APP_URL (for the Billing page link). Without RESEND_API_KEY or EMAIL_FROM
// nothing is sent and nothing is logged — it just says so in the logs.
// =============================================================================

import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { appUrl, freeBetaOn } from './billing.ts';
import {
    type BillingEmailKind,
    daysLeft,
    dueTrialStage,
    emailLang,
    type EmailLang,
    type EmailVars,
    formatAmount,
    renderBillingEmail,
} from './billingEmails.ts';

const RESEND_URL = 'https://api.resend.com/emails';

/** Reads a secret. The default is the real environment; tests pass their own so they need no --allow-env. */
export type EnvGetter = (name: string) => string | undefined;
const realEnv: EnvGetter = (name) => Deno.env.get(name);

export interface EmailConfig {
    apiKey: string;
    from: string;
}

/** Resend settings from the secrets, or null (→ send nothing) when either is missing. */
export function emailConfig(env: EnvGetter = realEnv): EmailConfig | null {
    const apiKey = env('RESEND_API_KEY')?.trim();
    const from = env('EMAIL_FROM')?.trim();
    if (!apiKey || !from) {
        console.log('[billing-emails] RESEND_API_KEY or EMAIL_FROM is not set; not sending');
        return null;
    }
    return { apiKey, from };
}

export interface OutgoingEmail {
    to: string;
    subject: string;
    html: string;
    text: string;
    /** Resend de-duplicates retries with the same key for 24 h. */
    idempotencyKey: string;
}

/** One email through Resend's HTTP API. Never throws. */
export async function sendViaResend(cfg: EmailConfig, msg: OutgoingEmail, fetcher: typeof fetch = fetch): Promise<{ ok: boolean; id?: string; status?: number; error?: string }> {
    const body = JSON.stringify({ from: cfg.from, to: [msg.to], subject: msg.subject, html: msg.html, text: msg.text });
    const headers = {
        Authorization: `Bearer ${cfg.apiKey}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': msg.idempotencyKey.slice(0, 256),
    };
    for (let attempt = 0; attempt < 2; attempt++) {
        try {
            const res = await fetcher(RESEND_URL, { method: 'POST', headers, body });
            const data = await res.json().catch(() => ({}));
            if (res.ok) return { ok: true, id: data?.id, status: res.status };
            // Rate limited (default 2 requests / s): wait a moment and try once more.
            if (res.status === 429 && attempt === 0) {
                await new Promise((r) => setTimeout(r, 1100));
                continue;
            }
            return { ok: false, status: res.status, error: String(data?.message ?? data?.name ?? res.statusText) };
        } catch (err) {
            return { ok: false, error: err instanceof Error ? err.message : String(err) };
        }
    }
    return { ok: false, error: 'rate limited' };
}

export interface Recipient {
    user_id: string | null;
    email: string;
    first_name: string | null;
    language: string | null;
}

/** The org's billing managers (Head Admins who have signed in, no demo people). */
export async function billingRecipients(admin: SupabaseClient, orgId: string): Promise<Recipient[]> {
    const { data, error } = await admin.rpc('billing_email_recipients', { p_org: orgId });
    if (error) throw new Error(`billing_email_recipients: ${error.message}`);
    return (data ?? []) as Recipient[];
}

type LogStatus = 'sending' | 'sent' | 'skipped';

/** Write (org, kind, key) to the log unless it's already there. true = this call wrote it. */
async function claim(admin: SupabaseClient, orgId: string, kind: BillingEmailKind, key: string, status: LogStatus, detail?: string): Promise<boolean> {
    const { data, error } = await admin
        .from('billing_email_log')
        .upsert({ organization_id: orgId, kind, key, status, detail: detail ?? null }, { onConflict: 'organization_id,kind,key', ignoreDuplicates: true })
        .select('id');
    if (error) throw new Error(`billing_email_log: ${error.message}`);
    return (data ?? []).length > 0;
}

export type SendOutcome = 'sent' | 'duplicate' | 'no_recipients' | 'failed';

/**
 * Send one billing email to every billing manager of an org, at most once per
 * (org, kind, key). If every send fails the claim is removed, so the next run
 * (cron or a Stripe retry) tries again; Resend's Idempotency-Key guards against
 * a duplicate when a send did go out but its answer was lost.
 */
export async function sendOrgEmail(
    admin: SupabaseClient,
    cfg: EmailConfig,
    opts: {
        orgId: string;
        kind: BillingEmailKind;
        key: string;
        vars: (lang: EmailLang) => EmailVars;
        /** Used when the org has no billing manager to write to (e.g. the Stripe customer email). */
        fallbackEmail?: string | null;
    },
    fetcher: typeof fetch = fetch,
): Promise<SendOutcome> {
    const { orgId, kind, key } = opts;
    let recipients = await billingRecipients(admin, orgId);
    if (recipients.length === 0 && opts.fallbackEmail) {
        recipients = [{ user_id: null, email: opts.fallbackEmail, first_name: null, language: null }];
    }
    if (recipients.length === 0) {
        await claim(admin, orgId, kind, key, 'skipped', 'no recipients');
        return 'no_recipients';
    }
    if (!(await claim(admin, orgId, kind, key, 'sending'))) return 'duplicate';

    let sent = 0;
    const errors: string[] = [];
    for (const r of recipients) {
        const lang = emailLang(r.language);
        const email = renderBillingEmail(kind, lang, { ...opts.vars(lang), firstName: r.first_name });
        const res = await sendViaResend(
            cfg,
            { to: r.email, ...email, idempotencyKey: `billing:${orgId}:${kind}:${key}:${r.user_id ?? r.email}` },
            fetcher,
        );
        if (res.ok) sent++;
        else errors.push(`${res.status ?? ''} ${res.error ?? ''}`.trim());
    }

    if (sent === 0) {
        console.error('[billing-emails] send failed', orgId, kind, errors.join('; '));
        await admin.from('billing_email_log').delete().match({ organization_id: orgId, kind, key, status: 'sending' });
        return 'failed';
    }
    await admin
        .from('billing_email_log')
        .update({ status: 'sent', recipients: sent, detail: errors.length ? errors.join('; ').slice(0, 500) : null })
        .match({ organization_id: orgId, kind, key });
    return 'sent';
}

function billingUrl(env: EnvGetter): string {
    return `${appUrl(env)}/billing`;
}

export interface TrialRunResult {
    skipped?: 'not_configured' | 'free_beta';
    candidates: number;
    sent: number;
    failed: number;
}

interface TrialCandidate {
    organization_id: string;
    org_name: string;
    trial_ends_at: string;
    trial_key: string;
    logged: string[] | null;
}

/**
 * The hourly trial pass: for every org in (or just out of) the no-card trial,
 * send the latest due stage and log the superseded ones as skipped.
 */
export async function runTrialEmails(
    admin: SupabaseClient,
    now = Date.now(),
    fetcher: typeof fetch = fetch,
    env: EnvGetter = realEnv,
): Promise<TrialRunResult> {
    const result: TrialRunResult = { candidates: 0, sent: 0, failed: 0 };
    const cfg = emailConfig(env);
    if (!cfg) return { ...result, skipped: 'not_configured' };
    if (await freeBetaOn(admin)) return { ...result, skipped: 'free_beta' };

    const { data, error } = await admin.rpc('billing_trial_email_candidates');
    if (error) throw new Error(`billing_trial_email_candidates: ${error.message}`);
    const rows = (data ?? []) as TrialCandidate[];
    result.candidates = rows.length;
    const url = billingUrl(env);

    for (const row of rows) {
        const { send, skip } = dueTrialStage(row.trial_ends_at, now, row.logged ?? []);
        if (!send) continue;
        try {
            for (const s of skip) await claim(admin, row.organization_id, s, row.trial_key, 'skipped', `superseded by ${send}`);
            const outcome = await sendOrgEmail(
                admin,
                cfg,
                {
                    orgId: row.organization_id,
                    kind: send,
                    key: row.trial_key,
                    vars: () => ({ orgName: row.org_name, billingUrl: url, trialEndsAt: row.trial_ends_at, daysLeft: daysLeft(row.trial_ends_at, now) }),
                },
                fetcher,
            );
            if (outcome === 'sent') result.sent++;
            if (outcome === 'failed') result.failed++;
        } catch (err) {
            result.failed++;
            console.error('[billing-emails] trial email failed', row.organization_id, send, err instanceof Error ? err.message : err);
        }
    }
    return result;
}

/** What stripe-webhook passes in from an invoice.payment_failed event. */
export interface FailedInvoice {
    id: string;
    amount_due?: number | null;
    currency?: string | null;
    customer_email?: string | null;
}

/**
 * "Payment failed" for a Stripe invoice — once per invoice (Stripe sends the
 * event again on every retry). Sent during the free beta too: only a real
 * paying subscription can fail a payment. Best effort: never throws, so the
 * webhook's own work (status → past_due) is never rolled back or retried for it.
 */
export async function sendPaymentFailedEmail(
    admin: SupabaseClient,
    orgId: string | null | undefined,
    invoice: FailedInvoice,
    fetcher: typeof fetch = fetch,
    env: EnvGetter = realEnv,
): Promise<SendOutcome | 'skipped'> {
    try {
        if (!orgId || !invoice?.id) return 'skipped';
        const cfg = emailConfig(env);
        if (!cfg) return 'skipped';
        const { data: org } = await admin.from('organizations').select('name').eq('id', orgId).maybeSingle();
        const orgName = (org?.name as string | undefined) ?? 'Shiftella';
        const url = billingUrl(env);
        return await sendOrgEmail(
            admin,
            cfg,
            {
                orgId,
                kind: 'payment_failed',
                key: invoice.id,
                fallbackEmail: invoice.customer_email ?? null,
                vars: (lang) => ({ orgName, billingUrl: url, amount: formatAmount(invoice.amount_due, invoice.currency, lang) }),
            },
            fetcher,
        );
    } catch (err) {
        console.error('[billing-emails] payment_failed email failed', orgId, invoice?.id, err instanceof Error ? err.message : err);
        return 'failed';
    }
}
