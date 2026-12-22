import { translate, type TranslationKey } from '@shared/i18n/translations';
import { getIntlLocale, getUiLanguage } from './date';

/**
 * --- NUMBER FORMAT ---
 * On-screen numbers in the UI language: "7,5" in cs / sk / uk, "7.5" in en, with
 * the unit words from the dictionaries ("h", "год"). Reads the language the same
 * way the date utils do (module-level, kept in step by PreferencesProvider), so
 * the many callers need no `language` argument. Not for exports: CSV / PDF / XML
 * keep their own fixed formats.
 */

/** Non-breaking space: "7,5 h" never splits across two lines. */
export const NBSP = ' ';

const formatters = new Map<string, Intl.NumberFormat>();

/** `n` with at most `digits` decimals in the UI locale. */
export function fmtDecimal(n: number, digits = 1): string {
    const locale = getIntlLocale();
    const id = `${locale}|${digits}`;
    let f = formatters.get(id);
    if (!f) {
        f = new Intl.NumberFormat(locale, { maximumFractionDigits: digits });
        formatters.set(id, f);
    }
    // -0 would print as "-0".
    const out = f.format(n);
    return out === '-0' ? '0' : out;
}

/** A unit word ('unit.h', 'unit.min', …) in the UI language. */
export function unit(key: TranslationKey): string {
    return translate(getUiLanguage(), key);
}

/** "2,5 MB" / "120 kB" — a file size in the UI locale. */
export function fmtFileSize(bytes?: number | null): string {
    if (!bytes) return '';
    return bytes >= 1024 * 1024 ? `${fmtDecimal(bytes / 1024 / 1024)}${NBSP}MB` : `${Math.max(1, Math.round(bytes / 1024))}${NBSP}kB`;
}
