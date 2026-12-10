// Deno tests for the billing email flow (log, idempotency, beta, recipients)
// against an in-memory stand-in for the service-role client and Resend. Run from
// a copy outside the repo:
//   cp -R supabase/functions /tmp/fn && cd /tmp/fn && deno test --allow-env --allow-net=esm.sh _shared/billingEmailSend_test.ts
import { deepStrictEqual, strictEqual } from 'node:assert';
import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { runTrialEmails, sendPaymentFailedEmail } from './billingEmailSend.ts';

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

function withEnv(vars: Record<string, string | undefined>, fn: () => Promise<void>) {
    return async () => {
        const old: Record<string, string | undefined> = {};
        for (const [k, v] of Object.entries(vars)) {
            old[k] = Deno.env.get(k);
            if (v === undefined) Deno.env.delete(k);
            else Deno.env.set(k, v);
        }
        try {
            await fn();
        } finally {
            for (const [k, v] of Object.entries(old)) {
                if (v === undefined) Deno.env.delete(k);
                else Deno.env.set(k, v);
            }
        }
    };
}

const ENV = { RESEND_API_KEY: 're_test', EMAIL_FROM: 'Shiftella <billing@shiftella.app>', APP_URL: 'https://shiftella.app/' };

Deno.test(
    'trial: catch-up sends the latest stage once, logs the earlier as skipped, second run is a no-op',
    withEnv(ENV, async () => {
        const end = new Date(NOW + 2 * DAY).toISOString(); // 2 days left → day 27 is due
        const { admin, log } = fakeDb({ trialEndsAt: end });
        const r = fakeResend();
        const first = await runTrialEmails(admin, NOW, r.fetcher);
        deepStrictEqual(first, { candidates: 1, sent: 1, failed: 0 });
        strictEqual(r.calls.length, 1);
        strictEqual(r.calls[0].subject, 'Zkušební období Shiftella končí za 2 dny');
        deepStrictEqual(log.map((l) => [l.kind, l.status]).sort(), [['trial_day1', 'skipped'], ['trial_day20', 'skipped'], ['trial_day27', 'sent']]);
        const second = await runTrialEmails(admin, NOW + 60 * 60 * 1000, r.fetcher);
        strictEqual(second.sent, 0);
        strictEqual(r.calls.length, 1);
    }),
);

Deno.test(
    'trial: nothing during the free beta or without the Resend secrets',
    withEnv(ENV, async () => {
        const { admin, log } = fakeDb({ beta: true, trialEndsAt: new Date(NOW + 20 * DAY).toISOString() });
        const r = fakeResend();
        strictEqual((await runTrialEmails(admin, NOW, r.fetcher)).skipped, 'free_beta');
        strictEqual(r.calls.length + log.length, 0);
        await withEnv({ RESEND_API_KEY: undefined }, async () => {
            const db = fakeDb({ trialEndsAt: new Date(NOW + 20 * DAY).toISOString() });
            strictEqual((await runTrialEmails(db.admin, NOW, r.fetcher)).skipped, 'not_configured');
            strictEqual(db.log.length, 0);
        })();
        strictEqual(r.calls.length, 0);
    }),
);

Deno.test(
    'trial: a failed send is not logged as sent, so the next run retries',
    withEnv(ENV, async () => {
        const { admin, log } = fakeDb({ trialEndsAt: new Date(NOW + 25 * DAY).toISOString() });
        const bad = fakeResend(500);
        strictEqual((await runTrialEmails(admin, NOW, bad.fetcher)).failed, 1);
        strictEqual(log.length, 0);
        const good = fakeResend();
        strictEqual((await runTrialEmails(admin, NOW, good.fetcher)).sent, 1);
        deepStrictEqual(log.map((l) => [l.kind, l.status, l.recipients]), [['trial_day1', 'sent', 1]]);
    }),
);

Deno.test(
    'payment_failed: once per invoice, per-recipient language, during the beta too',
    withEnv(ENV, async () => {
        const { admin, log } = fakeDb({
            beta: true,
            trialEndsAt: new Date(NOW).toISOString(),
            recipients: [{ email: 'a@example.com', language: 'en' }, { email: 'b@example.com', language: 'uk' }],
        });
        const r = fakeResend();
        const invoice = { id: 'in_1', amount_due: 1790, currency: 'eur', customer_email: 'billing@example.com' };
        const realFetch = globalThis.fetch;
        globalThis.fetch = r.fetcher;
        try {
            strictEqual(await sendPaymentFailedEmail(admin, 'org1', invoice), 'sent');
            strictEqual(await sendPaymentFailedEmail(admin, 'org1', invoice), 'duplicate');
            strictEqual(await sendPaymentFailedEmail(admin, null, invoice), 'skipped');
        } finally {
            globalThis.fetch = realFetch;
        }
        strictEqual(r.calls.length, 2);
        deepStrictEqual(r.calls.map((c) => c.to), ['a@example.com', 'b@example.com']);
        strictEqual(r.calls[0].subject, 'Payment failed for your Shiftella subscription');
        strictEqual(r.calls[1].subject, 'Не вдалося оплатити підписку Shiftella');
        strictEqual(r.calls[0].key, 'billing:org1:payment_failed:in_1:u0');
        deepStrictEqual(log.map((l) => [l.kind, l.key, l.status, l.recipients]), [['payment_failed', 'in_1', 'sent', 2]]);
    }),
);

Deno.test(
    'payment_failed: no billing manager → the Stripe customer email',
    withEnv(ENV, async () => {
        const { admin } = fakeDb({ trialEndsAt: new Date(NOW).toISOString(), recipients: [] });
        const r = fakeResend();
        const realFetch = globalThis.fetch;
        globalThis.fetch = r.fetcher;
        try {
            strictEqual(await sendPaymentFailedEmail(admin, 'org1', { id: 'in_2', amount_due: 44900, currency: 'czk', customer_email: 'pay@example.com' }), 'sent');
        } finally {
            globalThis.fetch = realFetch;
        }
        deepStrictEqual(r.calls.map((c) => [c.to, c.subject]), [['pay@example.com', 'Platba za předplatné Shiftella se nezdařila']]);
    }),
);
