import { useEffect, useRef } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { Capacitor } from '@capacitor/core';
import {
    ArrowRightIcon,
    ArrowsLeftRightIcon,
    ArrowUpRightIcon,
    BellRingingIcon,
    CalculatorIcon,
    CalendarStarIcon,
    CalendarCheckIcon,
    CaretDownIcon,
    CheckIcon,
    ClockIcon,
    CoffeeIcon,
    DeviceTabletIcon,
    DevicesIcon,
    FileTextIcon,
    FileXlsIcon,
    GridFourIcon,
    IdentificationCardIcon,
    PlayCircleIcon,
    ScalesIcon,
    ShieldCheckIcon,
    StethoscopeIcon,
    StorefrontIcon,
    WarningIcon,
    WifiHighIcon,
    XIcon,
    type Icon,
} from '@phosphor-icons/react';
import { usePreferences } from '@shared/preferences/PreferencesContext';
import { buttonClass } from '@shared/components/buttonStyles';
import { APP_NAME, SUPPORT_EMAIL } from '@shared/brand';
import { TRIAL_DAYS } from '@features/billing/plans';
import { useFreeBeta } from '@features/billing/useBilling';
import { LANDING, fill, withFreeBeta, type AudienceIcon, type FeatureIcon, type LandingCopy } from './landingContent';
import { PricingSection } from './PricingSection';
import { SectionHead } from './SectionHead';
import { useReveal } from './useReveal';
import { Brand } from './Brand';
import { SiteHeader } from './SiteHeader';
import { DEMO_KIOSK_URL, DEMO_PATH } from '@shared/demoBuild';
import { businessLine } from '@shared/business';

/**
 * --- LANDING PAGE ---
 * The public face of shiftella.app for signed-out web visitors (signed-in users
 * get the app at "/", the native apps go to sign-in — see `guestHome()`).
 * Sells the product to Czech small-business owners. The pitch is "a rota that
 * follows Czech labour law": hero → problem/solution → labour law (+ the free
 * Czech tools in src/seo/) → features → who it's for → how it works → pricing
 * (from plans.ts) → FAQ → footer.
 * Lazy-loaded as its own chunk; CSS-only motion, no extra libraries.
 */

const FOCUS = 'rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500';
const CONTAINER = 'mx-auto w-full max-w-6xl px-4 sm:px-6';

const AUDIENCE_ICONS: Record<AudienceIcon, Icon> = { cafe: CoffeeIcon, shop: StorefrontIcon, clinic: StethoscopeIcon };

/** The free Czech tools (static pages, src/seo/pages.ts), in the order of `law.tools`. */
const TOOL_LINKS: { href: string; icon: Icon }[] = [
    { href: '/nastroje/kalkulacka-dpp.html', icon: CalculatorIcon },
    { href: '/nastroje/svatky-a-fond-pracovni-doby.html', icon: CalendarStarIcon },
    { href: '/nastroje/sablona-rozpis-smen.html', icon: FileXlsIcon },
];

const FEATURE_ICONS: Record<FeatureIcon, Icon> = {
    clock: ClockIcon,
    wifi: WifiHighIcon,
    kiosk: DeviceTabletIcon,
    grid: GridFourIcon,
    read: CalendarCheckIcon,
    swap: ArrowsLeftRightIcon,
    sheet: FileTextIcon,
    law: ScalesIcon,
    contract: IdentificationCardIcon,
    roles: ShieldCheckIcon,
    bell: BellRingingIcon,
    devices: DevicesIcon,
};

/** Per-language <title> + meta description while the landing is on screen. */
function useDocumentMeta({ title, description }: LandingCopy['meta']) {
    useEffect(() => {
        const meta = document.querySelector<HTMLMetaElement>('meta[name="description"]');
        const prev = { title: document.title, description: meta?.content };
        document.title = title;
        if (meta) meta.content = description;
        return () => {
            document.title = prev.title;
            if (meta && prev.description !== undefined) meta.content = prev.description;
        };
    }, [title, description]);
}

/** Arriving from another page with /#pricing: scroll there once the sections are rendered. */
function useScrollToHash() {
    const { hash } = useLocation();
    useEffect(() => {
        if (!hash) return;
        document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView();
    }, [hash]);
}

function Hero({ c }: { c: LandingCopy }) {
    const h = c.hero;
    return (
        <section aria-labelledby="hero-title" className={`${CONTAINER} grid items-center gap-10 pt-10 pb-10 sm:pt-14 lg:grid-cols-[1fr_1.15fr] lg:gap-12 lg:pt-16 lg:pb-14`}>
            <div className="landing-rise text-center lg:text-left">
                <p className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-3 py-1 text-small-strong text-emerald-700 ring-1 ring-emerald-500/15 dark:bg-emerald-400/10 dark:text-emerald-300 dark:ring-emerald-400/15">
                    <span className="size-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
                    {h.eyebrow}
                </p>
                <h1 id="hero-title" className="mt-4 font-display text-3xl font-bold tracking-tight text-balance text-ink sm:text-4xl sm:leading-[1.08] dark:text-white">
                    {h.title} <span className="text-emerald-600 dark:text-emerald-400">{h.titleAccent}</span>
                </h1>
                <p className="mx-auto mt-4 max-w-xl text-base text-pretty text-ink-soft lg:mx-0 dark:text-slate-400">{h.sub}</p>
                <div className="mt-6 flex flex-wrap justify-center gap-2.5 lg:justify-start">
                    <Link to="/signup" className={`${buttonClass({ variant: 'primary', size: 'lg' })} ${FOCUS}`}>
                        {fill(h.cta, { days: TRIAL_DAYS })}
                        <ArrowRightIcon weight="bold" aria-hidden="true" className="size-4" />
                    </Link>
                    {/* The in-browser demo (a separate build at /demo/) — a full page load, not a route. Sign-in lives in the header. */}
                    <a href={DEMO_PATH} className={`${buttonClass({ variant: 'secondary', size: 'lg' })} ${FOCUS}`}>
                        <PlayCircleIcon weight="bold" aria-hidden="true" className="size-4" />
                        {h.demo}
                    </a>
                </div>
                <ul className="mt-5 flex flex-wrap justify-center gap-x-4 gap-y-1.5 text-meta text-ink-soft lg:justify-start dark:text-slate-400">
                    {h.trust.map((item) => (
                        <li key={item} className="flex items-center gap-1.5">
                            <CheckIcon weight="bold" aria-hidden="true" className="size-3.5 text-emerald-600 dark:text-emerald-400" />
                            {item}
                        </li>
                    ))}
                </ul>
            </div>

            <div className="landing-rise relative mx-auto w-full max-w-2xl pb-6 [--rise-delay:120ms] lg:max-w-none">
                <div aria-hidden="true" className="pointer-events-none absolute -inset-6 rounded-[3rem] bg-emerald-500/15 blur-3xl dark:bg-emerald-500/20" />
                {/* The screenshot opens the live demo: the most convincing thing on the page is the app itself. */}
                <a href={DEMO_PATH} className={`glass group relative block rounded-2xl! p-1.5 [--glass-shadow:var(--shadow-glass-lg)] sm:p-2 ${FOCUS}`}>
                    <img
                        src="/landing/dashboard-960.webp"
                        srcSet="/landing/dashboard-960.webp 960w, /landing/dashboard-1600.webp 1600w"
                        sizes="(min-width: 1024px) 640px, 92vw"
                        width={1600}
                        height={1000}
                        alt={h.imgAlt}
                        fetchPriority="high"
                        className="block h-auto w-full rounded-xl dark:brightness-95"
                    />
                    <span className="absolute top-3 right-3 inline-flex items-center gap-1.5 rounded-full bg-ink/85 px-3 py-1.5 text-small-strong text-white shadow-lg ring-1 ring-white/10 backdrop-blur transition-transform group-hover:scale-105 sm:top-4 sm:right-4 dark:bg-white/90 dark:text-ink">
                        <PlayCircleIcon weight="fill" aria-hidden="true" className="size-4 text-emerald-300 dark:text-emerald-600" />
                        {h.demoBadge}
                    </span>
                </a>
                {/* A real iPhone frame (status bar, Dynamic Island, home indicator) around the app
                    captured with the iPhone's safe areas — the same frame as the promo video. */}
                <img
                    src="/landing/mobile-home-framed-360.webp"
                    srcSet="/landing/mobile-home-framed-360.webp 360w, /landing/mobile-home-framed-720.webp 720w"
                    sizes="(min-width: 640px) 192px, 31vw"
                    width={720}
                    height={1488}
                    alt={h.phoneAlt}
                    className="absolute -bottom-4 -left-3 block h-auto w-[31%] max-w-48 drop-shadow-[0_24px_40px_rgba(20,14,60,0.45)] sm:-left-6 dark:brightness-95"
                />
            </div>
        </section>
    );
}

function Problem({ c }: { c: LandingCopy }) {
    const p = c.problem;
    return (
        <section aria-labelledby="problem-title" className={`${CONTAINER} py-12 sm:py-16`}>
            <SectionHead id="problem-title" eyebrow={p.eyebrow} title={p.title} />
            <div data-reveal className="glass mx-auto mt-8 max-w-4xl overflow-hidden rounded-2xl">
                <div className="hidden grid-cols-2 border-b border-ink/5 text-eyebrow sm:grid dark:border-white/10">
                    <p className="px-5 py-3 text-ink-soft dark:text-slate-400">{p.before}</p>
                    <p className="px-5 py-3 text-emerald-700 dark:text-emerald-300">{p.after}</p>
                </div>
                <ul className="divide-y divide-ink/5 dark:divide-white/10">
                    {p.rows.map((r) => (
                        <li key={r.after} className="grid gap-1.5 px-4 py-3.5 sm:grid-cols-2 sm:gap-0 sm:px-0 sm:py-0">
                            <p className="flex items-start gap-2 text-meta text-ink-soft sm:px-5 sm:py-3.5 dark:text-slate-400">
                                <XIcon weight="bold" aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-rose-500/80" />
                                <span>
                                    <span className="sr-only">{p.before}: </span>
                                    {r.before}
                                </span>
                            </p>
                            <p className="flex items-start gap-2 text-meta font-semibold text-ink sm:bg-emerald-500/4 sm:px-5 sm:py-3.5 dark:text-white dark:sm:bg-emerald-400/5">
                                <CheckIcon weight="bold" aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                                <span>
                                    <span className="sr-only">{p.after}: </span>
                                    {r.after}
                                </span>
                            </p>
                        </li>
                    ))}
                </ul>
            </div>
        </section>
    );
}

function Features({ c }: { c: LandingCopy }) {
    const f = c.features;
    return (
        <section id="features" aria-labelledby="features-title" className={`${CONTAINER} scroll-mt-20 py-12 sm:py-16`}>
            <SectionHead id="features-title" eyebrow={f.eyebrow} title={f.title} sub={f.sub} />
            <ul className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {f.items.map((item) => {
                    const FeatureGlyph = FEATURE_ICONS[item.icon];
                    return (
                        <li key={item.title} data-reveal className="glass flex gap-3.5 rounded-2xl p-4 sm:block">
                            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 ring-1 ring-emerald-500/15 dark:bg-emerald-400/10 dark:text-emerald-300 dark:ring-emerald-400/15">
                                <FeatureGlyph weight="duotone" aria-hidden="true" className="size-5" />
                            </span>
                            <div>
                                <h3 className="text-heading text-ink sm:mt-3 dark:text-white">{item.title}</h3>
                                <p className="mt-1 text-meta text-ink-soft dark:text-slate-400">{item.body}</p>
                                {/* The kiosk card opens the browser demo straight on its paired kiosk (PIN 1234). */}
                                {item.icon === 'kiosk' && (
                                    <a
                                        href={DEMO_KIOSK_URL}
                                        className={`mt-2 inline-flex items-center gap-1 text-meta font-semibold text-emerald-700 hover:underline dark:text-emerald-400 ${FOCUS}`}
                                    >
                                        {f.tryKiosk}
                                        <ArrowRightIcon weight="bold" aria-hidden="true" className="size-3.5" />
                                    </a>
                                )}
                            </div>
                        </li>
                    );
                })}
            </ul>
        </section>
    );
}

/** "Hlídá zákoník práce": what the rota checks, a sample warning, holidays and the free tools. */
function Law({ c }: { c: LandingCopy }) {
    const l = c.law;
    return (
        <section id="law" aria-labelledby="law-title" className={`${CONTAINER} scroll-mt-20 py-12 sm:py-16`}>
            <div className="grid gap-8 lg:grid-cols-[1fr_1.05fr] lg:items-start lg:gap-12">
                <div data-reveal>
                    <p className="text-eyebrow text-emerald-700 dark:text-emerald-300">{l.eyebrow}</p>
                    <h2 id="law-title" className="mt-2.5 font-display text-2xl font-bold tracking-tight text-balance text-ink sm:text-3xl dark:text-white">
                        {l.title}
                    </h2>
                    <p className="mt-2.5 max-w-xl text-body text-pretty text-ink-soft dark:text-slate-400">{l.sub}</p>
                    <ul className="mt-6 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                        {l.rules.map((r) => (
                            <li key={r.label} className="glass rounded-2xl px-3.5 py-3">
                                <p className="font-display text-xl font-bold tracking-tight text-emerald-700 tabular-nums dark:text-emerald-300">{r.value}</p>
                                <p className="mt-0.5 text-meta text-ink-soft dark:text-slate-400">{r.label}</p>
                            </li>
                        ))}
                    </ul>
                    <p className="mt-3 text-caption text-ink-soft dark:text-slate-500">{l.planNote}</p>
                </div>

                <div className="space-y-3">
                    {/* A rota row as the planner sees it: two shifts too close together, flagged, not blocked. */}
                    <figure data-reveal className="glass rounded-2xl p-4 [--glass-shadow:var(--shadow-glass-lg)] sm:p-5">
                        <figcaption className="text-eyebrow text-ink-soft dark:text-slate-400">{l.example.note}</figcaption>
                        <div className="mt-3 flex items-center gap-2.5">
                            <span aria-hidden="true" className="flex size-8 items-center justify-center rounded-full bg-linear-to-b from-emerald-400 to-emerald-600 font-display text-sm font-bold text-white">
                                {l.example.person.charAt(0)}
                            </span>
                            <p className="text-body-strong text-ink dark:text-white">{l.example.person}</p>
                        </div>
                        <div className="mt-3 grid grid-cols-2 gap-2">
                            {l.example.shifts.map((sh) => (
                                <p key={sh} className="rounded-xl bg-emerald-500/10 px-3 py-2 text-meta font-semibold text-emerald-800 tabular-nums ring-1 ring-emerald-500/15 dark:bg-emerald-400/10 dark:text-emerald-200 dark:ring-emerald-400/15">
                                    {sh}
                                </p>
                            ))}
                        </div>
                        <p className="mt-2 flex items-start gap-2 rounded-xl bg-amber-500/10 px-3 py-2 text-meta font-semibold text-amber-900 ring-1 ring-amber-500/20 dark:bg-amber-400/10 dark:text-amber-200 dark:ring-amber-400/20">
                            <WarningIcon weight="fill" aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-amber-500" />
                            {l.example.warning}
                        </p>
                    </figure>

                    <p data-reveal className="glass flex gap-3 rounded-2xl p-4 text-meta text-ink-soft dark:text-slate-400">
                        <CalendarStarIcon weight="duotone" aria-hidden="true" className="size-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                        {l.holidays}
                    </p>

                    <nav data-reveal aria-labelledby="law-tools" className="glass rounded-2xl p-4">
                        <h3 id="law-tools" className="text-heading text-ink dark:text-white">{l.toolsTitle}</h3>
                        <ul className="mt-2 divide-y divide-ink/5 dark:divide-white/10">
                            {TOOL_LINKS.map((tool, i) => {
                                const ToolGlyph = tool.icon;
                                return (
                                    <li key={tool.href}>
                                        <a href={tool.href} className={`group flex items-center gap-2.5 py-2.5 text-meta font-semibold text-ink dark:text-white ${FOCUS}`}>
                                            <ToolGlyph weight="duotone" aria-hidden="true" className="size-4.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                                            <span className="flex-1">{l.tools[i]}</span>
                                            <ArrowRightIcon weight="bold" aria-hidden="true" className="size-3.5 text-ink-soft transition-transform group-hover:translate-x-0.5 dark:text-slate-400" />
                                        </a>
                                    </li>
                                );
                            })}
                        </ul>
                        <a href="/nastroje/" className={`mt-1 inline-flex items-center gap-1 text-meta font-semibold text-emerald-700 hover:underline dark:text-emerald-400 ${FOCUS}`}>
                            {l.allTools}
                            <ArrowUpRightIcon weight="bold" aria-hidden="true" className="size-3.5" />
                        </a>
                    </nav>
                </div>
            </div>
        </section>
    );
}

/** Who it's for: the three kinds of team the product is built around, each with its pain and fix. */
function Audiences({ c }: { c: LandingCopy }) {
    const a = c.audiences;
    return (
        <section aria-labelledby="audiences-title" className={`${CONTAINER} py-12 sm:py-16`}>
            <SectionHead id="audiences-title" eyebrow={a.eyebrow} title={a.title} />
            <ul className="mt-8 grid gap-3 md:grid-cols-3">
                {a.items.map((item) => {
                    const AudienceGlyph = AUDIENCE_ICONS[item.icon];
                    return (
                        <li key={item.title} data-reveal className="glass flex flex-col rounded-2xl p-5">
                            <div className="flex items-center gap-2.5">
                                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 ring-1 ring-emerald-500/15 dark:bg-emerald-400/10 dark:text-emerald-300 dark:ring-emerald-400/15">
                                    <AudienceGlyph weight="duotone" aria-hidden="true" className="size-5" />
                                </span>
                                <h3 className="font-display text-base font-bold tracking-tight text-ink dark:text-white">{item.title}</h3>
                            </div>
                            <p className="mt-3 text-meta text-ink-soft dark:text-slate-400">{item.pain}</p>
                            <p className="mt-3 flex gap-2 border-t border-ink/5 pt-3 text-meta font-semibold text-ink dark:border-white/10 dark:text-white">
                                <CheckIcon weight="bold" aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                                {item.fix}
                            </p>
                        </li>
                    );
                })}
            </ul>
        </section>
    );
}

function Steps({ c }: { c: LandingCopy }) {
    const s = c.steps;
    return (
        <section aria-labelledby="steps-title" className={`${CONTAINER} py-12 sm:py-16`}>
            <SectionHead id="steps-title" eyebrow={s.eyebrow} title={s.title} />
            <div className="mt-8 grid items-center gap-8 lg:grid-cols-[0.8fr_1.2fr] lg:gap-10">
                <ol className="space-y-3">
                    {s.items.map((step, i) => (
                        <li key={step.title} data-reveal className="glass flex gap-3.5 rounded-2xl p-4">
                            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-linear-to-b from-emerald-500 to-emerald-700 font-display text-sm font-bold text-white shadow-md shadow-emerald-500/30">
                                {i + 1}
                            </span>
                            <div>
                                <h3 className="text-heading text-ink dark:text-white">{step.title}</h3>
                                <p className="mt-1 text-meta text-ink-soft dark:text-slate-400">{step.body}</p>
                            </div>
                        </li>
                    ))}
                </ol>
                {/* The rota on an iPad in landscape, in the same device frame as the hero phone. */}
                <img
                    data-reveal
                    src="/landing/rota-tablet-960.webp"
                    srcSet="/landing/rota-tablet-960.webp 960w, /landing/rota-tablet-1600.webp 1600w"
                    sizes="(min-width: 1024px) 680px, 92vw"
                    width={1600}
                    height={1144}
                    alt={s.imgAlt}
                    loading="lazy"
                    decoding="async"
                    className="block h-auto w-full drop-shadow-[0_24px_40px_rgba(20,14,60,0.3)] dark:brightness-95"
                />
            </div>
        </section>
    );
}

function Faq({ c }: { c: LandingCopy }) {
    const f = c.faq;
    return (
        <section id="faq" aria-labelledby="faq-title" className={`${CONTAINER} scroll-mt-20 py-12 sm:py-16`}>
            <SectionHead id="faq-title" eyebrow={f.eyebrow} title={f.title} />
            <div data-reveal className="glass mx-auto mt-8 max-w-3xl divide-y divide-ink/5 rounded-2xl dark:divide-white/10">
                {f.items.map((item) => (
                    <details key={item.q} className="group">
                        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-2xl px-5 py-4 text-body-strong text-ink outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-inset dark:text-white [&::-webkit-details-marker]:hidden">
                            {item.q}
                            <CaretDownIcon weight="bold" aria-hidden="true" className="size-4 shrink-0 text-ink-soft transition-transform group-open:rotate-180 dark:text-slate-400" />
                        </summary>
                        <p className="-mt-1 px-5 pb-4 text-meta text-ink-soft dark:text-slate-400">{fill(item.a, { days: TRIAL_DAYS })}</p>
                    </details>
                ))}
            </div>
        </section>
    );
}

function FinalCta({ c }: { c: LandingCopy }) {
    return (
        <section aria-labelledby="final-title" className={`${CONTAINER} pt-4 pb-12 sm:pb-16`}>
            <div data-reveal className="relative overflow-hidden rounded-3xl bg-linear-to-br from-emerald-600 to-emerald-800 px-6 py-10 text-center shadow-xl shadow-emerald-700/25 sm:py-12">
                <div aria-hidden="true" className="pointer-events-none absolute -top-24 -right-16 size-72 rounded-full bg-white/10 blur-3xl" />
                <h2 id="final-title" className="relative font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">{c.final.title}</h2>
                <p className="relative mt-2 text-body text-white/80">{fill(c.final.sub, { days: TRIAL_DAYS })}</p>
                <Link
                    to="/signup"
                    className="relative mt-6 inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-white px-5 text-sm font-semibold text-emerald-800 shadow-lg shadow-emerald-950/20 transition-all hover:bg-emerald-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white active:scale-[0.98] md:min-h-10"
                >
                    {fill(c.final.cta, { days: TRIAL_DAYS })}
                    <ArrowRightIcon weight="bold" aria-hidden="true" className="size-4" />
                </Link>
            </div>
        </section>
    );
}

/** The author's portfolio, credited in the footer. */
const AUTHOR_URL = 'https://anwar-os.com';

function Footer({ c, operator }: { c: LandingCopy; operator: string | null }) {
    const f = c.footer;
    const { t } = usePreferences();
    const link = `${FOCUS} text-meta text-ink-soft transition-colors hover:text-ink dark:text-slate-400 dark:hover:text-white`;
    const head = 'text-eyebrow text-ink dark:text-white';
    // Static pages (tools, demo) are full page loads, not SPA routes.
    const columns: { title: string; links: { label: string; to?: string; href?: string }[] }[] = [
        {
            title: f.product,
            links: [
                { label: c.nav.features, href: '#features' },
                { label: c.nav.law, href: '#law' },
                { label: c.nav.pricing, href: '#pricing' },
                { label: f.demo, href: DEMO_PATH },
                { label: t('nav.updates'), to: '/updates' },
            ],
        },
        {
            title: f.toolsCol,
            links: [...TOOL_LINKS.map((tool, i) => ({ label: c.law.tools[i], href: tool.href })), { label: f.allTools, href: '/nastroje/' }],
        },
        {
            title: f.legal,
            links: [
                { label: f.privacy, to: '/privacy' },
                { label: f.terms, to: '/terms' },
                { label: f.dpa, to: '/dpa' },
                { label: f.deleteAccount, to: '/delete-account' },
            ],
        },
        {
            title: f.contact,
            links: [
                { label: SUPPORT_EMAIL, href: `mailto:${SUPPORT_EMAIL}` },
                { label: f.signIn, to: '/login' },
                { label: f.signUp, to: '/signup' },
            ],
        },
    ];
    return (
        <footer className="border-t border-ink/5 pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))] dark:border-white/10">
            <div className={`${CONTAINER} grid gap-8 pt-10 lg:grid-cols-[1.2fr_3fr]`}>
                <div>
                    <Brand />
                    <p className="mt-2 max-w-xs text-meta text-ink-soft dark:text-slate-400">{f.tagline}</p>
                </div>
                <div className="grid grid-cols-2 gap-x-6 gap-y-8 sm:grid-cols-4">
                    {columns.map((col) => (
                        <nav key={col.title} aria-label={col.title}>
                            <h2 className={head}>{col.title}</h2>
                            <ul className="mt-3 space-y-2">
                                {col.links.map((l) => (
                                    <li key={l.label}>
                                        {l.to ? (
                                            <Link to={l.to} className={link}>
                                                {l.label}
                                            </Link>
                                        ) : (
                                            <a href={l.href} className={`${link} break-words`}>
                                                {l.label}
                                            </a>
                                        )}
                                    </li>
                                ))}
                            </ul>
                        </nav>
                    ))}
                </div>
            </div>
            <p className={`${CONTAINER} mt-10 text-caption text-ink-soft dark:text-slate-500`}>
                © {new Date().getFullYear()} {APP_NAME} · {f.madeBy}{' '}
                <a
                    href={AUTHOR_URL}
                    target="_blank"
                    rel="author noopener"
                    className={`${FOCUS} font-medium underline decoration-ink/20 underline-offset-2 transition-colors hover:text-ink hover:decoration-ink/50 dark:decoration-white/20 dark:hover:text-white`}
                >
                    Anwar
                </a>
            </p>
            {operator && <p className={`${CONTAINER} mt-1 text-caption text-ink-soft dark:text-slate-500`}>{operator}</p>}
        </footer>
    );
}

export function LandingPage() {
    const { language } = usePreferences();
    const { freeBeta } = useFreeBeta();
    const c = withFreeBeta(LANDING[language], freeBeta);
    const rootRef = useRef<HTMLDivElement>(null);
    useDocumentMeta(c.meta);
    useReveal(rootRef);
    useScrollToHash();

    // Belt and braces: the native apps never show marketing or prices.
    if (Capacitor.isNativePlatform()) return <Navigate to="/login" replace />;

    return (
        <div ref={rootRef} id="top" className="relative min-h-dvh overflow-x-clip">
            <a
                href="#main"
                className="sr-only z-50 rounded-xl bg-white px-3 py-2 text-small-strong text-ink shadow-lg focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
            >
                {c.nav.skip}
            </a>
            {/* Ambient brand glow */}
            <div aria-hidden="true" className="pointer-events-none absolute -top-32 -left-24 size-96 rounded-full bg-emerald-500/15 blur-3xl" />
            <div aria-hidden="true" className="pointer-events-none absolute top-[28rem] -right-32 size-[28rem] rounded-full bg-emerald-400/10 blur-3xl" />

            <SiteHeader c={c} page="landing" />
            <main id="main" className="relative">
                <Hero c={c} />
                <Problem c={c} />
                <Law c={c} />
                <Features c={c} />
                <Audiences c={c} />
                <Steps c={c} />
                <div className={CONTAINER}>
                    <PricingSection />
                </div>
                <Faq c={c} />
                <FinalCta c={c} />
            </main>
            <Footer c={c} operator={businessLine(language)} />
        </div>
    );
}
