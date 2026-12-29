import { Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
    ArrowLeftIcon,
    ArrowRightIcon,
    ArrowUpRightIcon,
    BookOpenTextIcon,
    CalculatorIcon,
    CalendarStarIcon,
    CaretDownIcon,
    CheckIcon,
    FileXlsIcon,
    LightbulbIcon,
    PlayCircleIcon,
    ScalesIcon,
    type Icon,
} from '@phosphor-icons/react';
import { APP_NAME } from '@shared/brand';
import { buttonClass } from '@shared/components/buttonStyles';
import { GetAppLink } from '@shared/components/GetAppLink';
import { SearchInput } from '@shared/components/SearchInput';
import { demoUrlAt, openDemoInApp } from '@shared/demoBuild';
import { useDocumentMeta } from '@shared/hooks/useDocumentMeta';
import { usePreferences } from '@shared/preferences/PreferencesContext';
import { PLAN_ORDER, requiredPlan, TRIAL_DAYS, type Plan } from '@features/billing/plans';
import { useFreeBeta } from '@features/billing/useBilling';
import { HelpRichText } from '@features/help/HelpArticleBody';
import { asLabel } from '@features/help/helpLogic';
import type { HelpArticleId } from '@features/help/types';
import { fill, LANDING, withFreeBeta } from '@features/landing/landingContent';
import { SiteHeader } from '@features/landing/SiteHeader';
import { DOCS, type DocsCopy } from './docsContent';
import {
    DOCS_ITEMS,
    DOCS_TOPICS,
    docsPath,
    findDocsItem,
    itemSummary,
    itemTitle,
    searchDocs,
    TOOL_COPY,
    TOOL_CZECH_PAGE,
    TOOL_SLUGS,
    type DocsItem,
    type ToolSlug,
} from './docsIndex';
import { DocsText } from './DocsText';
import { ARTICLE_PLANS, limitLine, minPlan, PLANS_COPY } from './docsPlans';
import { PLAYGROUNDS } from './playgrounds';
import { PlaygroundFrame } from './playgrounds/kit';
import { GUIDES, type Guide } from './guides';
import { DppCalculator } from './tools/DppCalculator';
import { HolidaysTool } from './tools/HolidaysTool';
import { TemplateTool } from './tools/TemplateTool';

const FOCUS = 'rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500';
const TOOL_ICON: Record<ToolSlug, Icon> = { 'dpp-calculator': CalculatorIcon, holidays: CalendarStarIcon, 'rota-template': FileXlsIcon };
const TOOL_VIEW: Record<ToolSlug, () => ReactNode> = {
    'dpp-calculator': () => <DppCalculator />,
    holidays: () => <HolidaysTool />,
    'rota-template': () => <TemplateTool />,
};

/** Opens the demo in a new tab (the docs stay open beside it); the native app shows it in an in-app browser. */
function DemoLink({ route, className, children }: { route?: string; className: string; children: ReactNode }) {
    const url = demoUrlAt(route);
    return (
        <a href={url} target="_blank" rel="noopener" onClick={(e) => openDemoInApp(e, url)} className={className}>
            {children}
        </a>
    );
}

/**
 * --- DOCS (/docs, /docs/:slug — public, all four languages) ---
 * The app's documentation: a how-to for every feature (the help articles),
 * then the labour-law guides and the free tools, laid out like documentation: a contents sidebar on wide screens, the page beside
 * it. A how-to can carry a try-it block under its steps — just that feature,
 * rebuilt from the app's logic with sample data (playgrounds/) — and every
 * one links to the full demo on its screen, in a new tab.
 */
export function DocsPage() {
    const { slug } = useParams();
    const { pathname } = useLocation();
    const navigate = useNavigate();
    const { language, t } = usePreferences();
    const { freeBeta } = useFreeBeta();
    const landing = withFreeBeta(LANDING[language], freeBeta);
    const c = DOCS[language];
    const item = findDocsItem(slug);

    const title = item ? `${itemTitle(item, c, language)} · ${APP_NAME}` : `${c.metaTitle} · ${APP_NAME}`;
    useDocumentMeta(title, item ? itemSummary(item, c, language, t) : c.metaDescription, item ? `/docs/${item.slug}` : '/docs');

    // A new page starts at the top (the router keeps the scroll position otherwise).
    useEffect(() => {
        window.scrollTo(0, 0);
    }, [pathname]);

    if (slug && !item) return <Navigate to="/docs" replace />;

    return (
        <div className="relative min-h-dvh overflow-x-clip">
            <div aria-hidden="true" className="pointer-events-none absolute -top-32 -left-24 size-96 rounded-full bg-emerald-500/15 blur-3xl" />
            <SiteHeader c={landing} page="docs" onBack={item ? () => navigate('/docs') : undefined} />

            <div className="relative mx-auto w-full max-w-6xl px-4 pt-6 pb-[calc(2.5rem+env(safe-area-inset-bottom,0px))] sm:px-6 lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-10">
                <aside className="hidden lg:block">
                    <div className="sticky top-20 max-h-[calc(100dvh-6rem)] overflow-y-auto pr-1 pb-4 [scrollbar-width:thin]">
                        <DocsNav c={c} current={item?.slug} />
                    </div>
                </aside>
                <main className="min-w-0">
                    {item ? <ItemPage item={item} c={c} /> : <Overview c={c} />}
                    <Cta c={c} />
                </main>
            </div>
        </div>
    );
}

/** The table of contents: overview, tools, guides, then each help topic with its articles. */
function DocsNav({ c, current, onNavigate }: { c: DocsCopy; current?: string; onNavigate?: () => void }) {
    const { language, t } = usePreferences();
    const ref = useRef<HTMLElement>(null);
    // The list is long (40+ entries): keep the current page in sight inside the sticky sidebar.
    useEffect(() => {
        ref.current?.querySelector('[aria-current="page"]')?.scrollIntoView?.({ block: 'nearest' });
    }, [current]);
    const link = (to: string, label: string, active: boolean) => (
        <Link
            to={to}
            onClick={onNavigate}
            aria-current={active ? 'page' : undefined}
            className={`${FOCUS} block rounded-lg px-2.5 py-1.5 text-meta text-ink-soft transition-colors hover:bg-ink/4 hover:text-ink aria-[current=page]:bg-emerald-500/10 aria-[current=page]:font-semibold aria-[current=page]:text-emerald-800 dark:text-slate-400 dark:hover:bg-white/5 dark:hover:text-white dark:aria-[current=page]:text-emerald-200`}
        >
            {label}
        </Link>
    );
    const group = (title: string, children: ReactNode) => (
        <div className="mt-4">
            <p className="px-2.5 pb-1 text-eyebrow text-ink-soft/80 dark:text-slate-500">{title}</p>
            <ul>{children}</ul>
        </div>
    );
    return (
        <nav ref={ref} aria-label={c.nav.contents}>
            {link('/docs', c.nav.overview, !current)}
            <p className="mt-5 border-t border-ink/5 px-2.5 pt-3 text-meta font-semibold text-ink dark:border-white/6 dark:text-white">{c.nav.app}</p>
            {DOCS_TOPICS.map((tp) => (
                <div key={tp.topic}>
                    {group(
                        t(tp.labelKey),
                        tp.items.map((a) => <li key={a.slug}>{link(`/docs/${a.slug}`, a.article.content[language].title, current === a.slug)}</li>),
                    )}
                </div>
            ))}
            <div aria-hidden="true" className="mt-5 border-t border-ink/5 dark:border-white/6" />
            {group(
                c.nav.guides,
                GUIDES.map((g) => <li key={g.id}>{link(`/docs/${g.id}`, g.content[language].title, current === g.id)}</li>),
            )}
            {group(
                c.nav.tools,
                TOOL_SLUGS.map((s) => <li key={s}>{link(`/docs/${s}`, c[TOOL_COPY[s]].title, current === s)}</li>),
            )}
        </nav>
    );
}

function Overview({ c }: { c: DocsCopy }) {
    const { language, t } = usePreferences();
    const [query, setQuery] = useState('');
    const results = searchDocs(query, c, language, t);
    const searching = query.trim().length > 0;

    return (
        <>
            <p className="text-eyebrow text-emerald-600 dark:text-emerald-300">{c.eyebrow}</p>
            <h1 className="mt-1.5 font-display text-3xl font-bold tracking-tight text-balance text-ink sm:text-4xl dark:text-white">{c.title}</h1>
            <p className="mt-2 max-w-2xl text-body leading-relaxed text-pretty text-ink-soft dark:text-slate-400">{c.sub}</p>
            <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2">
                <DemoLink className={`${buttonClass({ variant: 'primary', size: 'md' })} ${FOCUS} max-sm:w-full`}>
                    <PlayCircleIcon weight="fill" aria-hidden="true" className="size-4.5" />
                    {c.demoCta}
                </DemoLink>
                <span className="text-caption text-ink-soft dark:text-slate-400">{c.demoNote}</span>
            </div>

            <SearchInput value={query} onChange={setQuery} placeholder={c.search} className="mt-6 max-w-md" inputClassName="h-10 text-sm" />

            {searching ? (
                <section aria-live="polite" className="mt-4">
                    {results.length > 0 ? (
                        <ul className="glass divide-y divide-ink/5 overflow-hidden rounded-2xl dark:divide-white/6">
                            {results.map((r) => (
                                <li key={r.slug}>
                                    <ItemRow item={r} c={c} showKind />
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <p className="glass rounded-2xl px-4 py-6 text-center text-meta text-ink-soft dark:text-slate-400">{fill(c.noResults, { q: query.trim() })}</p>
                    )}
                </section>
            ) : (
                <>
                    <Section id="app" title={c.sections.app.title} sub={c.sections.app.sub}>
                        <div className="grid gap-3 md:grid-cols-2">
                            {DOCS_TOPICS.map((tp) => (
                                <section key={tp.topic} aria-labelledby={`topic-${tp.topic}`} className="glass rounded-2xl p-1.5">
                                    <h3 id={`topic-${tp.topic}`} className="flex items-center gap-2 px-2.5 pt-2 pb-1 text-card-title text-ink dark:text-white">
                                        <BookOpenTextIcon weight="duotone" aria-hidden="true" className="size-4.5 text-emerald-600 dark:text-emerald-300" />
                                        {t(tp.labelKey)}
                                    </h3>
                                    <ul>
                                        {tp.items.map((a) => (
                                            <li key={a.slug}>
                                                <ItemRow item={a} c={c} compact />
                                            </li>
                                        ))}
                                    </ul>
                                </section>
                            ))}
                        </div>
                    </Section>
                    <Section id="guides" title={c.sections.guides.title} sub={c.sections.guides.sub}>
                        <div className="grid gap-3 md:grid-cols-3">
                            {GUIDES.map((g) => (
                                <Card key={g.id} to={`/docs/${g.id}`} icon={ScalesIcon} eyebrow={g.content[language].eyebrow} title={g.content[language].title} text={g.content[language].summary} />
                            ))}
                        </div>
                    </Section>
                    <Section id="tools" title={c.sections.tools.title} sub={c.sections.tools.sub}>
                        <div className="grid gap-3 md:grid-cols-3">
                            {TOOL_SLUGS.map((s) => (
                                <Card key={s} to={`/docs/${s}`} icon={TOOL_ICON[s]} eyebrow={c[TOOL_COPY[s]].eyebrow} title={c[TOOL_COPY[s]].title} text={c[TOOL_COPY[s]].summary} />
                            ))}
                        </div>
                    </Section>
                </>
            )}
        </>
    );
}

function Section({ id, title, sub, children }: { id: string; title: string; sub: string; children: ReactNode }) {
    return (
        <section id={id} aria-labelledby={`${id}-title`} className="mt-10 scroll-mt-20">
            <h2 id={`${id}-title`} className="font-display text-xl font-bold tracking-tight text-ink dark:text-white">
                {title}
            </h2>
            <p className="mt-1 mb-3.5 text-meta text-ink-soft dark:text-slate-400">{sub}</p>
            {children}
        </section>
    );
}

function Card({ to, icon: CardIcon, eyebrow, title, text }: { to: string; icon: Icon; eyebrow: string; title: string; text: string }) {
    return (
        <Link to={to} className={`glass group block rounded-2xl p-4 transition-transform hover:-translate-y-0.5 ${FOCUS}`}>
            <span className="flex size-9 items-center justify-center rounded-xl bg-emerald-500/12 text-emerald-700 dark:text-emerald-300">
                <CardIcon weight="duotone" aria-hidden="true" className="size-5" />
            </span>
            <p className="mt-3 text-eyebrow text-ink-soft dark:text-slate-400">{eyebrow}</p>
            <h3 className="mt-1.5 text-card-title text-ink group-hover:text-emerald-700 dark:text-white dark:group-hover:text-emerald-300">{title}</h3>
            <p className="mt-1 text-meta text-ink-soft dark:text-slate-400">{text}</p>
        </Link>
    );
}

/** One entry as a link row: title (+ "For managers"), summary; in search results also what kind it is. */
function ItemRow({ item, c, showKind, compact }: { item: DocsItem; c: DocsCopy; showKind?: boolean; compact?: boolean }) {
    const { language, t } = usePreferences();
    const managers = item.kind === 'article' && !!item.article.audience;
    const plan = item.kind === 'article' ? minPlan(ARTICLE_PLANS[item.article.id]) : 'free';
    return (
        <Link
            to={docsPath(item)}
            className={`group flex items-start gap-2 transition-colors hover:bg-white/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-emerald-500 dark:hover:bg-white/5 ${compact ? 'rounded-xl px-2.5 py-2' : 'px-3.5 py-2.5'}`}
        >
            <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="text-meta font-semibold text-ink group-hover:text-emerald-700 dark:text-white dark:group-hover:text-emerald-300">{itemTitle(item, c, language)}</span>
                    {managers && (
                        <span className="rounded-full bg-ink/5 px-1.5 py-px text-caption font-semibold text-ink-soft dark:bg-white/8 dark:text-slate-400">{t('help.forManagers')}</span>
                    )}
                    {plan !== 'free' && (
                        <span className="rounded-full bg-emerald-500/10 px-1.5 py-px text-caption font-semibold text-emerald-800 dark:text-emerald-200">{t(`billing.plan.${plan}`)}</span>
                    )}
                    {showKind && <span className="text-caption text-ink-soft/80 dark:text-slate-500">{c.kind[item.kind]}</span>}
                </span>
                <span className="mt-0.5 block text-caption text-ink-soft dark:text-slate-400">{itemSummary(item, c, language, t)}</span>
            </span>
            <ArrowRightIcon weight="bold" aria-hidden="true" className="mt-1 size-3.5 shrink-0 text-ink-soft/50 transition-transform group-hover:translate-x-0.5 dark:text-slate-500" />
        </Link>
    );
}

function ItemPage({ item, c }: { item: DocsItem; c: DocsCopy }) {
    const { t } = usePreferences();
    const [tocOpen, setTocOpen] = useState(false);
    const index = DOCS_ITEMS.indexOf(item);
    const prev = DOCS_ITEMS[index - 1];
    const next = DOCS_ITEMS[index + 1];
    const section =
        item.kind === 'tool'
            ? c.nav.tools
            : item.kind === 'guide'
              ? c.nav.guides
              : t(DOCS_TOPICS.find((tp) => tp.topic === item.topic)!.labelKey);

    return (
        <article>
            {/* Phones and tablets: the contents behind one tap, above the page. */}
            <div className="mb-4 lg:hidden">
                <button
                    type="button"
                    aria-expanded={tocOpen}
                    onClick={() => setTocOpen((o) => !o)}
                    className={`glass flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-meta font-semibold text-ink dark:text-white ${FOCUS}`}
                >
                    {c.nav.contents}
                    <CaretDownIcon weight="bold" aria-hidden="true" className={`size-3.5 transition-transform ${tocOpen ? 'rotate-180' : ''}`} />
                </button>
                {tocOpen && (
                    <div className="glass mt-1.5 rounded-xl p-1.5">
                        <DocsNav c={c} current={item.slug} onNavigate={() => setTocOpen(false)} />
                    </div>
                )}
            </div>

            <nav aria-label="Breadcrumb" className="text-caption text-ink-soft dark:text-slate-400">
                <Link to="/docs" className="hover:text-ink hover:underline dark:hover:text-white">
                    {c.eyebrow}
                </Link>
                <span aria-hidden="true"> / </span>
                <span>{section}</span>
            </nav>

            {item.kind === 'tool' && <ToolPage slug={item.slug} c={c} />}
            {item.kind === 'guide' && <GuidePage guide={item.guide} c={c} />}
            {item.kind === 'article' && <ArticlePage item={item} c={c} />}

            {item.kind !== 'article' && <p className="mt-8 text-caption text-ink-soft dark:text-slate-400">{c.lawNote}</p>}

            <nav aria-label={`${c.prev} / ${c.next}`} className="mt-8 grid gap-2 sm:grid-cols-2">
                {prev ? <PrevNext item={prev} c={c} label={c.prev} dir="prev" /> : <span />}
                {next && <PrevNext item={next} c={c} label={c.next} dir="next" />}
            </nav>
        </article>
    );
}

function PrevNext({ item, c, label, dir }: { item: DocsItem; c: DocsCopy; label: string; dir: 'prev' | 'next' }) {
    const { language } = usePreferences();
    const Arrow = dir === 'prev' ? ArrowLeftIcon : ArrowRightIcon;
    return (
        <Link to={docsPath(item)} className={`glass flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 ${dir === 'next' ? 'sm:col-start-2 sm:flex-row-reverse sm:text-right' : ''} ${FOCUS}`}>
            <Arrow weight="bold" aria-hidden="true" className="size-4 shrink-0 text-ink-soft dark:text-slate-400" />
            <span className="min-w-0">
                <span className="block text-caption text-ink-soft dark:text-slate-400">{label}</span>
                <span className="block text-meta font-semibold text-ink dark:text-white">{itemTitle(item, c, language)}</span>
            </span>
        </Link>
    );
}

function PageHead({ eyebrow, title, lead }: { eyebrow: string; title: string; lead: string }) {
    return (
        <header className="mt-3 mb-5">
            <p className="text-eyebrow text-emerald-600 dark:text-emerald-300">{eyebrow}</p>
            <h1 className="mt-1.5 font-display text-2xl font-bold tracking-tight text-balance text-ink sm:text-3xl dark:text-white">{title}</h1>
            <p className="mt-2 max-w-2xl text-body leading-relaxed text-pretty text-ink-soft dark:text-slate-400">{lead}</p>
        </header>
    );
}

function ToolPage({ slug, c }: { slug: ToolSlug; c: DocsCopy }) {
    const tool = c[TOOL_COPY[slug]];
    return (
        <>
            <PageHead eyebrow={tool.eyebrow} title={tool.title} lead={tool.lead} />
            {TOOL_VIEW[slug]()}
            <CzechPageLink href={TOOL_CZECH_PAGE[slug]} c={c} />
        </>
    );
}

function CzechPageLink({ href, c }: { href: string; c: DocsCopy }) {
    return (
        <a href={href} lang="cs" className="mt-6 inline-flex items-center gap-1 text-meta font-semibold text-emerald-700 hover:underline dark:text-emerald-300">
            {c.czechPage}
            <ArrowUpRightIcon weight="bold" aria-hidden="true" className="size-3.5" />
        </a>
    );
}

function GuidePage({ guide, c }: { guide: Guide; c: DocsCopy }) {
    const { language } = usePreferences();
    const g = guide.content[language];
    return (
        <>
            <PageHead eyebrow={g.eyebrow} title={g.headline} lead={g.lead} />
            {g.stats && (
                <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
                    {g.stats.map((s) => (
                        <div key={s.value + s.label} className="glass rounded-2xl p-3.5">
                            <p className="font-display text-2xl font-bold tracking-tight text-emerald-700 dark:text-emerald-300">{s.value}</p>
                            <p className="mt-1 text-caption text-ink-soft dark:text-slate-400">{s.label}</p>
                        </div>
                    ))}
                </div>
            )}
            <div className="mt-2 max-w-3xl text-body leading-relaxed text-ink-soft dark:text-slate-300">
                {g.blocks.map((b, i) => {
                    switch (b.kind) {
                        case 'h2':
                            return (
                                <h2 key={i} className="mt-7 mb-2 font-display text-lg font-bold tracking-tight text-ink dark:text-white">
                                    {b.text}
                                </h2>
                            );
                        case 'p':
                            return (
                                <p key={i} className="mt-2.5">
                                    <DocsText text={b.text} />
                                </p>
                            );
                        case 'list':
                            return (
                                <ul key={i} className="mt-2.5 space-y-1.5">
                                    {b.items.map((it, j) => (
                                        <li key={j} className="flex gap-2">
                                            <span aria-hidden="true" className="mt-[0.55em] size-1.5 shrink-0 rounded-full bg-emerald-500/70" />
                                            <span className="min-w-0">
                                                <DocsText text={it} />
                                            </span>
                                        </li>
                                    ))}
                                </ul>
                            );
                        case 'note':
                            return (
                                <p key={i} className="mt-4 rounded-xl border-l-2 border-emerald-500/60 bg-emerald-500/6 px-3.5 py-2.5 text-ink dark:text-slate-200">
                                    <DocsText text={b.text} />
                                </p>
                            );
                        case 'table':
                            return (
                                <div key={i} className="mt-4">
                                    {/* Phones: one card per row, so nothing scrolls sideways. */}
                                    <div className="space-y-2 sm:hidden" role="list" aria-label={b.caption}>
                                        {b.caption && <p className="text-caption text-ink-soft dark:text-slate-400">{b.caption}</p>}
                                        {b.rows.map((row, j) => (
                                            <div key={j} role="listitem" className="glass rounded-2xl px-3.5 py-2.5 text-meta">
                                                <p className="font-semibold text-ink dark:text-slate-100">
                                                    <DocsText text={row[0]} />
                                                </p>
                                                <dl className="mt-1.5 space-y-1.5">
                                                    {row.slice(1).map((cell, k) => (
                                                        <div key={k}>
                                                            <dt className="text-caption text-ink-soft dark:text-slate-400">{b.head[k + 1]}</dt>
                                                            <dd className="text-ink dark:text-slate-200">
                                                                <DocsText text={cell} />
                                                            </dd>
                                                        </div>
                                                    ))}
                                                </dl>
                                            </div>
                                        ))}
                                    </div>
                                    <div className="glass hidden rounded-2xl sm:block">
                                        <table className="w-full text-meta">
                                            {b.caption && <caption className="px-3 pt-2.5 text-left text-caption text-ink-soft dark:text-slate-400">{b.caption}</caption>}
                                            <thead className="border-b border-ink/5 dark:border-white/6">
                                                <tr>
                                                    {b.head.map((h, j) => (
                                                        <th key={j} scope="col" className="px-3 py-2 text-left text-caption font-semibold text-ink-soft dark:text-slate-400">
                                                            {h}
                                                        </th>
                                                    ))}
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-ink/5 text-ink dark:divide-white/6 dark:text-slate-100">
                                                {b.rows.map((row, j) => (
                                                    <tr key={j}>
                                                        {row.map((cell, k) =>
                                                            k === 0 ? (
                                                                <th key={k} scope="row" className="px-3 py-2 text-left align-top font-semibold">
                                                                    <DocsText text={cell} />
                                                                </th>
                                                            ) : (
                                                                <td key={k} className="px-3 py-2 align-top">
                                                                    <DocsText text={cell} />
                                                                </td>
                                                            ),
                                                        )}
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>
                            );
                    }
                })}
            </div>
            {g.faq && g.faq.length > 0 && (
                <section className="mt-8 max-w-3xl">
                    <h2 className="font-display text-lg font-bold tracking-tight text-ink dark:text-white">{c.faq}</h2>
                    <div className="glass mt-2.5 divide-y divide-ink/5 rounded-2xl dark:divide-white/6">
                        {g.faq.map((f) => (
                            <details key={f.q} className="group px-3.5 py-2.5">
                                <summary className="flex cursor-pointer list-none items-start justify-between gap-3 text-meta font-semibold text-ink dark:text-white [&::-webkit-details-marker]:hidden">
                                    {f.q}
                                    <CaretDownIcon weight="bold" aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-ink-soft transition-transform group-open:rotate-180" />
                                </summary>
                                <p className="mt-1.5 text-meta text-ink-soft dark:text-slate-300">
                                    <DocsText text={f.a} />
                                </p>
                            </details>
                        ))}
                    </div>
                </section>
            )}
            <CzechPageLink href={guide.czechPage} c={c} />
        </>
    );
}

/** Which plans the article's feature is on — from the app's plan catalog (docsPlans.ts). */
function PlanAvailability({ id }: { id: HelpArticleId }) {
    const { language, t } = usePreferences();
    const { freeBeta } = useFreeBeta();
    const p = ARTICLE_PLANS[id];
    const min = minPlan(p);
    const pc = PLANS_COPY[language];
    const planName = (plan: Plan) => t(`billing.plan.${plan}`);
    const lines = [
        min === 'free' ? pc.all : fill(pc.from, { plan: planName(min) }),
        ...(p?.parts ?? []).map((x) => fill(pc.part, { what: x.what[language], plan: planName(requiredPlan(x.needs)) })),
        ...(p?.limits ? [limitLine(pc, p.limits)] : []),
        ...(freeBeta ? [pc.beta] : []),
    ];
    return (
        <div className="mt-3 max-w-2xl rounded-xl bg-white/50 px-3 py-2 ring-1 ring-ink/5 dark:bg-white/4 dark:ring-white/6">
            <p className="flex flex-wrap items-center gap-1.5">
                <span className="mr-0.5 text-caption font-semibold text-ink dark:text-white">{pc.label}:</span>
                {PLAN_ORDER.map((plan) => {
                    const on = PLAN_ORDER.indexOf(plan) >= PLAN_ORDER.indexOf(min);
                    return (
                        <span
                            key={plan}
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-caption font-semibold ${
                                on ? 'bg-emerald-500/12 text-emerald-800 dark:text-emerald-200' : 'bg-ink/4 text-ink-soft/70 line-through dark:bg-white/5 dark:text-slate-500'
                            }`}
                        >
                            {on && <CheckIcon weight="bold" aria-hidden="true" className="size-3" />}
                            {planName(plan)}
                            {!on && <span className="sr-only"> ✕</span>}
                        </span>
                    );
                })}
            </p>
            <ul className="mt-1.5 space-y-0.5 text-caption text-pretty text-ink-soft dark:text-slate-400">
                {lines.map((line) => (
                    <li key={line}>{line}</li>
                ))}
            </ul>
        </div>
    );
}

function ArticlePage({ item, c }: { item: Extract<DocsItem, { kind: 'article' }>; c: DocsCopy }) {
    const { language, t } = usePreferences();
    const a = item.article.content[language];
    const screen = item.article.routeLabel ? asLabel(t(item.article.routeLabel)) : null;
    const topic = DOCS_TOPICS.find((tp) => tp.topic === item.topic)!;
    const siblings = topic.items.filter((s) => s.slug !== item.slug);
    const Playground = PLAYGROUNDS[item.article.id];

    return (
        <>
            <header className="mt-3 mb-5">
                <p className="text-eyebrow text-emerald-600 dark:text-emerald-300">{t(topic.labelKey)}</p>
                <h1 className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 font-display text-2xl font-bold tracking-tight text-balance text-ink sm:text-3xl dark:text-white">
                    {a.title}
                    {item.article.audience && (
                        <span className="rounded-full bg-ink/5 px-2 py-0.5 font-sans text-caption font-semibold tracking-normal text-ink-soft dark:bg-white/8 dark:text-slate-400">
                            {t('help.forManagers')}
                        </span>
                    )}
                </h1>
                <p className="mt-2 max-w-2xl text-body leading-relaxed text-pretty text-ink-soft dark:text-slate-400">
                    <HelpRichText text={a.summary} />
                </p>
                <PlanAvailability id={item.article.id} />
            </header>

            <div>
                <div className="glass rounded-2xl p-4">
                    <ol className="space-y-2.5">
                        {a.steps.map((step, i) => (
                            <li key={i} className="flex gap-2.5 text-body leading-relaxed text-ink-soft dark:text-slate-300">
                                <span aria-hidden="true" className="mt-px flex size-6 shrink-0 items-center justify-center rounded-full bg-emerald-500/12 text-caption font-semibold text-emerald-700 tabular-nums dark:text-emerald-300">
                                    {i + 1}
                                </span>
                                <span className="min-w-0">
                                    <HelpRichText text={step} />
                                </span>
                            </li>
                        ))}
                    </ol>
                    {a.tip && (
                        <p className="mt-4 flex gap-2 rounded-xl bg-amber-500/8 px-3 py-2.5 text-meta text-ink-soft dark:bg-amber-400/8 dark:text-slate-300">
                            <LightbulbIcon weight="fill" aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-amber-500" />
                            <span>
                                <span className="font-semibold text-ink dark:text-white">{c.tipLabel}: </span>
                                <HelpRichText text={a.tip} />
                            </span>
                        </p>
                    )}
                    {item.article.getApp && <GetAppLink className="mt-4 max-sm:w-full" onComputer androidOnly />}
                </div>

                {/* TRY IT — just this feature, rebuilt from the app's logic with sample data (playgrounds/). */}
                {Playground && (
                    <PlaygroundFrame key={item.slug} title={c.pgTitle} note={c.pgNote} reset={c.pgReset}>
                        {() => (
                            <Suspense fallback={<p className="py-6 text-center text-meta text-ink-soft dark:text-slate-400">{c.pgLoading}</p>}>
                                <Playground />
                            </Suspense>
                        )}
                    </PlaygroundFrame>
                )}

                {/* The whole app, on this screen, in a new tab. */}
                <aside className="glass mt-4 flex flex-wrap items-center gap-3 rounded-2xl p-4">
                    <p className="min-w-0 flex-1 basis-64 text-meta text-pretty text-ink-soft dark:text-slate-400">
                        <span className="font-semibold text-ink dark:text-white">{c.tryTitle}. </span>
                        {screen ? fill(c.tryText, { screen }) : c.tryTextNoScreen}
                    </p>
                    <DemoLink route={item.article.route} className={`${buttonClass({ variant: Playground ? 'secondary' : 'primary', size: 'md' })} ${FOCUS} shrink-0 max-sm:w-full`}>
                        {c.tryButton}
                        <ArrowUpRightIcon weight="bold" aria-hidden="true" className="size-4" />
                    </DemoLink>
                </aside>
            </div>

            {siblings.length > 0 && (
                <section className="mt-8">
                    <h2 className="text-eyebrow text-ink-soft dark:text-slate-400">{c.moreInTopic}</h2>
                    <ul className="glass mt-2 divide-y divide-ink/5 overflow-hidden rounded-2xl dark:divide-white/6">
                        {siblings.map((s) => (
                            <li key={s.slug}>
                                <ItemRow item={s} c={c} />
                            </li>
                        ))}
                    </ul>
                </section>
            )}
        </>
    );
}

function Cta({ c }: { c: DocsCopy }) {
    return (
        <section className="glass mt-12 flex flex-wrap items-center gap-x-6 gap-y-3 rounded-2xl p-5">
            <div className="min-w-0 flex-1 basis-64">
                <h2 className="font-display text-lg font-bold tracking-tight text-ink dark:text-white">{c.cta.title}</h2>
                <p className="mt-1 text-meta text-ink-soft dark:text-slate-400">{c.cta.sub}</p>
            </div>
            <Link to="/signup" className={`${buttonClass({ variant: 'primary', size: 'md' })} ${FOCUS} max-sm:w-full`}>
                {fill(c.cta.button, { days: TRIAL_DAYS })}
                <ArrowRightIcon weight="bold" aria-hidden="true" className="size-4" />
            </Link>
        </section>
    );
}
