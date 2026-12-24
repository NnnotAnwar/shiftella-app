import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
    ArrowClockwiseIcon,
    ArrowSquareOutIcon,
    CalendarCheckIcon,
    CheckCircleIcon,
    CheckIcon,
    ClockIcon,
    HandIcon,
    MapPinIcon,
    TrayIcon,
    UsersThreeIcon,
    WarningCircleIcon,
    XIcon,
    type Icon,
} from '@phosphor-icons/react';
import { Button } from '@shared/components/Button';
import { translate, type Language, type TranslationKey } from '@shared/i18n/translations';
import { setLocalePreference } from '@shared/utils/date';
import { useLanguageStrings } from '@shared/preferences/PreferencesContext';
import { IS_DEMO_BUILD } from '@shared/demoBuild';
import { useTheme } from '@app/providers/ThemeContext';
import { isDarkColor, onThemeChanged, readLaunch, tg, type TgTheme } from './telegramWebApp';
import { TgAppError, telegramAppService, type TgHome, type TgOpenShift, type TgRequest } from './telegramAppService';
import { confirmWindow, tgDate, tgDay, tgHours, tgLanguage, tgMonth, tgRange, tgTime } from './tgFormat';

/**
 * --- TELEGRAM MINI APP (/tg) ---
 * Opened from the bot's menu button inside Telegram. Read-mostly: my shifts
 * (+ Confirm all), this month's hours, today's team (managers: the brief),
 * open shifts (Take it) and requests to decide. NO clock-in / clock-out — by
 * product rule, Telegram never records attendance.
 * Identity = Telegram's signed launch data, checked by the telegram-app function.
 */

type Tab = 'shifts' | 'today' | 'open' | 'requests';
type T = (key: TranslationKey, vars?: Record<string, string | number>) => string;

function makeT(lang: Language): T {
    return (key, vars) => {
        let s = translate(lang, key);
        if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v));
        return s;
    };
}

const APP_ORIGIN = typeof window !== 'undefined' ? window.location.origin : 'https://shiftella.app';
/** The demo build opens /tg at `#/tg?demo=1` with the fake backend. */
const DEMO_INIT_DATA = 'demo';

export function TelegramAppPage() {
    const location = useLocation();
    const { setTheme } = useTheme();
    const queryClient = useQueryClient();
    const launch = useMemo(() => readLaunch(), []);
    const demo = IS_DEMO_BUILD && new URLSearchParams(location.search).get('demo') === '1';
    const initData = launch?.initData ?? (demo ? DEMO_INIT_DATA : null);

    // Telegram's colours decide light / dark; follow its theme switches live.
    useEffect(() => {
        const apply = (theme: TgTheme) => {
            const dark = isDarkColor(theme.bg_color);
            if (dark !== null) setTheme(dark ? 'dark' : 'light');
        };
        if (launch) apply(launch.theme);
        tg.ready();
        return onThemeChanged(apply);
    }, [launch, setTheme]);

    const home = useQuery({
        queryKey: ['tg-home', initData],
        queryFn: () => telegramAppService.home(initData as string),
        enabled: !!initData,
        retry: false,
        staleTime: 30_000,
        refetchOnWindowFocus: true,
    });

    const errorLang = home.error instanceof TgAppError ? home.error.language : null;
    const lang = tgLanguage(home.data?.me.language ?? errorLang ?? launch?.languageCode ?? (demo ? 'cs' : null));
    const stringsReady = useLanguageStrings(lang);
    // stringsReady: rebuild t once Slovak / Ukrainian strings have loaded.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    const t = useMemo(() => makeT(lang), [lang, stringsReady]);
    useEffect(() => {
        setLocalePreference(lang);
        document.documentElement.lang = lang;
    }, [lang]);

    const refresh = useCallback(() => void queryClient.invalidateQueries({ queryKey: ['tg-home'] }), [queryClient]);

    if (!initData) return <Message t={t} code="no_launch" />;
    if (home.isPending) return <Loading />;
    const errorCode = home.isError ? (home.error instanceof TgAppError ? home.error.code : 'server') : null;
    const transient = errorCode === 'offline' || errorCode === 'server';
    // A failed BACKGROUND refresh (focus / ↻ with a weak signal) keeps what is
    // already on screen — it used to swap the whole app for an error card. Only
    // a first load, or an answer that makes the data unusable (expired launch,
    // unlinked chat, plan), replaces it.
    if (errorCode && (!home.data || !transient)) {
        return <Message t={t} code={errorCode} onRetry={transient ? () => void home.refetch() : undefined} />;
    }
    if (!home.data) return <Loading />;
    return (
        <MiniApp
            data={home.data}
            t={t}
            lang={lang}
            initData={initData}
            onRefresh={refresh}
            refreshing={home.isFetching}
            stale={transient ? t(`tgApp.err.${errorCode}` as TranslationKey) : null}
        />
    );
}

// --- Shell ------------------------------------------------------------------------------

function MiniApp({
    data,
    t,
    lang,
    initData,
    onRefresh,
    refreshing,
    stale,
}: {
    data: TgHome;
    t: T;
    lang: Language;
    initData: string;
    onRefresh: () => void;
    refreshing: boolean;
    /** Why the last refresh failed, while the earlier data stays on screen. */
    stale: string | null;
}) {
    const manager = data.brief !== null;
    const [tab, setTab] = useState<Tab>('shifts');
    const tabs: { id: Tab; label: string; icon: Icon; badge?: number }[] = [
        { id: 'shifts', label: t('tgApp.tab.shifts'), icon: CalendarCheckIcon },
        { id: 'today', label: t('tgApp.tab.today'), icon: UsersThreeIcon },
        { id: 'open', label: t('tgApp.tab.open'), icon: HandIcon, badge: data.open.length },
        ...(data.me.can_review ? [{ id: 'requests' as Tab, label: t('tgApp.tab.requests'), icon: TrayIcon, badge: data.requests.length }] : []),
    ];

    return (
        <div className="mx-auto flex min-h-dvh w-full max-w-lg flex-col px-3 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <header className="mb-3 flex items-center justify-between gap-2">
                <h1 className="text-lg font-bold tracking-tight text-ink dark:text-white">
                    {data.me.first_name ? t('tgApp.hi', { name: data.me.first_name }) : 'Shiftella'}
                </h1>
                <button
                    type="button"
                    onClick={onRefresh}
                    aria-label={t('tgApp.refresh')}
                    className="grid size-9 place-items-center rounded-xl text-ink-soft hover:bg-ink/5 dark:text-slate-300 dark:hover:bg-white/5"
                >
                    <ArrowClockwiseIcon weight="bold" className={`size-4 ${refreshing ? 'animate-spin' : ''}`} />
                </button>
            </header>
            {stale && !refreshing && (
                <div className="-mt-2 mb-2">
                    <Status tone="warn">{stale}</Status>
                </div>
            )}

            <nav role="tablist" className="glass sticky top-2 z-10 mb-3 grid gap-1 rounded-2xl p-1" style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}>
                {tabs.map(({ id, label, icon: TabIcon, badge }) => (
                    <button
                        key={id}
                        type="button"
                        role="tab"
                        aria-selected={tab === id}
                        onClick={() => setTab(id)}
                        className={`flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[11px] font-semibold leading-tight transition-colors ${
                            tab === id ? 'bg-emerald-600 text-white shadow-sm' : 'text-ink-soft hover:bg-ink/5 dark:text-slate-300 dark:hover:bg-white/5'
                        }`}
                    >
                        <span className="relative">
                            <TabIcon weight={tab === id ? 'fill' : 'bold'} className="size-4" />
                            {!!badge && (
                                <span
                                    aria-hidden
                                    className={`absolute -top-1.5 -right-2.5 min-w-4 rounded-full px-1 text-center text-[10px] leading-4 font-bold ${
                                        tab === id ? 'bg-white text-emerald-700' : 'bg-emerald-600 text-white'
                                    }`}
                                >
                                    {badge}
                                </span>
                            )}
                        </span>
                        <span className="text-center break-words">{label}</span>
                    </button>
                ))}
            </nav>

            <main className="flex-1 space-y-3">
                {tab === 'shifts' && <ShiftsTab data={data} t={t} lang={lang} initData={initData} onDone={onRefresh} />}
                {tab === 'today' && <TodayTab data={data} t={t} lang={lang} onRequests={data.me.can_review ? () => setTab('requests') : undefined} />}
                {tab === 'open' && <OpenTab items={data.open} manager={manager} t={t} lang={lang} initData={initData} onDone={onRefresh} />}
                {tab === 'requests' && <RequestsTab items={data.requests} t={t} lang={lang} initData={initData} onDone={onRefresh} />}
            </main>

            <button
                type="button"
                onClick={() => tg.openLink(`${APP_ORIGIN}/`)}
                className="mx-auto mt-4 inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-meta text-emerald-700 hover:bg-emerald-500/10 dark:text-emerald-300"
            >
                <ArrowSquareOutIcon weight="bold" className="size-4" />
                {t('tgApp.openApp')}
            </button>
        </div>
    );
}

// --- Building blocks ----------------------------------------------------------------------

function Card({ children, className = '' }: { children: React.ReactNode; className?: string }) {
    return <section className={`glass rounded-2xl p-3 ${className}`}>{children}</section>;
}

function SectionTitle({ children, aside }: { children: React.ReactNode; aside?: React.ReactNode }) {
    return (
        <div className="mb-2 flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
            <h2 className="text-label text-ink-soft dark:text-slate-400">{children}</h2>
            {aside}
        </div>
    );
}

function Empty({ children }: { children: React.ReactNode }) {
    return <p className="py-2 text-meta text-ink-soft dark:text-slate-400">{children}</p>;
}

/** One line of a list: what (bold) · when, then where — wraps, never cuts. */
function Row({ title, detail, trailing }: { title: React.ReactNode; detail?: React.ReactNode; trailing?: React.ReactNode }) {
    return (
        <li className="flex items-start gap-2 py-2 first:pt-0 last:pb-0">
            <div className="min-w-0 flex-1">
                <p className="text-body-strong break-words text-ink dark:text-white">{title}</p>
                {detail && <p className="text-meta break-words text-ink-soft dark:text-slate-400">{detail}</p>}
            </div>
            {trailing}
        </li>
    );
}

function Status({ tone, children }: { tone: 'ok' | 'warn'; children: React.ReactNode }) {
    const Ico = tone === 'ok' ? CheckCircleIcon : WarningCircleIcon;
    return (
        <p
            role="status"
            className={`mt-2 flex items-start gap-1.5 text-meta ${tone === 'ok' ? 'text-emerald-700 dark:text-emerald-300' : 'text-amber-700 dark:text-amber-300'}`}
        >
            <Ico weight="fill" className="mt-0.5 size-4 shrink-0" />
            <span className="break-words">{children}</span>
        </p>
    );
}

const where = (...parts: (string | null | undefined)[]) => parts.filter(Boolean).join(' · ');

// --- Shifts ---------------------------------------------------------------------------------

function ShiftsTab({ data, t, lang, initData, onDone }: { data: TgHome; t: T; lang: Language; initData: string; onDone: () => void }) {
    const [busy, setBusy] = useState(false);
    const [result, setResult] = useState<{ tone: 'ok' | 'warn'; text: string } | null>(null);
    const unconfirmed = data.shifts.filter((s) => !s.confirmed);

    const confirmAll = async () => {
        const win = confirmWindow(unconfirmed);
        if (!win) return;
        setBusy(true);
        try {
            const r = await telegramAppService.confirm(initData, win.from, win.to);
            if (r.result === 'ok') {
                tg.haptic('success');
                setResult({ tone: 'ok', text: t('tgApp.shifts.confirmDone', { n: r.count }) });
                onDone();
            } else throw new Error(r.result);
        } catch {
            tg.haptic('error');
            setResult({ tone: 'warn', text: t('tgApp.actionError') });
        } finally {
            setBusy(false);
        }
    };

    const h = data.hours;
    return (
        <>
            <Card>
                <SectionTitle>
                    {t('tgApp.hours.title')} · {tgMonth(h.month, lang)}
                </SectionTitle>
                <div className="grid grid-cols-2 gap-2">
                    {[
                        { label: t('tgApp.hours.worked'), hours: h.worked, n: h.worked_shifts },
                        { label: t('tgApp.hours.planned'), hours: h.planned, n: h.planned_shifts },
                    ].map((x) => (
                        <div key={x.label} className="rounded-xl bg-ink/[0.03] p-2.5 dark:bg-white/[0.04]">
                            <p className="text-meta text-ink-soft dark:text-slate-400">{x.label}</p>
                            <p className="text-xl font-bold tracking-tight text-ink tabular-nums dark:text-white">{tgHours(x.hours, lang)}</p>
                            <p className="text-meta text-ink-soft dark:text-slate-400">{t('tgApp.hours.shiftCount', { n: x.n })}</p>
                        </div>
                    ))}
                </div>
            </Card>

            <Card>
                <SectionTitle
                    aside={
                        unconfirmed.length > 0 ? (
                            <Button size="sm" variant="tonal" icon={CheckIcon} loading={busy} onClick={confirmAll}>
                                {t('tgApp.shifts.confirmAll')}
                            </Button>
                        ) : undefined
                    }
                >
                    {t('tgApp.shifts.title')}
                </SectionTitle>
                {data.shifts.length === 0 ? (
                    <Empty>{t('tgApp.shifts.empty')}</Empty>
                ) : (
                    <ul className="motion-list divide-y divide-ink/5 dark:divide-white/5">
                        {data.shifts.map((s) => (
                            <Row
                                key={s.id}
                                title={`${tgDay(s.starts_at, lang)} · ${tgRange(s, lang, t('tgApp.allDay'))}`}
                                detail={s.location}
                                trailing={
                                    s.confirmed ? (
                                        <CheckCircleIcon weight="fill" aria-label={t('tgApp.shifts.confirmed')} className="mt-0.5 size-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                                    ) : (
                                        <span
                                            aria-label={t('tgApp.shifts.unconfirmed')}
                                            title={t('tgApp.shifts.unconfirmed')}
                                            className="mt-1 size-3.5 shrink-0 rounded-full ring-2 ring-ink/20 ring-inset dark:ring-white/25"
                                        />
                                    )
                                }
                            />
                        ))}
                    </ul>
                )}
                {result && <Status tone={result.tone}>{result.text}</Status>}
            </Card>
        </>
    );
}

// --- Today ---------------------------------------------------------------------------------

function TodayTab({ data, t, lang, onRequests }: { data: TgHome; t: T; lang: Language; onRequests?: () => void }) {
    const brief = data.brief;
    const allDay = t('tgApp.allDay');
    return (
        <>
            <Card>
                <SectionTitle>{t('tgApp.today.mine')}</SectionTitle>
                {data.today.mine.length === 0 ? (
                    <Empty>{t('tgApp.today.off')}</Empty>
                ) : (
                    <ul>
                        {data.today.mine.map((s, i) => (
                            <Row key={i} title={tgRange(s, lang, allDay)} detail={s.location} />
                        ))}
                    </ul>
                )}
                <p className="mt-2 flex items-start gap-1.5 text-meta text-ink-soft dark:text-slate-400">
                    <ClockIcon weight="bold" className="mt-0.5 size-4 shrink-0" />
                    <span>{t('tgApp.today.clockHint')}</span>
                </p>
            </Card>

            {brief ? (
                <Card>
                    <SectionTitle>{t('tgApp.brief.title')}</SectionTitle>
                    {brief.shifts.length === 0 ? (
                        <Empty>{t('tgApp.brief.empty')}</Empty>
                    ) : (
                        <ul className="motion-list divide-y divide-ink/5 dark:divide-white/5">
                            {brief.shifts.map((s, i) => (
                                <Row key={i} title={s.name} detail={where(tgRange(s, lang, allDay), s.location)} />
                            ))}
                        </ul>
                    )}
                    {brief.away.length > 0 && (
                        <>
                            <h3 className="mt-3 mb-1 text-label text-ink-soft dark:text-slate-400">{t('tgApp.brief.away')}</h3>
                            <ul>
                                {brief.away.map((a, i) => (
                                    <Row key={i} title={a.name} detail={where(kindLabel(t, a.kind), t('tgApp.brief.until', { date: tgDate(a.until, lang) }))} />
                                ))}
                            </ul>
                        </>
                    )}
                    {brief.open.length > 0 && (
                        <>
                            <h3 className="mt-3 mb-1 text-label text-ink-soft dark:text-slate-400">{t('tgApp.brief.openToday')}</h3>
                            <ul>
                                {brief.open.map((o, i) => (
                                    <Row key={i} title={tgRange(o, lang, allDay)} detail={where(o.location, o.role)} />
                                ))}
                            </ul>
                        </>
                    )}
                    {brief.forgot.length > 0 && (
                        <>
                            <h3 className="mt-3 mb-1 text-label text-amber-700 dark:text-amber-300">{t('tgApp.brief.forgot')}</h3>
                            <ul>
                                {brief.forgot.map((f, i) => (
                                    <Row key={i} title={f.name} detail={t('tgApp.brief.since', { when: `${tgDay(f.started_at, lang)} ${tgTime(f.started_at, lang)}` })} />
                                ))}
                            </ul>
                        </>
                    )}
                    {!!brief.requests &&
                        (onRequests ? (
                            <button type="button" onClick={onRequests} className="mt-2 -mx-1 flex min-h-9 items-center gap-1.5 rounded-lg px-1 text-meta font-semibold text-amber-700 hover:bg-amber-500/10 dark:text-amber-300">
                                <WarningCircleIcon weight="fill" className="size-4 shrink-0" />
                                <span className="break-words text-left">{t('tgApp.brief.requests', { n: brief.requests })} →</span>
                            </button>
                        ) : (
                            <Status tone="warn">{t('tgApp.brief.requests', { n: brief.requests })}</Status>
                        ))}
                </Card>
            ) : (
                <Card>
                    <SectionTitle>{t('tgApp.today.team')}</SectionTitle>
                    {data.today.team.length === 0 ? (
                        <Empty>{t('tgApp.today.teamEmpty')}</Empty>
                    ) : (
                        <ul className="motion-list divide-y divide-ink/5 dark:divide-white/5">
                            {data.today.team.map((s, i) => (
                                <Row key={i} title={s.name} detail={where(tgRange(s, lang, allDay), s.location)} />
                            ))}
                        </ul>
                    )}
                </Card>
            )}
        </>
    );
}

function kindLabel(t: T, kind: string | null | undefined): string {
    const key = `timeoff.${kind ?? 'other'}` as TranslationKey;
    const label = t(key);
    return label === key ? t('timeoff.other') : label;
}

// --- Open shifts ------------------------------------------------------------------------------

const CLAIM_OK = new Set(['ok']);

function OpenTab({ items, manager, t, lang, initData, onDone }: { items: TgOpenShift[]; manager: boolean; t: T; lang: Language; initData: string; onDone: () => void }) {
    const [pending, setPending] = useState<string | null>(null);
    const [results, setResults] = useState<Record<string, string>>({});
    // A taken shift stays listed with its result after the refresh drops it, so
    // the answer doesn't vanish while the tabs' badges and "My shifts" update.
    const [kept, setKept] = useState<Record<string, TgOpenShift>>({});
    const shown = [...items, ...Object.values(kept).filter((k) => !items.some((i) => i.id === k.id))].sort((a, b) => a.starts_at.localeCompare(b.starts_at));

    const take = async (o: TgOpenShift) => {
        const id = o.id;
        setPending(id);
        let code = 'error';
        try {
            code = await telegramAppService.claim(initData, id);
        } catch {
            code = 'error';
        }
        tg.haptic(CLAIM_OK.has(code) ? 'success' : 'error');
        setResults((r) => ({ ...r, [id]: code }));
        setPending(null);
        if (CLAIM_OK.has(code)) {
            setKept((k) => ({ ...k, [id]: o }));
            onDone();
        }
    };

    return (
        <Card>
            <SectionTitle>{t('tgApp.open.title')}</SectionTitle>
            {manager && items.length > 0 && <p className="mb-2 text-meta text-ink-soft dark:text-slate-400">{t('tgApp.open.managers')}</p>}
            {shown.length === 0 ? (
                <Empty>{t('tgApp.open.empty')}</Empty>
            ) : (
                <ul className="motion-list divide-y divide-ink/5 dark:divide-white/5">
                    {shown.map((o) => {
                        const code = results[o.id];
                        const done = code !== undefined && code !== 'error' && code !== 'busy';
                        return (
                            <li key={o.id} className="py-2.5 first:pt-0 last:pb-0">
                                <div className="flex items-start gap-2">
                                    <div className="min-w-0 flex-1">
                                        <p className="text-body-strong break-words text-ink dark:text-white">
                                            {tgDay(o.starts_at, lang)} · {tgRange(o, lang, '')}
                                        </p>
                                        {where(o.location, o.role) && (
                                            <p className="flex items-start gap-1 text-meta break-words text-ink-soft dark:text-slate-400">
                                                <MapPinIcon weight="bold" className="mt-0.5 size-3.5 shrink-0" />
                                                <span>{where(o.location, o.role)}</span>
                                            </p>
                                        )}
                                        {o.note && <p className="mt-0.5 text-meta break-words text-ink-soft italic dark:text-slate-400">{o.note}</p>}
                                        {o.busy && !code && <p className="mt-0.5 text-meta text-amber-700 dark:text-amber-300">{t('tgApp.open.busy')}</p>}
                                    </div>
                                    {!manager && !o.busy && !done && (
                                        <Button size="sm" icon={HandIcon} loading={pending === o.id} disabled={pending !== null && pending !== o.id} onClick={() => take(o)}>
                                            {t('tgApp.open.take')}
                                        </Button>
                                    )}
                                </div>
                                {code && (
                                    <Status tone={code === 'ok' ? 'ok' : 'warn'}>
                                        {code === 'error' ? t('tgApp.actionError') : t(`tgApp.claim.${code}` as TranslationKey)}
                                    </Status>
                                )}
                            </li>
                        );
                    })}
                </ul>
            )}
        </Card>
    );
}

// --- Requests -----------------------------------------------------------------------------------

const DECIDE_CODES = new Set(['already', 'not_found', 'not_allowed', 'blocked', 'overlap', 'gone']);

function requestText(r: TgRequest, t: T, lang: Language): { title: string; detail: string } {
    const who = r.who || t('tgApp.req.anonymous');
    switch (r.kind) {
        case 'timeoff':
            return { title: `${kindLabel(t, r.type)} · ${who}`, detail: r.starts_on && r.ends_on ? (r.starts_on === r.ends_on ? tgDate(r.starts_on, lang) : `${tgDate(r.starts_on, lang)} – ${tgDate(r.ends_on, lang)}`) : '' };
        case 'name':
            return { title: `${t('tgApp.req.name')} · ${who}`, detail: `${r.from ?? ''} → ${r.to ?? ''}` };
        case 'swap':
            return {
                title: `${t('tgApp.req.swap')} · ${who} → ${r.taker || '—'}`,
                detail: where(r.starts_at ? `${tgDay(r.starts_at, lang)} · ${tgRange({ starts_at: r.starts_at, ends_at: r.ends_at ?? r.starts_at, all_day: r.all_day }, lang, t('tgApp.allDay'))}` : null, r.location),
            };
        default: {
            const k = r.type === 'role' || r.type === 'complaint' ? r.type : 'other';
            const detail = k === 'role' ? r.role : k === 'complaint' ? null : r.subject;
            return { title: `${t(`tgApp.req.${k}` as TranslationKey)} · ${who}`, detail: detail ?? '' };
        }
    }
}

function RequestsTab({ items, t, lang, initData, onDone }: { items: TgRequest[]; t: T; lang: Language; initData: string; onDone: () => void }) {
    const [pending, setPending] = useState<string | null>(null);
    const [results, setResults] = useState<Record<string, { tone: 'ok' | 'warn'; text: string; final: boolean }>>({});
    // A decided request stays listed with its result after the refresh drops it.
    const [kept, setKept] = useState<TgRequest[]>([]);
    const shown = [...items, ...kept.filter((k) => !items.some((i) => i.kind === k.kind && i.id === k.id))];

    const decide = async (r: TgRequest, approve: boolean) => {
        setPending(`${r.id}:${approve}`);
        let code = 'error';
        try {
            code = await telegramAppService.decide(initData, r.kind, r.id, approve);
        } catch {
            code = 'error';
        }
        tg.haptic(code === 'ok' ? 'success' : 'error');
        const res =
            code === 'ok'
                ? { tone: 'ok' as const, text: approve ? t('tgApp.req.approved') : t('tgApp.req.declined'), final: true }
                : DECIDE_CODES.has(code)
                  ? { tone: 'warn' as const, text: t(`tgApp.decide.${code}` as TranslationKey), final: code === 'already' || code === 'not_found' || code === 'gone' }
                  : { tone: 'warn' as const, text: t('tgApp.actionError'), final: false };
        setResults((x) => ({ ...x, [r.id]: res }));
        setPending(null);
        if (res.final) {
            setKept((k) => [...k, r]);
            onDone();
        }
    };

    return (
        <Card>
            <SectionTitle>{t('tgApp.req.title')}</SectionTitle>
            {shown.length === 0 ? (
                <Empty>{t('tgApp.req.empty')}</Empty>
            ) : (
                <ul className="motion-list divide-y divide-ink/5 dark:divide-white/5">
                    {shown.map((r) => {
                        const { title, detail } = requestText(r, t, lang);
                        const res = results[r.id];
                        return (
                            <li key={`${r.kind}:${r.id}`} className="py-2.5 first:pt-0 last:pb-0">
                                <p className="text-body-strong break-words text-ink dark:text-white">{title}</p>
                                {detail && <p className="text-meta break-words text-ink-soft dark:text-slate-400">{detail}</p>}
                                {!res?.final && (
                                    <div className="mt-2 flex flex-wrap gap-2">
                                        <Button size="sm" icon={CheckIcon} loading={pending === `${r.id}:true`} disabled={pending !== null} onClick={() => decide(r, true)}>
                                            {t('tgApp.req.approve')}
                                        </Button>
                                        <Button size="sm" variant="secondary" icon={XIcon} loading={pending === `${r.id}:false`} disabled={pending !== null} onClick={() => decide(r, false)}>
                                            {t('tgApp.req.decline')}
                                        </Button>
                                    </div>
                                )}
                                {res && <Status tone={res.tone}>{res.text}</Status>}
                            </li>
                        );
                    })}
                </ul>
            )}
        </Card>
    );
}

// --- States ----------------------------------------------------------------------------------------

function Loading() {
    return (
        <div className="mx-auto w-full max-w-lg space-y-3 px-3 pt-3" aria-busy="true">
            <div className="h-7 w-40 skeleton rounded-lg bg-ink/5 dark:bg-white/5" />
            <div className="h-14 skeleton rounded-2xl bg-ink/5 dark:bg-white/5" />
            <div className="h-28 skeleton rounded-2xl bg-ink/5 dark:bg-white/5" />
            <div className="h-40 skeleton rounded-2xl bg-ink/5 dark:bg-white/5" />
        </div>
    );
}

function Message({ t, code, onRetry }: { t: T; code: 'no_launch' | TgAppError['code']; onRetry?: () => void }) {
    return (
        <div className="mx-auto grid min-h-dvh w-full max-w-sm place-items-center px-4">
            <Card className="w-full text-center">
                <WarningCircleIcon weight="duotone" className="mx-auto mb-2 size-8 text-emerald-600 dark:text-emerald-400" />
                <p className="text-body break-words text-ink dark:text-slate-100">{t(`tgApp.err.${code}` as TranslationKey)}</p>
                {onRetry && (
                    <Button size="sm" variant="tonal" icon={ArrowClockwiseIcon} className="mt-3" onClick={onRetry}>
                        {t('tgApp.retry')}
                    </Button>
                )}
            </Card>
        </div>
    );
}
