import { describe, expect, it } from 'vitest';
import {
    agreementHoursMissing,
    agreementVacationHours,
    AGREEMENT_VACATION_MIN_WORKED_HOURS,
    CONTRACT_TYPES,
    DPC_MAX_AVG_WEEKLY_HOURS,
    DPP_MAX_HOURS_PER_YEAR,
    INSURANCE_THRESHOLDS,
    isAgreement,
    isContractType,
    MAX_SHIFT_HOURS,
    OVERTIME_MAX_PER_WEEK,
    OVERTIME_MAX_PER_YEAR,
    rotaNoticeDays,
    thresholdsFor,
} from './labourLaw';

describe('labourLaw', () => {
    it('knows the three contract types', () => {
        expect(CONTRACT_TYPES).toEqual(['hpp', 'dpp', 'dpc']);
        expect(isContractType('dpc')).toBe(true);
        expect(isContractType('DPC')).toBe(false);
        expect(isContractType(null)).toBe(false);
        expect(isAgreement('hpp')).toBe(false);
        expect(isAgreement('dpp')).toBe(true);
        expect(isAgreement('dpc')).toBe(true);
    });

    it('has the 2026 hour limits', () => {
        expect(DPP_MAX_HOURS_PER_YEAR).toBe(300);
        expect(DPC_MAX_AVG_WEEKLY_HOURS).toBe(20);
        expect(MAX_SHIFT_HOURS).toBe(12);
        expect(OVERTIME_MAX_PER_WEEK).toBe(8);
        expect(OVERTIME_MAX_PER_YEAR).toBe(150);
        expect(AGREEMENT_VACATION_MIN_WORKED_HOURS).toBe(80);
    });

    it('rota notice: 14 days, 7 with konto pracovní doby, 3 for DPP / DPČ', () => {
        expect(rotaNoticeDays('hpp')).toBe(14);
        expect(rotaNoticeDays('hpp', { workingTimeAccount: true })).toBe(7);
        expect(rotaNoticeDays('dpp')).toBe(3);
        expect(rotaNoticeDays('dpc', { workingTimeAccount: true })).toBe(3);
    });

    it('insurance thresholds by year, falling back to the nearest known year', () => {
        expect(thresholdsFor(2026)).toEqual({ dppMonthly: 12_000, dpcMonthly: 4_500, year: 2026 });
        expect(thresholdsFor(2025)).toEqual({ dppMonthly: 11_500, dpcMonthly: 4_500, year: 2025 });
        const latest = Math.max(...Object.keys(INSURANCE_THRESHOLDS).map(Number));
        expect(thresholdsFor(latest + 3).year).toBe(latest);
        expect(thresholdsFor(1999).year).toBe(Math.min(...Object.keys(INSURANCE_THRESHOLDS).map(Number)));
    });

    // Same cases as the local-DB check of _agreement_vacation_hours (migration 20261215140000).
    it('DPP / DPČ vacation: nothing below 80 h, then 1/52 of weeks × 20 h per whole 20 h, rounded up', () => {
        const cases: [number, number, number][] = [
            [0, 4, 0],
            [79.99, 4, 0],
            [80, 4, 7], // 4 × 80 / 52 = 6.15 → 7
            [99.9, 4, 7], // still 4 whole 20 h blocks
            [100, 4, 8], // 5 × 80 / 52 = 7.69 → 8
            [105, 4, 8],
            [300, 4, 24], // DPP yearly cap: 15 × 80 / 52 = 23.08 → 24
            [1040, 4, 80], // a full fictitious year = exactly 4 × 20 h
            [2000, 4, 80], // never more than a year
            [100, 5, 10],
            [1040, 5, 100],
            [200, 0, 0],
        ];
        for (const [worked, weeks, expected] of cases) expect(agreementVacationHours(worked, weeks), `${worked} h, ${weeks} wk`).toBe(expected);
    });

    it('hours missing to the 80 h threshold', () => {
        expect(agreementHoursMissing(46)).toBe(34);
        expect(agreementHoursMissing(79.75)).toBe(0.25);
        expect(agreementHoursMissing(80)).toBe(0);
        expect(agreementHoursMissing(120)).toBe(0);
    });
});
