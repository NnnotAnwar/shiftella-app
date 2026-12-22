import type { TranslationKey } from '@shared/i18n/translations';
import type { KioskBoardSection, KioskBoardShift, KioskClockResult, KioskError, KioskMember } from './kioskService';

/**
 * --- KIOSK LOGIC (pure) ---
 * PIN entry rules, the greeting after a clock, error copy and the name search —
 * kept out of the components so they are unit-tested.
 */

export const PIN_MIN = 4;
export const PIN_MAX = 6;
/** Seconds the result / error screen stays before the name grid comes back. */
export const KIOSK_RESET_SECONDS = 5;

type T = (key: TranslationKey, vars?: Record<string, string | number>) => string;

// --- PIN pad --------------------------------------------------------------------------
export type PinKey = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | 'back' | 'clear';

/** The PIN after a key press: digits up to PIN_MAX, back deletes one, clear empties. */
export function pressPinKey(pin: string, key: PinKey): string {
    if (key === 'back') return pin.slice(0, -1);
    if (key === 'clear') return '';
    return pin.length >= PIN_MAX ? pin : pin + key;
}

export function isValidPin(pin: string): boolean {
    return new RegExp(`^[0-9]{${PIN_MIN},${PIN_MAX}}$`).test(pin);
}

/** Easy to guess (1111, 1234, 9876…) — the PIN card warns, never blocks. */
export function isWeakPin(pin: string): boolean {
    if (!isValidPin(pin)) return false;
    const d = [...pin].map(Number);
    const same = d.every((x) => x === d[0]);
    const up = d.every((x, i) => i === 0 || x === (d[i - 1] + 1) % 10);
    const down = d.every((x, i) => i === 0 || x === (d[i - 1] + 9) % 10);
    return same || up || down;
}

// --- Result ---------------------------------------------------------------------------------
/** "8 h 29 min" / "45 min". */
export function formatWorked(minutes: number): string {
    const m = Math.max(0, Math.round(minutes));
    const h = Math.floor(m / 60);
    const rest = m % 60;
    return h > 0 ? `${h} h ${rest} min` : `${rest} min`;
}

export interface KioskGreeting {
    tone: 'in' | 'out';
    title: string;
    detail: string;
}

/**
 * The line the employee reads after a clock:
 *   in  → "Dobrý den, Jana" · "Příchod 08:02"
 *   out → "Na shledanou, Jana" · "Odchod 16:31 · odpracováno 8 h 29 min"
 * `clock` formats an ISO time as HH:MM in the device's time format.
 */
export function kioskGreeting(res: Extract<KioskClockResult, { ok: true }>, t: T, clock: (iso: string) => string): KioskGreeting {
    if (res.action === 'in') {
        return { tone: 'in', title: t('kiosk.hello', { name: res.name }), detail: t('kiosk.clockedIn', { time: clock(res.at) }) };
    }
    const worked = res.worked_minutes ?? Math.round((Date.parse(res.at) - Date.parse(res.started_at)) / 60000);
    return {
        tone: 'out',
        title: t('kiosk.bye', { name: res.name }),
        detail: t('kiosk.clockedOut', { time: clock(res.at), worked: formatWorked(worked) }),
    };
}

/** What the screen says for a refusal. Wrong PIN and "no PIN set" read the same. */
export function kioskErrorText(error: string, t: T, extra: { until?: string | null; started?: string | null; ended?: string | null } = {}): string {
    switch (error as KioskError) {
        case 'wrong_pin':
        case 'not_member':
            return t('kiosk.err.wrongPin');
        case 'locked':
            return extra.until ? t('kiosk.err.lockedUntil', { time: extra.until }) : t('kiosk.err.locked');
        case 'device_locked':
        case 'rate_limited':
            return t('kiosk.err.slowDown');
        case 'too_soon':
            return t('kiosk.err.tooSoon', { time: extra.started ?? '' });
        case 'just_out':
            return t('kiosk.err.justOut', { time: extra.ended ?? '' });
        case 'already_in':
            return t('kiosk.err.alreadyIn');
        case 'offline':
            return t('kiosk.err.offline');
        case 'network_required':
            return t('kiosk.err.network');
        case 'plan':
            return t('kiosk.err.plan');
        case 'unpaired':
            return t('kiosk.err.unpaired');
        case 'invalid':
            return t('kiosk.err.badCode');
        default:
            return t('kiosk.err.generic');
    }
}

// --- Name grid ---------------------------------------------------------------------------
const fold = (s: string) =>
    s
        .normalize('NFD')
        .replace(/\p{Diacritic}/gu, '')
        .toLowerCase()
        .trim();

/** Members whose name contains the query (any word, accents ignored). */
export function filterKioskMembers(members: KioskMember[], query: string): KioskMember[] {
    const q = fold(query);
    if (!q) return members;
    return members.filter((m) => fold(m.name).includes(q));
}

// --- Pairing code ----------------------------------------------------------------------
export const PAIR_CODE_LENGTH = 8;

/** What people type (or the QR link carries) → "ABCD2345": letters + digits, max 8. */
export function normalizePairCode(input: string): string {
    return input
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, '')
        .slice(0, PAIR_CODE_LENGTH);
}

/** "ABCD2345" → "ABCD-2345" (easier to read out and type). */
export function formatPairCode(code: string): string {
    const c = normalizePairCode(code);
    return c.length > 4 ? `${c.slice(0, 4)}-${c.slice(4)}` : c;
}

/** The code from a `?code=` link (the QR), or null. */
export function pairCodeFromSearch(search: string): string | null {
    const raw = new URLSearchParams(search).get('code');
    const c = raw ? normalizePairCode(raw) : '';
    return c.length === PAIR_CODE_LENGTH ? c : null;
}

/** The link the QR carries: <origin>/kiosk?code=ABCD2345. */
export function kioskPairLink(origin: string, code: string): string {
    return `${origin.replace(/\/$/, '')}/kiosk?code=${normalizePairCode(code)}`;
}

/** "/kiosk" (or a sub-path build's ".../kiosk"), with or without a trailing slash. */
const isKioskPath = (path: string) => /\/kiosk\/?$/.test(path);

/**
 * The code from a scanned QR: the pairing link (<origin>/kiosk?code=…, or the
 * demo's …/demo/index.html#/kiosk?code=…) or the bare code (ABCD-2345,
 * ABCD2345). Anything else — another site's QR, a product barcode, free text —
 * is null, so a wrong QR never sends a made-up code to the server.
 */
export function pairCodeFromScan(text: string): string | null {
    const raw = text.trim();
    if (/^[a-z0-9]{4}[-\s]?[a-z0-9]{4}$/i.test(raw)) return normalizePairCode(raw);
    let url: URL;
    try {
        url = new URL(raw);
    } catch {
        return null;
    }
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    if (isKioskPath(url.pathname)) return pairCodeFromSearch(url.search);
    // Hash routing (the browser demo): #/kiosk?code=…
    const hash = url.hash.replace(/^#/, '');
    const q = hash.indexOf('?');
    if (q >= 0 && isKioskPath(hash.slice(0, q))) return pairCodeFromSearch(hash.slice(q));
    return null;
}

/**
 * Where an opened link (Android App Link) goes in the app: https://<host>/kiosk
 * → "/kiosk", with a valid ?code= kept → "/kiosk?code=ABCD2345". Any other
 * host or path → null (left alone).
 */
export function kioskRouteFromLink(link: string, host: string): string | null {
    let url: URL;
    try {
        url = new URL(link);
    } catch {
        return null;
    }
    if (url.protocol !== 'https:' || url.hostname !== host || !/^\/kiosk\/?$/.test(url.pathname)) return null;
    const code = pairCodeFromSearch(url.search);
    return code ? `/kiosk?code=${code}` : '/kiosk';
}

// --- Today tab ----------------------------------------------------------------------------
export interface TodaySection {
    id: string;
    name: string;
    own: boolean;
    /** Today's published rota here, by start time. */
    rows: KioskBoardShift[];
    /** At work here without a rota row here today (walk-ins, swaps). */
    alsoAtWork: { id: string; name: string; since: string }[];
    /** Everybody clocked in here right now. */
    atWork: number;
}

/**
 * The Today tab's sections, like the app's home screen: the tablet's own
 * location first (always shown), then every other location that has a rota
 * or somebody at work today. An older server sends only the own location's
 * `today` (no `locations`) — that becomes the single own section.
 */
export function todaySections(
    board: { today: KioskBoardShift[]; locations?: KioskBoardSection[] },
    own: { id: string; name: string },
): TodaySection[] {
    const sections: KioskBoardSection[] = board.locations ?? [{ id: own.id, name: own.name, own: true, present: [], today: board.today }];
    return sections
        .map((s) => {
            const planned = new Set(s.today.map((r) => r.user_id));
            return {
                id: s.id,
                name: s.name,
                own: s.own,
                rows: s.today,
                alsoAtWork: s.present.filter((p) => !planned.has(p.id)),
                atWork: s.present.length,
            };
        })
        .filter((s) => s.own || s.rows.length > 0 || s.alsoAtWork.length > 0)
        .sort((a, b) => Number(b.own) - Number(a.own));
}

/** Every "does the member still need a PIN?" answer (Home line); saving a PIN invalidates it. */
export const kioskPinNeededKey = ['kiosk-pin-needed'] as const;

/** Router state for /settings that opens the PIN form (Home line → KioskPinCard). */
export const KIOSK_PIN_FOCUS = { kioskPin: true } as const;
