/**
 * --- TEAM TIME ZONE ---
 * Shiftella teams work in Czech time (every location's timezone is
 * Europe/Prague). The app shows times in the device's own time zone, which is
 * the same for everyone in Czechia — but a phone set to another zone (travel,
 * a manager abroad) sees every shift shifted. These helpers tell when that is
 * the case, so the app can say so instead of silently showing other times.
 */

export const TEAM_TIME_ZONE = 'Europe/Prague';

/** Minutes east of UTC that `timeZone` is at the instant `at` (e.g. Prague in winter = 60). */
export function zoneOffsetMinutes(timeZone: string, at: Date): number {
    const parts = new Intl.DateTimeFormat('en-US', {
        timeZone,
        hourCycle: 'h23',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
    }).formatToParts(at);
    const n = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((p) => p.type === type)?.value ?? 0);
    const wall = Date.UTC(n('year'), n('month') - 1, n('day'), n('hour'), n('minute'), n('second'));
    const instant = Math.floor(at.getTime() / 1000) * 1000;
    return Math.round((wall - instant) / 60000);
}

/** Minutes east of UTC of this device at `at`. */
export function deviceOffsetMinutes(at: Date): number {
    return -at.getTimezoneOffset();
}

/** "UTC+1", "UTC+5:30", "UTC−3", "UTC". */
export function formatUtcOffset(minutes: number): string {
    if (minutes === 0) return 'UTC';
    const sign = minutes > 0 ? '+' : '−';
    const abs = Math.abs(minutes);
    const h = Math.floor(abs / 60);
    const m = abs % 60;
    return `UTC${sign}${h}${m ? `:${String(m).padStart(2, '0')}` : ''}`;
}

/** The device and team offsets when they differ right now, else null. */
export function timeZoneMismatch(at: Date = new Date()): { device: number; team: number } | null {
    let team: number;
    try {
        team = zoneOffsetMinutes(TEAM_TIME_ZONE, at);
    } catch {
        return null; // no time-zone data in this runtime — say nothing
    }
    const device = deviceOffsetMinutes(at);
    return device === team ? null : { device, team };
}
