// Deno tests for the pure billing-change-plan helpers. Run from a copy outside
// the repo (the root package.json confuses Deno's npm resolution):
//   cp -R supabase/functions /tmp/fn && cd /tmp/fn && deno test _shared/billing_test.ts
import { deepStrictEqual, strictEqual } from 'node:assert';
import {
    cancelFlagTarget,
    changeRefusal,
    endsAtOf,
    isFlatTeamPrice,
    isForeignKeyViolation,
    noChargePreview,
    parseChangeRequest,
    planForPrice,
    priceFor,
    paymentBehaviorFor,
    prorationForChange,
    quantityFor,
    stripeLocale,
    summarizePreview,
    seatUpdateBilling,
} from './billing.ts';

const NOW = Date.parse('2026-12-10T10:00:00Z');
const live = {
    manual_plan: null,
    manual_until: null,
    source: 'stripe' as const,
    status: 'active' as const,
    stripe_subscription_id: 'sub_1',
};

Deno.test('parseChangeRequest: switch, free (cancel), resume, junk', () => {
    deepStrictEqual(parseChangeRequest({ plan: 'team', interval: 'year' }), { kind: 'switch', plan: 'team', interval: 'year' });
    deepStrictEqual(parseChangeRequest({ plan: 'free' }), { kind: 'cancel' });
    deepStrictEqual(parseChangeRequest({ plan: 'free', interval: 'month' }), { kind: 'cancel' });
    deepStrictEqual(parseChangeRequest({ action: 'resume' }), { kind: 'resume' });
    strictEqual(parseChangeRequest({ action: 'delete' }), null);
    strictEqual(parseChangeRequest({ plan: 'team' }), null);
    strictEqual(parseChangeRequest({ plan: 'gold', interval: 'month' }), null);
    strictEqual(parseChangeRequest(null), null);
});

Deno.test('changeRefusal: gifts, grandfathered, no live subscription', () => {
    strictEqual(changeRefusal(live, NOW), null);
    strictEqual(changeRefusal({ ...live, status: 'trialing' }, NOW), null);
    strictEqual(changeRefusal({ ...live, status: 'past_due' }, NOW), null);
    strictEqual(changeRefusal({ ...live, manual_plan: 'team' }, NOW)?.code, 'GRANTED');
    strictEqual(changeRefusal({ ...live, manual_plan: 'team', manual_until: '2026-12-01T00:00:00Z' }, NOW), null); // expired gift
    strictEqual(changeRefusal({ ...live, source: 'grandfathered' }, NOW)?.code, 'GRANDFATHERED');
    strictEqual(changeRefusal({ ...live, status: 'canceled' }, NOW)?.code, 'NO_SUBSCRIPTION');
    strictEqual(changeRefusal({ ...live, stripe_subscription_id: null }, NOW)?.code, 'NO_SUBSCRIPTION');
    strictEqual(changeRefusal(null, NOW)?.code, 'NO_SUBSCRIPTION');
});

Deno.test('cancelFlagTarget: only the cancel flag moves, unchanged when already so', () => {
    strictEqual(cancelFlagTarget('cancel', false), true);
    strictEqual(cancelFlagTarget('cancel', true), null);
    strictEqual(cancelFlagTarget('resume', true), false);
    strictEqual(cancelFlagTarget('resume', false), null);
});

Deno.test('endsAtOf: cancel_at, else the period end', () => {
    strictEqual(endsAtOf({ cancel_at: 1_800_000_000, current_period_end: 1_700_000_000 }), new Date(1_800_000_000_000).toISOString());
    strictEqual(endsAtOf({ cancel_at: null, current_period_end: 1_700_000_000 }), new Date(1_700_000_000_000).toISOString());
    strictEqual(endsAtOf({}), null);
});

Deno.test('paymentBehaviorFor: an upgrade charged now applies only once paid', () => {
    const team = { plan: 'team' as const, interval: 'month' as const };
    const business = { plan: 'business' as const, interval: 'month' as const };
    const teamYear = { plan: 'team' as const, interval: 'year' as const };
    strictEqual(paymentBehaviorFor(prorationForChange(team, business, 'active')), 'pending_if_incomplete');
    strictEqual(paymentBehaviorFor(prorationForChange(team, teamYear, 'past_due')), 'pending_if_incomplete');
    strictEqual(paymentBehaviorFor(prorationForChange(business, team, 'active')), 'allow_incomplete');
    strictEqual(paymentBehaviorFor(prorationForChange(team, business, 'trialing')), 'allow_incomplete');
});

Deno.test('parseChangeRequest: preview flag and a fresh prorationDate only', () => {
    const now = Math.floor(NOW / 1000);
    deepStrictEqual(parseChangeRequest({ plan: 'business', interval: 'year', preview: true }, NOW), {
        kind: 'switch',
        plan: 'business',
        interval: 'year',
        preview: true,
    });
    deepStrictEqual(parseChangeRequest({ plan: 'business', interval: 'year', prorationDate: now - 120 }, NOW), {
        kind: 'switch',
        plan: 'business',
        interval: 'year',
        prorationDate: now - 120,
    });
    // stale (> 1 h), in the future, not an integer, or a truthy non-boolean preview → ignored
    for (const bad of [now - 3601, now + 60, now - 1.5, '123']) {
        deepStrictEqual(parseChangeRequest({ plan: 'team', interval: 'month', prorationDate: bad }, NOW), { kind: 'switch', plan: 'team', interval: 'month' });
    }
    deepStrictEqual(parseChangeRequest({ plan: 'team', interval: 'month', preview: 'yes' }, NOW), { kind: 'switch', plan: 'team', interval: 'month' });
});

Deno.test('summarizePreview: monthly Business → yearly with a carried-over 1 Kč balance', () => {
    // 10 × 432 Kč for the year, minus the unused part of the month, plus 1 Kč below Stripe's minimum from before.
    const p = summarizePreview({ amount_due: 387_102, currency: 'czk', lines: { data: [{ amount: -44_998 }, { amount: 432_000 }] } }, 1_700_000_000);
    deepStrictEqual(p, {
        chargedNow: true,
        dueNow: 387_102,
        newCharges: 432_000,
        credit: 44_998,
        balance: 100,
        currency: 'czk',
        prorationDate: 1_700_000_000,
    });
    strictEqual(noChargePreview().chargedNow, false);
});

Deno.test('stripeLocale: cs and sk as is, everything else English (Stripe has no Ukrainian)', () => {
    strictEqual(stripeLocale('cs'), 'cs');
    strictEqual(stripeLocale('sk'), 'sk');
    strictEqual(stripeLocale('uk'), 'en');
    strictEqual(stripeLocale('en'), 'en');
    strictEqual(stripeLocale(undefined), 'en');
});

Deno.test('Team prices: the graduated price wins, the legacy flat one still maps (quantity 1)', () => {
    const both: Record<string, string> = {
        STRIPE_PRICE_TEAM_TIERED_MONTH: 'price_tm_tiered',
        STRIPE_PRICE_TEAM_TIERED_YEAR: 'price_ty_tiered',
        STRIPE_PRICE_TEAM_MONTH: 'price_tm_flat',
        STRIPE_PRICE_TEAM_YEAR: 'price_ty_flat',
        STRIPE_PRICE_BUSINESS_MONTH: 'price_bm',
    };
    const env = (n: string) => both[n];
    strictEqual(priceFor('team', 'month', env), 'price_tm_tiered');
    strictEqual(priceFor('team', 'year', env), 'price_ty_tiered');
    strictEqual(priceFor('business', 'month', env), 'price_bm');
    deepStrictEqual(planForPrice('price_tm_flat', env), { plan: 'team', interval: 'month' });
    deepStrictEqual(planForPrice('price_ty_tiered', env), { plan: 'team', interval: 'year' });
    strictEqual(planForPrice('price_other', env), null);
    strictEqual(isFlatTeamPrice('price_tm_flat', env), true);
    strictEqual(isFlatTeamPrice('price_tm_tiered', env), false);
    strictEqual(isFlatTeamPrice('price_bm', env), false);

    // Only the legacy secrets set: Team still sells, flat.
    const legacy = (n: string) => ({ STRIPE_PRICE_TEAM_MONTH: 'price_tm_flat' } as Record<string, string>)[n];
    strictEqual(priceFor('team', 'month', legacy), 'price_tm_flat');
    strictEqual(isFlatTeamPrice('price_tm_flat', legacy), true);
    let message = '';
    try {
        priceFor('team', 'year', legacy);
    } catch (err) {
        message = (err as Error).message;
    }
    strictEqual(message.includes('STRIPE_PRICE_TEAM_TIERED_YEAR'), true);
});

Deno.test('quantityFor: Team = members (graduated), 1 on a flat price; Business min. 10', () => {
    strictEqual(quantityFor('team', 4), 4);
    strictEqual(quantityFor('team', 23), 23);
    strictEqual(quantityFor('team', 0), 1);
    strictEqual(quantityFor('team', 23, true), 1);
    strictEqual(quantityFor('business', 4), 10);
    strictEqual(quantityFor('business', 23), 23);
    strictEqual(quantityFor('business', 23, true), 23);
});

Deno.test('isForeignKeyViolation: only Postgres 23503 (a deleted organization)', () => {
    strictEqual(isForeignKeyViolation({ code: '23503' }), true);
    strictEqual(isForeignKeyViolation({ code: '23505' }), false);
    strictEqual(isForeignKeyViolation({ code: null }), false);
    strictEqual(isForeignKeyViolation(null), false);
    strictEqual(isForeignKeyViolation(undefined), false);
});

Deno.test('seatUpdateBilling: yearly seats are collected monthly, not one invoice per invite', () => {
    deepStrictEqual(seatUpdateBilling('year', true), {
        proration_behavior: 'create_prorations',
        pending_invoice_item_interval: { interval: 'month', interval_count: 1 },
    });
    deepStrictEqual(seatUpdateBilling('month', true), { proration_behavior: 'create_prorations' });
    deepStrictEqual(seatUpdateBilling('year', false), { proration_behavior: 'none' });
});
