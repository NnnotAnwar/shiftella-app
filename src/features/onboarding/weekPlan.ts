import { buildShiftDates } from '@features/timesheets/shiftTimes';

/** Pure helpers of the "first week" step (WeekStep): which days, and the rota rows they become. */

const pad = (n: number) => String(n).padStart(2, '0');
const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Next week's seven days, Monday first, as local "YYYY-MM-DD". */
export function nextWeekDays(now: Date): string[] {
    const sinceMonday = (now.getDay() + 6) % 7;
    return Array.from({ length: 7 }, (_, i) => dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - sinceMonday + 7 + i)));
}

/** A "YYYY-MM-DD" key as a local Date (midnight). */
export function dateOfKey(key: string): Date {
    const [y, m, d] = key.split('-').map(Number);
    return new Date(y, m - 1, d);
}

/** One picked cell: who works on which day. */
export const cellKey = (userId: string, day: string) => `${userId}|${day}`;

/** The picked cells as timed shifts; an end at or before the start runs past midnight. */
export function plannedRows(cells: ReadonlySet<string>, start: string, end: string) {
    return [...cells].map((cell) => {
        const [user_id, day] = cell.split('|');
        const { startDate, endDate } = buildShiftDates(day, start, end);
        return { user_id, starts_at: startDate.toISOString(), ends_at: endDate.toISOString(), all_day: false };
    });
}

/** The months ("YYYY-MM") the given drafts start in, in order. */
export function monthsOf(startsAt: readonly string[]): string[] {
    return [...new Set(startsAt.map((iso) => dayKey(new Date(iso)).slice(0, 7)))].sort();
}

/** Local bounds of a "YYYY-MM" month, end exclusive. */
export function monthBounds(month: string): { from: Date; to: Date } {
    const [y, m] = month.split('-').map(Number);
    return { from: new Date(y, m - 1, 1), to: new Date(y, m, 1) };
}

/** "Jana Nováková" → first and last name; one word is the first name. */
export function splitName(full: string): { first_name: string | null; last_name: string | null } {
    const [first, ...rest] = full.trim().split(/\s+/);
    return { first_name: first || null, last_name: rest.join(' ') || null };
}
