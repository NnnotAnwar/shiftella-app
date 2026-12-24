import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowClockwiseIcon, ArrowLeftIcon, CalendarCheckIcon, DeviceTabletIcon, MagnifyingGlassIcon, QrCodeIcon, UsersThreeIcon, WifiSlashIcon, XIcon } from '@phosphor-icons/react';
import { useTranslation } from '@shared/preferences/PreferencesContext';
import { formatClock } from '@shared/utils/date';
import { DEMO_KIOSK_PIN, DEMO_KIOSK_TOKEN, IS_DEMO_BUILD } from '@shared/demoBuild';
import { PinPad } from './PinPad';
import { useKioskLive } from './useKioskLive';
import { useKioskAvatars, type KioskAvatars } from './useKioskAvatars';
import { defaultPreset, presetFromPath } from '@shared/avatars/presets';
import { PresetAvatar } from '@shared/avatars/PresetAvatar';
import { kioskToken } from './kioskToken';
import { canScanPairQr, scanPairQr } from './kioskScan';
import { KioskOfflineError, kioskService, type KioskBoardShift, type KioskMember } from './kioskService';
import {
    KIOSK_RESET_SECONDS,
    PAIR_CODE_LENGTH,
    filterKioskMembers,
    formatPairCode,
    kioskErrorText,
    kioskGreeting,
    normalizePairCode,
    pairCodeFromSearch,
    todaySections,
    type KioskGreeting,
    type TodaySection,
} from './kioskLogic';
import { DrawnCheck } from '@shared/motion/pieces';

type View =
    | { kind: 'grid' }
    | { kind: 'pin'; member: KioskMember }
    | { kind: 'noPin'; member: KioskMember }
    | { kind: 'result'; greeting: KioskGreeting }
    | { kind: 'error'; text: string; member?: KioskMember };

/** Seconds of no touch on the PIN pad before it gives up. */
const PIN_IDLE_SECONDS = 30;
/** Seconds of no touch on the name grid before the screen dims. */
const DIM_AFTER_SECONDS = 90;

/** Keeps the tablet's screen on while the kiosk is open (where supported). */
function useWakeLock() {
    useEffect(() => {
        type Sentinel = { release: () => Promise<void> };
        const nav = navigator as Navigator & { wakeLock?: { request: (type: 'screen') => Promise<Sentinel> } };
        if (!nav.wakeLock) return;
        let lock: Sentinel | null = null;
        const acquire = () => {
            if (document.visibilityState !== 'visible') return;
            nav.wakeLock?.request('screen').then((l) => (lock = l)).catch(() => {});
        };
        acquire();
        document.addEventListener('visibilitychange', acquire);
        return () => {
            document.removeEventListener('visibilitychange', acquire);
            lock?.release().catch(() => {});
        };
    }, []);
}

function useNow(intervalMs = 1_000) {
    const [now, setNow] = useState(() => new Date());
    useEffect(() => {
        const id = window.setInterval(() => setNow(new Date()), intervalMs);
        return () => window.clearInterval(id);
    }, [intervalMs]);
    return now;
}

/**
 * The big clock in the kiosk header. Ticks every second on its own, so the rest
 * of the page does not re-render; the seconds show only where there is room
 * (tablet width and up), smaller and softer than the hours and minutes. In a
 * 12-hour locale they go before the AM/PM mark.
 */
function KioskClock() {
    const now = useNow();
    const secs = String(now.getSeconds()).padStart(2, '0');
    const [hm, ...suffix] = formatClock(now.toISOString()).split(' ');
    return (
        <time className="font-display text-4xl sm:text-5xl short:text-3xl sm:short:text-4xl font-bold tabular-nums whitespace-nowrap" dateTime={now.toISOString()}>
            {hm}
            <span className="hidden sm:inline text-3xl short:text-2xl text-ink-soft dark:text-slate-400" aria-hidden="true">
                :{secs}
            </span>
            {suffix.length ? ` ${suffix.join(' ')}` : null}
        </time>
    );
}

/**
 * --- KIOSK (shared tablet at the entrance) ---
 * Full screen, no signed-in user: the device token (kioskToken) is the only
 * credential and every call goes out anonymously (kioskClient) — a session that
 * happens to exist in this browser is ignored, never mixed in. Tap your name →
 * PIN → clocked in or out; after a few seconds the name grid is back.
 * Unless the device hides it (show_board), tiles show who is at work and a
 * "Today" tab lists today's published rota here. No links into the rest of the
 * app: the tablet is shared and unauthenticated; a manager removes it from
 * their own app (Location → Kiosk). Offline: a clear error, nothing is queued.
 */
export function KioskPage() {
    const t = useTranslation();
    const navigate = useNavigate();
    const location = useLocation();
    const codeFromLink = useMemo(() => pairCodeFromSearch(location.search), [location.search]);
    // Opened from an App Link (the app's appUrlOpen handler): fill the code in, one
    // tap pairs — a manager's own phone that opens a shared link must not silently
    // turn into a kiosk (it would then open as one on every launch).
    const fromAppLink = (location.state as { fromAppLink?: boolean } | null)?.fromAppLink === true;
    useWakeLock();

    const [token, setToken] = useState<string | null | undefined>(undefined);
    // The browser demo's "Try the kiosk" link (?demo): open on the fake paired device.
    const demoEntry = IS_DEMO_BUILD && new URLSearchParams(location.search).has('demo');
    useEffect(() => {
        let alive = true;
        const load = demoEntry ? kioskToken.set(DEMO_KIOSK_TOKEN).then(() => DEMO_KIOSK_TOKEN) : kioskToken.get();
        load.then((v) => alive && setToken(v));
        return () => {
            alive = false;
        };
    }, [demoEntry]);

    const info = useQuery({
        queryKey: ['kiosk', 'info', token],
        queryFn: () => kioskService.info(token!),
        enabled: !!token,
        // Off the venue network: look again soon, the tablet may just have rejoined the Wi-Fi.
        // Every minute, so a PIN set in the app (or a new colleague) shows up without a refresh.
        refetchInterval: (q) => (q.state.data && !q.state.data.ok && q.state.data.error === 'network_required' ? 30_000 : 60_000),
        retry: false,
    });
    const showBoard = !!(info.data?.ok && info.data.device.show_board);
    const avatars = useKioskAvatars(token, info.data?.ok ? info.data.members : undefined);
    const board = useQuery({
        queryKey: ['kiosk', 'board', token],
        queryFn: () => kioskService.board(token!),
        enabled: !!token && showBoard,
        refetchInterval: 30_000,
        retry: false,
    });
    const boardData = board.data?.ok && board.data.show_board ? board.data : null;
    // Live: a clock in/out, rota or PIN change at this place (or any place on an
    // organization-wide board) refetches at once; the polling above is the fallback.
    useKioskLive([...(info.data?.ok ? [info.data.location.id] : []), ...(boardData?.locations ?? []).map((l) => l.id)]);
    const presentSince = useMemo(() => new Map((boardData?.present ?? []).map((p) => [p.id, p.since])), [boardData]);
    const [tab, setTab] = useState<'names' | 'today'>('names');

    const [view, setView] = useState<View>({ kind: 'grid' });
    const [busy, setBusy] = useState(false);
    const [search, setSearch] = useState('');
    const [dim, setDim] = useState(false);
    const lastTouch = useRef(0);

    const backToGrid = useCallback(() => {
        setView({ kind: 'grid' });
        setSearch('');
        setTab('names');
    }, []);

    // Result / error / "no PIN" screens go back by themselves; the PIN pad after a longer
    // idle — every tap or key press restarts its wait, so a slow typist isn't thrown out.
    useEffect(() => {
        if (view.kind === 'grid') return;
        const ms = (view.kind === 'pin' ? PIN_IDLE_SECONDS : KIOSK_RESET_SECONDS) * 1000;
        let id = window.setTimeout(backToGrid, ms);
        if (view.kind !== 'pin') return () => window.clearTimeout(id);
        const restart = () => {
            window.clearTimeout(id);
            id = window.setTimeout(backToGrid, ms);
        };
        window.addEventListener('pointerdown', restart, true);
        window.addEventListener('keydown', restart, true);
        return () => {
            window.clearTimeout(id);
            window.removeEventListener('pointerdown', restart, true);
            window.removeEventListener('keydown', restart, true);
        };
    }, [view, backToGrid]);

    // Idle dimming on the name grid; any touch wakes it.
    useEffect(() => {
        lastTouch.current = Date.now();
        const touch = () => {
            lastTouch.current = Date.now();
            setDim(false);
        };
        const id = window.setInterval(() => {
            if (Date.now() - lastTouch.current > DIM_AFTER_SECONDS * 1000) setDim(true);
        }, 5_000);
        window.addEventListener('pointerdown', touch, true);
        window.addEventListener('keydown', touch, true);
        return () => {
            window.clearInterval(id);
            window.removeEventListener('pointerdown', touch, true);
            window.removeEventListener('keydown', touch, true);
        };
    }, []);

    const data = info.data;
    const unpaired = token === null || (data && !data.ok && data.error === 'unpaired');

    // The server forgot this device (revoked): forget the token here too.
    useEffect(() => {
        if (token && data && !data.ok && data.error === 'unpaired') void kioskToken.clear();
    }, [token, data]);

    const clockFmt = (iso: string) => formatClock(iso);

    // No PIN in the list we have? They may have set it in the app a moment ago — ask the server again.
    const tapMember = async (m: KioskMember) => {
        if (m.has_pin) return setView({ kind: 'pin', member: m });
        const fresh = await info.refetch();
        const now = fresh.data?.ok ? fresh.data.members.find((x) => x.id === m.id) : undefined;
        setView(now?.has_pin ? { kind: 'pin', member: now } : { kind: 'noPin', member: now ?? m });
    };

    const refreshAll = () => {
        void info.refetch();
        if (showBoard) void board.refetch();
    };

    const submitPin = async (member: KioskMember, pin: string) => {
        if (!token) return;
        setBusy(true);
        try {
            const res = await kioskService.clock(token, member.id, pin);
            if (res.ok) {
                setView({ kind: 'result', greeting: kioskGreeting(res, t, clockFmt) });
                if (showBoard) void board.refetch();
            } else {
                const until = res.locked_until ? clockFmt(res.locked_until) : null;
                const started = res.started_at ? clockFmt(res.started_at) : null;
                const ended = res.ended_at ? clockFmt(res.ended_at) : null;
                setView({ kind: 'error', text: kioskErrorText(res.error, t, { until, started, ended }), member });
                if (res.error === 'unpaired' || res.error === 'plan' || res.error === 'network_required') void info.refetch();
                // Clocked in on the phone at the same moment: show who is in now.
                if (res.error === 'already_in' && showBoard) void board.refetch();
            }
        } catch (e) {
            setView({ kind: 'error', text: kioskErrorText(e instanceof KioskOfflineError ? 'offline' : 'generic', t), member });
        } finally {
            setBusy(false);
        }
    };

    const shell = (children: React.ReactNode) => (
        // Pinned to the tablet's screen: the page itself never scrolls or bounces; only
        // a long name grid / Today list scrolls inside its own area, under the header.
        // Safe-area padding: added to the Home Screen (standalone) or in the native app,
        // the page runs under the status bar / home indicator, which would cover the header.
        <div className="fixed inset-0 flex flex-col overflow-hidden pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)] pl-[env(safe-area-inset-left,0px)] pr-[env(safe-area-inset-right,0px)] overscroll-none touch-manipulation bg-(--grad-from) text-ink dark:text-white select-none [&>:not(header)]:min-h-0 [&>:not(header)]:overflow-y-auto [&>:not(header)]:overscroll-contain">
            {children}
            {dim && <div className="pointer-events-none fixed inset-0 bg-black/45 transition-opacity" aria-hidden />}
        </div>
    );

    // --- Not paired / revoked ------------------------------------------------------------------
    if (token === undefined) return shell(null);
    if (unpaired) {
        return shell(
            <PairScreen
                // A new link (another App Link while this screen is open) starts it afresh with its code.
                key={codeFromLink ?? ''}
                revoked={!!token}
                initialCode={codeFromLink}
                autoPair={!fromAppLink}
                onPaired={async (newToken) => {
                    await kioskToken.set(newToken);
                    setToken(newToken);
                    if (location.search) navigate('/kiosk', { replace: true });
                }}
                onLeave={() => navigate('/', { replace: true })}
            />,
        );
    }

    const header = (
        <header className="flex shrink-0 items-center gap-4 px-5 pt-5 pb-3 sm:px-8 sm:pt-7 short:pt-2 short:pb-1 sm:short:pt-3">
            <div className="min-w-0 flex-1">
                <p className="text-eyebrow text-ink-soft dark:text-slate-400 truncate">{data?.ok ? (data.organization ?? '') : ''}</p>
                <h1 className="font-display text-2xl sm:text-3xl short:text-xl sm:short:text-2xl font-bold break-words">{data?.ok ? data.location.name : t('kiosk.title')}</h1>
            </div>
            <KioskClock />
            {data?.ok && (
                <button
                    type="button"
                    onClick={refreshAll}
                    disabled={info.isFetching}
                    aria-label={t('common.refresh')}
                    title={t('common.refresh')}
                    className="glass grid size-12 short:size-10 shrink-0 place-items-center rounded-2xl text-ink-soft disabled:opacity-60 dark:text-slate-300"
                >
                    <ArrowClockwiseIcon weight="bold" className={`size-6 ${info.isFetching ? 'animate-spin' : ''}`} />
                </button>
            )}
        </header>
    );

    // --- Loading / offline / plan -------------------------------------------------------------------
    if (!data) {
        return shell(
            <>
                {header}
                <div className="flex-1 flex flex-col items-center justify-center-safe gap-4 p-8 text-center">
                    {info.isError ? (
                        <>
                            <WifiSlashIcon weight="duotone" className="size-14 text-red-500" />
                            <p className="text-xl font-semibold">{kioskErrorText(info.error instanceof KioskOfflineError ? 'offline' : 'generic', t)}</p>
                            <button type="button" onClick={() => info.refetch()} className="rounded-2xl bg-emerald-600 px-6 h-14 text-lg font-bold text-white">
                                {t('kiosk.retry')}
                            </button>
                        </>
                    ) : (
                        <div className="size-14 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin" aria-label={t('common.loading')} />
                    )}
                </div>
            </>,
        );
    }
    if (!data.ok) {
        return shell(
            <>
                {header}
                <div className="flex-1 flex items-center-safe justify-center p-8 text-center">
                    <div className="flex flex-col items-center gap-5">
                        {data.error === 'network_required' && <WifiSlashIcon weight="bold" className="size-12 text-amber-500" />}
                        <p className="max-w-md text-xl font-semibold">{kioskErrorText(data.error, t)}</p>
                        {data.error === 'network_required' && (
                            <button type="button" onClick={() => void info.refetch()} className="glass rounded-2xl px-6 h-14 text-lg font-semibold">
                                {t('kiosk.retry')}
                            </button>
                        )}
                    </div>
                </div>
            </>,
        );
    }

    // --- Screens -----------------------------------------------------------------------------------------
    let body: React.ReactNode;
    if (view.kind === 'pin') {
        body = (
            // Low landscape screen (a phone on its side): name on the left, keypad on the right.
            <div className="motion-rise flex-1 flex flex-col items-center justify-center-safe gap-3 px-5 py-2 short:flex-row short:gap-10">
                <div className="flex w-full flex-col items-center gap-3 short:w-auto short:max-w-xs short:items-start">
                    <BackButton onClick={backToGrid} label={t('kiosk.back')} />
                    <h2 className="font-display text-3xl font-bold text-center break-words short:text-left">{view.member.name}</h2>
                    <p className="text-base text-ink-soft dark:text-slate-300">
                        {t(!boardData ? 'kiosk.enterPin' : presentSince.has(view.member.id) ? 'kiosk.enterPinOut' : 'kiosk.enterPinIn')}
                    </p>
                </div>
                <PinPad busy={busy} onSubmit={(pin) => void submitPin(view.member, pin)} onCancel={backToGrid} />
            </div>
        );
    } else if (view.kind === 'noPin') {
        body = (
            <Message tone="warn" title={view.member.name} detail={t('kiosk.noPinHelp')} onClose={backToGrid} closeLabel={t('kiosk.back')} />
        );
    } else if (view.kind === 'result') {
        body = <Message tone={view.greeting.tone} title={view.greeting.title} detail={view.greeting.detail} onClose={backToGrid} closeLabel={t('kiosk.done')} />;
    } else if (view.kind === 'error') {
        body = (
            <Message
                tone="error"
                title={view.member?.name ?? t('kiosk.title')}
                detail={view.text}
                onClose={backToGrid}
                closeLabel={t('kiosk.back')}
                retry={view.member?.has_pin ? () => setView({ kind: 'pin', member: view.member! }) : undefined}
                retryLabel={t('kiosk.tryAgain')}
            />
        );
    } else if (tab === 'today' && boardData) {
        body = (
            <div className="flex-1 flex flex-col gap-4 short:gap-2 px-5 pb-5 short:pb-2 sm:px-8">
                <Tabs tab={tab} setTab={setTab} t={t} />
                <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
                    <TodayList sections={todaySections(boardData, data.location)} clock={clockFmt} t={t} avatars={avatars} />
                </div>
            </div>
        );
    } else {
        const list = filterKioskMembers(data.members, search);
        body = (
            <div className="flex-1 flex flex-col gap-4 short:gap-2 px-5 pb-5 short:pb-2 sm:px-8">
                {boardData ? <Tabs tab={tab} setTab={setTab} t={t} /> : null}
                <p className="text-lg font-semibold">{t('kiosk.tapName')}</p>
                {data.members.length > 8 && (
                    <label className="relative block">
                        <MagnifyingGlassIcon weight="bold" className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-ink-soft" />
                        <input
                            type="search"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder={t('kiosk.search')}
                            aria-label={t('kiosk.search')}
                            className="w-full rounded-2xl border border-ink/10 bg-white/80 h-14 pl-12 pr-4 text-lg outline-none focus:border-emerald-500/60 dark:border-white/10 dark:bg-white/5"
                        />
                    </label>
                )}
                <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain -mx-1 px-1 py-1">
                {list.length === 0 ? (
                    <p className="py-10 text-center text-lg text-ink-soft dark:text-slate-400">{t(data.members.length ? 'kiosk.noMatch' : 'kiosk.noMembers')}</p>
                ) : (
                    <ul className="grid grid-cols-2 sm:grid-cols-3 short:grid-cols-3 sm:short:grid-cols-4 lg:grid-cols-4 xl:grid-cols-5 gap-3 short:gap-2">
                        {list.map((m) => (
                            <li key={m.id}>
                                <button
                                    type="button"
                                    onClick={() => void tapMember(m)}
                                    className="glass flex h-full min-h-24 short:min-h-16 w-full flex-col items-start gap-2 rounded-2xl px-4 py-3 short:py-2 text-left transition-transform active:scale-[0.97] sm:flex-row sm:items-center sm:gap-3"
                                >
                                    <KioskAvatar id={m.id} avatars={avatars} className="size-10 sm:size-12 short:size-10" />
                                    <span className="flex min-w-0 flex-1 flex-col items-start gap-1">
                                    <span className="font-display text-xl sm:text-2xl font-bold leading-tight break-words">{m.name}</span>
                                    {presentSince.has(m.id) ? (
                                        <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                                            <span className="size-2 rounded-full bg-emerald-500" />
                                            {t('kiosk.atWorkSince', { time: clockFmt(presentSince.get(m.id)!) })}
                                        </span>
                                    ) : !m.has_pin ? (
                                        <span className="text-sm text-amber-700 dark:text-amber-400">{t('kiosk.noPin')}</span>
                                    ) : null}
                                    </span>
                                </button>
                            </li>
                        ))}
                    </ul>
                )}
                </div>
            </div>
        );
    }

    return shell(
        <>
            {header}
            {body}
            {IS_DEMO_BUILD && <DemoStrip t={t} />}
        </>,
    );
}

/**
 * Demo build only: says it is the demo, gives the PIN and a way back to the demo
 * app (forgetting the fake device, so the demo opens as the manager again). The
 * demo's data lives in this page's memory, so the way back is an in-app route,
 * not a reload: a clock in made here shows on Home and in Timesheets. The fake
 * backend sends no Realtime events, so every cached query is marked stale here and
 * the manager's screens refetch what the kiosk changed.
 */
function DemoStrip({ t }: { t: TFn }) {
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const exit = async () => {
        await kioskToken.clear();
        navigate('/', { replace: true });
        void queryClient.invalidateQueries();
    };
    return (
        <div className="flex shrink-0 flex-wrap items-center justify-center gap-x-3 gap-y-1 border-t border-ink/5 bg-amber-500/10 px-4 py-2 text-caption text-amber-900 dark:border-white/5 dark:text-amber-200">
            <span>{t('kiosk.demoNote', { pin: DEMO_KIOSK_PIN })}</span>
            <button type="button" onClick={() => void exit()} className="font-semibold underline underline-offset-2">
                {t('kiosk.demoExit')}
            </button>
        </div>
    );
}

function BackButton({ onClick, label }: { onClick: () => void; label: string }) {
    return (
        <button type="button" onClick={onClick} className="self-start inline-flex items-center gap-2 rounded-xl px-3 h-12 text-lg font-semibold text-ink-soft dark:text-slate-300">
            <ArrowLeftIcon weight="bold" className="size-5" />
            {label}
        </button>
    );
}

const TONE: Record<'in' | 'out' | 'warn' | 'error', string> = {
    in: 'bg-emerald-600 text-white',
    out: 'bg-indigo-600 text-white',
    warn: 'bg-amber-500 text-white',
    error: 'bg-red-600 text-white',
};

function Message({
    tone,
    title,
    detail,
    onClose,
    closeLabel,
    retry,
    retryLabel,
}: {
    tone: keyof typeof TONE;
    title: string;
    detail: string;
    onClose: () => void;
    closeLabel: string;
    retry?: () => void;
    retryLabel?: string;
}) {
    return (
        <div className="flex-1 flex items-center-safe justify-center p-5">
            <div role="status" aria-live="assertive" className={`relative w-full max-w-xl overflow-hidden rounded-3xl p-8 sm:p-10 short:p-5 sm:short:p-6 text-center shadow-xl ${tone === 'error' ? 'motion-refuse' : 'motion-pop-soft'} ${TONE[tone]}`}>
                {(tone === 'in' || tone === 'out') && (
                    <span className="relative mx-auto mb-4 flex size-16 items-center justify-center rounded-full bg-white/20 short:mb-2 short:size-10">
                        <span aria-hidden className="ring-burst absolute inset-0 rounded-full [--color-emerald-500:white]" />
                        <DrawnCheck className="size-10 short:size-6" />
                    </span>
                )}
                <p className="font-display text-3xl sm:text-4xl font-bold break-words">{title}</p>
                <p className="mt-3 text-xl sm:text-2xl font-medium tabular-nums">{detail}</p>
                <div className="mt-8 short:mt-4 flex flex-wrap justify-center gap-3">
                    {retry && (
                        <button type="button" onClick={retry} className="rounded-2xl bg-white/20 px-6 h-14 text-lg font-bold">
                            {retryLabel}
                        </button>
                    )}
                    <button type="button" onClick={onClose} className="inline-flex items-center gap-2 rounded-2xl bg-white/20 px-6 h-14 text-lg font-bold">
                        <XIcon weight="bold" className="size-5" />
                        {closeLabel}
                    </button>
                </div>
                {/* It closes by itself: this line shows when. */}
                <span aria-hidden className="toast-drain absolute inset-x-0 bottom-0 h-1 bg-white/40" style={{ '--drain': `${KIOSK_RESET_SECONDS}s` } as React.CSSProperties} />
            </div>
        </div>
    );
}

/**
 * Not a kiosk yet (or not any more): type the one-time code a manager made in
 * the app (Location → Kiosk → Add tablet), scan its QR code with the camera
 * (native app), or open the QR link — it carries the code and pairs straight
 * away (an App Link into the native app only fills it in). No sign-in on the tablet.
 */
function PairScreen({
    revoked,
    initialCode,
    autoPair,
    onPaired,
    onLeave,
}: {
    revoked: boolean;
    initialCode: string | null;
    autoPair: boolean;
    onPaired: (token: string) => Promise<void>;
    onLeave: () => void;
}) {
    const t = useTranslation();
    const [code, setCode] = useState(initialCode ?? '');
    const [busy, setBusy] = useState(false);
    const [scanning, setScanning] = useState(false);
    const [canScan] = useState(canScanPairQr);
    const [error, setError] = useState<string | null>(null);
    const tried = useRef(false);

    const pair = useCallback(
        async (value: string) => {
            const c = normalizePairCode(value);
            if (c.length !== PAIR_CODE_LENGTH) return;
            setBusy(true);
            setError(null);
            try {
                const res = await kioskService.pair(c);
                if (res.ok) await onPaired(res.token);
                else setError(kioskErrorText(res.error === 'rate_limited' ? 'rate_limited' : 'invalid', t));
            } catch (e) {
                setError(kioskErrorText(e instanceof KioskOfflineError ? 'offline' : 'generic', t));
            } finally {
                setBusy(false);
            }
        },
        [onPaired, t],
    );

    // A QR link pairs by itself, once.
    useEffect(() => {
        if (initialCode && autoPair && !tried.current) {
            tried.current = true;
            void pair(initialCode);
        }
    }, [initialCode, autoPair, pair]);

    // Native camera scan: a pairing QR pairs at once; cancel says nothing; the
    // typed code always still works.
    const scan = async () => {
        setError(null);
        setScanning(true);
        try {
            const res = await scanPairQr({ instructions: t('kiosk.scanHint'), cancel: t('common.cancel') });
            if (res.kind === 'code') {
                setCode(res.code);
                await pair(res.code);
            } else if (res.kind === 'denied') setError(t('kiosk.scanDenied'));
            else if (res.kind === 'notPairing') setError(t('kiosk.scanNotPairing'));
            else if (res.kind === 'error') setError(t('kiosk.scanFailed'));
        } catch {
            setError(t('kiosk.scanFailed'));
        } finally {
            setScanning(false);
        }
    };

    return (
        <div className="flex-1 flex flex-col items-center justify-center-safe gap-5 p-6 text-center">
            <DeviceTabletIcon weight="duotone" className="size-16 text-emerald-600 dark:text-emerald-400" />
            <h1 className="font-display text-3xl font-bold text-balance">{t(revoked ? 'kiosk.revoked' : 'kiosk.pairTitle')}</h1>
            <p className="max-w-md text-base text-ink-soft dark:text-slate-300 text-pretty">{t('kiosk.pairHint')}</p>
            <form
                className="flex w-full max-w-sm flex-col gap-3"
                onSubmit={(e) => {
                    e.preventDefault();
                    void pair(code);
                }}
            >
                <input
                    value={formatPairCode(code)}
                    onChange={(e) => setCode(normalizePairCode(e.target.value))}
                    placeholder="ABCD-2345"
                    aria-label={t('kiosk.pairCode')}
                    autoCapitalize="characters"
                    autoComplete="off"
                    autoCorrect="off"
                    spellCheck={false}
                    className="h-16 w-full rounded-2xl border border-ink/10 bg-white/80 text-center font-display text-3xl font-bold tracking-[0.2em] uppercase outline-none focus:border-emerald-500/60 dark:border-white/10 dark:bg-white/5"
                />
                <button
                    type="submit"
                    disabled={busy || normalizePairCode(code).length !== PAIR_CODE_LENGTH}
                    className="h-14 rounded-2xl bg-emerald-600 text-lg font-bold text-white disabled:opacity-40"
                >
                    {busy ? t('common.loading') : t('kiosk.pairButton')}
                </button>
                {canScan && (
                    <button
                        type="button"
                        onClick={() => void scan()}
                        disabled={busy || scanning}
                        className="inline-flex h-11 items-center justify-center gap-2 rounded-2xl border border-ink/10 bg-white/70 text-base font-semibold text-ink disabled:opacity-40 dark:border-white/10 dark:bg-white/5 dark:text-white"
                    >
                        <QrCodeIcon weight="bold" aria-hidden="true" className="size-5" />
                        {t('kiosk.scanQr')}
                    </button>
                )}
                {error && (
                    <p role="alert" className="text-base font-semibold text-red-600 dark:text-red-400">
                        {error}
                    </p>
                )}
            </form>
            <button type="button" onClick={onLeave} className="text-small text-ink-soft underline dark:text-slate-400">
                {t('kiosk.openApp')}
            </button>
        </div>
    );
}

type TFn = ReturnType<typeof useTranslation>;

function Tabs({ tab, setTab, t }: { tab: 'names' | 'today'; setTab: (v: 'names' | 'today') => void; t: TFn }) {
    const item = (id: 'names' | 'today', label: string, Icon: typeof UsersThreeIcon) => (
        <button
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={`inline-flex items-center gap-2 rounded-xl px-4 h-12 text-lg font-semibold ${tab === id ? 'segment-active text-ink dark:text-white' : 'text-ink-soft dark:text-slate-400'}`}
        >
            <Icon weight="bold" className="size-5" />
            {label}
        </button>
    );
    return (
        <div role="tablist" className="segmented self-start">
            {item('names', t('kiosk.tabNames'), UsersThreeIcon)}
            {item('today', t('kiosk.tabToday'), CalendarCheckIcon)}
        </div>
    );
}

const STATUS_CHIP: Record<KioskBoardShift['status'], string> = {
    arrived: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300',
    late: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300',
    upcoming: 'bg-ink/5 text-ink-soft dark:bg-white/10 dark:text-slate-300',
};

/**
 * Today's published rota — this location, or (board scope "organization") every
 * location with people today, own first and highlighted, like the home screen.
 */
/** A member's photo, their ready-made picture, or the one derived from their id. */
function KioskAvatar({ id, avatars, className }: { id: string; avatars: KioskAvatars; className: string }) {
    const url = avatars.photos.get(id);
    return (
        <span aria-hidden className={`flex shrink-0 items-center justify-center overflow-hidden rounded-full ${className}`}>
            {url ? (
                <img src={url} alt="" draggable={false} className="size-full object-cover" />
            ) : (
                <PresetAvatar preset={presetFromPath(avatars.paths.get(id)) ?? defaultPreset(id)} />
            )}
        </span>
    );
}

function TodayList({
    sections,
    clock,
    t,
    avatars,
}: {
    sections: TodaySection[];
    clock: (iso: string) => string;
    t: TFn;
    avatars: KioskAvatars;
}) {
    const many = sections.length > 1;
    return (
        <div className={`grid grid-cols-1 gap-4 ${many ? 'lg:grid-cols-2' : ''}`}>
            {sections.map((sec) => (
                <section
                    key={sec.id}
                    aria-label={sec.name}
                    className={`flex flex-col gap-2 ${many && sec.own ? 'rounded-3xl p-2 ring-2 ring-emerald-500/60 bg-emerald-500/5' : ''}`}
                >
                    {many && (
                        <header className="flex flex-wrap items-center gap-x-3 gap-y-1 px-2">
                            <h2 className="font-display text-xl font-bold break-words">{sec.name}</h2>
                            {sec.own && (
                                <span className="rounded-full bg-emerald-600 px-2.5 py-0.5 text-sm font-semibold text-white">{t('kiosk.here')}</span>
                            )}
                            {sec.atWork > 0 && (
                                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                                    <span className="size-2 rounded-full bg-emerald-500" />
                                    {t('kiosk.atWorkCount', { n: sec.atWork })}
                                </span>
                            )}
                        </header>
                    )}
                    <SectionRows sec={sec} clock={clock} t={t} avatars={avatars} />
                </section>
            ))}
        </div>
    );
}

function SectionRows({
    sec,
    clock,
    t,
    avatars,
}: {
    sec: TodaySection;
    clock: (iso: string) => string;
    t: TFn;
    avatars: KioskAvatars;
}) {
    if (sec.rows.length === 0 && sec.alsoAtWork.length === 0) {
        return <p className="py-10 text-center text-lg text-ink-soft dark:text-slate-400">{t('kiosk.todayEmpty')}</p>;
    }
    return (
        <ul className="glass divide-y divide-ink/5 overflow-hidden rounded-2xl dark:divide-white/5">
            {sec.alsoAtWork.map((p) => (
                <li key={`p-${p.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3">
                    <KioskAvatar id={p.id} avatars={avatars} className="size-10 text-sm" />
                    <span className="min-w-0 flex-1 font-display text-xl font-bold break-words">{p.name}</span>
                    <span className={`rounded-full px-3 py-1 text-sm font-semibold tabular-nums ${STATUS_CHIP.arrived}`}>
                        {t('kiosk.atWorkSince', { time: clock(p.since) })}
                    </span>
                </li>
            ))}
            {sec.rows.map((s) => (
                <li key={`${s.user_id}-${s.starts_at}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3">
                    <KioskAvatar id={s.user_id} avatars={avatars} className="size-10 text-sm" />
                    <span className="min-w-0 flex-1 font-display text-xl font-bold break-words">{s.name}</span>
                    <span className="text-lg font-semibold tabular-nums">
                        {clock(s.starts_at)}–{clock(s.ends_at)}
                    </span>
                    <span className={`rounded-full px-3 py-1 text-sm font-semibold tabular-nums ${STATUS_CHIP[s.status]}`}>
                        {s.status === 'arrived' && s.arrived_at
                            ? t('kiosk.arrivedAt', { time: clock(s.arrived_at) })
                            : t(s.status === 'late' ? 'kiosk.late' : 'kiosk.upcoming')}
                    </span>
                </li>
            ))}
        </ul>
    );
}
