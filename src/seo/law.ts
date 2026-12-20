/**
 * --- CZECH LABOUR-LAW FIGURES FOR THE PUBLIC TOOLS ---
 * Pure data + maths behind the static SEO pages (/nastroje/, /pruvodce/): the
 * DPP calculator, the holiday / time-off-in-lieu calculator and the
 * "fond pracovní doby" tables. No DOM, no app imports — vite.config.ts imports
 * this file at build time to write the tables straight into the HTML (so search
 * engines read them without JavaScript), and the page scripts reuse it.
 *
 * Every figure names its source. Check them each January (new minimum wage,
 * new average wage → new DPP threshold) and add the next year.
 */

/** Calendar years the tools cover. */
export const YEARS = [2026, 2027] as const;
export type Year = (typeof YEARS)[number];

// --- DPP / DPČ ------------------------------------------------------------------

/** § 75 ZP: at most 300 hours a calendar year with one employer (all DPPs together). */
export const DPP_HOURS_PER_YEAR = 300;

/**
 * Monthly income from DPPs with one employer from which the worker takes part in
 * social and health insurance ("rozhodný příjem"); since 2025 a quarter of the
 * average wage, rounded down to 500 Kč (zákon 187/2006 Sb., § 7 odst. 1 písm. b).
 * Reaching the amount = insured (on the whole month's income). Sdělení MPSV
 * 396/2025 Sb. (2026) and 184/2026 Sb. (2027).
 */
export const DPP_INSURANCE_THRESHOLD: Record<Year, number> = {
    2026: 12_000,
    2027: 12_500,
};

/** Monthly minimum wage and its hourly rate for a 40-hour week (2027: sdělení MPSV 171/2026 Sb.). */
export const MIN_WAGE: Record<Year, { month: number; hour: number }> = {
    2026: { month: 22_400, hour: 134.4 },
    2027: { month: 24_900, hour: 148.3 },
};

// --- Public holidays ----------------------------------------------------------------

export interface Holiday {
    /** ISO date, YYYY-MM-DD. */
    date: string;
    name: string;
    /**
     * Zákon 223/2016 Sb. (prodejní doba): shops over 200 m² must stay closed all day
     * ('closed'), or from 12:00 on 24 December ('afternoon').
     */
    shops: 'open' | 'closed' | 'afternoon';
}

/** Easter Sunday (Gregorian calendar, anonymous algorithm) as a UTC date. */
export function easterSunday(year: number): Date {
    const a = year % 19;
    const b = Math.floor(year / 100);
    const c = year % 100;
    const d = Math.floor(b / 4);
    const e = b % 4;
    const f = Math.floor((b + 8) / 25);
    const g = Math.floor((b - f + 1) / 3);
    const h = (19 * a + b - d - g + 15) % 30;
    const i = Math.floor(c / 4);
    const k = c % 4;
    const l = (32 + 2 * e + 2 * i - h - k) % 7;
    const m = Math.floor((a + 11 * h + 22 * l) / 451);
    const month = Math.floor((h + l - 7 * m + 114) / 31);
    const day = ((h + l - 7 * m + 114) % 31) + 1;
    return new Date(Date.UTC(year, month - 1, day));
}

const iso = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86_400_000);
const md = (year: number, month: number, day: number) => iso(new Date(Date.UTC(year, month - 1, day)));

/** State and other public holidays (zákon 245/2000 Sb.), in date order. */
export function czechHolidays(year: number): Holiday[] {
    const easter = easterSunday(year);
    const list: Holiday[] = [
        { date: md(year, 1, 1), name: 'Den obnovy samostatného českého státu, Nový rok', shops: 'closed' },
        { date: iso(addDays(easter, -2)), name: 'Velký pátek', shops: 'open' },
        { date: iso(addDays(easter, 1)), name: 'Velikonoční pondělí', shops: 'closed' },
        { date: md(year, 5, 1), name: 'Svátek práce', shops: 'open' },
        { date: md(year, 5, 8), name: 'Den vítězství', shops: 'closed' },
        { date: md(year, 7, 5), name: 'Den slovanských věrozvěstů Cyrila a Metoděje', shops: 'open' },
        { date: md(year, 7, 6), name: 'Den upálení mistra Jana Husa', shops: 'open' },
        { date: md(year, 9, 28), name: 'Den české státnosti', shops: 'closed' },
        { date: md(year, 10, 28), name: 'Den vzniku samostatného československého státu', shops: 'closed' },
        { date: md(year, 11, 17), name: 'Den boje za svobodu a demokracii a Mezinárodní den studentstva', shops: 'open' },
        { date: md(year, 12, 24), name: 'Štědrý den', shops: 'afternoon' },
        { date: md(year, 12, 25), name: '1. svátek vánoční', shops: 'closed' },
        { date: md(year, 12, 26), name: '2. svátek vánoční', shops: 'closed' },
    ];
    return list.sort((x, y) => x.date.localeCompare(y.date));
}

/** 0 = Sunday … 6 = Saturday, for an ISO date. */
export const weekdayOf = (isoDate: string) => new Date(`${isoDate}T00:00:00Z`).getUTCDay();
const isWeekend = (isoDate: string) => {
    const w = weekdayOf(isoDate);
    return w === 0 || w === 6;
};

export const WEEKDAYS_CS = ['neděle', 'pondělí', 'úterý', 'středa', 'čtvrtek', 'pátek', 'sobota'];
export const MONTHS_CS = [
    'leden', 'únor', 'březen', 'duben', 'květen', 'červen',
    'červenec', 'srpen', 'září', 'říjen', 'listopad', 'prosinec',
];

// --- Fond pracovní doby -----------------------------------------------------------

export interface MonthFund {
    month: number; // 1–12
    /** Monday–Friday days in the month. */
    weekdays: number;
    /** Public holidays falling on Monday–Friday. */
    holidays: number;
    /** Weekdays that are not holidays. */
    workingDays: number;
}

/** Working days per month for a Monday–Friday week ("rovnoměrně rozvržená pracovní doba"). */
export function monthlyFund(year: number): MonthFund[] {
    const holidays = new Set(czechHolidays(year).map((h) => h.date));
    return Array.from({ length: 12 }, (_, i) => {
        const month = i + 1;
        const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
        let weekdays = 0;
        let onWeekday = 0;
        for (let d = 1; d <= days; d++) {
            const date = md(year, month, d);
            if (isWeekend(date)) continue;
            weekdays++;
            if (holidays.has(date)) onWeekday++;
        }
        return { month, weekdays, holidays: onWeekday, workingDays: weekdays - onWeekday };
    });
}

// --- DPP calculator -----------------------------------------------------------------

export interface DppInput {
    year: Year;
    /** Hours already worked this year with this employer. */
    workedHours: number;
    /** Planned hours a week from `from` on. */
    hoursPerWeek: number;
    /** Agreed pay per hour, Kč. */
    hourlyRate: number;
    /** The day the plan starts (ISO date); counts to 31 December of `year`. */
    from: string;
}

export interface DppResult {
    remainingHours: number;
    /** Hours the plan adds by 31 December. */
    plannedHours: number;
    /** worked + planned over the 300-hour limit (0 if within). */
    overLimitHours: number;
    /** ISO date the plan reaches 300 h, or null if it doesn't this year. */
    limitReachedOn: string | null;
    /** Average month at the planned pace: hours × rate × 52 / 12. */
    monthlyPay: number;
    threshold: number;
    /** The average month reaches the threshold → social and health insurance is paid. */
    insured: boolean;
    /** Most whole hours a month that stay under the threshold at this rate. */
    maxHoursUnderThreshold: number | null;
    minHourly: number;
    belowMinimumWage: boolean;
}

const WEEKS_PER_MONTH = 52 / 12;

export function dpp(input: DppInput): DppResult {
    const worked = Math.max(0, input.workedHours);
    const perWeek = Math.max(0, input.hoursPerWeek);
    const rate = Math.max(0, input.hourlyRate);
    const start = new Date(`${input.from}T00:00:00Z`);
    const yearEnd = new Date(Date.UTC(input.year, 11, 31));
    const daysLeft = Math.max(0, Math.round((yearEnd.getTime() - start.getTime()) / 86_400_000) + 1);
    const plannedHours = Math.round((perWeek * daysLeft) / 7 * 10) / 10;
    const remainingHours = Math.max(0, DPP_HOURS_PER_YEAR - worked);
    const overLimitHours = Math.max(0, Math.round((worked + plannedHours - DPP_HOURS_PER_YEAR) * 10) / 10);

    let limitReachedOn: string | null = null;
    if (worked >= DPP_HOURS_PER_YEAR) limitReachedOn = input.from;
    else if (perWeek > 0) {
        const day = Math.ceil((remainingHours / perWeek) * 7) - 1;
        if (day < daysLeft) limitReachedOn = iso(addDays(start, Math.max(0, day)));
    }

    const threshold = DPP_INSURANCE_THRESHOLD[input.year];
    const monthlyPay = Math.round(perWeek * WEEKS_PER_MONTH * rate);
    const minHourly = MIN_WAGE[input.year].hour;
    return {
        remainingHours,
        plannedHours,
        overLimitHours,
        limitReachedOn,
        monthlyPay,
        threshold,
        insured: monthlyPay >= threshold,
        maxHoursUnderThreshold: rate > 0 ? Math.ceil(threshold / rate) - 1 : null,
        minHourly,
        belowMinimumWage: rate > 0 && rate < minHourly,
    };
}

// --- Work on a public holiday -------------------------------------------------------

export interface HolidayPayResult {
    /** § 115 odst. 1: time off in lieu, hour for hour. */
    timeOffHours: number;
    /** § 115 odst. 1 (by agreement): at least 100 % of average earnings per hour worked. */
    supplementInstead: number;
}

export function holidayWork(hoursWorked: number, averageHourly: number): HolidayPayResult {
    const h = Math.max(0, hoursWorked);
    return {
        timeOffHours: h,
        supplementInstead: Math.round(h * Math.max(0, averageHourly)),
    };
}

// --- Formatting (Czech) -------------------------------------------------------------

const nf = new Intl.NumberFormat('cs-CZ', { maximumFractionDigits: 1 });
export const fmtNumber = (n: number) => nf.format(n);
export const fmtKc = (n: number) => `${nf.format(Math.round(n))} Kč`;
export function fmtDate(isoDate: string, withWeekday = false) {
    const [y, m, d] = isoDate.split('-').map(Number);
    const base = `${d}. ${m}. ${y}`;
    return withWeekday ? `${WEEKDAYS_CS[weekdayOf(isoDate)]} ${base}` : base;
}
