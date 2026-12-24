import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';

import { AnimatePresence } from 'framer-motion';
import {
    ArrowCounterClockwiseIcon,
    ChatsCircleIcon,
    CheckIcon,
    CircleNotchIcon,
    CreditCardIcon,
    GiftIcon,
    SparkleIcon,
    WarningIcon,
} from '@phosphor-icons/react';
import { useAuthContext } from '@features/auth/AuthContext';
import { ConfirmDialog } from '@features/admin/components/Modal';
import { usePreferences } from '@shared/preferences/PreferencesContext';
import { PageHeader } from '@shared/components/PageHeader';
import { Button } from '@shared/components/Button';
import { Skeleton } from '@shared/components/Skeleton';
import { toast } from '@shared/toast/toastStore';
import { formatDateInText, formatDateShort } from '@shared/utils/date';
import { APP_NAME } from '@shared/brand';
import { INTL_LOCALE, type TranslationKey } from '@shared/i18n/translations';
import { BillingError, billingService } from './billingService';
import { billingErrorMessage } from './planErrors';
import { canManageBilling, isNativeApp, useEntitlements, useOrgUsage, useSubscription } from './useBilling';
import { checkoutLanded, checkoutStartSubscription, forgetCheckoutStart, rememberCheckoutStart } from './checkoutLanding';
import { useRedirectAction } from './useRedirectAction';
import { HelpLink } from '@features/help/HelpLink';
import { openFeedback } from '@features/feedback/feedbackSignal';
import {
    BUSINESS_MIN_SEATS,
    LIMITS,
    PLAN_ORDER,
    PRICES,
    TEAM_EXTRA_MEMBER,
    TEAM_INCLUDED_MEMBERS,
    billedPrice,
    billedQuantity,
    changeKind,
    monthlyEstimateCzk,
    planHighlights,
    yearlySavingPct,
    type BillingInterval,
    type Feature,
    type PaidPlan,
    type Plan,
} from './plans';
import { Rolling } from '@shared/motion/Rolling';

/** Feature bullets per plan card (Business lists only what it adds). Kiosk + venue Wi-Fi come as highlights. */
const CARD_FEATURES: Record<Plan, Feature[]> = {
    free: [],
    team: ['exports', 'timesheetEdits', 'swaps', 'templates', 'wages', 'customRoles', 'restRules', 'telegram'],
    business: ['analytics', 'activityLog', 'coverage', 'prioritySupport', 'onboardingHelp'],
};

/**
 * --- BILLING PAGE ---
 * The organization's subscription, for its Head Admin (and the Superadmin):
 * current plan, trial countdown, members vs. limits, the plan cards with a
 * monthly / yearly switch, Upgrade → Stripe Checkout, Manage → Customer
 * Portal (card, invoices, billing details, cancel — never plan changes).
 * With a live subscription, switching plan or interval happens here: one
 * confirm with the new price, then billing-change-plan (Stripe's portal would
 * carry the Business quantity over to Team). "Switch to Free" on the Free card
 * cancels the live subscription at the end of the paid period (or trial) after
 * one confirm; while that cancel is scheduled the card shows "From {date}" and
 * the current plan offers "Resume subscription" (no charge, no confirm).
 * Native apps show the plan status only (store rules): no prices, no purchase
 * or switch buttons, no links out.
 *
 * Leaving for Stripe never leaves a stuck button behind: `useRedirectAction`
 * clears the spinner when the page comes back (Back button / bfcache, tab
 * switch, focus, or a 15 s safety net) and refetches the plan and usage.
 */
export function BillingPage() {
    const { user } = useAuthContext();
    if (user && !canManageBilling(user)) return <Navigate to="/" replace />;
    return <BillingInner />;
}

function BillingInner() {
    const { t, language } = usePreferences();

    const [params, setParams] = useSearchParams();
    const native = isNativeApp();

    // Back from Checkout: the webhook lands a moment later — poll briefly.
    const [polling, setPolling] = useState(() => params.get('checkout') === 'success');
    const subQ = useSubscription({ poll: polling });
    const usageQ = useOrgUsage();
    const ent = useEntitlements();
    const sub = subQ.data ?? null;
    const handled = useRef(false);

    useEffect(() => {
        if (handled.current) return;
        const state = params.get('checkout');
        if (!state) return;
        handled.current = true;
        toast(t(state === 'success' ? 'billing.checkoutSuccess' : 'billing.checkoutCanceled'), state === 'success' ? 'success' : 'info');
        params.delete('checkout');
        setParams(params, { replace: true });
    }, [params, setParams, t]);

    // Give the webhook up to 30 s; stop as soon as the new subscription is there.
    const landed = checkoutLanded(sub, checkoutStartSubscription());
    useEffect(() => {
        if (!polling) return;
        const done = () => {
            setPolling(false);
            forgetCheckoutStart();
        };
        if (landed) return done();
        const stop = setTimeout(done, 30_000);
        return () => clearTimeout(stop);
    }, [polling, landed]);

    // Monthly / yearly switch: follows the live subscription (the row isn't there
    // on the first render) until the user picks one.
    const [chosenInterval, setBillingInterval] = useState<BillingInterval | null>(null);
    const interval: BillingInterval = chosenInterval ?? (sub?.interval === 'year' ? 'year' : 'month');

    const members = usageQ.data?.members ?? 0;
    const locations = usageQ.data?.locations ?? 0;

    const refetchAll = () => {
        void subQ.refetch();
        void usageQ.refetch();
    };

    // Server error → toast; a Team that wouldn't fit (too many locations — Team has no member cap) gets our own wording.
    const errorText = (err: unknown) => {
        if (err instanceof BillingError && err.code === 'PLAN_LIMIT_LOCATIONS') {
            return t('billing.switchLimit.locations', { max: err.limit ?? LIMITS.team.locations ?? 0, n: err.count ?? locations });
        }
        return billingErrorMessage(err, t, t('common.actionFailed'));
    };

    const { busy, run, perform } = useRedirectAction({
        onReturn: refetchAll,
        onError: (err) => toast(errorText(err), 'error'),
    });

    const granted = ent.source === 'manual';
    const grandfathered = ent.source === 'grandfathered';
    const liveStripe = !!sub?.stripe_subscription_id && ['trialing', 'active', 'past_due'].includes(sub.status);
    const canBuy = !granted && !grandfathered;
    // The live subscription's plan + interval (what an in-place switch starts from).
    const livePlan: PaidPlan | null = liveStripe && sub && sub.plan !== 'free' ? sub.plan : null;
    const liveInterval: BillingInterval = sub?.interval === 'year' ? 'year' : 'month';

    // Each button has its own key, so only the tapped one spins; the other plan
    // buttons wait only while a redirect is genuinely on its way.
    const checkout = (plan: PaidPlan, iv: BillingInterval = interval) =>
        run(plan, () => {
            rememberCheckoutStart(sub);
            return billingService.checkoutUrl(plan, iv, language);
        });
    const portal = () => run('portal', () => billingService.portalUrl(language));
    // Back from a successful Checkout, until the webhook has written the Stripe row.
    const activating = polling && !landed;

    // In-place plan / interval switch (never in the Stripe portal): confirm once, then billing-change-plan.
    // `id` keys each opening, so a dialog reopened during the exit animation starts fresh.
    const [pending, setPending] = useState<{ plan: PaidPlan; interval: BillingInterval; id: number } | null>(null);
    // An upgrade is charged today: ask Stripe for the exact amount (credit for the
    // unused period, account balance) so the dialog shows what the card will pay.
    const pendingKind = pending && livePlan ? changeKind({ plan: livePlan, interval: liveInterval }, pending, sub?.status === 'trialing') : null;
    const previewQ = useQuery({
        queryKey: ['billing', 'preview', pending?.id ?? 0],
        queryFn: () => billingService.previewChange(pending!.plan, pending!.interval),
        enabled: !!pending && pendingKind === 'upgrade' && !native,
        staleTime: Infinity,
        gcTime: 0,
        retry: false,
    });
    const switchKey = (plan: PaidPlan | 'free') => `switch:${plan}`;
    // "Switch to Free" confirm (keyed per opening, like `pending`).
    const [freeConfirm, setFreeConfirm] = useState<number | null>(null);
    // A cancel at period end is scheduled on the live subscription.
    const cancelScheduled = liveStripe && !!sub?.cancel_at_period_end;
    const periodEnd = sub?.current_period_end ?? null;

    const num = (n: number) => n.toLocaleString(INTL_LOCALE[language]);
    const czk = (n: number) => `${num(n)} Kč`;
    // Stripe amounts are in minor units; whole crowns without decimals, otherwise two.
    const money = (minor: number, currency: string) => {
        const major = minor / 100;
        const digits = Number.isInteger(major) ? 0 : 2;
        if (currency.toLowerCase() === 'czk') {
            return `${major.toLocaleString(INTL_LOCALE[language], { minimumFractionDigits: digits, maximumFractionDigits: digits })} Kč`;
        }
        return major.toLocaleString(INTL_LOCALE[language], { style: 'currency', currency: currency.toUpperCase(), minimumFractionDigits: digits, maximumFractionDigits: digits });
    };
    const eur = (n: number) => n.toLocaleString(INTL_LOCALE[language], { style: 'currency', currency: 'EUR' });
    const planName = (p: Plan) => t(`billing.plan.${p}` as TranslationKey);
    const intervalWord = (iv: BillingInterval) => t(iv === 'year' ? 'billing.yearly' : 'billing.monthly').toLocaleLowerCase(language);

    const changePlan = async (target: { plan: PaidPlan; interval: BillingInterval }) => {
        let useCheckout = false;
        let payUrl: string | null = null;
        await perform(switchKey(target.plan), async () => {
            try {
                const { unchanged } = await billingService.changePlan(target.plan, target.interval, {
                    language,
                    prorationDate: previewQ.data?.chargedNow ? previewQ.data.prorationDate : null,
                });
                toast(
                    unchanged ? t('billing.planUnchanged') : t('billing.planChanged', { plan: planName(target.plan), interval: intervalWord(target.interval) }),
                    unchanged ? 'info' : 'success',
                );
                refetchAll();
            } catch (err) {
                // The upgrade's charge failed or needs 3-D Secure: nothing changed yet —
                // finish it on Stripe's invoice page (the plan switches once it is paid).
                if (err instanceof BillingError && err.code === 'PAYMENT_REQUIRED' && err.url) {
                    payUrl = err.url;
                    return;
                }
                if (!(err instanceof BillingError && err.code === 'NO_SUBSCRIPTION')) throw err;
                useCheckout = true;
            }
        });
        if (payUrl) {
            const url: string = payUrl;
            toast(t('billing.err.PAYMENT_REQUIRED'), 'info');
            void run(switchKey(target.plan), async () => url);
            return;
        }
        // The subscription ended meanwhile: Checkout for the same choice instead (Stripe asks to pay there).
        if (useCheckout) {
            refetchAll();
            void checkout(target.plan, target.interval);
        }
    };

    // To Free = cancel at period end; resume = undo it. Neither charges anything.
    // If the subscription ended meanwhile the server says NO_SUBSCRIPTION: refetch, show it.
    const switchToFree = () =>
        perform(switchKey('free'), async () => {
            try {
                const { endsAt } = await billingService.switchToFree();
                toast(t('billing.toFreeDone', { date: formatDateInText(endsAt ?? periodEnd) }), 'success');
            } finally {
                refetchAll();
            }
        });
    const resume = () =>
        perform('resume', async () => {
            try {
                await billingService.resume();
                toast(t('billing.resumed'), 'success');
            } finally {
                refetchAll();
            }
        });

    const toFreeCopy = () => {
        const over: string[] = [];
        if (LIMITS.free.members !== null && members > LIMITS.free.members) over.push(t('billing.toFree.overMembers', { n: num(members) }));
        if (LIMITS.free.locations !== null && locations > LIMITS.free.locations) {
            // Czech: 2–4 "pobočky", 5+ "poboček".
            over.push(t(locations <= 4 ? 'billing.toFree.overLocationsFew' : 'billing.toFree.overLocationsMany', { n: num(locations) }));
        }
        const after = t('billing.toFree.after', { members: LIMITS.free.members ?? 0, locations: LIMITS.free.locations ?? 0 });
        return {
            title: t('billing.toFree.title'),
            message: t(sub?.status === 'trialing' ? 'billing.toFree.trial' : 'billing.toFree.paid', { date: formatDateInText(periodEnd) }),
            detail: over.length ? `${after} ${t('billing.toFree.over', { list: over.join(t('billing.toFree.and')) })}` : after,
        };
    };

    // "You pay 3 871,02 Kč today. 4 320 Kč for the new period − 449,98 Kč for the unused part…"
    const dueTodayText = () => {
        const p = previewQ.data;
        if (previewQ.isFetching && !p) return t('billing.switchDueLoading');
        if (!p || !p.chargedNow) return t('billing.switchChargeNow');
        const parts = [t('billing.switchDueToday', { amount: money(p.dueNow, p.currency) })];
        if (p.credit > 0) parts.push(t('billing.switchDueBreakdown', { charges: money(p.newCharges, p.currency), credit: money(p.credit, p.currency) }));
        // Account balance Stripe applies: a credit (e.g. from a downgrade) lowers today's charge, a leftover raises it.
        if (Math.abs(p.balance) >= 1) parts.push(t(p.balance < 0 ? 'billing.switchDueCredit' : 'billing.switchDueOwed', { amount: money(Math.abs(p.balance), p.currency) }));
        return parts.join(' ');
    };

    const confirmCopy = (target: { plan: PaidPlan; interval: BillingInterval }) => {
        const price = billedPrice(target.plan, target.interval, members);
        const per = t(target.interval === 'year' ? 'billing.perYearShort' : 'billing.perMonthShort');
        const message =
            target.plan === 'team'
                ? price.extraMembers > 0
                    ? t('billing.switchPriceTeam', {
                          base: czk(price.unitCzk),
                          included: TEAM_INCLUDED_MEMBERS,
                          n: price.extraMembers,
                          unit: czk(price.extraUnitCzk),
                          amount: czk(price.totalCzk),
                          per,
                      })
                    : t('billing.switchPriceFlat', { amount: czk(price.totalCzk), per })
                : t('billing.switchPricePerMember', { n: price.quantity, unit: czk(price.unitCzk), amount: czk(price.totalCzk), per });
        const kind = livePlan ? changeKind({ plan: livePlan, interval: liveInterval }, target, sub?.status === 'trialing') : 'upgrade';
        const settle = kind === 'upgrade' ? dueTodayText() : t(kind === 'trial' ? 'billing.switchTrial' : 'billing.switchCredit');
        const minNote = target.plan === 'business' && price.quantity > members ? ` ${t('billing.switchMinNote', { min: BUSINESS_MIN_SEATS })}` : '';
        // billing-change-plan clears a scheduled cancel on any switch.
        const resumes = cancelScheduled ? ` ${t('billing.switchResumes')}` : '';
        return {
            title: t('billing.switchTitle', { plan: planName(target.plan), interval: intervalWord(target.interval) }),
            message,
            detail: `${settle}${minNote}${resumes}`,
        };
    };

    if (subQ.isLoading) {
        return (
            <div className="space-y-4 px-1 pb-10" aria-hidden>
                <Skeleton className="h-12 w-56 rounded-xl" />
                <Skeleton className="h-32 rounded-2xl" />
                <Skeleton className="h-64 rounded-2xl" />
            </div>
        );
    }

    // --- Status chip --------------------------------------------------------------
    const chip = ent.freeBeta
        ? { label: t('billing.status.beta'), tone: 'emerald' }
        : granted
        ? { label: t('billing.status.granted'), tone: 'emerald' }
        : grandfathered
          ? { label: t('billing.status.grandfathered'), tone: 'emerald' }
          : ent.isTrial
            ? { label: t('billing.trialDaysLeft', { n: ent.trialDaysLeft ?? 0 }), tone: 'amber' }
            : ent.trialExpired
              ? { label: t('billing.status.trialEnded'), tone: 'gray' }
              : ent.planEnded
                ? { label: t('billing.status.planEnded'), tone: 'gray' }
                : sub?.status === 'past_due'
                  ? { label: t('billing.status.pastDue'), tone: 'rose' }
                  : cancelScheduled && periodEnd
                    ? { label: t('billing.status.endsOn', { date: formatDateShort(periodEnd) }), tone: 'amber' }
                    : ent.plan !== 'free'
                      ? { label: t('billing.status.active'), tone: 'emerald' }
                      : null;
    const toneClass: Record<string, string> = {
        emerald: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
        amber: 'bg-amber-500/12 text-amber-700 dark:text-amber-300',
        rose: 'bg-rose-500/12 text-rose-700 dark:text-rose-300',
        gray: 'bg-ink/5 text-ink-soft dark:bg-white/6 dark:text-slate-400',
    };

    const limitLine = (kind: 'members' | 'locations', used: number) => {
        const max = ent.limits[kind];
        return max === null ? num(used) : `${num(used)} / ${num(max)}`;
    };

    return (
        <div className="space-y-4 px-1 pb-10">
            <PageHeader
                eyebrow={t('billing.eyebrow')}
                title={t('billing.title')}
                help={<HelpLink article="billing-beta" />}
                description={native ? t('billing.manageOnWeb', { app: APP_NAME }) : t('billing.description')}
                actions={
                    !native &&
                    sub?.stripe_customer_id && (
                        <Button size="sm" variant="secondary" icon={CreditCardIcon} loading={busy === 'portal'} onClick={() => portal()}>
                            {t('billing.manage')}
                        </Button>
                    )
                }
            />

            {/* CURRENT PLAN */}
            <section className="glass space-y-3 rounded-2xl p-4">
                <div className="flex flex-wrap items-center gap-2">
                    <span className="text-eyebrow text-ink-soft dark:text-slate-400">{t('billing.currentPlan')}</span>
                    {chip && <span className={`rounded-full px-2 py-0.5 text-caption font-semibold ${toneClass[chip.tone]}`}>{chip.label}</span>}
                </div>
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <h2 className="text-card-title text-ink dark:text-white">{planName(ent.plan)}</h2>
                    {sub?.interval && liveStripe && !granted && (
                        <span className="text-meta text-ink-soft dark:text-slate-400">{t(sub.interval === 'year' ? 'billing.yearly' : 'billing.monthly')}</span>
                    )}
                </div>

                {ent.freeBeta && (
                    <div className="space-y-1">
                        <p className="flex items-center gap-1.5 text-meta text-ink dark:text-white">
                            <SparkleIcon weight="bold" className="size-4 shrink-0 text-emerald-600 dark:text-emerald-300" />
                            {t('billing.betaHint')}
                        </p>
                        {!native && <p className="text-caption text-ink-soft dark:text-slate-400">{t('billing.betaPlansSoon')}</p>}
                    </div>
                )}
                {activating && (
                    <p role="status" className="flex items-center gap-1.5 text-meta text-emerald-700 dark:text-emerald-300">
                        <CircleNotchIcon weight="bold" className="size-3.5 animate-spin" />
                        {t('billing.activating')}
                    </p>
                )}
                {granted && !ent.freeBeta && (
                    <p className="flex items-center gap-1.5 text-meta text-ink dark:text-white">
                        <GiftIcon weight="bold" className="size-4 text-emerald-600 dark:text-emerald-300" />
                        {t('billing.grantedBy', { app: APP_NAME })}
                        <span className="text-ink-soft dark:text-slate-400">
                            · {ent.grantUntil ? t('billing.until', { date: formatDateInText(ent.grantUntil) }) : t('billing.noEndDate')}
                        </span>
                    </p>
                )}
                {grandfathered && !ent.freeBeta && <p className="text-meta text-ink-soft dark:text-slate-400">{t('billing.grandfatheredHint')}</p>}
                {ent.isTrial && sub?.trial_ends_at && (
                    <p className="text-meta text-ink-soft dark:text-slate-400">{t('billing.trialEnds', { date: formatDateInText(sub.trial_ends_at) })}</p>
                )}
                {ent.trialExpired && <p className="text-meta text-ink-soft dark:text-slate-400">{t('billing.trialEndedHint')}</p>}
                {ent.planEnded && <p className="text-meta text-ink-soft dark:text-slate-400">{t('billing.planEndedHint')}</p>}
                {sub?.status === 'past_due' && !granted && (
                    <p className="flex items-center gap-1.5 text-meta text-rose-600 dark:text-rose-400">
                        <WarningIcon weight="bold" className="size-4" />
                        {t('billing.pastDueHint')}
                    </p>
                )}
                {liveStripe && !granted && (periodEnd || cancelScheduled) && (
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                        {periodEnd && (
                            <p className="text-meta text-ink-soft dark:text-slate-400">
                                {t(cancelScheduled ? 'billing.endsOn' : 'billing.renewsOn', { date: formatDateInText(periodEnd) })}
                            </p>
                        )}
                        {cancelScheduled && !native && canBuy && (
                            <Button
                                size="sm"
                                variant="tonal"
                                icon={ArrowCounterClockwiseIcon}
                                loading={busy === 'resume'}
                                disabled={!!busy && busy !== 'resume'}
                                onClick={() => void resume()}
                            >
                                {t('billing.resume')}
                            </Button>
                        )}
                    </div>
                )}

                <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    <Stat label={t('billing.members')} value={limitLine('members', members)} warn={ent.overLimit('members')} />
                    <Stat label={t('billing.locations')} value={limitLine('locations', locations)} warn={ent.overLimit('locations')} />
                    {liveStripe && !granted && sub?.plan !== 'free' && sub?.seats != null && (
                        <Stat label={t('billing.billedSeats')} value={num(sub.seats)} />
                    )}
                </dl>
                {(ent.overLimit('members') || ent.overLimit('locations')) && (
                    <p className="text-caption text-amber-700 dark:text-amber-300">{t('billing.overLimitHint')}</p>
                )}

                {/* Business extras: priority replies + a 30-min setup call, both through the feedback inbox. */}
                {ent.prioritySupport && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-emerald-500/8 px-3 py-2 dark:bg-emerald-400/10">
                        <p className="min-w-0 text-caption text-ink dark:text-slate-200">
                            <span className="font-semibold">{t('billing.feature.prioritySupport')}</span>
                            {' · '}
                            {t('billing.feature.onboardingHelp')}
                        </p>
                        <Button
                            size="sm"
                            variant="tonal"
                            icon={ChatsCircleIcon}
                            // Long labels (uk/sk) wrap instead of widening the page on a phone.
                            className="max-w-full whitespace-normal py-1.5 text-left"
                            onClick={() => openFeedback({ kind: 'question', message: t('billing.onboardingMessage'), mayContact: true })}
                        >
                            {t('billing.onboardingCta')}
                        </Button>
                    </div>
                )}
            </section>

            {/* PLANS — web only (store rules); hidden during the free beta */}
            {!native && !ent.freeBeta && (
                <section className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="px-1 text-eyebrow text-ink-soft dark:text-slate-400">{t('billing.plans')}</h3>
                        <div className="segmented flex">
                            {(['month', 'year'] as const).map((iv) => {
                                const active = interval === iv;
                                return (
                                    <button
                                        key={iv}
                                        type="button"
                                        aria-pressed={active}
                                        onClick={() => setBillingInterval(iv)}
                                        className={`flex items-center gap-1.5 rounded-[9px] px-3 py-1 text-meta font-semibold transition-colors ${
                                            active ? 'segment-active text-ink dark:text-white' : 'text-ink-soft hover:text-ink dark:text-slate-400 dark:hover:text-white'
                                        }`}
                                    >
                                        {t(iv === 'year' ? 'billing.yearly' : 'billing.monthly')}
                                        {iv === 'year' && (
                                            <span className="rounded-full bg-emerald-500/12 px-1.5 text-caption font-semibold text-emerald-700 dark:text-emerald-300">
                                                {t('billing.save', { pct: yearlySavingPct('team') })}
                                            </span>
                                        )}
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    {!canBuy && (
                        <p className="px-1 text-caption text-ink-soft dark:text-slate-400">
                            {granted ? t('billing.grantedNoPurchase', { app: APP_NAME }) : t('billing.grandfatheredNoPurchase')}
                        </p>
                    )}

                    <div className="grid gap-3 lg:grid-cols-3">
                        {PLAN_ORDER.map((p) => {
                            // A Stripe-backed trial is already this plan (only our no-card trial isn't).
                            const current = ent.plan === p && (!ent.isTrial || livePlan === p);
                            // The live plan's card offers the other interval when the toggle differs.
                            const switchTarget: { plan: PaidPlan; interval: BillingInterval } | null =
                                p === 'free' || !livePlan || (livePlan === p && liveInterval === interval) ? null : { plan: p, interval };
                            const paid = p === 'free' ? null : PRICES[p];
                            const limits = LIMITS[p];
                            return (
                                <div
                                    key={p}
                                    className={`glass flex flex-col gap-3 rounded-2xl p-4 ${current ? 'ring-2 ring-emerald-500/60' : ''}`}
                                >
                                    <div className="space-y-1">
                                        <div className="flex items-center justify-between gap-2">
                                            <p className="text-heading text-ink dark:text-white">{planName(p)}</p>
                                            {current && (
                                                <span className="rounded-full bg-emerald-500/12 px-2 py-0.5 text-caption font-semibold text-emerald-700 dark:text-emerald-300">
                                                    {t('billing.current')}
                                                </span>
                                            )}
                                        </div>
                                        <p className="text-caption text-ink-soft dark:text-slate-400">
                                            {t(`billing.tagline.${p}`, { locations: LIMITS.team.locations ?? 0, from: (LIMITS.team.locations ?? 0) + 1 })}
                                        </p>
                                        <p className="flex flex-wrap items-baseline gap-x-1.5">
                                            <span className="text-metric text-ink dark:text-white"><Rolling value={paid ? czk(paid[interval].czk) : czk(0)} /></span>
                                            <span className="text-caption text-ink-soft dark:text-slate-400">
                                                {p === 'business'
                                                    ? t('billing.perMemberMonth')
                                                    : p === 'team'
                                                      ? t('billing.perTeamMonth', { n: TEAM_INCLUDED_MEMBERS })
                                                      : ''}
                                            </span>
                                        </p>
                                        {paid && (
                                            <p className="text-caption text-ink-soft dark:text-slate-400">
                                                ≈ {eur(paid[interval].eur)}
                                                {interval === 'year' && ` · ${t(p === 'team' ? 'billing.billedYearly' : 'billing.billedYearlyPerMember', { amount: czk(paid.year.czk * 12) })}`}
                                            </p>
                                        )}
                                    </div>

                                    <p className="text-meta font-semibold text-ink dark:text-white">
                                        {p === 'business'
                                            ? t('billing.limitBusiness', { min: BUSINESS_MIN_SEATS })
                                            : p === 'team'
                                              ? t('billing.limitTeam', {
                                                    extra: czk(TEAM_EXTRA_MEMBER[interval].czk),
                                                    included: TEAM_INCLUDED_MEMBERS,
                                                    locations: limits.locations ?? 0,
                                                })
                                              : t('billing.limitUpTo', { members: limits.members ?? 0, locations: limits.locations ?? 0 })}
                                    </p>

                                    {p !== 'free' && (
                                        <p className="rounded-lg bg-ink/4 px-2.5 py-1.5 text-caption text-ink dark:bg-white/5 dark:text-slate-200">
                                            {interval === 'year'
                                                ? t('billing.estimateYear', { n: members, amount: czk(billedPrice(p, 'year', members).totalCzk) })
                                                : t('billing.estimate', { n: members, amount: czk(monthlyEstimateCzk(p, interval, members)) })}
                                            {p === 'business' && billedQuantity('business', members) > members && (
                                                <span className="text-ink-soft dark:text-slate-400"> · {t('billing.minBilled', { min: BUSINESS_MIN_SEATS })}</span>
                                            )}
                                        </p>
                                    )}

                                    <ul className="flex-1 space-y-1">
                                        {p === 'free' && <Bullet text={t('billing.core')} />}
                                        {p === 'business' && <Bullet text={t('billing.everythingInTeam')} />}
                                        {CARD_FEATURES[p].map((f) => (
                                            <Bullet key={f} text={t(`billing.feature.${f}` as TranslationKey)} />
                                        ))}
                                        {planHighlights(p).map((h) => (
                                            <Bullet key={h} text={t(`billing.highlight.${h}`)} />
                                        ))}
                                    </ul>

                                    {p === 'free' &&
                                        canBuy &&
                                        liveStripe &&
                                        (cancelScheduled ? (
                                            periodEnd && (
                                                <p className="rounded-lg bg-ink/4 px-2.5 py-1.5 text-center text-caption font-semibold text-ink-soft dark:bg-white/5 dark:text-slate-300">
                                                    {t('billing.fromDate', { date: formatDateInText(periodEnd) })}
                                                </p>
                                            )
                                        ) : (
                                            <Button
                                                size="sm"
                                                variant="secondary"
                                                loading={busy === switchKey('free')}
                                                disabled={!!busy && busy !== switchKey('free')}
                                                onClick={() => setFreeConfirm(Date.now())}
                                                fullWidth
                                            >
                                                {t('billing.switchToFree')}
                                            </Button>
                                        ))}

                                    {p !== 'free' && canBuy && (
                                        liveStripe ? (
                                            switchTarget && (
                                                <Button
                                                    size="sm"
                                                    variant={livePlan === p ? 'secondary' : 'tonal'}
                                                    loading={busy === switchKey(p)}
                                                    disabled={!!busy && busy !== switchKey(p)}
                                                    onClick={() => setPending({ ...switchTarget, id: Date.now() })}
                                                    fullWidth
                                                >
                                                    {livePlan === p
                                                        ? t(interval === 'year' ? 'billing.switchToYearly' : 'billing.switchToMonthly')
                                                        : t('billing.switchTo', { plan: planName(p) })}
                                                </Button>
                                            )
                                        ) : (
                                            <Button
                                                size="sm"
                                                variant={p === 'business' ? 'primary' : 'tonal'}
                                                icon={SparkleIcon}
                                                loading={busy === p}
                                                disabled={!!busy && busy !== p}
                                                onClick={() => checkout(p)}
                                                fullWidth
                                            >
                                                {t('billing.choose', { plan: planName(p) })}
                                            </Button>
                                        )
                                    )}
                                </div>
                            );
                        })}
                    </div>
                    <p className="px-1 text-caption text-ink-soft dark:text-slate-400">
                        {t('billing.footnote')}
                        {ent.isTrial && !liveStripe && ` ${t('billing.trialCarries')}`}{' '}
                        <LegalNote text={t('billing.legalNote')} terms={t('billing.legalTerms')} dpa={t('billing.legalDpa')} />
                    </p>
                </section>
            )}

            <AnimatePresence>
                {pending && !native && (
                    <ConfirmDialog
                        key={pending.id}
                        tone="primary"
                        {...confirmCopy(pending)}
                        confirmLabel={t('billing.switchConfirm')}
                        onClose={() => setPending(null)}
                        onConfirm={() => changePlan(pending)}
                    />
                )}
                {freeConfirm !== null && !native && (
                    <ConfirmDialog
                        key={freeConfirm}
                        tone="danger"
                        {...toFreeCopy()}
                        confirmLabel={t('billing.switchToFree')}
                        onClose={() => setFreeConfirm(null)}
                        onConfirm={switchToFree}
                    />
                )}
            </AnimatePresence>
        </div>
    );
}

function Stat({ label, value, warn = false }: { label: string; value: string; warn?: boolean }) {
    return (
        <div className="rounded-xl bg-ink/4 px-3 py-2 dark:bg-white/5">
            <dt className="text-caption text-ink-soft dark:text-slate-400">{label}</dt>
            <dd className={`text-metric-sm ${warn ? 'text-amber-700 dark:text-amber-300' : 'text-ink dark:text-white'}`}>{value}</dd>
        </div>
    );
}

function Bullet({ text }: { text: string }) {
    return (
        <li className="flex items-start gap-1.5 text-caption text-ink dark:text-slate-200">
            <CheckIcon weight="bold" className="mt-px size-3.5 shrink-0 text-emerald-600 dark:text-emerald-300" />
            <span>{text}</span>
        </li>
    );
}

/** "… {terms} … {dpa} …" with the two placeholders as links to the legal pages. */
function LegalNote({ text, terms, dpa }: { text: string; terms: string; dpa: string }) {
    const link = 'font-medium underline decoration-ink/20 underline-offset-2 hover:text-ink dark:decoration-white/20 dark:hover:text-white';
    return (
        <>
            {text.split(/(\{terms\}|\{dpa\})/).map((part, i) =>
                part === '{terms}' ? <Link key={i} to="/terms" className={link}>{terms}</Link>
                    : part === '{dpa}' ? <Link key={i} to="/dpa" className={link}>{dpa}</Link>
                        : part,
            )}
        </>
    );
}
