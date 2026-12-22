/**
 * --- DATE UTILS ---
 * Single place for date/time formatting so it stays consistent app-wide and
 * follows the user's preferences:
 *   - `timeFormat` (12h / 24h) toggles AM-PM vs 24-hour clocks.
 *   - `locale` (derived from the UI language) localises month / weekday names.
 * Both are module-level values (not hooks) so the many non-React callers stay
 * simple; PreferencesProvider keeps them in sync and re-renders consumers.
 */

import { INTL_LOCALE, isLanguage, type Language } from '@shared/i18n/translations';

export type TimeFormat = '12h' | '24h';

let timeFormat: TimeFormat = '24h';
let locale = 'en-GB';
let uiLanguage: Language = 'en';

export function setTimeFormatPreference(format: TimeFormat) {
  timeFormat = format;
}

export function setLocalePreference(language: string) {
  uiLanguage = isLanguage(language) ? language : 'en';
  locale = INTL_LOCALE[uiLanguage];
}

/** The UI language PreferencesProvider last set — for formatters that aren't hooks (hours, sizes). */
export function getUiLanguage(): Language {
  return uiLanguage;
}

/** The Intl (BCP 47) locale matching the UI language. */
export function getIntlLocale(): string {
  return locale;
}

const hour12 = () => timeFormat === '12h';

/**
 * Formats an ISO date string into a readable time, honouring the 12h/24h
 * preference. Example: '10:30' or '10:30 AM'.
 */
export function formatTime(isoString: string | null | undefined): string {
  if (!isoString) return '--:--';
  try {
    return new Date(isoString).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit', hour12: hour12() });
  } catch (err) {
    console.error('Invalid date format:', err, isoString);
    return '--:--';
  }
}

/**
 * Like formatTime, but with a caller-chosen fallback for empty values — used in
 * time ranges (e.g. "08:00 – …" for an ongoing shift).
 */
export function formatClock(isoString: string | null | undefined, fallback = '…'): string {
  if (!isoString) return fallback;
  try {
    return new Date(isoString).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit', hour12: hour12() });
  } catch {
    return fallback;
  }
}

/** Wall clock for the header — optional seconds, honours 12h/24h + locale. */
export function formatWallClock(date: Date, withSeconds = false): string {
  return date.toLocaleTimeString(locale, {
    hour: '2-digit',
    minute: '2-digit',
    second: withSeconds ? '2-digit' : undefined,
    hour12: hour12(),
  });
}

/** Short date + time (e.g. "26 Jun, 14:30"), localised + 12h/24h aware. */
export function formatDateTime(isoString: string | null | undefined): string {
  if (!isoString) return '';
  try {
    return new Date(isoString).toLocaleString(locale, {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: hour12(),
    });
  } catch {
    return '';
  }
}

/** "19 Jun" — localised short day + month. */
export function formatDateShort(isoString: string | null | undefined): string {
  if (!isoString) return '';
  try {
    return new Date(isoString).toLocaleDateString(locale, { day: 'numeric', month: 'short' });
  } catch (err) {
    console.error(err);
    return '';
  }
}

/** Localised "Mon, 19 Jun 2026" for a date input's selected-value display. */
export function formatDateLong(isoString: string | null | undefined): string {
  if (!isoString) return '';
  try {
    return new Date(isoString).toLocaleDateString(locale, {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return '';
  }
}

/** Localised "Fri, 11 Dec" — weekday + date without the year (near-term dates). */
export function formatWeekdayShort(isoString: string | null | undefined): string {
  if (!isoString) return '';
  try {
    return new Date(isoString).toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short' });
  } catch {
    return '';
  }
}

/**
 * Localised "3 January 2027" / "3. ledna 2027" — a date inside a sentence
 * (no weekday: Czech "ne" for Sunday reads as "not").
 */
export function formatDateInText(isoString: string | null | undefined): string {
  if (!isoString) return '';
  try {
    return new Date(isoString).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' });
  } catch {
    return '';
  }
}

/** All-digit local date in the UI language: "22. 12. 2026" / "22/12/2026" / "22.12.2026" (export stamps). */
export function formatDateNumeric(date: Date): string {
  return date.toLocaleDateString(locale);
}

/** "3. 2. 2027" (Czech / Slovak) / "3 Feb 2027" — a date-only "YYYY-MM-DD" (validity dates). */
export function formatDayNumeric(day: string | null | undefined): string {
  if (!day) return '';
  const d = new Date(`${day.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(d.getTime())) return '';
  return locale === 'cs-CZ' || locale === 'sk-SK'
    ? `${d.getDate()}. ${d.getMonth() + 1}. ${d.getFullYear()}`
    : d.toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' });
}

/** Localised "Tuesday 3 November" / "úterý 3. listopadu" — the dashboard greeting's date line.
 *  Full month: short forms read badly in some languages (uk "лист." = "letter"). */
export function formatWeekdayDate(date: Date): string {
  return date.toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' });
}

/** Localised short month for a Date (e.g. "Jun" / "čvn"). */
export function monthShort(date: Date): string {
  return date.toLocaleDateString(locale, { month: 'short' });
}

/**
 * `YYYY-MM` for an ISO instant in the *local* timezone — the month the user
 * actually sees the shift on. Use this to bucket shifts by month instead of the
 * UTC string prefix, which mis-files shifts near midnight (e.g. 01:56 on Jul 1
 * local is 23:56 Jun 30 UTC).
 */
export function monthKey(isoString: string): string {
  const d = new Date(isoString);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/** Localised full month for a Date (e.g. "June" / "červen"). */
export function monthLong(date: Date): string {
  return date.toLocaleDateString(locale, { month: 'long' });
}

/** Localised short weekday for a Date (e.g. "Mon" / "po"). */
export function weekdayShort(date: Date): string {
  return date.toLocaleDateString(locale, { weekday: 'short' });
}

/** Seven localised short weekday labels, Monday-first (for weekday charts). */
export function weekdayShortLabels(): string[] {
  // 2024-01-01 is a Monday; walk seven days for stable Mon-first labels.
  return Array.from({ length: 7 }, (_, i) => weekdayShort(new Date(2024, 0, 1 + i)));
}

/** Full weekday name for a JS day-of-week number (0 = Sunday … 6 = Saturday). */
export function weekdayLong(dayOfWeek: number): string {
  // 7 Jan 2024 was a Sunday, so adding the day number lands on that weekday.
  return new Date(2024, 0, 7 + dayOfWeek).toLocaleDateString(locale, { weekday: 'long' });
}
