// Deno tests for the billing email flow (log, idempotency, beta, recipients)
// against an in-memory stand-in for the service-role client, Resend and the
// secrets (no real env access, so no --allow-env). Run from a copy outside the repo:
//   cp -R supabase/functions /tmp/fn && cd /tmp/fn && deno test _shared/billingEmailSend_test.ts
import { deepStrictEqual, strictEqual } from 'node:assert';
import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { type EnvGetter, runTrialEmails, sendPaymentFailedEmail } from './billingEmailSend.ts';

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.parse('2026-12-10T10:00:00Z');

interface LogRow {
    organization_id: string;
    kind: string;
    key: string;
    status: string;
    recipients?: number;
    detail?: string | null;
}

function fakeDb(opts: { beta?: boolean; trialEndsAt: string; recipients?: { email: string; language: string | null }[] }) {
    const log: LogRow[] = [];
    const same = (r: LogRow, m: Partial<LogRow>) => Object.entries(m).every(([k, v]) => (r as unknown as Record<string, unknown>)[k] === v);
    const recipients = (opts.recipients ?? [{ email: 'owner@example.com', language: 'cs' }]).map((r, i) => ({ user_id: `u${i}`, first_name: null, ...r }));
    const admin = {
        rpc(name: string) {
            if (name === 'billing_free_beta') return Promise.resolve({ data: !!opts.beta, error: null });
            if (name === 'billing_email_recipients') return Promise.resolve({ data: recipients, error: null });
            if (name === 'billing_trial_email_candidates') {
                const key = opts.trialEndsAt.slice(0, 10);
                const logged = log.filter((l) => l.organization_id === 'org1' && l.key === key && l.kind.startsWith('trial_')).map((l) => l.kind);
                const done = logged.includes('trial_ended');
                return Promise.resolve({
                    data: done ? [] : [{ organization_id: 'org1', org_name: 'Kavárna', trial_ends_at: opts.trialEndsAt, trial_key: key, logged }],
                    error: null,
                });
            }
            throw new Error(`unexpected rpc ${name}`);
        },
        from(table: string) {
            if (table === 'organizations') {
                return { select: () => ({ eq: () => ({ maybeSingle: () => Promise.resolve({ data: { name: 'Kavárna' }, error: null }) }) }) };
            }
            return {
                upsert(row: LogRow) {
                    const exists = log.some((l) => same(l, { organization_id: row.organization_id, kind: row.kind, key: row.key }));
                    if (!exists) log.push({ ...row });
                    return { select: () => Promise.resolve({ data: exists ? [] : [{ id: log.length }], error: null }) };
                },
                update(patch: Partial<LogRow>) {
                    return { match: (m: Partial<LogRow>) => (log.filter((l) => same(l, m)).forEach((l) => Object.assign(l, patch)), Promise.resolve({ error: null })) };
                },
                delete() {
                    return {
                        match: (m: Partial<LogRow>) => {
                            for (let i = log.length - 1; i >= 0; i--) if (same(log[i], m)) log.splice(i, 1);
                            return Promise.resolve({ error: null });
                        },
                    };
                },
            };
        },
    };
    return { admin: admin as unknown as SupabaseClient, log };
}

function fakeResend(status = 200) {
    const calls: { to: string; subject: string; key: string | null }[] = [];
    const fetcher = ((_url: string, init: RequestInit) => {
        const body = JSON.parse(String(init.body));
        calls.push({ to: body.to[0], subject: body.subject, key: (init.headers as Record<string, string>)['Idempotency-Key'] ?? null });
        return Promise.resolve(new Response(JSON.stringify(status === 200 ? { id: 'em_1' } : { message: 'nope' }), { status }));
    }) as typeof fetch;
    return { fetcher, calls };
}

/** The secrets the code sees, without touching the real environment. */
function envOf(vars: Record<string, string | undefined>): EnvGetter {
    return (name) => vars[name];
}

const ENV = envOf({ RESEND_API_KEY: 're_test', EMAIL_FROM: 'Shiftella <billing@shiftella.app>', APP_URL: 'https://shiftella.app/' });

Deno.test(
    'trial: catch-up sends the latest stage once, logs the earlier as skipped, second run is a no-op',
    async () => {
        const end = new Date(NOW + 2 * DAY).toISOString(); // 2 days left → day 27 is due
        const { admin, log } = fakeDb({ trialEndsAt: end });
        const r = fakeResend();
        const first = await runTrialEmails(admin, NOW, r.fetcher, ENV);
        deepStrictEqual(first, { candidates: 1, sent: 1, failed: 0 });
        strictEqual(r.calls.length, 1);
        strictEqual(r.calls[0].subject, 'Zkušební období Shiftella končí za 2 dny');
        deepStrictEqual(log.map((l) => [l.kind, l.status]).sort(), [['trial_day1', 'skipped'], ['trial_day20', 'skipped'], ['trial_day27', 'sent']]);
        const second = await runTrialEmails(admin, NOW + 60 * 60 * 1000, r.fetcher, ENV);
        strictEqual(second.sent, 0);
        strictEqual(r.calls.length, 1);
    },
);

Deno.test(
    'trial: nothing during the free beta or without the Resend secrets',
    async () => {
        const { admin, log } = fakeDb({ beta: true, trialEndsAt: new Date(NOW + 20 * DAY).toISOString() });
        const r = fakeResend();
        strictEqual((await runTrialEmails(admin, NOW, r.fetcher, ENV)).skipped, 'free_beta');
        strictEqual(r.calls.length + log.length, 0);
        const noKey = envOf({ EMAIL_FROM: 'Shiftella <billing@shiftella.app>', APP_URL: 'https://shiftella.app/' });
        const db = fakeDb({ trialEndsAt: new Date(NOW + 20 * DAY).toISOString() });
        strictEqual((await runTrialEmails(db.admin, NOW, r.fetcher, noKey)).skipped, 'not_configured');
        strictEqual(db.log.length, 0);
        strictEqual(r.calls.length, 0);
    },
);

Deno.test(
    'trial: a failed send is not logged as sent, so the next run retries',
    async () => {
        const { admin, log } = fakeDb({ trialEndsAt: new Date(NOW + 25 * DAY).toISOString() });
        const bad = fakeResend(500);
        strictEqual((await runTrialEmails(admin, NOW, bad.fetcher, ENV)).failed, 1);
        strictEqual(log.length, 0);
        const good = fakeResend();
        strictEqual((await runTrialEmails(admin, NOW, good.fetcher, ENV)).sent, 1);
        deepStrictEqual(log.map((l) => [l.kind, l.status, l.recipients]), [['trial_day1', 'sent', 1]]);
    },
);

Deno.test(
    'payment_failed: once per invoice, per-recipient language, during the beta too',
    async () => {
        const { admin, log } = fakeDb({
            beta: true,
            trialEndsAt: new Date(NOW).toISOString(),
            recipients: [{ email: 'a@example.com', language: 'en' }, { email: 'b@example.com', language: 'uk' }],
        });
        const r = fakeResend();
        const invoice = { id: 'in_1', amount_due: 1790, currency: 'eur', customer_email: 'billing@example.com' };
        strictEqual(await sendPaymentFailedEmail(admin, 'org1', invoice, r.fetcher, ENV), 'sent');
        strictEqual(await sendPaymentFailedEmail(admin, 'org1', invoice, r.fetcher, ENV), 'duplicate');
        strictEqual(await sendPaymentFailedEmail(admin, null, invoice, r.fetcher, ENV), 'skipped');
        strictEqual(r.calls.length, 2);
        deepStrictEqual(r.calls.map((c) => c.to), ['a@example.com', 'b@example.com']);
        strictEqual(r.calls[0].subject, 'Payment failed for your Shiftella subscription');
        strictEqual(r.calls[1].subject, 'Не вдалося оплатити підписку Shiftella');
        strictEqual(r.calls[0].key, 'billing:org1:payment_failed:in_1:u0');
        deepStrictEqual(log.map((l) => [l.kind, l.key, l.status, l.recipients]), [['payment_failed', 'in_1', 'sent', 2]]);
    },
);

Deno.test(
    'payment_failed: no billing manager → the Stripe customer email',
    async () => {
        const { admin } = fakeDb({ trialEndsAt: new Date(NOW).toISOString(), recipients: [] });
        const r = fakeResend();
        const invoice = { id: 'in_2', amount_due: 44900, currency: 'czk', customer_email: 'pay@example.com' };
        strictEqual(await sendPaymentFailedEmail(admin, 'org1', invoice, r.fetcher, ENV), 'sent');
        deepStrictEqual(r.calls.map((c) => [c.to, c.subject]), [['pay@example.com', 'Platba za předplatné Shiftella se nezdařila']]);
    },
);
