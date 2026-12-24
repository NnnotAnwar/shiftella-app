import { reportUnexpected } from '@shared/errors/errorSink';
import { translations, type TranslationKey } from '@shared/i18n/translations';

/**
 * --- USER ERROR ---
 * Turns whatever a failed call threw into a sentence for the person in front of
 * the screen. Raw server / Postgres text ("permission denied for table shifts",
 * "Failed to fetch", "duplicate key value violates…") never reaches the UI: known
 * codes and messages map to translations, a message that is already one of our
 * translations (callers often `throw new Error(t('…'))`) passes through, and
 * anything else becomes `fallback` — the raw text goes to the console instead.
 */

type T = (key: TranslationKey, vars?: Record<string, string | number>) => string;

/** Codes our services throw as `new Error('CODE')` (or SQL `raise exception 'CODE'`). */
const CODES: Record<string, TranslationKey> = {
    SCHEDULE_OVERLAP: 'schedule.overlap',
    ORG_HAS_MEMBERS: 'admin.orgHasMembers',
};

/** Postgres / PostgREST error codes. */
const PG_CODES: Record<string, TranslationKey> = {
    '23P01': 'schedule.overlap', // exclusion constraint = two shifts overlap
    '42501': 'error.permission', // insufficient_privilege
    '23505': 'error.duplicate', // unique_violation
    same_password: 'auth.reset.samePassword', // Supabase Auth: new password = old one
    PGRST301: 'error.session', // JWT expired / invalid
    PGRST303: 'error.session',
};

/** Message patterns, tried in order. */
const PATTERNS: [RegExp, TranslationKey][] = [
    [/already has a manager/i, 'schedule.claimTaken'],
    [/not on your team/i, 'schedule.notYourTeam'],
    [/LOCATION_UNAVAILABLE/, 'shifts.locationUnavailable'],
    [/NO_DELETE_RIGHT/, 'schedule.noDeleteRight'],
    [/OPEN_SHIFT_PAST/, 'open.claimPast'],
    [/MEMBER_HAS_DOCUMENTS/, 'admin.moveHasDocuments'],
    [/LOCATION_HAS_HISTORY/, 'admin.locationMoveHasHistory'],
    [/PLAN_FEATURE/, 'billing.err.PLAN_FEATURE'],
    [/SCHEDULE_OVERLAP|exclusion constraint/i, 'schedule.overlap'],
    [/failed to fetch|networkerror|network request failed|load failed|fetch failed|err_network|err_internet_disconnected/i, 'error.network'],
    [/permission denied|row-level security|insufficient[_ ]privilege|not allowed|forbidden/i, 'error.permission'],
    [/duplicate key|already exists|unique constraint/i, 'error.duplicate'],
    [/jwt (expired|malformed)|invalid jwt|refresh token|session (expired|missing|not found)/i, 'error.session'],
];

/** Pull `message` / `code` out of an Error, a PostgrestError-like object or a string. */
function parts(err: unknown): { message: string; code: string } {
    if (typeof err === 'string') return { message: err, code: '' };
    if (err && typeof err === 'object') {
        const { message, code } = err as { message?: unknown; code?: unknown };
        return { message: typeof message === 'string' ? message : '', code: typeof code === 'string' ? code : '' };
    }
    return { message: '', code: '' };
}

const templateCache = new Map<string, RegExp>();
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** True when `message` is one of the UI strings (any loaded language, `{vars}` filled in). */
export function isTranslatedMessage(message: string): boolean {
    for (const dict of [translations.en, translations.cs, translations.sk, translations.uk]) {
        for (const value of Object.values(dict) as string[]) {
            if (value === message) return true;
            // Templates only; skip ones that are (almost) all placeholder — "{name}" matches anything.
            if (!value.includes('{') || value.replace(/\{\w+\}/g, '').trim().length < 6) continue;
            let re = templateCache.get(value);
            if (!re) {
                re = new RegExp(`^${escape(value).replace(/\\\{\w+\\\}/g, '.+?')}$`, 's');
                templateCache.set(value, re);
            }
            if (re.test(message)) return true;
        }
    }
    return false;
}

/**
 * A readable, translated message for `err`. `fallback` (default "Action
 * failed.") is what an unknown error shows; the raw error is logged and
 * reported (errorSink).
 */
export function userError(err: unknown, t: T, fallback: TranslationKey = 'common.actionFailed'): string {
    const { message, code } = parts(err);
    const trimmed = message.trim();
    if (CODES[trimmed]) return t(CODES[trimmed]);
    if (PG_CODES[code]) return t(PG_CODES[code]);
    if (trimmed && isTranslatedMessage(trimmed)) return trimmed;
    // Plan limits from the DB triggers: "PLAN_LIMIT_MEMBERS: Your plan allows up to 5 members…".
    const limit = /PLAN_LIMIT_(MEMBERS|LOCATIONS)\b(?:\D*(\d+))?/.exec(message);
    if (limit) {
        const max = limit[2] ? Number(limit[2]) : limit[1] === 'MEMBERS' ? 5 : 1;
        return logged(err, t(`billing.err.PLAN_LIMIT_${limit[1] as 'MEMBERS' | 'LOCATIONS'}`, { max }));
    }
    for (const [re, key] of PATTERNS) if (re.test(message)) return logged(err, t(key));
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return logged(err, t('error.network'));
    reportUnexpected(err, 'action');
    return logged(err, t(fallback));
}

function logged(err: unknown, shown: string): string {
    console.error('[userError]', err);
    return shown;
}
