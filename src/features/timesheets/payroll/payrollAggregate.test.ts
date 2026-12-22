import { describe, it, expect } from 'vitest';
import { thresholdsFor, type ContractType } from '@shared/labourLaw';
import {
    buildPayrollReport,
    clipAbsence,
    countDays,
    holidayRangeOf,
    overtimeWeeksOf,
    payrollDataFrom,
    splitShiftHours,
    type PayrollShift,
    type PayrollTimeOff,
    type PayrollWage,
} from './payrollAggregate';
import { buildMoneyS3Xml } from './moneyS3Xml';
import { buildPayrollFile, payrollCsv, rowNotes } from './payrollExport';

// Local-time helpers so the tests hold in any runner timezone.
const at = (y: number, m: number, d: number, h = 0, min = 0) => new Date(y, m - 1, d, h, min).toISOString();
const shift = (start: string, end: string | null, user_id = 'u1'): PayrollShift => ({ user_id, started_at: start, ended_at: end });
const leave = (p: Partial<PayrollTimeOff>): PayrollTimeOff => ({
    user_id: 'u1',
    kind: 'vacation',
    starts_on: '2026-11-02',
    ends_on: '2026-11-02',
    hours: 8,
    status: 'approved',
    ...p,
});

// 2026: 28 Oct (Wed), 17 Nov (Tue), 24–26 Dec (Thu–Sat).
const HOLIDAYS = new Set(['2026-10-28', '2026-11-17', '2026-12-24', '2026-12-25', '2026-12-26']);
const PEOPLE = [{ id: 'u1', name: 'Anna Nováková', personalNumber: '0001' }];

const report = (shifts: PayrollShift[], timeOff: PayrollTimeOff[] = [], month = '2026-11') =>
    buildPayrollReport({ month, people: PEOPLE, shifts, timeOff, holidays: HOLIDAYS });

describe('splitShiftHours', () => {
    it('cuts a night shift at 22:00, midnight and 06:00', () => {
        // Fri 6 Nov 20:00 → Sat 7 Nov 04:00
        const s = splitShiftHours(new Date(2026, 10, 6, 20).getTime(), new Date(2026, 10, 7, 4).getTime(), HOLIDAYS);
        expect(s.night).toBe(6);
        expect(s.weekend).toBe(4);
        expect(s.holiday).toBe(0);
    });

    it('counts early morning before 06:00 as night', () => {
        const s = splitShiftHours(new Date(2026, 10, 4, 4).getTime(), new Date(2026, 10, 4, 10).getTime(), HOLIDAYS);
        expect(s.night).toBe(2);
    });
});

describe('buildPayrollReport — worked hours', () => {
    it('plain weekday: net of the 30-min break, no surcharges', () => {
        const [r] = report([shift(at(2026, 11, 4, 8), at(2026, 11, 4, 16))]).rows;
        expect(r.workedHours).toBe(7.5);
        expect(r.breakHours).toBe(0.5);
        expect(r.grossHours).toBe(8);
        expect([r.holidayHours, r.weekendHours, r.nightHours]).toEqual([0, 0, 0]);
        expect(r.daysWorked).toBe(1);
    });

    it('scales the night / weekend parts by the net/gross ratio', () => {
        // 8 h gross → 7.5 net, ratio 0.9375: night 6 h → 5.63, Saturday 4 h → 3.75
        const [r] = report([shift(at(2026, 11, 6, 20), at(2026, 11, 7, 4))]).rows;
        expect(r.workedHours).toBe(7.5);
        expect(r.nightHours).toBe(5.63);
        expect(r.weekendHours).toBe(3.75);
    });

    it('public holiday on a weekday: holiday hours + Money "Svátky" day', () => {
        const [r] = report([shift(at(2026, 11, 17, 10), at(2026, 11, 17, 14))]).rows;
        expect(r.holidayHours).toBe(4);
        expect(r.holidayWorkdayDays).toBe(1);
        expect(r.holidayWorkdayHours).toBe(4);
        expect(r.regularDays).toBe(0);
    });

    it('a holiday on Saturday counts as both holiday and weekend, but not a workday holiday', () => {
        const [r] = report([shift(at(2026, 12, 26, 8), at(2026, 12, 26, 12))], [], '2026-12').rows;
        expect(r.holidayHours).toBe(4);
        expect(r.weekendHours).toBe(4);
        expect(r.holidayWorkdayDays).toBe(0);
    });

    it('a night shift running into a holiday splits at midnight', () => {
        // Mon 16 Nov 22:00 → Tue 17 Nov (holiday) 06:00, ratio 0.9375
        const [r] = report([shift(at(2026, 11, 16, 22), at(2026, 11, 17, 6))]).rows;
        expect(r.nightHours).toBe(7.5);
        expect(r.holidayHours).toBe(5.63);
        expect(r.daysWorked).toBe(1);
        expect(r.regularDays).toBe(1);
        expect(r.holidayWorkdayDays).toBe(1);
    });

    it('belongs to the month the shift started in; open shifts are only counted', () => {
        const rows = report([
            shift(at(2026, 10, 31, 22), at(2026, 11, 1, 6)), // October
            shift(at(2026, 11, 30, 22), at(2026, 12, 1, 6)), // November
            shift(at(2026, 11, 20, 8), null), // still running
        ]).rows;
        expect(rows).toHaveLength(1);
        expect(rows[0].shiftCount).toBe(1);
        expect(rows[0].workedHours).toBe(7.5);
        expect(rows[0].openShifts).toBe(1);
    });

    it('leaves out people with nothing in the month, includes wages only when given', () => {
        const r = buildPayrollReport({
            month: '2026-11',
            people: [...PEOPLE, { id: 'u2', name: 'Bob' }],
            shifts: [shift(at(2026, 11, 4, 8), at(2026, 11, 4, 12))],
            timeOff: [],
            holidays: HOLIDAYS,
            wages: new Map([['u1', { rate: 180, currency: 'CZK' }]]),
        });
        expect(r.rows.map((x) => x.personId)).toEqual(['u1']);
        expect(r.rows[0].rate).toBe(180);
        expect(report([shift(at(2026, 11, 4, 8), at(2026, 11, 4, 12))]).rows[0].rate).toBeNull();
    });
});

describe('absences', () => {
    it('counts calendar, working and holiday days', () => {
        expect(countDays('2026-11-16', '2026-11-22', HOLIDAYS)).toEqual({ calendar: 7, work: 4, holidayWork: 1 });
    });

    it('a week of vacation inside the month keeps its hours', () => {
        const r = report([], [leave({ starts_on: '2026-11-02', ends_on: '2026-11-06', hours: 40 })]);
        expect(r.rows[0].absenceHours.vacation).toBe(40);
        expect(r.rows[0].absences[0]).toMatchObject({ calendarDays: 5, workDays: 5, hours: 40 });
        expect(r.kinds).toEqual(['vacation']);
    });

    it('splits a cross-month absence by working days on each side', () => {
        // Thu 29 Oct – Tue 3 Nov: work days 29, 30 Oct + 2, 3 Nov (28 Oct holiday is outside).
        const a = clipAbsence(leave({ kind: 'sick', starts_on: '2026-10-29', ends_on: '2026-11-03', hours: 32 }), '2026-11', HOLIDAYS)!;
        expect(a).toMatchObject({ from: '2026-11-01', to: '2026-11-03', calendarDays: 3, workDays: 2, hours: 16 });
        expect(a.startsOn).toBe('2026-10-29');
    });

    it('notes a public holiday inside an absence', () => {
        const a = clipAbsence(leave({ starts_on: '2026-11-16', ends_on: '2026-11-18', hours: 16 }), '2026-11', HOLIDAYS)!;
        expect(a).toMatchObject({ workDays: 2, holidayWorkDays: 1, hours: 16 });
    });

    it('falls back to calendar days for a weekend-only absence', () => {
        const a = clipAbsence(leave({ kind: 'other', starts_on: '2026-10-31', ends_on: '2026-11-01', hours: 10 }), '2026-11', HOLIDAYS)!;
        expect(a.hours).toBe(5);
    });

    it('ignores pending and declined requests and other months', () => {
        const r = report([], [
            leave({ status: 'pending' }),
            leave({ status: 'declined' }),
            leave({ starts_on: '2026-12-01', ends_on: '2026-12-02' }),
        ]);
        expect(r.rows).toHaveLength(0);
    });

    it('sums by kind in picker order', () => {
        const r = report([], [
            leave({ kind: 'doctor', starts_on: '2026-11-10', ends_on: '2026-11-10', hours: 3 }),
            leave({ kind: 'vacation', starts_on: '2026-11-11', ends_on: '2026-11-11', hours: 8 }),
            leave({ kind: 'doctor', starts_on: '2026-11-12', ends_on: '2026-11-12', hours: 2 }),
        ]);
        expect(r.kinds).toEqual(['vacation', 'doctor']);
        expect(r.rows[0].absenceHours).toEqual({ vacation: 8, doctor: 5 });
        expect(r.rows[0].absenceTotalHours).toBe(13);
    });
});

describe('Money S3 XML', () => {
    const rep = buildPayrollReport({
        month: '2026-11',
        people: [...PEOPLE, { id: 'u2', name: 'Bob <&>', personalNumber: '' }],
        shifts: [
            shift(at(2026, 11, 4, 8), at(2026, 11, 4, 16)),
            shift(at(2026, 11, 17, 10), at(2026, 11, 17, 14)),
            shift(at(2026, 11, 5, 8), at(2026, 11, 5, 12), 'u2'),
        ],
        timeOff: [
            leave({ kind: 'sick', starts_on: '2026-10-29', ends_on: '2026-11-03', hours: 32 }),
            leave({ kind: 'doctor', starts_on: '2026-11-10', ends_on: '2026-11-10', hours: 3 }),
            leave({ kind: 'comp_time', starts_on: '2026-11-12', ends_on: '2026-11-12', hours: 8 }),
        ],
        holidays: HOLIDAYS,
    });
    const { xml, included, missing } = buildMoneyS3Xml(rep);

    it('has one period and pairs by osobní číslo; people without one are reported', () => {
        expect(xml).toContain('<Obdobi>\n    <Mesic>11</Mesic>\n    <Rok>2026</Rok>');
        expect(included).toBe(1);
        expect(missing.map((r) => r.personId)).toEqual(['u2']);
        expect(xml).toContain('<OsobniCislo>0001</OsobniCislo>');
        expect(xml).not.toContain('Bob');
    });

    it('maps absences to Dochazka.xsd codes with real start/end dates', () => {
        expect(xml).toMatch(/<Typ>4<\/Typ>\s*<Zacatek><Datum>2026-10-29<\/Datum><\/Zacatek>\s*<Konec><Datum>2026-11-03<\/Datum><\/Konec>\s*<KalDnu>3<\/KalDnu>\s*<PracDnu>2<\/PracDnu>\s*<PracHodin>16<\/PracHodin>/);
        expect(xml).toMatch(/<Typ>1<\/Typ>[\s\S]*?<Nazev>Lékař<\/Nazev>/);
        expect(xml).not.toContain('<Typ>99</Typ>');
        expect(xml).toContain('not imported, enter by hand: comp_time 2026-11-12..2026-11-12 8 h');
    });

    it('splits work into Odpracováno (without workday holidays) and Svátky', () => {
        expect(xml).toContain('<Odpracovano>\n        <OdpracDnu>1</OdpracDnu>\n        <OdpracHodin>7.5</OdpracHodin>');
        expect(xml).toContain('<Svatky>\n        <OdpracDnu>1</OdpracDnu>\n        <OdpracHodin>4</OdpracHodin>');
        expect(xml).toContain('<SvatkyHodin>4</SvatkyHodin>');
    });

    it('escapes names in the CSV and uses Czech separators', () => {
        const t = (k: string) => k;
        const csv = payrollCsv(rep, t as never, false, true);
        expect(csv.startsWith('﻿')).toBe(true);
        // personal no.; name; contract; days; worked; overtime; holiday; Sat/Sun; night; breaks
        expect(csv).toContain('0001;Anna Nováková;contract.short.hpp;2;11,5;0;4;0;0;0,5');
        expect(csv).toContain(';Bob <&>;');
    });

    it('never sends overtime as PrescasHodin — only as a comment; names carry the contract type', () => {
        const ot = buildPayrollReport({
            month: '2026-11',
            people: PEOPLE,
            // Mon 2 – Fri 6 Nov, 9 h a day → 42.5 h net, 2.5 h over 40.
            shifts: [2, 3, 4, 5, 6].map((d) => shift(at(2026, 11, d, 8), at(2026, 11, d, 17))),
            timeOff: [],
            holidays: HOLIDAYS,
        });
        const out = buildMoneyS3Xml(ot).xml;
        expect(out).not.toContain('Prescas');
        expect(out).toContain('<!-- Anna Nováková (HPP) -->');
        expect(out).toContain('Shiftella: overtime estimate 2.5 h (weeks from Monday: 2026-11-02 2.5 h)');
        // The schema's element order is unchanged.
        expect(out).toMatch(/<\/OsobniCislo>[\s\S]*<Odpracovano>[\s\S]*<MzdovePriplatky>[\s\S]*<\/Zamestnanec>/);
    });
});

// ---------------------------------------------------------------------------
// Contract types, overtime, agreements, insurance thresholds
// ---------------------------------------------------------------------------

const weekdays = (y: number, m: number, days: number[], from = 8, to = 17, user = 'u1') => days.map((d) => shift(at(y, m, d, from), at(y, m, d, to), user));

describe('overtime weeks (Mon–Sun, counted in the month of the Sunday)', () => {
    it('November 2026: five weeks, from Mon 26 Oct to Sun 29 Nov (30 Nov counts in December)', () => {
        expect(overtimeWeeksOf('2026-11')).toEqual({
            mondays: ['2026-10-26', '2026-11-02', '2026-11-09', '2026-11-16', '2026-11-23'],
            from: '2026-10-26',
            to: '2026-11-29',
        });
    });

    it('December 2026: from Mon 30 Nov to Sun 27 Dec; 28–31 Dec go to January', () => {
        const w = overtimeWeeksOf('2026-12');
        expect(w.mondays).toEqual(['2026-11-30', '2026-12-07', '2026-12-14', '2026-12-21']);
        expect(w.to).toBe('2026-12-27');
        expect(overtimeWeeksOf('2027-01').mondays[0]).toBe('2026-12-28');
        expect(payrollDataFrom('2027-01')).toEqual({ weeksFrom: '2026-12-28', yearFrom: '2027-01-01' });
    });

    it('HPP: worked net hours above the weekly hours', () => {
        // 5 × 9 h → 5 × 8.5 net = 42.5 h in the week of 2 Nov.
        const [r] = report(weekdays(2026, 11, [2, 3, 4, 5, 6])).rows;
        expect(r.overtimeHours).toBe(2.5);
        expect(r.overtimeWeeks).toEqual([{ monday: '2026-11-02', worked: 42.5, limit: 40, over: 2.5 }]);
    });

    it("uses the person's weekly hours and flags a week over 8 h (§ 93)", () => {
        const r = buildPayrollReport({
            month: '2026-11',
            people: PEOPLE,
            shifts: weekdays(2026, 11, [2, 3, 4, 5, 6]),
            timeOff: [],
            holidays: HOLIDAYS,
            weeklyHours: () => 30,
        }).rows[0];
        expect(r.overtimeHours).toBe(12.5);
        expect(rowNotes(r, (k, p) => `${k} ${JSON.stringify(p)}`)).toEqual(['payroll.flagOvertimeWeek {"limit":8,"weeks":"2026-11-02"}']);
    });

    it('approved absences in the week lower its limit; pending ones do not', () => {
        // Vacation Mon 2 Nov (8 h) + Tue–Fri 9 h shifts = 34 h worked vs 40 − 8 = 32.
        const shifts = weekdays(2026, 11, [3, 4, 5, 6]);
        expect(report(shifts, [leave({ starts_on: '2026-11-02', ends_on: '2026-11-02', hours: 8 })]).rows[0].overtimeHours).toBe(2);
        expect(report(shifts, [leave({ starts_on: '2026-11-02', ends_on: '2026-11-02', hours: 8, status: 'pending' })]).rows[0].overtimeHours).toBe(0);
    });

    it('a week straddling two months counts in the month its Sunday is in', () => {
        // Mon 26 – Fri 30 Oct, 42.5 h: the week ends Sun 1 Nov → November's overtime, not October's.
        const october = weekdays(2026, 10, [26, 27, 28, 29, 30]);
        expect(report(october, [], '2026-10').rows[0].overtimeHours).toBe(0);
        const nov = report(october).rows;
        expect(nov).toHaveLength(1); // no November shift, but the week's overtime shows
        expect(nov[0]).toMatchObject({ workedHours: 0, overtimeHours: 2.5 });
        // Mon 30 Nov – Fri 4 Dec ends Sun 6 Dec → December.
        const late = weekdays(2026, 11, [30]).concat(weekdays(2026, 12, [1, 2, 3, 4]));
        expect(report(late).rows[0].overtimeHours).toBe(0);
        expect(report(late, [], '2026-12').rows[0].overtimeHours).toBe(2.5);
    });

    it('home office / business trip lower the limit only on days nobody clocked', () => {
        // Home office Mon–Fri 2–6 Nov (40 h), and the person clocks 8–16 (7.5 h net) every day:
        // 37.5 h is a normal week, not 37.5 h of overtime (the limit used to drop to 0).
        const clocked = weekdays(2026, 11, [2, 3, 4, 5, 6], 8, 16);
        const ho = leave({ kind: 'home_office', starts_on: '2026-11-02', ends_on: '2026-11-06', hours: 40 });
        expect(report(clocked, [ho]).rows[0].overtimeHours).toBe(0);
        // Clocked only Mon–Tue (15 h net): Wed–Fri (24 h) still lower the limit → 40 − 24 = 16, no overtime.
        expect(report(weekdays(2026, 11, [2, 3], 8, 16), [ho]).rows[0].overtimeHours).toBe(0);
        // …but working long on the clocked days still shows: Mon–Tue 2 × 10 h (19 h net) vs 16 → 3 h.
        expect(report(weekdays(2026, 11, [2, 3], 8, 18), [ho]).rows[0].overtimeHours).toBe(3);
        // A business trip day with a clocked 10 h shift: 9.5 h net vs 40 → no overtime either.
        const trip = leave({ kind: 'business_trip', starts_on: '2026-11-02', ends_on: '2026-11-02', hours: 8 });
        expect(report(weekdays(2026, 11, [2], 8, 18), [trip]).rows[0].overtimeHours).toBe(0);
    });

    it('open shifts are not overtime', () => {
        const shifts = [...weekdays(2026, 11, [2, 3, 4, 5]), shift(at(2026, 11, 6, 8), null)];
        expect(report(shifts).rows[0].overtimeHours).toBe(0);
    });
});

describe('contract types and agreements', () => {
    const people = [
        { id: 'h', name: 'Zdeněk HPP' },
        { id: 'p', name: 'Adam DPP' },
        { id: 'c', name: 'Bára DPČ' },
    ];
    const contracts = new Map<string, ContractType>([
        ['p', 'dpp'],
        ['c', 'dpc'],
    ]);
    const build = (shifts: PayrollShift[], extra: Partial<Parameters<typeof buildPayrollReport>[0]> = {}) =>
        buildPayrollReport({ month: '2026-11', people, shifts, timeOff: [], holidays: HOLIDAYS, contracts, ...extra });
    /** `n` 8-hour (7.5 h net) shifts on weekdays from 5 Jan 2026 on, one a day. */
    const year = (n: number, user: string) => {
        const out: PayrollShift[] = [];
        for (let d = new Date(2026, 0, 5); out.length < n; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) {
            if (d.getDay() === 0 || d.getDay() === 6) continue;
            out.push(shift(at(d.getFullYear(), d.getMonth() + 1, d.getDate(), 8), at(d.getFullYear(), d.getMonth() + 1, d.getDate(), 16), user));
        }
        return out;
    };

    it('groups HPP → DPP → DPČ and fills the type; no overtime for agreements', () => {
        const r = build([shift(at(2026, 11, 4, 8), at(2026, 11, 4, 18), 'h'), ...weekdays(2026, 11, [2, 3, 4, 5, 6], 8, 18, 'p'), shift(at(2026, 11, 4, 8), at(2026, 11, 4, 12), 'c')]);
        expect(r.rows.map((x) => [x.name, x.contractType])).toEqual([
            ['Zdeněk HPP', 'hpp'],
            ['Adam DPP', 'dpp'],
            ['Bára DPČ', 'dpc'],
        ]);
        expect(r.rows[0]).toMatchObject({ overtimeHours: 0, ytdHours: null, avgWeeklyHours: null, limitFlag: null });
        expect(r.rows[1]).toMatchObject({ overtimeHours: null, overtimeWeeks: [] });
    });

    it('DPP: hours since 1 January up to the month end; ≥ 90 % of 300 h is "near", over 300 "over"', () => {
        // 36 × 7.5 = 270 h (Jan–Mar) + one November shift; a December and a 2025 shift don't count.
        const base = [
            ...year(36, 'p'),
            shift(at(2026, 11, 4, 8), at(2026, 11, 4, 16), 'p'),
            shift(at(2026, 12, 2, 8), at(2026, 12, 2, 16), 'p'),
            shift(at(2025, 12, 1, 8), at(2025, 12, 1, 16), 'p'),
        ];
        const near = build(base).rows.find((x) => x.personId === 'p')!;
        expect(near).toMatchObject({ ytdHours: 277.5, limitFlag: 'near', workedHours: 7.5 });
        expect(build([...year(4, 'p'), shift(at(2026, 11, 4, 8), at(2026, 11, 4, 16), 'p')]).rows[0].limitFlag).toBeNull();
        const over = build([...year(40, 'p'), shift(at(2026, 11, 4, 8), at(2026, 11, 4, 16), 'p')]).rows[0];
        expect(over).toMatchObject({ ytdHours: 307.5, limitFlag: 'over' });
        const t = (k: string, p?: Record<string, string | number>) => `${k} ${JSON.stringify(p)}`;
        expect(rowNotes(over, t, (n) => String(n).replace('.', ','))).toEqual(['payroll.flagDppOver {"hours":"307,5","limit":300}']);
    });

    it("DPČ: the month's average per week (hours × 7 / days) against 20 h", () => {
        // November has 30 days → 30 / 7 weeks. 12 shifts × 7.5 = 90 h → 21 h a week → over.
        const days = [2, 3, 4, 5, 6, 9, 10, 11, 12, 13, 16, 18];
        const over = build(weekdays(2026, 11, days, 8, 16, 'c')).rows[0];
        expect(over).toMatchObject({ workedHours: 90, avgWeeklyHours: 21, limitFlag: 'over' });
        expect(over.ytdHours).toBe(90);
        // 11 × 7.5 = 82.5 h → 19.25 h a week → near (≥ 18).
        expect(build(weekdays(2026, 11, days.slice(1), 8, 16, 'c')).rows[0]).toMatchObject({ avgWeeklyHours: 19.25, limitFlag: 'near' });
        // 8 × 7.5 = 60 h → 14 h a week → fine.
        expect(build(weekdays(2026, 11, days.slice(4), 8, 16, 'c')).rows[0].limitFlag).toBeNull();
    });
});

describe('insurance thresholds (estimated base pay vs the month threshold)', () => {
    const people = [
        { id: 'h', name: 'A HPP' },
        { id: 'p', name: 'B DPP' },
        { id: 'c', name: 'C DPČ' },
    ];
    const contracts = new Map<string, ContractType>([
        ['p', 'dpp'],
        ['c', 'dpc'],
    ]);
    const rates = (rate: number, currency = 'CZK') =>
        new Map<string, PayrollWage>([
            ['h', { rate, currency }],
            ['p', { rate, currency }],
            ['c', { rate, currency }],
        ]);
    /** `n` 8 h shifts (7.5 h net) for everyone in November. */
    const month = (n: number) => ['h', 'p', 'c'].flatMap((u) => weekdays(2026, 11, [2, 3, 4, 5, 6, 9, 10, 11, 12, 13].slice(0, n), 8, 16, u));
    const build = (n: number, wages: ReadonlyMap<string, PayrollWage> | null, m = '2026-11') =>
        buildPayrollReport({ month: m, people, shifts: month(n), timeOff: [], holidays: HOLIDAYS, contracts, wages });

    it('2026: DPP from 12 000 Kč, DPČ from 4 500 Kč (reaching the threshold counts)', () => {
        // 8 shifts × 7.5 h × 200 Kč = 12 000 Kč.
        const [h, p, c] = build(8, rates(200)).rows;
        expect(h).toMatchObject({ estimatedGross: 12000, insuranceThreshold: null, insured: null });
        expect(p).toMatchObject({ estimatedGross: 12000, insuranceThreshold: 12000, insured: true });
        expect(c).toMatchObject({ insuranceThreshold: 4500, insured: true });
        // 7 shifts → 10 500 Kč: DPP under, DPČ over.
        const [, p2, c2] = build(7, rates(200)).rows;
        expect([p2.insured, c2.insured]).toEqual([false, true]);
        // 3 shifts × 7.5 × 200 = 4 500 → DPČ exactly at the threshold.
        expect(build(3, rates(200)).rows[2]).toMatchObject({ estimatedGross: 4500, insured: true });
        expect(build(2, rates(200)).rows[2].insured).toBe(false);
    });

    it('skips the check without a rate or for another currency', () => {
        expect(build(8, null).rows[1]).toMatchObject({ estimatedGross: null, insuranceThreshold: null, insured: null });
        expect(build(8, rates(10, 'EUR')).rows[1]).toMatchObject({ estimatedGross: 600, insured: null });
    });

    it('a year missing from the table uses the latest known one', () => {
        const shifts = weekdays(2027, 3, [1, 2, 3, 4, 5, 8, 9, 10], 8, 16, 'p');
        const r = buildPayrollReport({ month: '2027-03', people, shifts, timeOff: [], holidays: HOLIDAYS, contracts, wages: rates(200) });
        expect(r.rows[0]).toMatchObject({ insuranceThreshold: thresholdsFor(2026).dppMonthly, insured: true });
    });

    it('the CSV shows gross pay and the insurance answer only with wages', () => {
        const rep = build(8, rates(200));
        const t = (k: string, p?: Record<string, string | number>) => (p ? `${k}(${Object.values(p).join('|')})` : k);
        const withPay = payrollCsv(rep, t as never, true, true).split('\r\n');
        expect(withPay[0]).toContain('payroll.colNotes;payroll.colRate;payroll.colCurrency;payroll.colGross;payroll.colInsurance');
        const dpp = withPay.find((l) => l.includes('B DPP'))!;
        expect(dpp).toContain(';contract.short.dpp;');
        expect(dpp).toContain(';payroll.flagInsured(12\u00a0000);200;CZK;12000;payroll.insuredYes(12\u00a0000)');
        expect(withPay.find((l) => l.includes('overview.total'))).toMatch(/;CZK;36000;$/);
        const noPay = payrollCsv(rep, t as never, false, true);
        expect(noPay).not.toContain('colGross');
        expect(noPay).not.toContain('insuredYes');
    });

    it('the Excel has the notes, the contract column and the insurance column', async () => {
        const XLSX = await import('xlsx');
        const t = (k: string) => k;
        const { file } = await buildPayrollFile('excel', build(8, rates(200)), t as never, { showWages: true, czech: true });
        const ws = XLSX.read(file.base64!, { type: 'base64' }).Sheets['payroll.sheetSummary'];
        const rows = XLSX.utils.sheet_to_json<string[]>(ws, { header: 1 });
        expect(rows.slice(1, 5).map((r) => r[0])).toEqual(['payroll.legend', 'payroll.noteOvertime', 'payroll.noteAgreements', 'payroll.noteGross']);
        const header = rows.find((r) => r[0] === 'payroll.colPersonalNumber')!;
        const dpp = rows.find((r) => r[1] === 'B DPP')!;
        expect(dpp[header.indexOf('payroll.colContract')]).toBe('contract.short.dpp');
        expect(dpp[header.indexOf('payroll.colInsurance')]).toBe('payroll.insuredYes');
        expect(dpp[header.indexOf('payroll.colGross')]).toBe(12000);
    });
});

describe('holiday range (night shifts past the month end)', () => {
    it('reaches the day after the month even with no shifts or absences', () => {
        expect(holidayRangeOf('2026-12', [], [])).toEqual({ from: payrollDataFrom('2026-12').weeksFrom, to: '2027-01-01' });
        expect(holidayRangeOf('2026-04', [], []).to).toBe('2026-05-01');
    });

    it('covers the latest shift end and absence end', () => {
        const r = holidayRangeOf('2026-12', [leave({ starts_on: '2026-11-20', ends_on: '2027-01-08' })], [shift(at(2026, 12, 31, 22), at(2027, 1, 2, 6))]);
        expect(r).toEqual({ from: '2026-11-20', to: '2027-01-08' });
        expect(holidayRangeOf('2026-12', [], [shift(at(2026, 12, 31, 22), at(2027, 1, 2, 6))]).to).toBe('2027-01-02');
    });

    it('31 Dec 22:00 → 1 Jan 06:00 gets its New Year hours', () => {
        const night = shift(at(2026, 12, 31, 22), at(2027, 1, 1, 6));
        const { to } = holidayRangeOf('2026-12', [], [night]);
        // Holidays as the modal loads them: the DB rows inside [from, to].
        const all = ['2026-12-24', '2026-12-25', '2026-12-26', '2027-01-01'];
        const holidays = new Set(all.filter((d) => d <= to));
        const [r] = buildPayrollReport({ month: '2026-12', people: PEOPLE, shifts: [night], timeOff: [], holidays }).rows;
        // 8 h gross, 7.5 net: the 6 h after midnight are New Year's Day, scaled by 7.5 / 8.
        expect(r.holidayHours).toBe(5.63);
        expect(r.nightHours).toBe(7.5);
    });
});
