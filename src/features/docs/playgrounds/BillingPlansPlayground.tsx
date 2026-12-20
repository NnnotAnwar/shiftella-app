import { useState } from 'react';
import { CheckIcon, MinusIcon, PlusIcon, SparkleIcon } from '@phosphor-icons/react';
import { INTL_LOCALE, type Language, type TranslationKey } from '@shared/i18n/translations';
import { usePreferences } from '@shared/preferences/PreferencesContext';
import { buildEntitlements } from '@features/billing/entitlements';
import {
    BUSINESS_MIN_SEATS,
    LIMITS,
    TEAM_EXTRA_MEMBER,
    billedPrice,
    planHighlights,
    quotePlans,
    yearlySavingPct,
    type BillingInterval,
    type Feature,
    type Plan,
    type PlanQuote,
} from '@features/billing/plans';
import { ORG, fill } from './attendanceKit';
import { Choice, FOCUS, Outcome, Panel, type Tone } from './kit';

/**
 * --- PLAYGROUND: plans during the free beta (article billing-beta) ---
 * Left: the Billing page's plan card as it is today (free beta: Business for
 * everyone, no limits — `buildEntitlements` with freeBeta). Right: what the
 * same team would pay after the beta, from the app's own pricing
 * (`quotePlans`, `billedPrice` in billing/plans.ts — the source of the landing
 * calculator, the Billing page and Stripe), and what each plan unlocks (the
 * Billing page's plan-card bullets). No payment, no Stripe: nothing to buy.
 */

/** Feature bullets per plan card, as on the Billing page (Business lists only what it adds). */
const CARD_FEATURES: Record<Plan, Feature[]> = {
    free: [],
    team: ['exports', 'timesheetEdits', 'swaps', 'templates', 'wages', 'customRoles', 'restRules', 'telegram'],
    business: ['analytics', 'activityLog', 'coverage', 'prioritySupport', 'onboardingHelp'],
};

/** The landing calculator's input ranges (PricingCalculator.tsx). */
const PEOPLE = { min: 1, max: 100 } as const;
const PLACES = { min: 1, max: 10 } as const;

interface Copy {
    tester: string;
    people: string;
    locations: string;
    less: string;
    more: string;
    interval: string;
    cheapest: string;
    notFit: string;
    perPerson: string;
    today: string;
    unlocks: string;
    out: {
        fit: string;
        fitFree: string;
        todayWhy: string;
        freeNo: string;
        teamNo: string;
        minSeats: string;
        pickNo: string;
        pickMore: string;
        pickMoreWhy: string;
        picked: string;
    };
}

const COPY: Record<Language, Copy> = {
    cs: {
        tester: 'Po betě: který tarif by vám sedl?',
        people: 'Lidé v týmu',
        locations: 'Pobočky',
        less: 'Méně',
        more: 'Více',
        interval: 'Platba',
        cheapest: 'Nejlevnější',
        notFit: 'Nevejdete se',
        perPerson: '{price} Kč na osobu',
        today: 'Dnes platíte 0 Kč',
        unlocks: 'Co tarif {plan} obsahuje',
        out: {
            fit: 'Po betě by sedl {plan}: {price}',
            fitFree: 'Vejdete se do tarifu Free: 0 Kč i po betě',
            todayWhy: 'Teď neplatíte nic: v betě má {org} všechny funkce bez limitů.',
            freeNo: 'Free stačí jen do {members} lidí a {locations} pobočky.',
            teamNo: 'Team má nejvýš {locations} pobočky.',
            minSeats: 'Business se účtuje nejméně za {min} lidí.',
            pickNo: '{plan} by se nevešel',
            pickMore: '{plan}: {price}',
            pickMoreWhy: 'Sedl by také, jen stojí víc než {cheapest}. Navíc přidává: {list}.',
            picked: 'Tarif {plan}',
        },
    },
    en: {
        tester: 'After the beta: which plan would fit?',
        people: 'People in the team',
        locations: 'Locations',
        less: 'Fewer',
        more: 'More',
        interval: 'Billing',
        cheapest: 'Cheapest',
        notFit: 'Doesn’t fit',
        perPerson: '{price} Kč per person',
        today: 'Today you pay 0 Kč',
        unlocks: 'What {plan} includes',
        out: {
            fit: 'After the beta, {plan} would fit: {price}',
            fitFree: 'You fit the Free plan: 0 Kč, even after the beta',
            todayWhy: 'Right now you pay nothing: during the beta {org} has every feature, with no limits.',
            freeNo: 'Free covers only up to {members} people and {locations} location.',
            teamNo: 'Team covers at most {locations} locations.',
            minSeats: 'Business is billed for at least {min} people.',
            pickNo: '{plan} wouldn’t fit',
            pickMore: '{plan}: {price}',
            pickMoreWhy: 'It would fit too, but costs more than {cheapest}. On top it adds: {list}.',
            picked: 'The {plan} plan',
        },
    },
    sk: {
        tester: 'Po bete: ktorý tarif by vám sedel?',
        people: 'Ľudia v tíme',
        locations: 'Pobočky',
        less: 'Menej',
        more: 'Viac',
        interval: 'Platba',
        cheapest: 'Najlacnejší',
        notFit: 'Nezmestíte sa',
        perPerson: '{price} Kč na osobu',
        today: 'Dnes platíte 0 Kč',
        unlocks: 'Čo tarif {plan} obsahuje',
        out: {
            fit: 'Po bete by sedel {plan}: {price}',
            fitFree: 'Zmestíte sa do tarifu Free: 0 Kč aj po bete',
            todayWhy: 'Teraz neplatíte nič: v bete má {org} všetky funkcie bez limitov.',
            freeNo: 'Free stačí len do {members} ľudí a {locations} pobočky.',
            teamNo: 'Team má najviac {locations} pobočky.',
            minSeats: 'Business sa účtuje najmenej za {min} ľudí.',
            pickNo: '{plan} by sa nezmestil',
            pickMore: '{plan}: {price}',
            pickMoreWhy: 'Sedel by tiež, len stojí viac než {cheapest}. Navyše pridáva: {list}.',
            picked: 'Tarif {plan}',
        },
    },
    uk: {
        tester: 'Після бети: який тариф вам підійде?',
        people: 'Людей у команді',
        locations: 'Локації',
        less: 'Менше',
        more: 'Більше',
        interval: 'Оплата',
        cheapest: 'Найдешевший',
        notFit: 'Не підходить',
        perPerson: '{price} Kč за людину',
        today: 'Сьогодні ви платите 0 Kč',
        unlocks: 'Що містить тариф {plan}',
        out: {
            fit: 'Після бети підійде {plan}: {price}',
            fitFree: 'Вам вистачить тарифу Free: 0 Kč і після бети',
            todayWhy: 'Зараз ви нічого не платите: під час бети {org} має всі функції без обмежень.',
            freeNo: 'Free розрахований лише на {members} людей і {locations} локацію.',
            teamNo: 'Team має щонайбільше {locations} локації.',
            minSeats: 'Business рахується щонайменше за {min} людей.',
            pickNo: '{plan} не підійде',
            pickMore: '{plan}: {price}',
            pickMoreWhy: 'Він теж підійде, але коштує більше, ніж {cheapest}. Додатково дає: {list}.',
            picked: 'Тариф {plan}',
        },
    },
};

const clamp = (n: number, r: { min: number; max: number }) => Math.min(r.max, Math.max(r.min, Math.round(n)));

function Stepper({
    label,
    value,
    range,
    onChange,
    less,
    more,
}: {
    label: string;
    value: number;
    range: { min: number; max: number };
    onChange: (n: number) => void;
    less: string;
    more: string;
}) {
    const btn = `grid size-9 shrink-0 place-items-center rounded-xl bg-white/70 text-ink ring-1 ring-ink/10 transition-colors hover:bg-white disabled:opacity-40 dark:bg-white/5 dark:text-white dark:ring-white/10 dark:hover:bg-white/10 ${FOCUS}`;
    return (
        <div className="min-w-0 space-y-1.5">
            <p className="text-meta text-ink font-semibold dark:text-white">{label}</p>
            <div className="flex items-center gap-1.5">
                <button type="button" className={btn} aria-label={`${less}: ${label}`} disabled={value <= range.min} onClick={() => onChange(clamp(value - 1, range))}>
                    <MinusIcon weight="bold" aria-hidden="true" className="size-3.5" />
                </button>
                <output aria-live="polite" className="text-body-strong text-ink min-w-10 text-center tabular-nums dark:text-white">
                    {value}
                </output>
                <button type="button" className={btn} aria-label={`${more}: ${label}`} disabled={value >= range.max} onClick={() => onChange(clamp(value + 1, range))}>
                    <PlusIcon weight="bold" aria-hidden="true" className="size-3.5" />
                </button>
            </div>
        </div>
    );
}

export default function BillingPlansPlayground() {
    const { language, t } = usePreferences();
    const c = COPY[language];
    const [people, setPeople] = useState(8);
    const [locations, setLocations] = useState(1);
    const [interval, setIntervalChoice] = useState<BillingInterval>('month');
    const [picked, setPicked] = useState<Plan | null>(null);
    const [result, setResult] = useState<{
        tone: Tone;
        title: string;
        why: string;
    } | null>(null);

    const num = (n: number) => n.toLocaleString(INTL_LOCALE[language], { maximumFractionDigits: 2 });
    const czk = (n: number) => `${num(n)} Kč`;
    const planName = (p: Plan) => t(`billing.plan.${p}` as TranslationKey);
    const per = t('billing.perMonthShort');
    const priceText = (q: PlanQuote) => (q.plan === 'free' ? czk(0) : `${czk(q.monthlyCzk)} ${per}`);

    // Today: the free beta (Business for everyone, no limits), whatever the size.
    const ent = buildEntitlements({
        subscription: null,
        usage: { members: people, locations },
        freeBeta: true,
    });
    const limitLine = (kind: 'members' | 'locations', used: number) => {
        const max = ent.limits[kind];
        return max === null ? num(used) : `${num(used)} / ${num(max)}`;
    };

    const { quotes, cheapest } = quotePlans(people, locations, interval);
    const shown = picked ?? cheapest;
    const quoteOf = (p: Plan) => quotes.find((q) => q.plan === p)!;

    /** Why a plan doesn't fit (Business always fits; its note is the minimum billed). */
    const reason = (p: Plan) =>
        p === 'free'
            ? fill(c.out.freeNo, {
                  members: LIMITS.free.members ?? 0,
                  locations: LIMITS.free.locations ?? 0,
              })
            : p === 'team'
              ? fill(c.out.teamNo, { locations: LIMITS.team.locations ?? 0 })
              : fill(c.out.minSeats, { min: BUSINESS_MIN_SEATS });

    const featureList = (p: Plan) => CARD_FEATURES[p].map((f) => t(`billing.feature.${f}` as TranslationKey)).concat(planHighlights(p).map((h) => t(`billing.highlight.${h}`)));

    /** The lesson after a size / billing change: today's price, and the plan that would fit later. */
    const explainSize = (n: number, l: number, iv: BillingInterval) => {
        const r = quotePlans(n, l, iv);
        const best = r.quotes.find((q) => q.plan === r.cheapest)!;
        const lower = r.quotes.filter((q) => !q.fits).map((q) => reason(q.plan));
        if (r.cheapest === 'business' && n < BUSINESS_MIN_SEATS) lower.push(fill(c.out.minSeats, { min: BUSINESS_MIN_SEATS }));
        const title =
            r.cheapest === 'free'
                ? c.out.fitFree
                : fill(c.out.fit, {
                      plan: planName(r.cheapest),
                      price: best.plan === 'free' ? czk(0) : `${czk(best.monthlyCzk)} ${per}`,
                  });
        setResult({
            tone: 'ok',
            title,
            why: [fill(c.out.todayWhy, { org: ORG[language] }), ...lower].join(' '),
        });
    };

    const setSize = (n: number, l: number, iv: BillingInterval) => {
        setPeople(n);
        setLocations(l);
        setIntervalChoice(iv);
        setPicked(null);
        explainSize(n, l, iv);
    };

    const pick = (p: Plan) => {
        setPicked(p);
        const q = quoteOf(p);
        if (!q.fits)
            return setResult({
                tone: 'warn',
                title: fill(c.out.pickNo, { plan: planName(p) }),
                why: reason(p),
            });
        if (p === cheapest) return explainSize(people, locations, interval);
        const list = featureList(p).join(', ');
        setResult({
            tone: 'info',
            title: fill(c.out.pickMore, { plan: planName(p), price: priceText(q) }),
            why: fill(c.out.pickMoreWhy, { cheapest: planName(cheapest), list }),
        });
    };

    const shownQuote = quoteOf(shown);

    return (
        <div className="grid gap-3 @2xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
            {/* THE APP'S CARD: Billing → current plan, during the free beta */}
            <Panel title={`${t('billing.title')} · ${ORG[language]}`}>
                <div className="flex flex-wrap items-center gap-2">
                    <span className="text-eyebrow text-ink-soft dark:text-slate-400">{t('billing.currentPlan')}</span>
                    <span className="text-caption rounded-full bg-emerald-500/12 px-2 py-0.5 font-semibold text-emerald-700 dark:text-emerald-300">{t('billing.status.beta')}</span>
                </div>
                <p className="text-card-title text-ink dark:text-white">{planName(ent.plan)}</p>
                <p className="text-meta text-ink flex items-start gap-1.5 dark:text-white">
                    <SparkleIcon weight="bold" aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-emerald-600 dark:text-emerald-300" />
                    {t('billing.betaHint')}
                </p>
                <p className="text-caption text-ink-soft text-pretty dark:text-slate-400">{t('billing.betaPlansSoon')}</p>
                <dl className="grid grid-cols-2 gap-2">
                    {(
                        [
                            ['members', people, t('billing.members')],
                            ['locations', locations, t('billing.locations')],
                        ] as const
                    ).map(([kind, used, label]) => (
                        <div key={kind} className="ring-ink/5 min-w-0 rounded-lg bg-white/70 px-2.5 py-1.5 ring-1 dark:bg-white/5 dark:ring-white/6">
                            <dt className="text-caption text-ink-soft break-words dark:text-slate-400">{label}</dt>
                            <dd className="text-metric-sm text-ink dark:text-white">{limitLine(kind, used)}</dd>
                        </div>
                    ))}
                </dl>
                <p className="text-meta rounded-lg bg-emerald-500/10 px-2.5 py-1.5 font-semibold text-emerald-800 dark:text-emerald-200">{c.today}</p>
            </Panel>

            {/* THE TEST: team size → plans after the beta */}
            <Panel title={c.tester}>
                <div className="flex flex-wrap gap-x-5 gap-y-2.5">
                    <Stepper label={c.people} value={people} range={PEOPLE} onChange={(n) => setSize(n, locations, interval)} less={c.less} more={c.more} />
                    <Stepper label={c.locations} value={locations} range={PLACES} onChange={(l) => setSize(people, l, interval)} less={c.less} more={c.more} />
                </div>
                <input
                    type="range"
                    min={PEOPLE.min}
                    max={PEOPLE.max}
                    value={people}
                    onChange={(e) => setSize(clamp(Number(e.target.value), PEOPLE), locations, interval)}
                    aria-label={c.people}
                    className="h-9 w-full min-w-0 accent-emerald-600"
                />
                <Choice
                    label={c.interval}
                    value={interval}
                    onChange={(iv) => setSize(people, locations, iv)}
                    options={[
                        { value: 'month', label: t('billing.monthly') },
                        {
                            value: 'year',
                            label: `${t('billing.yearly')} · ${t('billing.save', { pct: yearlySavingPct('team') })}`,
                        },
                    ]}
                />

                <ul role="radiogroup" aria-label={t('billing.plans')} className="grid gap-1.5 @md:grid-cols-3">
                    {quotes.map((q) => {
                        const isBest = q.plan === cheapest;
                        const on = q.plan === shown;
                        const team = q.plan === 'team' ? billedPrice('team', interval, people) : null;
                        return (
                            <li key={q.plan} className="min-w-0">
                                <button
                                    type="button"
                                    role="radio"
                                    aria-checked={on}
                                    onClick={() => pick(q.plan)}
                                    className={`h-full w-full rounded-xl px-2.5 py-2 text-left ring-1 transition-colors ${FOCUS} ${
                                        on
                                            ? 'bg-emerald-500/10 ring-2 ring-emerald-500/60 dark:bg-emerald-400/10'
                                            : q.fits
                                              ? 'ring-ink/8 bg-white/70 hover:bg-white dark:bg-white/5 dark:ring-white/10'
                                              : 'ring-ink/6 bg-transparent dark:ring-white/6'
                                    }`}
                                >
                                    <span className="flex flex-wrap items-center justify-between gap-1.5">
                                        <span className="text-body-strong text-ink dark:text-white">{planName(q.plan)}</span>
                                        {isBest && <span className="text-micro rounded-full bg-emerald-600 px-2 py-0.5 text-white">{c.cheapest}</span>}
                                        {!q.fits && <span className="text-caption text-ink-soft font-semibold dark:text-slate-400">{c.notFit}</span>}
                                    </span>
                                    {q.fits ? (
                                        <>
                                            <span className="text-metric-sm text-ink mt-1 block dark:text-white">{priceText(q)}</span>
                                            {q.plan !== 'free' && (
                                                <span className="text-caption text-ink-soft block dark:text-slate-400">
                                                    {fill(c.perPerson, { price: num(q.perPersonCzk) })}
                                                    {q.yearlyTotalCzk !== null && ` · ${t('billing.billedYearly', { amount: czk(q.yearlyTotalCzk) })}`}
                                                </span>
                                            )}
                                            {team && team.extraMembers > 0 && (
                                                <span className="text-caption text-ink-soft block tabular-nums dark:text-slate-400">
                                                    {`${czk(team.unitCzk / (interval === 'year' ? 12 : 1))} + ${team.extraMembers} × ${czk(TEAM_EXTRA_MEMBER[interval].czk)}`}
                                                </span>
                                            )}
                                            {q.plan === 'business' && people < BUSINESS_MIN_SEATS && (
                                                <span className="text-caption text-ink-soft block dark:text-slate-400">{t('billing.minBilled', { min: BUSINESS_MIN_SEATS })}</span>
                                            )}
                                        </>
                                    ) : (
                                        <span className="text-caption text-ink-soft mt-1 block text-pretty dark:text-slate-400">{reason(q.plan)}</span>
                                    )}
                                </button>
                            </li>
                        );
                    })}
                </ul>

                <div className="ring-ink/5 space-y-1 rounded-xl bg-white/70 px-2.5 py-2 ring-1 dark:bg-white/5 dark:ring-white/6">
                    <p className="text-meta text-ink font-semibold dark:text-white">{fill(c.unlocks, { plan: planName(shown) })}</p>
                    <ul className="space-y-0.5">
                        {(shown === 'free' ? [t('billing.core')] : shown === 'business' ? [t('billing.everythingInTeam'), ...featureList('business')] : featureList('team')).map(
                            (text) => (
                                <li key={text} className="text-caption text-ink flex items-start gap-1.5 dark:text-slate-200">
                                    <CheckIcon weight="bold" aria-hidden="true" className="mt-px size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                                    {text}
                                </li>
                            ),
                        )}
                    </ul>
                    {!shownQuote.fits && <p className="text-caption text-amber-700 dark:text-amber-300">{reason(shown)}</p>}
                </div>

                {result && <Outcome tone={result.tone} title={result.title} why={result.why} />}
            </Panel>
        </div>
    );
}
