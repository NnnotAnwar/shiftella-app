import { afterEach, describe, expect, it } from 'vitest';
import { checkoutLanded, checkoutStartSubscription, forgetCheckoutStart, rememberCheckoutStart } from './checkoutLanding';

const stripe = (status: 'trialing' | 'active' | 'past_due' | 'canceled' | 'incomplete', id: string | null) => ({
    source: 'stripe' as const,
    status,
    stripe_subscription_id: id,
});

describe('checkoutLanded', () => {
    it('waits while there is no row or it is not Stripe’s', () => {
        expect(checkoutLanded(null, '')).toBe(false);
        expect(checkoutLanded({ source: 'trial', status: 'trialing', stripe_subscription_id: null }, '')).toBe(false);
    });

    it('an old cancelled Stripe row is not the new subscription', () => {
        expect(checkoutLanded(stripe('canceled', 'sub_old'), 'sub_old')).toBe(false);
        expect(checkoutLanded(stripe('canceled', 'sub_old'), null)).toBe(false);
    });

    it('a live Stripe subscription has landed', () => {
        expect(checkoutLanded(stripe('trialing', 'sub_new'), 'sub_old')).toBe(true);
        expect(checkoutLanded(stripe('active', 'sub_new'), null)).toBe(true);
        expect(checkoutLanded(stripe('past_due', 'sub_new'), '')).toBe(true);
    });

    it('a different subscription than before counts, unless its payment is still incomplete', () => {
        expect(checkoutLanded(stripe('canceled', 'sub_new'), 'sub_old')).toBe(true);
        expect(checkoutLanded(stripe('incomplete', 'sub_new'), 'sub_old')).toBe(false);
    });
});

describe('checkout start memory', () => {
    afterEach(() => sessionStorage.clear());

    it('remembers the subscription id, "" for none, null when unknown', () => {
        expect(checkoutStartSubscription()).toBeNull();
        rememberCheckoutStart({ stripe_subscription_id: 'sub_1' });
        expect(checkoutStartSubscription()).toBe('sub_1');
        rememberCheckoutStart(null);
        expect(checkoutStartSubscription()).toBe('');
        forgetCheckoutStart();
        expect(checkoutStartSubscription()).toBeNull();
    });
});
