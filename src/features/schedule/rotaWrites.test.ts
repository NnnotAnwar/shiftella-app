import { describe, expect, it } from 'vitest';
import { planCopyMonth, planPatternReplace, type ExistingRow } from './scheduleLogic';
import { restIssues, restIssuesWithin, type RestShift } from './restRules';
import { leaveLocksDay } from './timeOffShared';

/**
 * Rota writes that must survive a rejected insert (quick-fill, copy month),
 * rest rules across month boundaries, and which leave locks a rota day.
 */

const iso = (y: number, m: number, d: number, h = 0, min = 0) => new Date(y, m - 1, d, h, min).toISOString();
const dayRow = (id: string, user: string, y: number, m: number, d: number, loc: string | null = 'L'): ExistingRow => ({
    id,
    user_id: user,
    location_id: loc,
    starts_at: iso(y, m, d),
    ends_at: iso(y, m, d + 1),
    all_day: true,
});
const timed = (id: string, user: string, y: number, m: number, d: number, from: number, to: number, loc: string | null = 'L'): ExistingRow => ({
    id,
    user_id: user,
    location_id: loc,
    starts_at: iso(y, m, d, from),
    ends_at: iso(y, m, d, to),
    all_day: false,
});
const strip = ({ user_id, starts_at, ends_at, all_day }: ExistingRow) => ({ user_id, starts_at, ends_at, all_day });

describe('planPatternReplace (quick-fill without a delete-first window)', () => {
    it('keeps identical days, inserts new ones, removes dropped ones', () => {
        const old = [dayRow('a', 'u', 2026, 7, 1), dayRow('b', 'u', 2026, 7, 2)];
        const next = [strip(dayRow('x', 'u', 2026, 7, 2)), strip(dayRow('y', 'u', 2026, 7, 3))];
        const plan = planPatternReplace(old, next);
        expect(plan.insert).toEqual([next[1]]);
        expect(plan.update).toEqual([]);
        expect(plan.remove).toEqual(['a']);
    });

    it('re-times a row on a day that already holds one instead of inserting an overlap', () => {
        const old = [dayRow('a', 'u', 2026, 7, 1)];
        const next = [strip(timed('x', 'u', 2026, 7, 1, 9, 17))];
        const plan = planPatternReplace(old, next);
        expect(plan.insert).toEqual([]);
        expect(plan.update).toEqual([{ shift: old[0], row: next[0] }]);
        expect(plan.remove).toEqual([]);
    });
});

describe('planCopyMonth', () => {
    // June 2026 → July 2026 (1 June = Monday, 1 July = Wednesday).
    const base = { monthKey: '2026-07', canPlan: () => true, dayLocked: () => false };

    it('copies both parts of a split day', () => {
        const source = [timed('m', 'u', 2026, 6, 10, 8, 12), timed('e', 'u', 2026, 6, 10, 17, 21, 'K')];
        const rows = planCopyMonth({ ...base, source, existing: [] });
        expect(rows).toHaveLength(2);
        expect(rows.map((r) => r.location_id).sort()).toEqual(['K', 'L']);
        // Wednesday of week 1 → Wednesday 8 July.
        expect(rows.every((r) => new Date(r.starts_at).getDate() === 8)).toBe(true);
    });

    it('a night shift copied onto a DST night keeps its wall-clock end', () => {
        // Sat 27 Feb 2027 22:00 → 06:00; copied to Sat 27 Mar 2027 (clocks go forward that night).
        const source = [timed('n', 'u', 2027, 2, 27, 22, 30)];
        const [row] = planCopyMonth({ monthKey: '2027-03', canPlan: () => true, dayLocked: () => false, source, existing: [] });
        expect(new Date(row.starts_at).getDate()).toBe(27);
        expect([new Date(row.ends_at).getDate(), new Date(row.ends_at).getHours()]).toEqual([28, 6]);
    });

    it('skips days on leave that locks the day', () => {
        const source = [dayRow('a', 'u', 2026, 6, 10)];
        expect(planCopyMonth({ ...base, source, existing: [] })).toHaveLength(1);
        expect(planCopyMonth({ ...base, source, existing: [], dayLocked: (_u, d) => d === '2026-07-08' })).toEqual([]);
    });

    it('skips days the member already has their own planning on', () => {
        const source = [dayRow('a', 'u', 2026, 6, 10)];
        const own = timed('own', 'u', 2026, 7, 8, 6, 8);
        expect(planCopyMonth({ ...base, source, existing: [own] })).toEqual([]);
    });

    it('a retry only adds what an earlier copy missed', () => {
        const source = [timed('m', 'u', 2026, 6, 10, 8, 12), timed('e', 'u', 2026, 6, 10, 17, 21, 'K')];
        const first = planCopyMonth({ ...base, source, existing: [] });
        const done: ExistingRow = { id: 'done', ...first.find((r) => r.location_id === 'L')! };
        const retry = planCopyMonth({ ...base, source, existing: [done] });
        expect(retry).toEqual([first.find((r) => r.location_id === 'K')]);
    });

    it('skips a copy that would overlap a night shift from the month before', () => {
        // Wednesday 3 June (week 0) → Wednesday 1 July.
        const source = [timed('w', 'u', 2026, 6, 3, 5, 13)];
        const [row] = planCopyMonth({ ...base, source, existing: [] });
        expect(new Date(row.starts_at).getDate()).toBe(1);
        const night: ExistingRow = { id: 'n', user_id: 'u', location_id: 'L', starts_at: iso(2026, 6, 30, 22), ends_at: iso(2026, 7, 1, 6), all_day: false };
        expect(planCopyMonth({ ...base, source, existing: [], others: [night] })).toEqual([]);
    });

    it('skips members the caller cannot plan for', () => {
        expect(planCopyMonth({ ...base, canPlan: () => false, source: [dayRow('a', 'u', 2026, 6, 10)], existing: [] })).toEqual([]);
    });
});

describe('restIssuesWithin — month boundaries', () => {
    const at = (date: string, hm: string) => new Date(`${date}T${hm}:00`).toISOString();
    const shift = (id: string, date: string, start: string, end: string): RestShift => ({
        id,
        user_id: 'a',
        starts_at: at(date, start),
        ends_at: at(date, end),
        all_day: false,
    });

    it('flags a short rest whose earlier shift is last month, only on the visible shift', () => {
        const close = shift('c', '2026-11-30', '15:00', '23:00');
        const open = shift('o', '2026-12-01', '06:00', '14:00');
        const out = restIssuesWithin([close, open], new Set(['o']));
        expect(out.get('o')).toEqual([{ kind: 'short-rest', hours: 7 }]);
        expect(out.has('c')).toBe(false);
    });

    it("puts a short rest landing next month on this month's earlier shift", () => {
        const close = shift('c', '2026-12-31', '15:00', '23:00');
        const open = shift('o', '2027-01-01', '06:00', '14:00');
        const out = restIssuesWithin([close, open], new Set(['c']));
        expect(out.get('c')).toEqual([{ kind: 'short-rest', hours: 7 }]);
        expect(out.has('o')).toBe(false);
    });

    it('counts a streak that started last month', () => {
        const days = [27, 28, 29, 30, 31].map((d) => dayRow(`n${d}`, 'a', 2026, 10, d)).concat([1, 2].map((d) => dayRow(`d${d}`, 'a', 2026, 11, d)));
        const november = new Set(['d1', 'd2']);
        const out = restIssuesWithin(days, november);
        expect(out.get('d2')).toEqual([{ kind: 'streak', day: 7 }]);
        expect(out.size).toBe(1);
        // The month alone sees only 2 days in a row.
        expect(restIssues(days.filter((s) => november.has(s.id))).size).toBe(0);
    });
});

describe('leaveLocksDay (same rule as clear_shifts_for_time_off)', () => {
    const one = { starts_on: '2026-07-08', ends_on: '2026-07-08' };
    const week = { starts_on: '2026-07-06', ends_on: '2026-07-10' };

    it('whole-day absences lock the rota day', () => {
        expect(leaveLocksDay({ kind: 'vacation', hours_auto: true, ...week })).toBe(true);
        expect(leaveLocksDay({ kind: 'sick', ...one })).toBe(true);
    });

    it('part of one day (own hours) and work elsewhere do not', () => {
        expect(leaveLocksDay({ kind: 'doctor', hours_auto: false, ...one })).toBe(false);
        expect(leaveLocksDay({ kind: 'vacation', hours_auto: false, ...one })).toBe(false);
        expect(leaveLocksDay({ kind: 'home_office', hours_auto: true, ...week })).toBe(false);
        expect(leaveLocksDay({ kind: 'business_trip', ...one })).toBe(false);
    });

    it('own hours over several days still lock them (not "part of one day")', () => {
        expect(leaveLocksDay({ kind: 'vacation', hours_auto: false, ...week })).toBe(true);
    });
});
