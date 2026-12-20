import { YEARS, type Year } from '@/seo/law';

/** The year whose figures to show first: this one if law.ts covers it, else the nearest. */
export function defaultYear(): Year {
    const now = new Date().getFullYear();
    return (YEARS as readonly number[]).includes(now) ? (now as Year) : now < YEARS[0] ? YEARS[0] : YEARS[YEARS.length - 1];
}
