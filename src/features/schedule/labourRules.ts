import {
    DPC_MAX_AVG_WEEKLY_HOURS,
    DPP_MAX_HOURS_PER_YEAR,
    MAX_SHIFT_HOURS,
    OVERTIME_MAX_PER_WEEK,
    OVERTIME_MAX_PER_YEAR,
    rotaNoticeDays,
    type ContractType,
} from '@shared/labourLaw';
import { isoWeekKey, plannedShiftHours } from './rotaCost';

/**
 * --- LABOUR-LAW RULES (zákoník práce) ON THE ROTA ---
 * Warnings for the planner, never blocks (owner's rule; see docs/labour-law.md).
 * Next to the rest rules in ./restRules.ts:
 *   • § 83 — a shift longer than 12 h (net of breaks, like the timesheets);
 *   • § 75 — DPP: at most 300 h in a calendar year (worked so far + planned to 31 Dec);
 *   • § 76 — DPČ: at most 20 h a week on average;
 *   • § 93 — HPP overtime: more than 8 h in a week, more than 150 h in the year;
 *   • § 84 / § 74(2) — the rota notice period (publishing late, editing a published shift).
 *
 * Pure functions: the page hands in the planned shifts, the hours already
 * clocked this year (RPC member_hours_ytd, by ISO week), each member's contract
 * type and weekly hours. Hours are net (breaks deducted: 30 min per started
 * 6 h, `calculateNetHours`), and an all-day mark counts weekly hours / 5 — the
 * same rules as the rota cost (./rotaCost.ts).
 */

/** DPP: warn from this share of the 300 h year. */
export const DPP_WARN_RATIO = 0.9;

const DAY = 86_400_000;
const WEEK = 7 * DAY;
const EPS = 1e-9;
const round1 = (n: number) => Math.round(n * 10) / 10;

export type LabourIssue =
    /** § 83: this shift's net hours are above 12. Serious. */
    | { kind: 'long-shift'; hours: number }
    /** § 75 row note: the year's DPP hours (worked + planned) reach 90 % of 300. */
    | { kind: 'dpp-near'; total: number }
    /** § 75 row note: the year's DPP hours go over 300. Serious. */
    | { kind: 'dpp-over'; total: number; over: number }
    /** § 75 on a shift: with this shift the year's DPP hours are over 300 (`total` = running total). Serious. */
    | { kind: 'dpp-crossed'; total: number }
    /** § 76: DPČ average weekly hours above 20 over `weeks` weeks. */
    | { kind: 'dpc-average'; average: number; weeks: number }
    /** § 93(2): planned overtime in an ISO week above 8 h (row note, and on the shifts past the 8 h). */
    | { kind: 'overtime-week'; week: string; overtime: number }
    /** § 93(2): the year's overtime (worked + planned) above 150 h. */
    | { kind: 'overtime-year'; total: number };

/** Rose (a hard limit is broken) vs amber (getting close / needs the employee's agreement). */
export const isSerious = (i: LabourIssue): boolean => i.kind === 'long-shift' || i.kind === 'dpp-over' || i.kind === 'dpp-crossed';

export interface LabourShift {
    id: string;
    user_id: string;
    starts_at: string;
    ends_at: string;
    all_day: boolean;
}

/** Clocked net hours of one member in one ISO week (`week_start` = that Monday, local `YYYY-MM-DD`). */
export interface WorkedWeek {
    user_id: string;
    week_start: string;
    hours: number;
}

export interface LabourContext {
    /** "Now" in ms: planned shifts from here on count as still to come; earlier ones were (or should have been) clocked. */
    now: number;
    /** The calendar year the DPP limit and the yearly overtime are judged in (the visible month's year). */
    year: number;
    /** Exclusive end (ms) of the visible month — the DPČ average runs up to here. */
    periodEnd: number;
    /** ISO weeks of the visible month (`YYYY-Www`) — weekly overtime is judged on these. */
    weeks: ReadonlySet<string>;
    contractOf: (userId: string) => ContractType;
    weeklyOf: (userId: string) => number;
    /** Hours clocked in `year`, by member and ISO week. */
    worked: readonly WorkedWeek[];
}

export interface LabourResult {
    /** Issues landing on one planned shift (rings the cell). */
    byShift: Map<string, LabourIssue[]>;
    /** Issues about a member as a whole (the row badge). */
    byPerson: Map<string, LabourIssue[]>;
}

const localMidnight = (ymd: string) => {
    const [y, m, d] = ymd.split('-').map(Number);
    return new Date(y, m - 1, d).getTime();
};

const push = <K, V>(map: Map<K, V[]>, key: K, value: V) => map.set(key, [...(map.get(key) ?? []), value]);

/** Every labour-law issue in a set of planned shifts (pass each shift once). */
export function labourIssues(shifts: readonly LabourShift[], ctx: LabourContext): LabourResult {
    const byShift = new Map<string, LabourIssue[]>();
    const byPerson = new Map<string, LabourIssue[]>();
    const yearStart = new Date(ctx.year, 0, 1).getTime();
    const yearEnd = new Date(ctx.year + 1, 0, 1).getTime();

    // § 83 — every contract type (since 2024 the working-time limits apply to dohody too, § 77(2)).
    for (const s of shifts) {
        if (s.all_day) continue;
        const h = plannedShiftHours(s);
        if (h > MAX_SHIFT_HOURS + EPS) push(byShift, s.id, { kind: 'long-shift', hours: round1(h) });
    }

    const byUser = new Map<string, LabourShift[]>();
    for (const s of shifts) push(byUser, s.user_id, s);
    const workedByUser = new Map<string, WorkedWeek[]>();
    for (const w of ctx.worked) push(workedByUser, w.user_id, w);
    const users = new Set([...byUser.keys(), ...workedByUser.keys()]);

    for (const userId of users) {
        const type = ctx.contractOf(userId);
        const weekly = ctx.weeklyOf(userId);
        const hoursOf = (s: LabourShift) => plannedShiftHours(s, weekly);
        const mine = [...(byUser.get(userId) ?? [])].sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at));
        const worked = workedByUser.get(userId) ?? [];
        const workedTotal = worked.reduce((sum, w) => sum + w.hours, 0);
        // Still to come this year: planned shifts from now on (earlier ones are in `worked`).
        const ahead = mine.filter((s) => {
            const t = Date.parse(s.starts_at);
            return t >= ctx.now && t >= yearStart && t < yearEnd;
        });

        if (type === 'dpp') {
            // § 75: worked so far + everything planned to 31 Dec.
            let running = workedTotal;
            for (const s of ahead) {
                running += hoursOf(s);
                if (running > DPP_MAX_HOURS_PER_YEAR + EPS) push(byShift, s.id, { kind: 'dpp-crossed', total: round1(running) });
            }
            if (running > DPP_MAX_HOURS_PER_YEAR + EPS) {
                push(byPerson, userId, { kind: 'dpp-over', total: round1(running), over: round1(running - DPP_MAX_HOURS_PER_YEAR) });
            } else if (running >= DPP_MAX_HOURS_PER_YEAR * DPP_WARN_RATIO - EPS) {
                push(byPerson, userId, { kind: 'dpp-near', total: round1(running) });
            }
            continue;
        }

        if (type === 'dpc') {
            // § 76(2)–(3): the limit is an average over the whole agreement (at most
            // 52 weeks). Shiftella doesn't know when an agreement started, so it
            // averages over the calendar year so far: from the first week the person
            // worked or is planned this year (not from 1 Jan, which would dilute a
            // newcomer's hours) up to the end of the visible month, counting the
            // hours clocked so far plus the shifts planned from now to that month's
            // end. A calendar year is ≈ 52 weeks, so this stays inside the cap.
            const firstWorked = worked.length ? Math.min(...worked.map((w) => localMidnight(w.week_start))) : Infinity;
            const firstPlanned = ahead.length ? Date.parse(ahead[0].starts_at) : Infinity;
            const start = Math.max(yearStart, Math.min(firstWorked, firstPlanned));
            if (!Number.isFinite(start)) continue;
            const end = Math.min(yearEnd, Math.max(ctx.periodEnd, ctx.now));
            const total = workedTotal + ahead.filter((s) => Date.parse(s.starts_at) < ctx.periodEnd).reduce((sum, s) => sum + hoursOf(s), 0);
            const weeks = Math.max(1, (end - start) / WEEK);
            const average = total / weeks;
            if (average > DPC_MAX_AVG_WEEKLY_HOURS + EPS) push(byPerson, userId, { kind: 'dpc-average', average: round1(average), weeks: Math.round(weeks) });
            continue;
        }

        // HPP — § 93(2). Overtime = planned net hours in an ISO week above the
        // member's weekly hours (the rota-cost rule).
        // Weekly: the visible month's weeks, from the rota alone.
        const perWeek = new Map<string, LabourShift[]>();
        for (const s of mine) {
            const week = isoWeekKey(new Date(s.starts_at));
            if (ctx.weeks.has(week)) push(perWeek, week, s);
        }
        for (const [week, list] of [...perWeek].sort(([a], [b]) => a.localeCompare(b))) {
            const total = list.reduce((sum, s) => sum + hoursOf(s), 0);
            const overtime = total - weekly;
            if (overtime <= OVERTIME_MAX_PER_WEEK + EPS) continue;
            const issue: LabourIssue = { kind: 'overtime-week', week, overtime: round1(overtime) };
            push(byPerson, userId, issue);
            // The shifts that push the week past the 8 h.
            let running = 0;
            for (const s of list) {
                running += hoursOf(s);
                if (running > weekly + OVERTIME_MAX_PER_WEEK + EPS) push(byShift, s.id, issue);
            }
        }
        // Yearly: per ISO week of the year, clocked hours (past) + planned hours (from now on).
        const yearWeeks = new Map<string, number>();
        for (const w of worked) {
            const key = isoWeekKey(new Date(localMidnight(w.week_start)));
            yearWeeks.set(key, (yearWeeks.get(key) ?? 0) + w.hours);
        }
        for (const s of ahead) {
            const key = isoWeekKey(new Date(s.starts_at));
            yearWeeks.set(key, (yearWeeks.get(key) ?? 0) + hoursOf(s));
        }
        const yearOvertime = [...yearWeeks.values()].reduce((sum, h) => sum + Math.max(0, h - weekly), 0);
        if (yearOvertime > OVERTIME_MAX_PER_YEAR + EPS) push(byPerson, userId, { kind: 'overtime-year', total: round1(yearOvertime) });
    }

    return { byShift, byPerson };
}

/**
 * The issues a not-yet-saved shift would land on itself (the day editor, before
 * saving): long shift, crossing the DPP year, pushing a week past 8 h of
 * overtime. `others` should not hold the shift it replaces.
 */
export function labourIssuesFor(candidate: Omit<LabourShift, 'id'>, others: readonly LabourShift[], ctx: LabourContext): LabourIssue[] {
    const probe = { ...candidate, id: '__candidate__' };
    const mine = others.filter((s) => s.user_id === candidate.user_id);
    const worked = ctx.worked.filter((w) => w.user_id === candidate.user_id);
    // The probe's own week is judged too, even outside the visible month.
    const weeks = new Set([...ctx.weeks, isoWeekKey(new Date(candidate.starts_at))]);
    return labourIssues([...mine, probe], { ...ctx, worked, weeks }).byShift.get(probe.id) ?? [];
}

// ---------------------------------------------------------------------------
// Rota notice (§ 84; § 74(2) for DPP / DPČ)
// ---------------------------------------------------------------------------

/**
 * The notice a shift starting at `startsAt` misses when announced (or changed)
 * at `now`: the required days, or null when it is in time or already started.
 */
export function noticeShortfall(startsAt: string, now: number, type: ContractType, workingTimeAccount = false): number | null {
    const start = Date.parse(startsAt);
    if (start < now) return null;
    const days = rotaNoticeDays(type, { workingTimeAccount });
    return start - now < days * DAY ? days : null;
}

export interface LateDraft {
    user_id: string;
    /** Notice days this member's contract asks for. */
    days: number;
    count: number;
}

/**
 * Drafts that publishing now would announce too late, grouped by member
 * (in the order of their first late shift).
 */
export function lateDrafts(
    drafts: readonly Pick<LabourShift, 'user_id' | 'starts_at'>[],
    now: number,
    contractOf: (userId: string) => ContractType,
    workingTimeAccount = false,
): LateDraft[] {
    const out = new Map<string, LateDraft>();
    for (const s of [...drafts].sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at))) {
        const days = noticeShortfall(s.starts_at, now, contractOf(s.user_id), workingTimeAccount);
        if (days === null) continue;
        const prev = out.get(s.user_id);
        out.set(s.user_id, { user_id: s.user_id, days, count: (prev?.count ?? 0) + 1 });
    }
    return [...out.values()];
}
