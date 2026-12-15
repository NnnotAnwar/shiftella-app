import { useId, useState } from 'react';
import { MinusIcon, PlusIcon } from '@phosphor-icons/react';
import { usePreferences } from '@shared/preferences/PreferencesContext';
import { INTL_LOCALE } from '@shared/i18n/translations';
import { BUSINESS_MIN_SEATS, LIMITS, TEAM_EXTRA_MEMBER, billedPrice, quotePlans, type BillingInterval } from '@features/billing/plans';
import { LANDING, fill } from './landingContent';

/** Input ranges (the slider covers the people; bigger teams type the number). */
export const CALC_PEOPLE = { min: 1, max: 100 } as const;
export const CALC_LOCATIONS = { min: 1, max: 10 } as const;

const clamp = (n: number, r: { min: number; max: number }) => Math.min(r.max, Math.max(r.min, Math.round(n)));

/** A number with − / + buttons; typing is allowed and clamped on blur. */
function Stepper({
    id,
    label,
    value,
    range,
    onChange,
    less,
    more,
}: {
    id: string;
    label: string;
    value: number;
    range: { min: number; max: number };
    onChange: (n: number) => void;
    less: string;
    more: string;
}) {
    const [draft, setDraft] = useState<string | null>(null);
    const btn =
        'inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-white/70 text-ink ring-1 ring-inset ring-ink/10 transition-colors hover:bg-white disabled:opacity-40 dark:bg-white/5 dark:text-white dark:ring-white/10 dark:hover:bg-white/10';
    return (
        <div className="flex items-center gap-1.5">
            <button type="button" className={btn} aria-label={`${less}: ${label}`} disabled={value <= range.min} onClick={() => onChange(clamp(value - 1, range))}>
                <MinusIcon weight="bold" className="size-3.5" aria-hidden="true" />
            </button>
            <input
                id={id}
                type="number"
                inputMode="numeric"
                min={range.min}
                max={range.max}
                value={draft ?? String(value)}
                onChange={(e) => {
                    setDraft(e.target.value);
                    const n = Number.parseInt(e.target.value, 10);
                    if (Number.isFinite(n) && n >= range.min && n <= range.max) onChange(n);
                }}
                onBlur={() => {
                    const n = Number.parseInt(draft ?? '', 10);
                    if (draft !== null) onChange(Number.isFinite(n) ? clamp(n, range) : value);
                    setDraft(null);
                }}
                className="h-9 w-14 rounded-xl bg-white/80 text-center text-body-strong text-ink tabular-nums ring-1 ring-inset ring-ink/10 focus:outline-none focus:ring-2 focus:ring-emerald-500/60 dark:bg-white/5 dark:text-white dark:ring-white/10 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
            />
            <button type="button" className={btn} aria-label={`${more}: ${label}`} disabled={value >= range.max} onClick={() => onChange(clamp(value + 1, range))}>
                <PlusIcon weight="bold" className="size-3.5" aria-hidden="true" />
            </button>
        </div>
    );
}

/**
 * --- PRICING CALCULATOR (landing) ---
 * People (stepper + slider, 1–100) and locations (stepper, 1–10) → the monthly
 * price of every plan that fits, the cheapest one highlighted, the price per
 * person and, on yearly, the yearly total. The monthly / yearly switch is the
 * pricing section's. All maths comes from billing/plans.ts (`quotePlans`), the
 * same source as the plan cards, the Billing page and Stripe.
 */
export function PricingCalculator({ interval }: { interval: BillingInterval }) {
    const { language, t } = usePreferences();
    const c = LANDING[language].pricing;
    const k = c.calc;
    const uid = useId();
    const [people, setPeople] = useState(8);
    const [locations, setLocations] = useState(1);
    const nf = new Intl.NumberFormat(INTL_LOCALE[language], { maximumFractionDigits: 0 });

    const { quotes, cheapest } = quotePlans(people, locations, interval);
    const teamFrom = (LIMITS.team.locations ?? 0) + 1;
    const best = quotes.find((q) => q.plan === cheapest)!;

    const reason = (plan: 'free' | 'team' | 'business') =>
        plan === 'free'
            ? fill(k.freeLimit, { members: LIMITS.free.members ?? 0, locations: LIMITS.free.locations ?? 0 })
            : fill(k.businessFrom, { from: teamFrom });

    return (
        <section aria-labelledby={`${uid}-title`} className="glass mx-auto mt-6 max-w-5xl rounded-2xl p-4 sm:p-5" data-testid="pricing-calculator">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                <h3 id={`${uid}-title`} className="text-heading text-ink dark:text-white">
                    {k.title}
                </h3>
                <p className="text-meta text-ink-soft dark:text-slate-400">{k.sub}</p>
            </div>

            <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_auto] sm:gap-6">
                <div className="min-w-0 space-y-1.5">
                    <label htmlFor={`${uid}-people`} className="block text-label text-ink-soft dark:text-slate-400">
                        {k.people}
                    </label>
                    <div className="flex items-center gap-3">
                        <Stepper id={`${uid}-people`} label={k.people} value={people} range={CALC_PEOPLE} onChange={setPeople} less={k.less} more={k.more} />
                        <input
                            type="range"
                            min={CALC_PEOPLE.min}
                            max={CALC_PEOPLE.max}
                            value={people}
                            onChange={(e) => setPeople(clamp(Number(e.target.value), CALC_PEOPLE))}
                            aria-label={k.people}
                            className="h-9 min-w-0 flex-1 accent-emerald-600"
                        />
                    </div>
                </div>
                <div className="space-y-1.5">
                    <label htmlFor={`${uid}-locations`} className="block text-label text-ink-soft dark:text-slate-400">
                        {k.locations}
                    </label>
                    <Stepper
                        id={`${uid}-locations`}
                        label={k.locations}
                        value={locations}
                        range={CALC_LOCATIONS}
                        onChange={setLocations}
                        less={k.less}
                        more={k.more}
                    />
                </div>
            </div>

            <ul className="mt-4 grid gap-2 sm:grid-cols-3">
                {quotes.map((q) => {
                    const isBest = q.plan === cheapest;
                    const team = q.plan === 'team' ? billedPrice('team', interval, people) : null;
                    return (
                        <li
                            key={q.plan}
                            data-testid={`calc-${q.plan}`}
                            data-fits={q.fits}
                            data-cheapest={isBest}
                            className={`rounded-xl px-3 py-2.5 ring-1 ring-inset ${
                                isBest
                                    ? 'bg-emerald-500/8 ring-2 ring-emerald-500/60 dark:bg-emerald-400/10 dark:ring-emerald-400/50'
                                    : q.fits
                                      ? 'bg-white/50 ring-ink/8 dark:bg-white/4 dark:ring-white/10'
                                      : 'bg-transparent ring-ink/6 dark:ring-white/6'
                            }`}
                        >
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-body-strong text-ink dark:text-white">{t(`billing.plan.${q.plan}`)}</span>
                                {isBest && <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-micro text-white">{k.cheapest}</span>}
                                {!q.fits && <span className="text-caption font-semibold text-ink-soft dark:text-slate-400">{k.notFit}</span>}
                            </div>
                            {q.fits ? (
                                <>
                                    <p className="mt-1 flex flex-wrap items-baseline gap-x-1">
                                        <span className="font-display text-xl font-bold tracking-tight text-ink tabular-nums dark:text-white">{nf.format(q.monthlyCzk)}</span>
                                        <span className="text-meta text-ink dark:text-white">{c.currency}</span>
                                        <span className="text-caption text-ink-soft dark:text-slate-400">{q.plan === 'free' ? c.forever : c.perMonth}</span>
                                    </p>
                                    {q.plan !== 'free' && (
                                        <p className="text-caption text-ink-soft dark:text-slate-400">
                                            {fill(k.perPerson, { price: nf.format(q.perPersonCzk) })}
                                            {q.yearlyTotalCzk !== null && ` · ${fill(k.yearTotal, { total: nf.format(q.yearlyTotalCzk) })}`}
                                        </p>
                                    )}
                                    {team && team.extraMembers > 0 && (
                                        <p className="text-caption text-ink-soft tabular-nums dark:text-slate-400">
                                            {`${nf.format(team.unitCzk / (interval === 'year' ? 12 : 1))} ${c.currency} + ${team.extraMembers} × ${nf.format(TEAM_EXTRA_MEMBER[interval].czk)} ${c.currency}`}
                                        </p>
                                    )}
                                    {q.plan === 'business' && people < BUSINESS_MIN_SEATS && (
                                        <p className="text-caption text-ink-soft dark:text-slate-400">{fill(k.minSeats, { n: BUSINESS_MIN_SEATS })}</p>
                                    )}
                                </>
                            ) : (
                                <p className="mt-1 text-caption text-ink-soft dark:text-slate-400">{reason(q.plan)}</p>
                            )}
                        </li>
                    );
                })}
            </ul>

            {/* Screen readers hear the result once the inputs settle. */}
            <p className="sr-only" aria-live="polite">
                {`${k.cheapest}: ${t(`billing.plan.${cheapest}`)}, ${nf.format(best.monthlyCzk)} ${c.currency} ${best.plan === 'free' ? c.forever : c.perMonth}`}
            </p>
        </section>
    );
}
