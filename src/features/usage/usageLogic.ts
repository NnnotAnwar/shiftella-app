/**
 * --- APP OPEN COUNT (logic) ---
 * The app only counts opens; the numbers are viewed in the owner's own
 * dashboard (anwar-os) through the `usage-export` edge function.
 */

export const USAGE_PLATFORMS = ['android', 'ios', 'web'] as const;
export type UsagePlatform = (typeof USAGE_PLATFORMS)[number];

/** At least `gapMs` since the last counted open (or none yet). */
export function isNewOpen(lastAt: number | null, now: number, gapMs: number): boolean {
    return lastAt === null || now - lastAt >= gapMs;
}
