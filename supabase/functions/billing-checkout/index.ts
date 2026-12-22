// =============================================================================
// EDGE FUNCTION: billing-checkout
// -----------------------------------------------------------------------------
// Starts a Stripe Checkout Session for the CALLER's organization.
// Body: { plan: 'team' | 'business', interval: 'month' | 'year', language? }
//
// Authorization (from the JWT, never the body): Superadmin or the org's Head
// Admin (has_permission('billing', 'write')).
//
//   • Team      — graduated price, quantity = members: the first 15 people are
//                 one flat amount, each one above is billed (3 locations max).
//                 A legacy flat Team price (quantity 1) still works.
//   • Business  — per member, quantity = members (minimum 10).
//   • Days left on the no-card trial carry over (Stripe trial_end) when more
//     than 2 days remain, so upgrading early never costs trial days.
//   • Refused (409 FREE_BETA) while the free beta is on (app_settings).
//   • Refused (409) when the org already has a live Stripe subscription (plan
//     changes go through billing-change-plan), is grandfathered, or has an
//     active Superadmin grant.
//
// Deploy: supabase functions deploy billing-checkout
// =============================================================================

import {
    appUrl,
    FREE_BETA_REFUSAL,
    freeBetaOn,
    hasActiveGrant,
    isFlatTeamPrice,
    json,
    corsHeaders,
    ensureCustomerLocale,
    loadSubscription,
    priceFor,
    quantityFor,
    requireBillingCaller,
    TEAM_MAX_LOCATIONS,
    stripeClient,
    stripeLocale,
    type Interval,
    type PaidPlan,
} from '../_shared/billing.ts';

const DAY = 24 * 60 * 60 * 1000;

Deno.serve(async (req) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
    if (req.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);

    try {
        const caller = await requireBillingCaller(req);
        if (caller instanceof Response) return caller;
        const { admin, organizationId, email } = caller;

        const body = await req.json().catch(() => ({}));
        const plan = body.plan === 'team' || body.plan === 'business' ? (body.plan as PaidPlan) : null;
        const interval = body.interval === 'year' ? 'year' : body.interval === 'month' ? 'month' : null;
        if (!plan || !interval) return json({ error: 'Pick a plan (team / business) and a billing interval (month / year).' }, 400);
        const language = stripeLocale(body.language);

        if (await freeBetaOn(admin)) return json(FREE_BETA_REFUSAL, 409);

        const row = await loadSubscription(admin, organizationId);
        if (hasActiveGrant(row)) return json({ error: 'Your plan was granted by Shiftella — nothing to pay.', code: 'GRANTED' }, 409);
        if (row?.source === 'grandfathered') return json({ error: 'Your organization already has Business for free.', code: 'GRANDFATHERED' }, 409);
        if (row?.stripe_subscription_id && ['trialing', 'active', 'past_due'].includes(row.status)) {
            return json({ error: 'You already have a subscription — switch plans on the Billing page.', code: 'HAS_SUBSCRIPTION' }, 409);
        }

        // Team must fit, as billing-change-plan already checks (people above 15 are billed; locations are capped).
        if (plan === 'team') {
            const { count: locations, error: locErr } = await admin
                .from('locations')
                .select('id', { count: 'exact', head: true })
                .eq('organization_id', organizationId)
                .is('archived_at', null);
            if (locErr) throw new Error(`Could not count locations: ${locErr.message}`);
            if ((locations ?? 0) > TEAM_MAX_LOCATIONS) {
                return json(
                    {
                        error: `Team allows up to ${TEAM_MAX_LOCATIONS} active locations — your organization has ${locations}. Archive some first, or choose Business.`,
                        code: 'PLAN_LIMIT_LOCATIONS',
                        limit: TEAM_MAX_LOCATIONS,
                        count: locations,
                    },
                    409,
                );
            }
        }

        const stripe = await stripeClient();
        const base = appUrl();

        // The subscriptions row is written by the webhook and can lag behind a
        // just-finished Checkout (or a second tab): ask Stripe itself, so an org
        // never ends up paying for two subscriptions.
        if (row?.stripe_customer_id) {
            const live = await stripe.subscriptions.list({ customer: row.stripe_customer_id, status: 'all', limit: 10 });
            if (live.data.some((s) => ['trialing', 'active', 'past_due', 'incomplete', 'unpaid'].includes(s.status))) {
                return json({ error: 'You already have a subscription — switch plans on the Billing page.', code: 'HAS_SUBSCRIPTION' }, 409);
            }
        }

        // One Stripe customer per organization.
        let customerId = row?.stripe_customer_id ?? null;
        if (!customerId) {
            const { data: org } = await admin.from('organizations').select('name').eq('id', organizationId).single();
            const customer = await stripe.customers.create({
                name: org?.name ?? undefined,
                email: email ?? undefined,
                preferred_locales: [language],
                metadata: { organization_id: organizationId },
            });
            customerId = customer.id;
            const { error } = await admin
                .from('subscriptions')
                .upsert({ organization_id: organizationId, stripe_customer_id: customerId }, { onConflict: 'organization_id' });
            if (error) return json({ error: 'Could not prepare billing.' }, 500);
        } else {
            // Receipts / invoices follow the language of whoever buys now.
            await ensureCustomerLocale(stripe, customerId, language);
        }

        const { data: members } = await admin.rpc('org_member_count', { p_org: organizationId });
        const price = priceFor(plan, interval as Interval);
        const quantity = quantityFor(plan, Number(members ?? 0), isFlatTeamPrice(price));

        // Carry over the rest of the no-card trial.
        const trialEnd =
            row?.source === 'trial' && row.status === 'trialing' && row.trial_ends_at && new Date(row.trial_ends_at).getTime() - Date.now() > 2 * DAY
                ? Math.floor(new Date(row.trial_ends_at).getTime() / 1000)
                : undefined;

        const session = await stripe.checkout.sessions.create({
            mode: 'subscription',
            // Card only (Apple Pay / Google Pay come with it). No Klarna & co.: a
            // business subscription that renews every month needs a reusable card.
            payment_method_types: ['card'],
            customer: customerId,
            client_reference_id: organizationId,
            line_items: [{ price, quantity }],
            subscription_data: {
                metadata: { organization_id: organizationId, plan },
                ...(trialEnd ? { trial_end: trialEnd } : {}),
            },
            metadata: { organization_id: organizationId, plan, interval },
            automatic_tax: { enabled: Deno.env.get('STRIPE_AUTOMATIC_TAX') !== 'false' },
            customer_update: { address: 'auto', name: 'auto' },
            tax_id_collection: { enabled: true },
            allow_promotion_codes: true,
            locale: language,
            success_url: `${base}/billing?checkout=success`,
            cancel_url: `${base}/billing?checkout=canceled`,
        });

        return json({ url: session.url }, 200);
    } catch (err) {
        const message = err instanceof Error ? err.message : JSON.stringify(err);
        console.error('[billing-checkout]', message);
        return json({ error: 'Unexpected error. Try again in a moment.' }, 500);
    }
});
