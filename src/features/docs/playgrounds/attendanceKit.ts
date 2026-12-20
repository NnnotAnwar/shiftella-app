import type { Language } from '@shared/i18n/translations';
import { formatClock } from '@shared/utils/date';

/**
 * --- ATTENDANCE PLAYGROUNDS: shared bits (clock-in, kiosk, my hours) ---
 * The sample café (the demo's "Kavárna U Mostu"), its locations,
 * a local-time builder and the simulated clock's copy. Times are built in the
 * reader's own time zone, so 07:55 reads as 07:55 everywhere; nothing here ever
 * looks at the real current time.
 */

export const ORG: Record<Language, string> = { cs: 'Kavárna U Mostu', en: 'U Mostu Café', sk: 'Kaviareň U Mostu', uk: 'Кав’ярня U Mostu' };

export type LocId = 'karlin' | 'vinohrady';
export const LOCATIONS: { id: LocId; name: string }[] = [
    { id: 'karlin', name: 'Karlín' },
    { id: 'vinohrady', name: 'Vinohrady' },
];
export const locName = (id: LocId) => LOCATIONS.find((l) => l.id === id)!.name;

export const MIN = 60_000;
export const HOUR = 60 * MIN;

/** Local wall-clock time → epoch ms (month is 1-based: at(2026, 12, 14, 7, 55)). */
export const at = (y: number, mo: number, d: number, h = 0, mi = 0) => new Date(y, mo - 1, d, h, mi).getTime();
export const iso = (ms: number) => new Date(ms).toISOString();
/** "07:55" in the reader's 12/24 h format, like the app. */
export const clock = (ms: number) => formatClock(iso(ms));

export const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k] ?? ''));

/** "15 min" / "4 h" for a clock step. */
export const stepLabel = (min: number) => (min < 60 ? `${min} min` : `${min / 60} h`);

/** Copy for the simulated clock row (each playground draws it). */
export const SIM: Record<Language, { title: string; advance: string }> = {
    cs: { title: 'Simulovaný čas', advance: 'Posunout čas o {step}' },
    en: { title: 'Simulated time', advance: 'Move the clock by {step}' },
    sk: { title: 'Simulovaný čas', advance: 'Posunúť čas o {step}' },
    uk: { title: 'Змодельований час', advance: 'Перевести годинник на {step}' },
};
