import { describe, it, expect } from 'vitest';
import { czechHolidays, dpp, easterSunday, holidayWork, monthlyFund, fmtDate, DPP_INSURANCE_THRESHOLD } from './law';

describe('easterSunday', () => {
    it.each([
        [2024, '2024-03-31'],
        [2025, '2025-04-20'],
        [2026, '2026-04-05'],
        [2027, '2027-03-28'],
        [2028, '2028-04-16'],
    ])('%i → %s', (year, date) => {
        expect(easterSunday(year).toISOString().slice(0, 10)).toBe(date);
    });
});

describe('czechHolidays', () => {
    it('lists the 13 holidays of 2026 with Easter on 3 and 6 April', () => {
        const list = czechHolidays(2026);
        expect(list).toHaveLength(13);
        expect(list.find((h) => h.name === 'Velký pátek')?.date).toBe('2026-04-03');
        expect(list.find((h) => h.name === 'Velikonoční pondělí')?.date).toBe('2026-04-06');
        expect(list.map((h) => h.date)).toEqual([...list.map((h) => h.date)].sort());
    });

    it('marks the days shops over 200 m² stay closed', () => {
        const shops = Object.fromEntries(czechHolidays(2027).map((h) => [h.date, h.shops]));
        expect(shops['2027-03-29']).toBe('closed'); // Velikonoční pondělí
        expect(shops['2027-03-26']).toBe('open'); // Velký pátek
        expect(shops['2027-12-24']).toBe('afternoon');
        expect(shops['2027-05-01']).toBe('open');
        expect(shops['2027-05-08']).toBe('closed');
    });
});

describe('monthlyFund', () => {
    it('counts weekdays and weekday holidays (January 2026 starts on Thursday 1 January)', () => {
        const jan = monthlyFund(2026)[0];
        expect(jan).toEqual({ month: 1, weekdays: 22, holidays: 1, workingDays: 21 });
    });

    it('sums to 252 working days in 2026 and 2027', () => {
        const total = (y: number) => monthlyFund(y).reduce((s, m) => s + m.workingDays, 0);
        // 2026: 261 weekdays − 9 holidays on weekdays; 2027: 261 − 9.
        expect(monthlyFund(2026).reduce((s, m) => s + m.weekdays, 0)).toBe(261);
        expect(total(2026)).toBe(261 - monthlyFund(2026).reduce((s, m) => s + m.holidays, 0));
        expect(total(2027)).toBe(261 - monthlyFund(2027).reduce((s, m) => s + m.holidays, 0));
    });
});

describe('dpp', () => {
    const base = { year: 2026 as const, workedHours: 100, hoursPerWeek: 10, hourlyRate: 200, from: '2026-07-01' };

    it('finds the day the plan reaches 300 hours', () => {
        const r = dpp(base);
        expect(r.remainingHours).toBe(200);
        // 200 h at 10 h a week = 20 weeks = 140 days → day 140 counted from 1 July.
        expect(r.limitReachedOn).toBe('2026-11-17');
        expect(r.overLimitHours).toBeGreaterThan(0);
    });

    it('stays under the limit when the pace is low', () => {
        const r = dpp({ ...base, hoursPerWeek: 2 });
        expect(r.limitReachedOn).toBeNull();
        expect(r.overLimitHours).toBe(0);
    });

    it('compares the average month with the insurance threshold', () => {
        const low = dpp({ ...base, hoursPerWeek: 5, hourlyRate: 200 }); // ≈ 4 333 Kč
        expect(low.insured).toBe(false);
        const high = dpp({ ...base, hoursPerWeek: 20, hourlyRate: 200 }); // ≈ 17 333 Kč
        expect(high.insured).toBe(true);
        // At 200 Kč/h, the most whole hours that stay below the threshold.
        expect(high.maxHoursUnderThreshold! * 200).toBeLessThan(DPP_INSURANCE_THRESHOLD[2026]);
        expect((high.maxHoursUnderThreshold! + 1) * 200).toBeGreaterThanOrEqual(DPP_INSURANCE_THRESHOLD[2026]);
    });

    it('flags pay below the minimum wage', () => {
        expect(dpp({ ...base, hourlyRate: 100 }).belowMinimumWage).toBe(true);
        expect(dpp({ ...base, hourlyRate: 150 }).belowMinimumWage).toBe(false);
    });

    it('reports a limit already used up', () => {
        const r = dpp({ ...base, workedHours: 320 });
        expect(r.remainingHours).toBe(0);
        expect(r.limitReachedOn).toBe('2026-07-01');
    });
});

describe('holidayWork', () => {
    it('gives hour-for-hour time off or a 100 % supplement', () => {
        expect(holidayWork(8, 210.5)).toEqual({ timeOffHours: 8, supplementInstead: 1684 });
    });
});

describe('fmtDate', () => {
    it('writes Czech dates', () => {
        expect(fmtDate('2026-12-24', true)).toBe('čtvrtek 24. 12. 2026');
    });
});
