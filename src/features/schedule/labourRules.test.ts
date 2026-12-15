import { describe, expect, it } from 'vitest';
import type { ContractType } from '@shared/labourLaw';
import { isSerious, labourIssues, labourIssuesFor, lateDrafts, noticeShortfall, type LabourContext, type LabourShift, type WorkedWeek } from './labourRules';
import { isoWeekKey, monthWeeks } from './rotaCost';

const at = (date: string, hm: string) => new Date(`${date}T${hm}:00`).toISOString();
let n = 0;
const shift = (user: string, date: string, start: string, end: string, endDate = date): LabourShift => ({
    id: `s${++n}`,
    user_id: user,
    starts_at: at(date, start),
    ends_at: at(endDate, end),
    all_day: false,
});

const NOW = new Date(2026, 11, 15, 9, 0).getTime(); // Tue 15 Dec 2026, 09:00

const ctx = (over: Partial<LabourContext> & { types?: Record<string, ContractType>; weekly?: Record<string, number> } = {}): LabourContext => ({
    now: NOW,
    year: 2026,
    periodEnd: new Date(2027, 0, 1).getTime(),
    weeks: monthWeeks('2026-12'),
    contractOf: (id) => over.types?.[id] ?? 'hpp',
    weeklyOf: (id) => over.weekly?.[id] ?? 40,
    worked: [],
    ...over,
});

/** `weeks` Mondays from 5 Jan 2026 with `hours` each. */
const workedWeeks = (user: string, weeks: number, hours: number, from = new Date(2026, 0, 5)): WorkedWeek[] =>
    Array.from({ length: weeks }, (_, i) => {
        const d = new Date(from.getFullYear(), from.getMonth(), from.getDate() + 7 * i);
        return { user_id: user, week_start: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, hours };
    });

describe('labourIssues — § 83 shift length', () => {
    it('flags a shift over 12 net hours, for every contract type', () => {
        const long = shift('a', '2026-12-18', '07:00', '21:00'); // 14 h gross → 13 h net
        const exact = shift('b', '2026-12-18', '08:00', '20:00'); // 12 h gross → 11 h net
        const dpp = shift('c', '2026-12-19', '06:00', '20:00');
        const res = labourIssues([long, exact, dpp], ctx({ types: { c: 'dpp' } }));
        expect(res.byShift.get(long.id)).toEqual([{ kind: 'long-shift', hours: 13 }]);
        expect(res.byShift.get(exact.id)).toBeUndefined();
        expect(res.byShift.get(dpp.id)?.[0]).toEqual({ kind: 'long-shift', hours: 13 });
        expect(isSerious({ kind: 'long-shift', hours: 13 })).toBe(true);
    });

    it('ignores all-day marks', () => {
        const allDay = { id: 'x', user_id: 'a', starts_at: new Date(2026, 11, 18).toISOString(), ends_at: new Date(2026, 11, 19).toISOString(), all_day: true };
        expect(labourIssues([allDay], ctx()).byShift.size).toBe(0);
    });
});

describe('labourIssues — § 75 DPP 300 h a year', () => {
    const types = { k: 'dpp' as const };

    it('warns from 90 % (worked + planned to 31 Dec)', () => {
        const worked = workedWeeks('k', 40, 6.5); // 260 h
        const planned = [shift('k', '2026-12-17', '09:00', '17:00'), shift('k', '2026-12-18', '09:00', '17:00')]; // 2 × 7.5 h
        const res = labourIssues(planned, ctx({ types, worked }));
        expect(res.byPerson.get('k')).toEqual([{ kind: 'dpp-near', total: 275 }]);
        expect(res.byShift.size).toBe(0);
    });

    it('stays quiet below 90 % and counts only shifts from now on', () => {
        const worked = workedWeeks('k', 40, 6); // 240 h
        const past = shift('k', '2026-12-14', '09:00', '17:00'); // before NOW: already in `worked`
        const res = labourIssues([past, shift('k', '2026-12-17', '09:00', '17:00')], ctx({ types, worked }));
        expect(res.byPerson.get('k')).toBeUndefined();
    });

    it('goes rose over 300 h and marks the shifts past the limit', () => {
        const worked = workedWeeks('k', 40, 7.25); // 290 h
        const a = shift('k', '2026-12-17', '09:00', '17:00'); // 297.5
        const b = shift('k', '2026-12-18', '09:00', '17:00'); // 305
        const c = shift('k', '2026-12-19', '09:00', '17:00'); // 312.5
        const res = labourIssues([c, a, b], ctx({ types, worked }));
        expect(res.byPerson.get('k')).toEqual([{ kind: 'dpp-over', total: 312.5, over: 12.5 }]);
        expect(res.byShift.get(a.id)).toBeUndefined();
        expect(res.byShift.get(b.id)).toEqual([{ kind: 'dpp-crossed', total: 305 }]);
        expect(res.byShift.get(c.id)).toEqual([{ kind: 'dpp-crossed', total: 312.5 }]);
    });

    it("ignores next year's shifts", () => {
        const worked = workedWeeks('k', 40, 7.25);
        const res = labourIssues([shift('k', '2027-01-04', '09:00', '21:00')], ctx({ types, worked }));
        expect(res.byPerson.get('k')).toEqual([{ kind: 'dpp-near', total: 290 }]);
    });

    it('has no overtime', () => {
        const week = ['14', '15', '16', '17', '18', '19'].map((d) => shift('k', `2026-12-${d}`, '08:00', '18:00'));
        const res = labourIssues(week, ctx({ types }));
        expect(res.byPerson.get('k')?.some((i) => i.kind.startsWith('overtime'))).toBeFalsy();
    });
});

describe('labourIssues — § 76 DPČ 20 h a week on average', () => {
    const types = { v: 'dpc' as const };

    it('averages from the first worked week to the end of the visible month', () => {
        // 1 Jun → 1 Jan 2027 = 30.4 weeks; 29 × 22 h worked + 2 planned 7.5 h shifts.
        const worked = workedWeeks('v', 29, 22, new Date(2026, 5, 1));
        const planned = [shift('v', '2026-12-17', '09:00', '17:00'), shift('v', '2026-12-18', '09:00', '17:00')];
        const res = labourIssues(planned, ctx({ types, worked }));
        const issue = res.byPerson.get('v')?.[0];
        expect(issue?.kind).toBe('dpc-average');
        expect(issue && 'average' in issue && issue.average).toBeCloseTo((29 * 22 + 15) / ((new Date(2027, 0, 1).getTime() - new Date(2026, 5, 1).getTime()) / (7 * 86_400_000)), 1);
    });

    it('stays quiet at or under 20 h', () => {
        const worked = workedWeeks('v', 48, 18);
        expect(labourIssues([], ctx({ types, worked })).byPerson.size).toBe(0);
    });

    it('counts planned shifts only up to the end of the visible month', () => {
        // Newcomer, nothing worked yet: 30 h planned in the visible month's last week, more after it.
        const planned = [
            ...['21', '22', '23', '24'].map((d) => shift('v', `2026-12-${d}`, '09:00', '17:00')),
            shift('v', '2027-01-04', '09:00', '17:00'),
        ];
        const res = labourIssues(planned, ctx({ types, periodEnd: new Date(2026, 11, 28).getTime() }));
        // 30 h over the minimum of one week.
        expect(res.byPerson.get('v')).toEqual([{ kind: 'dpc-average', average: 30, weeks: 1 }]);
    });
});

describe('labourIssues — § 93 overtime (HPP)', () => {
    it('warns about a week with more than 8 h overtime and marks the shifts past it', () => {
        // Mon–Sat 08:00–18:00 = 6 × 9.5 h = 57 h vs 40 → 17 h overtime.
        const week = ['14', '15', '16', '17', '18', '19'].map((d) => shift('h', `2026-12-${d}`, '08:00', '18:00'));
        const res = labourIssues(week, ctx());
        const wk = isoWeekKey(new Date(2026, 11, 14));
        expect(res.byPerson.get('h')).toEqual([{ kind: 'overtime-week', week: wk, overtime: 17 }]);
        // Running: 9.5, 19, 28.5, 38, 47.5, 57 → only the 6th passes 48.
        expect(week.map((s) => res.byShift.has(s.id))).toEqual([false, false, false, false, false, true]);
    });

    it('allows up to 8 h and uses the member’s own weekly hours', () => {
        const week = ['14', '15', '16', '17', '18'].map((d) => shift('h', `2026-12-${d}`, '08:00', '18:00')); // 47.5 h
        expect(labourIssues(week, ctx()).byPerson.size).toBe(0);
        const part = labourIssues(week, ctx({ weekly: { h: 30 } }));
        expect(part.byPerson.get('h')?.[0]).toMatchObject({ kind: 'overtime-week', overtime: 17.5 });
    });

    it('notes more than 150 h of overtime in the year (worked + planned)', () => {
        const worked = workedWeeks('h', 48, 43.5); // 48 × 3.5 = 168 h overtime
        const res = labourIssues([], ctx({ worked }));
        expect(res.byPerson.get('h')).toEqual([{ kind: 'overtime-year', total: 168 }]);
    });

    it('adds planned hours to the current week before judging it', () => {
        // 40 h clocked in the current week already + 7.5 h planned → 7.5 h overtime that week.
        const worked = [...workedWeeks('h', 48, 43), { user_id: 'h', week_start: '2026-12-14', hours: 40 }];
        const res = labourIssues([shift('h', '2026-12-17', '09:00', '17:00')], ctx({ worked }));
        // 144 + 7.5 = 151.5
        expect(res.byPerson.get('h')).toEqual([{ kind: 'overtime-year', total: 151.5 }]);
    });

    it('skips DPP and DPČ', () => {
        const worked = workedWeeks('h', 48, 43.5);
        expect(labourIssues([], ctx({ worked, types: { h: 'dpc' } })).byPerson.get('h')?.[0]?.kind).toBe('dpc-average');
    });
});

describe('labourIssuesFor (day editor)', () => {
    it('reports the candidate’s own issues', () => {
        const others = ['14', '15', '16', '17', '18'].map((d) => shift('h', `2026-12-${d}`, '08:00', '18:00')); // 47.5 h
        const issues = labourIssuesFor({ user_id: 'h', starts_at: at('2026-12-19', '07:00'), ends_at: at('2026-12-19', '21:00'), all_day: false }, others, ctx());
        expect(issues.map((i) => i.kind).sort()).toEqual(['long-shift', 'overtime-week']);
    });

    it('is empty for a harmless shift', () => {
        expect(labourIssuesFor({ user_id: 'h', starts_at: at('2026-12-19', '09:00'), ends_at: at('2026-12-19', '17:00'), all_day: false }, [], ctx())).toEqual([]);
    });
});

describe('rota notice', () => {
    it('needs 14 days for HPP, 7 with konto, 3 for dohody', () => {
        const in5 = new Date(NOW + 5 * 86_400_000).toISOString();
        expect(noticeShortfall(in5, NOW, 'hpp')).toBe(14);
        expect(noticeShortfall(in5, NOW, 'hpp', true)).toBe(7);
        expect(noticeShortfall(in5, NOW, 'dpp')).toBeNull();
        expect(noticeShortfall(new Date(NOW + 2 * 86_400_000).toISOString(), NOW, 'dpc')).toBe(3);
        expect(noticeShortfall(new Date(NOW + 15 * 86_400_000).toISOString(), NOW, 'hpp')).toBeNull();
        expect(noticeShortfall(new Date(NOW - 3_600_000).toISOString(), NOW, 'hpp')).toBeNull(); // already started
    });

    it('groups late drafts by member', () => {
        const drafts = [
            { user_id: 'a', starts_at: new Date(NOW + 10 * 86_400_000).toISOString() },
            { user_id: 'k', starts_at: new Date(NOW + 2 * 86_400_000).toISOString() },
            { user_id: 'a', starts_at: new Date(NOW + 1 * 86_400_000).toISOString() },
            { user_id: 'k', starts_at: new Date(NOW + 4 * 86_400_000).toISOString() },
            { user_id: 'b', starts_at: new Date(NOW + 20 * 86_400_000).toISOString() },
        ];
        expect(lateDrafts(drafts, NOW, (id) => (id === 'k' ? 'dpp' : 'hpp'))).toEqual([
            { user_id: 'a', days: 14, count: 2 },
            { user_id: 'k', days: 3, count: 1 },
        ]);
    });
});
