import type { Subscription } from './entitlements';

/**
 * Back from Stripe Checkout, the webhook writes the new subscription a moment
 * later. Until it has, the page shows "activating…" instead of the Buy buttons
 * (a second tap would start a second subscription).
 *
 * The old row can already be Stripe's — a cancelled subscription keeps
 * source 'stripe', status 'canceled' — so "it's Stripe's" isn't enough: the
 * checkout has landed once the row is live, or once it carries a different
 * Stripe subscription than before the redirect (remembered here).
 */

const KEY = 'shiftella.checkout.previousSubscription';
const LIVE: readonly string[] = ['trialing', 'active', 'past_due'];

/** Before redirecting to Checkout: remember which Stripe subscription the org had ('' = none). */
export function rememberCheckoutStart(sub: Pick<Subscription, 'stripe_subscription_id'> | null | undefined): void {
    try {
        sessionStorage.setItem(KEY, sub?.stripe_subscription_id ?? '');
    } catch {
        /* storage blocked — the live-status rule still works */
    }
}

/** The subscription id remembered before Checkout: '' = none, null = unknown. */
export function checkoutStartSubscription(): string | null {
    try {
        return sessionStorage.getItem(KEY);
    } catch {
        return null;
    }
}

export function forgetCheckoutStart(): void {
    try {
        sessionStorage.removeItem(KEY);
    } catch {
        /* ignore */
    }
}

/**
 * Has the webhook written the subscription Checkout created? `previousId` is
 * the Stripe subscription before the redirect ('' = none, null = unknown).
 */
export function checkoutLanded(
    sub: Pick<Subscription, 'source' | 'status' | 'stripe_subscription_id'> | null | undefined,
    previousId: string | null,
): boolean {
    if (!sub || sub.source !== 'stripe') return false;
    if (LIVE.includes(sub.status)) return true;
    // A new subscription that isn't live (e.g. payment still incomplete) keeps us waiting;
    // any other new one has landed.
    return previousId !== null && !!sub.stripe_subscription_id && sub.stripe_subscription_id !== previousId && sub.status !== 'incomplete';
}
