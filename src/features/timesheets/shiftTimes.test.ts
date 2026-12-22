import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { buildShiftDates, defaultAddShiftDate, shiftEditorTimes } from './shiftTimes';

describe('shiftEditorTimes — the shift editor', () => {
    const now = new Date(2026, 11, 22, 10, 0); // 22 Dec 2026, 10:00 local

    it('an empty End keeps a running shift open (never a 24 h shift)', () => {
        const r = shiftEditorTimes('2026-12-22', '08:00', '', now);
        expect(r).toEqual({ ok: true, started_at: new Date(2026, 11, 22, 8, 0).toISOString(), ended_at: null });
    });

    it('a picked end closes the shift', () => {
        const r = shiftEditorTimes('2026-12-22', '08:00', '09:30', now);
        expect(r).toEqual({
            ok: true,
            started_at: new Date(2026, 11, 22, 8, 0).toISOString(),
            ended_at: new Date(2026, 11, 22, 9, 30).toISOString(),
        });
    });

    it('refuses an end more than 5 minutes in the future (e.g. an unintended overnight roll)', () => {
        expect(shiftEditorTimes('2026-12-22', '08:00', '08:00', now)).toEqual({ ok: false, error: 'endInFuture' });
        expect(shiftEditorTimes('2026-12-22', '08:00', '10:06', now)).toEqual({ ok: false, error: 'endInFuture' });
        expect(shiftEditorTimes('2026-12-22', '08:00', '10:05', now).ok).toBe(true);
    });

    it('past shifts, overnight included, are fine', () => {
        const r = shiftEditorTimes('2026-12-20', '22:00', '06:00', now);
        expect(r.ok && r.ended_at).toBe(new Date(2026, 11, 21, 6, 0).toISOString());
    });
});

describe('buildShiftDates — same-day shifts', () => {
    it('returns end after start for a normal shift', () => {
        const { startDate, endDate } = buildShiftDates('2026-01-15', '08:00', '16:00');
        expect(endDate > startDate).toBe(true);
        expect(endDate.getTime() - startDate.getTime()).toBe(8 * 60 * 60 * 1000);
    });

    it('preserves the requested start date', () => {
        const { startDate } = buildShiftDates('2026-03-10', '09:00', '17:00');
        expect(startDate.getFullYear()).toBe(2026);
        expect(startDate.getMonth()).toBe(2); // March is index 2
        expect(startDate.getDate()).toBe(10);
    });

    it('short shift under 1 h is not treated as overnight', () => {
        const { startDate, endDate } = buildShiftDates('2026-01-15', '07:00', '07:30');
        expect(endDate.getTime() - startDate.getTime()).toBe(30 * 60 * 1000);
    });
});

describe('buildShiftDates — overnight shifts', () => {
    it('adds 24 h when end time is before start time', () => {
        const { startDate, endDate } = buildShiftDates('2026-01-15', '22:00', '06:00');
        expect(endDate > startDate).toBe(true);
        expect(endDate.getTime() - startDate.getTime()).toBe(8 * 60 * 60 * 1000);
    });

    it('adds 24 h when end time equals start time (ambiguous → overnight)', () => {
        const { startDate, endDate } = buildShiftDates('2026-01-15', '09:00', '09:00');
        expect(endDate.getTime() - startDate.getTime()).toBe(24 * 60 * 60 * 1000);
    });

    it('handles end one minute before start', () => {
        const { startDate, endDate } = buildShiftDates('2026-01-15', '12:00', '11:59');
        expect(endDate > startDate).toBe(true);
        expect(endDate.getTime() - startDate.getTime()).toBe(23 * 60 * 60 * 1000 + 59 * 60 * 1000);
    });

    it('handles 23:00 → 07:00 cross-midnight', () => {
        const { startDate, endDate } = buildShiftDates('2026-01-15', '23:00', '07:00');
        expect(endDate.getTime() - startDate.getTime()).toBe(8 * 60 * 60 * 1000);
    });

    it('overnight end lands on the next calendar day', () => {
        const { startDate, endDate } = buildShiftDates('2026-01-31', '22:00', '02:00');
        expect(startDate.getDate()).toBe(31);
        expect(endDate.getDate()).toBe(1);   // Feb 1
        expect(endDate.getMonth()).toBe(1);  // February (0-indexed)
    });
});

describe('buildShiftDates — overnight across a DST change (Europe/Prague)', () => {
    const prevTz = process.env.TZ;
    beforeAll(() => {
        process.env.TZ = 'Europe/Prague';
    });
    afterAll(() => {
        process.env.TZ = prevTz;
    });

    it('2026-10-24 22:00 → 06:00 ends at 06:00 wall clock on the 25th (clocks go back that night)', () => {
        const { startDate, endDate } = buildShiftDates('2026-10-24', '22:00', '06:00');
        expect(startDate.toISOString()).toBe('2026-10-24T20:00:00.000Z'); // 22:00 CEST
        expect(endDate.toISOString()).toBe('2026-10-25T05:00:00.000Z'); // 06:00 CET
        expect(endDate.getDate()).toBe(25);
        expect(endDate.getHours()).toBe(6);
        expect(endDate.getMinutes()).toBe(0);
        // 8 h on the wall clock = 9 real hours (the extra hour 02:00–03:00 repeats).
        expect(endDate.getTime() - startDate.getTime()).toBe(9 * 60 * 60 * 1000);
    });

    it('2027-03-27 22:00 → 06:00 ends at 06:00 wall clock (clocks go forward that night)', () => {
        const { startDate, endDate } = buildShiftDates('2027-03-27', '22:00', '06:00');
        expect(endDate.getDate()).toBe(28);
        expect(endDate.getHours()).toBe(6);
        expect(endDate.getTime() - startDate.getTime()).toBe(7 * 60 * 60 * 1000);
    });
});

describe('defaultAddShiftDate', () => {
    it('starts on yesterday before 16:00, so the default 08:00–16:00 is already over', () => {
        expect(defaultAddShiftDate(new Date(2026, 0, 1, 10, 30))).toBe('2025-12-31');
        expect(defaultAddShiftDate(new Date(2026, 2, 1, 15, 59))).toBe('2026-02-28');
    });
    it('starts on today from 16:00', () => {
        expect(defaultAddShiftDate(new Date(2026, 11, 22, 16, 0))).toBe('2026-12-22');
    });
});
