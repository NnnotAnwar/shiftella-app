import { INTL_LOCALE, translate, type Language } from '@shared/i18n/translations';

/**
 * Formatting for the Telegram Mini App. Pure: the language comes from the
 * server (the bot's language for this chat), times are Europe/Prague like the
 * bot's, so the Mini App and the chat always agree.
 */

const TZ = 'Europe/Prague';
const LANGS: Language[] = ['cs', 'en', 'sk', 'uk'];

/** Telegram / server language → a UI language (unknown → English). */
export function tgLanguage(code: string | null | undefined): Language {
    const base = (code ?? '').toLowerCase().slice(0, 2);
    return (LANGS as string[]).includes(base) ? (base as Language) : 'en';
}

export function tgTime(iso: string, lang: Language): string {
    return new Date(iso).toLocaleTimeString(INTL_LOCALE[lang], { timeZone: TZ, hour: '2-digit', minute: '2-digit' });
}

/** "po 21. 12." / "Mon 21 Dec". */
export function tgDay(iso: string, lang: Language): string {
    return new Date(iso).toLocaleDateString(INTL_LOCALE[lang], {
        timeZone: TZ,
        weekday: 'short',
        day: 'numeric',
        month: lang === 'en' || lang === 'uk' ? 'short' : 'numeric',
    });
}

/** A calendar day (YYYY-MM-DD, no time zone) as "21. 12." / "21 Dec". */
export function tgDate(day: string, lang: Language): string {
    const [y, m, d] = day.slice(0, 10).split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(INTL_LOCALE[lang], {
        timeZone: 'UTC',
        day: 'numeric',
        month: lang === 'en' || lang === 'uk' ? 'short' : 'numeric',
    });
}

/** "9:00–17:30", or the all-day label. */
export function tgRange(s: { starts_at: string; ends_at: string; all_day?: boolean }, lang: Language, allDay: string): string {
    return s.all_day ? allDay : `${tgTime(s.starts_at, lang)}–${tgTime(s.ends_at, lang)}`;
}

/** "37,5 h" / "37.5 h" / "37,5 год" — the unit in the Mini App's language, never split from the number. */
export function tgHours(h: number, lang: Language): string {
    return `${new Intl.NumberFormat(INTL_LOCALE[lang], { maximumFractionDigits: 1 }).format(h)}\u00a0${translate(lang, 'unit.h')}`;
}

/** "December 2026" in the UI language. */
export function tgMonth(iso: string, lang: Language): string {
    return new Date(iso).toLocaleDateString(INTL_LOCALE[lang], { timeZone: TZ, month: 'long', year: 'numeric' });
}

/** The [from, to) window that covers these shifts (for "Confirm all"). */
export function confirmWindow(shifts: { starts_at: string }[]): { from: string; to: string } | null {
    if (shifts.length === 0) return null;
    const times = shifts.map((s) => new Date(s.starts_at).getTime());
    return { from: new Date(Math.min(...times)).toISOString(), to: new Date(Math.max(...times) + 60_000).toISOString() };
}
