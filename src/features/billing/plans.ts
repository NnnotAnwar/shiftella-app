/**
 * --- PLANS ---
 * The plan catalog (decided 2026-11-21, hybrid pricing). 2026-12-15: Team
 * bills people above 15 instead of capping them, rest rules move to Team,
 * push notifications and the hours overview (Timesheets, read-only) are on
 * every plan; exports, corrections, the kiosk and the venue Wi-Fi check stay
 * Team. What each plan unlocks, its hard limits and its list prices. Prices
 * are final (not VAT-registered, STRIPE_AUTOMATIC_TAX=false).
 * Limits and features are mirrored in the database (`plan_member_limit` /
 * `plan_location_limit` / `plan_has_feature`, latest in
 * 20261215180000_pricing_team_overage.sql) and in the Edge Functions
 * (`BUSINESS_MIN_SEATS`, `TEAM_INCLUDED_MEMBERS`, `TEAM_MAX_LOCATIONS` in
 * supabase/functions/_shared/billing.ts) — keep them in step.
 *
 *   Free      0 Kč                                    5 members · 1 location
 *   Team      449 Kč / month for up to 15 people,     no member cap · 3 locations
 *             + 35 Kč / month for each person above
 *   Business  45 Kč / member / month                  unlimited (billed for min. 10)
 *
 * Yearly is −20 %: Team 359 Kč + 28 Kč per extra person, Business 36 Kč.
 * Stripe: Team is ONE graduated price (tier 1: up to 15, flat amount; tier 2:
 * per unit) with quantity = members, so there is no price jump at the 16th
 * person (docs/billing.md).
 */

export type Plan = 'free' | 'team' | 'business';
export type PaidPlan = Exclude<Plan, 'free'>;
export type BillingInterval = 'month' | 'year';

/**
 * Everything a plan can unlock. Core (clock in/out, rota, requests,
 * announcements, availability, push notifications and the Timesheets hours
 * overview, read-only) is never gated.
 */
export type Feature =
    // Team
    | 'exports' // PDF / Excel / CSV, payroll data (Podklady pro mzdy, Money S3), rota export
    | 'timesheetEdits' // add / edit / delete shifts on the Timesheets page
    | 'attendanceControl' // kiosk tablet + venue Wi-Fi clock-in check (DB: kiosk_* / location_network_*)
    | 'wages'
    | 'customRoles'
    | 'swaps'
    | 'openShifts'
    | 'templates' // shift templates + copy last month
    | 'telegram' // Telegram bot: notifications + quick actions (device push is core, every plan)
    | 'restRules' // rest-rule + labour-law rota warnings (DPP/DPČ, overtime, notice)
    // Business
    | 'activityLog'
    | 'analytics' // owner analytics page + org_analytics RPC
    | 'coverage'
    | 'prioritySupport' // feedback from a Business org is answered within 1 working day (app_feedback.priority)
    | 'onboardingHelp'; // a 30-minute online setup call, booked through the feedback inbox

export const PLAN_ORDER: readonly Plan[] = ['free', 'team', 'business'];

const TEAM_FEATURES: readonly Feature[] = [
    'exports',
    'timesheetEdits',
    'attendanceControl',
    'wages',
    'customRoles',
    'swaps',
    'openShifts',
    'templates',
    'telegram',
    'restRules',
];
const BUSINESS_FEATURES: readonly Feature[] = [...TEAM_FEATURES, 'activityLog', 'analytics', 'coverage', 'prioritySupport', 'onboardingHelp'];

export const PLAN_FEATURES: Record<Plan, ReadonlySet<Feature>> = {
    free: new Set(),
    team: new Set(TEAM_FEATURES),
    business: new Set(BUSINESS_FEATURES),
};

/** The cheapest plan that includes a feature (for "part of Team" prompts). */
export function requiredPlan(feature: Feature): PaidPlan {
    return PLAN_FEATURES.team.has(feature) ? 'team' : 'business';
}

/**
 * Capabilities with no gate of their own: they ride on a Feature above (the
 * kiosk and the venue Wi-Fi check on `attendanceControl`, the rota read log on
 * `exports`, the labour-law rota warnings on `restRules`). Listed on the plan
 * cards (landing pricing + Billing) as `billing.highlight.<key>`, on the plan
 * that unlocks their gate.
 */
export type PlanHighlight = 'venueNetwork' | 'kiosk' | 'rotaReadLog' | 'labourLaw';

export const HIGHLIGHT_GATE: Record<PlanHighlight, Feature> = {
    venueNetwork: 'attendanceControl',
    kiosk: 'attendanceControl',
    rotaReadLog: 'exports',
    labourLaw: 'restRules',
};

/** The highlights a plan adds over the plan below it (in HIGHLIGHT_GATE order). */
export function planHighlights(plan: Plan): PlanHighlight[] {
    if (plan === 'free') return [];
    return (Object.keys(HIGHLIGHT_GATE) as PlanHighlight[]).filter((h) => requiredPlan(HIGHLIGHT_GATE[h]) === plan);
}

export interface PlanLimits {
    /** Max members (profiles) in the organization; null = unlimited. */
    members: number | null;
    /** Max active (not archived) locations; null = unlimited. */
    locations: number | null;
}

export const LIMITS: Record<Plan, PlanLimits> = {
    free: { members: 5, locations: 1 },
    // No member cap: people above TEAM_INCLUDED_MEMBERS are billed per person.
    team: { members: null, locations: 3 },
    business: { members: null, locations: null },
};

/** Business is billed per member with this minimum. */
export const BUSINESS_MIN_SEATS = 10;

/** Team's base price covers this many people; each one above costs TEAM_EXTRA_MEMBER. */
export const TEAM_INCLUDED_MEMBERS = 15;

/** Length of the no-card Business trial every new organization gets. */
export const TRIAL_DAYS = 30;

type Money = { czk: number; eur: number };

/**
 * List prices per month (final, no VAT added). Yearly is the per-month price
 * billed annually. Team: the base price for up to TEAM_INCLUDED_MEMBERS people.
 */
export const PRICES: Record<PaidPlan, { unit: 'org' | 'member'; month: Money; year: Money }> = {
    team: { unit: 'org', month: { czk: 449, eur: 17.9 }, year: { czk: 359, eur: 14.3 } },
    business: { unit: 'member', month: { czk: 45, eur: 1.8 }, year: { czk: 36, eur: 1.45 } },
};

/** Team: each person above TEAM_INCLUDED_MEMBERS, per month (yearly: per month, billed annually; same −20 %). */
export const TEAM_EXTRA_MEMBER: Record<BillingInterval, Money> = {
    month: { czk: 35, eur: 1.4 },
    year: { czk: 28, eur: 1.1 },
};

/** Team: people billed on top of the base price. */
export function teamExtraMembers(members: number): number {
    return Math.max(0, members - TEAM_INCLUDED_MEMBERS);
}

/**
 * Quantity Stripe bills: Business members with a minimum of 10; Team members
 * (min. 1) on its graduated price — the first 15 are one flat amount.
 */
export function billedQuantity(plan: PaidPlan, members: number): number {
    return plan === 'business' ? Math.max(BUSINESS_MIN_SEATS, members) : Math.max(1, members);
}

/** Monthly price in CZK (final, no VAT) for the organization; yearly = the per-month price billed annually. */
export function monthlyEstimateCzk(plan: PaidPlan, interval: BillingInterval, members: number): number {
    if (plan === 'team') return PRICES.team[interval].czk + teamExtraMembers(members) * TEAM_EXTRA_MEMBER[interval].czk;
    return PRICES.business[interval].czk * billedQuantity(plan, members);
}

export interface BilledPrice {
    /** What Stripe bills as the subscription quantity. */
    quantity: number;
    /** Business: per member per period. Team: the base price (up to 15 people) per period. */
    unitCzk: number;
    /** Team: people above the included 15 (0 for Business). */
    extraMembers: number;
    /** Team: per extra person per period (0 for Business). */
    extraUnitCzk: number;
    /** Total per billing period. */
    totalCzk: number;
}

/**
 * What the organization is billed per billing period (CZK, final). Business:
 * `quantity × unit`, quantity = members, minimum 10. Team: the base price plus
 * each person above 15. Yearly is the per-month price × 12 (Team 4 308 Kč +
 * 336 Kč per extra person; Business 432 Kč / person).
 */
export function billedPrice(plan: PaidPlan, interval: BillingInterval, members: number): BilledPrice {
    const months = interval === 'year' ? 12 : 1;
    const quantity = billedQuantity(plan, members);
    const unitCzk = PRICES[plan][interval].czk * months;
    if (plan === 'business') return { quantity, unitCzk, extraMembers: 0, extraUnitCzk: 0, totalCzk: unitCzk * quantity };
    const extraMembers = teamExtraMembers(members);
    const extraUnitCzk = TEAM_EXTRA_MEMBER[interval].czk * months;
    return { quantity, unitCzk, extraMembers, extraUnitCzk, totalCzk: unitCzk + extraMembers * extraUnitCzk };
}

/** Does an organization of this size fit the plan's limits? */
export function planFits(plan: Plan, members: number, locations: number): boolean {
    const { members: maxMembers, locations: maxLocations } = LIMITS[plan];
    return (maxMembers === null || members <= maxMembers) && (maxLocations === null || locations <= maxLocations);
}

export interface PlanQuote {
    plan: Plan;
    /** The organization fits the plan's limits. Prices are given either way. */
    fits: boolean;
    /** Price per month (yearly: the per-month price billed annually). */
    monthlyCzk: number;
    /** monthlyCzk ÷ people, rounded to whole haléře (0 for Free). */
    perPersonCzk: number;
    /** Billed per year (yearly only), else null. */
    yearlyTotalCzk: number | null;
}

/**
 * The landing pricing calculator: what each plan costs a team of `members`
 * people in `locations` locations, and the cheapest plan that fits (ties go to
 * the lower plan). Business always fits.
 */
export function quotePlans(members: number, locations: number, interval: BillingInterval): { quotes: PlanQuote[]; cheapest: Plan } {
    const people = Math.max(1, Math.round(members));
    const quotes = PLAN_ORDER.map((plan): PlanQuote => {
        const monthlyCzk = plan === 'free' ? 0 : monthlyEstimateCzk(plan, interval, people);
        return {
            plan,
            fits: planFits(plan, people, Math.max(1, Math.round(locations))),
            monthlyCzk,
            perPersonCzk: Math.round((monthlyCzk / people) * 100) / 100,
            yearlyTotalCzk: plan !== 'free' && interval === 'year' ? billedPrice(plan, 'year', people).totalCzk : null,
        };
    });
    // Business always fits, so there is at least one; reduce keeps the lower plan on a tie.
    const cheapest = quotes.filter((q) => q.fits).reduce((best, q) => (q.monthlyCzk < best.monthlyCzk ? q : best));
    return { quotes, cheapest: cheapest.plan };
}

/**
 * How Stripe settles an in-place plan change: an upgrade (Team → Business or
 * monthly → yearly) is charged now (prorated), a downgrade is credited to the
 * next invoice, and nothing is charged while trialing. Mirrors
 * `prorationForChange()` in supabase/functions/_shared/billing.ts.
 */
export function changeKind(
    from: { plan: PaidPlan; interval: BillingInterval },
    to: { plan: PaidPlan; interval: BillingInterval },
    trialing: boolean,
): 'trial' | 'upgrade' | 'downgrade' {
    if (trialing) return 'trial';
    const rank = (p: PaidPlan) => (p === 'business' ? 2 : 1);
    return rank(to.plan) > rank(from.plan) || (from.interval === 'month' && to.interval === 'year') ? 'upgrade' : 'downgrade';
}

/** Yearly saving vs monthly, in whole percent (the "save 20 %" badge). */
export function yearlySavingPct(plan: PaidPlan): number {
    const p = PRICES[plan];
    return Math.round((1 - p.year.czk / p.month.czk) * 100);
}
