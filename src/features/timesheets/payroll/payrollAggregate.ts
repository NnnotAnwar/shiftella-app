import type { Shift, TimeOff } from '@shared/types';
import { calculateNetHours, shiftGrossHours } from '@features/shifts/shiftStats';
import { LEAVE_KINDS, type LeaveKind } from '@features/schedule/timeOffShared';
import {
    DEFAULT_CONTRACT_TYPE,
    DPC_MAX_AVG_WEEKLY_HOURS,
    DPP_MAX_HOURS_PER_YEAR,
    STATUTORY_WEEKLY_HOURS,
    isAgreement,
    thresholdsFor,
    type ContractType,
} from '@shared/labourLaw';

/**
 * --- PAYROLL AGGREGATION ("Podklady pro mzdy") ---
 * Turns a month of clocked shifts + approved absences into one row per person
 * for the accountant: worked hours net of breaks, of which hours on public
 * holidays, on Saturday/Sunday and at night (22:00–06:00, §2 zákoník práce),
 * and absences by type with hours. Pure — the exporters and the tests share it.
 *
 * Rules (documented in docs/payroll-export.md):
 *  • A shift belongs to the month it STARTED in — the same rule the timesheet
 *    the employee signs uses. Open (still running) shifts are left out and
 *    counted in `openShifts` so the accountant can ask about them.
 *  • Breaks: the app's rule, 30 min per started 6 h (calculateNetHours). The
 *    holiday / weekend / night parts are the clocked overlap scaled by the
 *    shift's net/gross ratio — the same way the DB counts holiday hours for
 *    the náhradní volno bank (_holiday_hours_worked).
 *  • The splits are "of which" figures and may overlap: a Saturday night on a
 *    public holiday counts in all three, as each is its own surcharge.
 *  • Time is the device's local time (Czech teams: Europe/Prague).
 *  • Absences: approved only. An absence crossing the month edge is clipped to
 *    the month; its hours are split by the working days (Mon–Fri, not a public
 *    holiday) on each side, or by calendar days when it has none.
 *  • Contract type (HPP / DPP / DPČ, @shared/labourLaw): rows are grouped HPP →
 *    DPP → DPČ, then by name, so the agreements stand out.
 *  • Overtime (HPP only) — an ESTIMATE: per week Monday–Sunday, worked net hours
 *    above the person's weekly hours, the limit lowered by approved absence
 *    hours in that week. A week belongs to the month its SUNDAY falls in (the
 *    week is complete there), so a week from 28 Dec to 3 Jan counts in January
 *    and the days after a month's last Sunday count in the next month.
 *  • Agreements: hours this calendar year up to the month's end (DPP vs the
 *    300 h limit, § 75) and, for DPČ, the month's average per week (20 h, § 76).
 *  • Insurance (DPP / DPČ, only with a rate in CZK): base pay = worked hours ×
 *    hourly rate — no surcharges, no paid absences — against the year's monthly
 *    participation threshold. The export is always one calendar month, which is
 *    the period the threshold is defined on.
 *  • Everything here only FLAGS (owner's rule); nothing blocks the export.
 */

export type PayrollShift = Pick<Shift, 'user_id' | 'started_at' | 'ended_at'>;
export type PayrollTimeOff = Pick<TimeOff, 'user_id' | 'kind' | 'starts_on' | 'ends_on' | 'hours' | 'status'>;

export interface PayrollPerson {
    id: string;
    name: string;
    /** Osobní číslo in the accountant's payroll software (pairs the XML import). */
    personalNumber?: string | null;
}

export interface PayrollWage {
    rate: number;
    currency: string;
}

export interface PayrollInput {
    /** `YYYY-MM`. */
    month: string;
    people: PayrollPerson[];
    shifts: PayrollShift[];
    timeOff: PayrollTimeOff[];
    /** Public-holiday dates (`YYYY-MM-DD`) — must cover every absence's full range. */
    holidays: ReadonlySet<string>;
    /** Hourly rates by person id — only when the viewer may see pay. */
    wages?: ReadonlyMap<string, PayrollWage> | null;
    /** Contract type by person id; a missing entry is HPP. */
    contracts?: ReadonlyMap<string, ContractType> | null;
    /** A person's weekly hours (member_leave → org default → 40). */
    weeklyHours?: (personId: string) => number;
}

/** DPP / DPČ hours flag: at or over 90 % of the limit, or over it. */
export type LimitFlag = 'near' | 'over' | null;

/** Share of a limit from which the "near" flag shows. */
export const NEAR_LIMIT_SHARE = 0.9;

export interface OvertimeWeek {
    /** Monday of the week, `YYYY-MM-DD`. */
    monday: string;
    worked: number;
    /** Weekly hours minus approved absence hours in that week. */
    limit: number;
    over: number;
}

export interface PayrollAbsence {
    kind: LeaveKind;
    /** The whole absence as recorded (may start/end in another month). */
    startsOn: string;
    endsOn: string;
    /** The part inside the month. */
    from: string;
    to: string;
    calendarDays: number;
    /** Mon–Fri days that are not a public holiday. */
    workDays: number;
    /** Public holidays falling on Mon–Fri inside the absence. */
    holidayWorkDays: number;
    hours: number;
}

export interface PayrollRow {
    personId: string;
    name: string;
    personalNumber: string | null;
    shiftCount: number;
    /** Distinct days with a (finished) shift start. */
    daysWorked: number;
    grossHours: number;
    breakHours: number;
    /** Net of breaks — the "worked hours" figure. */
    workedHours: number;
    holidayHours: number;
    weekendHours: number;
    nightHours: number;
    /** Days worked that are not a public holiday on Mon–Fri (Money S3 "Odpracováno"). */
    regularDays: number;
    /** Public holidays on Mon–Fri the person worked (Money S3 "Svátky"). */
    holidayWorkdayDays: number;
    holidayWorkdayHours: number;
    openShifts: number;
    absences: PayrollAbsence[];
    absenceHours: Partial<Record<LeaveKind, number>>;
    absenceTotalHours: number;
    rate: number | null;
    currency: string | null;
    contractType: ContractType;
    /** HPP: worked hours above the weekly hours, over the weeks ending this month; null for DPP / DPČ. */
    overtimeHours: number | null;
    overtimeWeeks: OvertimeWeek[];
    /** DPP / DPČ: net hours from 1 January to the month's end; null for HPP. */
    ytdHours: number | null;
    /** DPČ: the month's worked hours per week (hours × 7 / days in the month); null otherwise. */
    avgWeeklyHours: number | null;
    /** DPP vs 300 h a year, DPČ vs 20 h a week on average. */
    limitFlag: LimitFlag;
    /** Worked hours × rate (base pay only) — when a rate is known. */
    estimatedGross: number | null;
    /** DPP / DPČ with a CZK rate: the month's participation threshold, else null. */
    insuranceThreshold: number | null;
    /** True when the estimate reaches the threshold (the person takes part in insurance). */
    insured: boolean | null;
}

export interface PayrollReport {
    month: string;
    rows: PayrollRow[];
    /** Absence kinds present this month, in picker order (drives the columns). */
    kinds: LeaveKind[];
}

const pad2 = (n: number) => String(n).padStart(2, '0');
const HOUR_MS = 3_600_000;

/** Local `YYYY-MM-DD` of a Date. */
export function localDate(d: Date): string {
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

/** Round to 2 decimals (Money S3 `cisloType`: fractionDigits 2), no float drift. */
export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/** Parse `YYYY-MM-DD` as a local calendar day (no UTC shift). */
function parseDay(s: string): Date {
    const [y, m, d] = s.split('-').map(Number);
    return new Date(y, m - 1, d);
}

function isWeekendDay(d: Date): boolean {
    const wd = d.getDay();
    return wd === 0 || wd === 6;
}

/** First and last day of a `YYYY-MM` month. */
export function monthRange(month: string): { first: string; last: string } {
    const [y, m] = month.split('-').map(Number);
    return { first: `${month}-01`, last: localDate(new Date(y, m, 0)) };
}

/**
 * Clocked hours of one shift split into holiday / weekend / night parts
 * (gross overlap — the caller scales them to net). Walks the shift in pieces cut
 * at each local midnight, 06:00 and 22:00, so DST days stay correct.
 */
export function splitShiftHours(
    startMs: number,
    endMs: number,
    holidays: ReadonlySet<string>,
): { holiday: number; weekend: number; night: number; holidayWorkday: Map<string, number> } {
    let holiday = 0;
    let weekend = 0;
    let night = 0;
    const holidayWorkday = new Map<string, number>();
    if (endMs <= startMs) return { holiday, weekend, night, holidayWorkday };

    const start = new Date(startMs);
    let day = new Date(start.getFullYear(), start.getMonth(), start.getDate());
    while (day.getTime() < endMs) {
        const y = day.getFullYear();
        const mo = day.getMonth();
        const d = day.getDate();
        const nextDay = new Date(y, mo, d + 1);
        const cuts = [day, new Date(y, mo, d, 6), new Date(y, mo, d, 22), nextDay].map((x) => x.getTime());
        const dateStr = localDate(day);
        const isHoliday = holidays.has(dateStr);
        const isWeekend = isWeekendDay(day);
        for (let i = 0; i < 3; i++) {
            const a = Math.max(cuts[i], startMs);
            const b = Math.min(cuts[i + 1], endMs);
            if (b <= a) continue;
            const h = (b - a) / HOUR_MS;
            if (isHoliday) {
                holiday += h;
                if (!isWeekend) holidayWorkday.set(dateStr, (holidayWorkday.get(dateStr) ?? 0) + h);
            }
            if (isWeekend) weekend += h;
            if (i !== 1) night += h; // 00–06 and 22–24
        }
        day = nextDay;
    }
    return { holiday, weekend, night, holidayWorkday };
}

/** Days of [from, to] (inclusive, `YYYY-MM-DD`) by type. */
export function countDays(from: string, to: string, holidays: ReadonlySet<string>): { calendar: number; work: number; holidayWork: number } {
    let calendar = 0;
    let work = 0;
    let holidayWork = 0;
    const end = parseDay(to).getTime();
    for (let d = parseDay(from); d.getTime() <= end; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) {
        calendar++;
        if (isWeekendDay(d)) continue;
        if (holidays.has(localDate(d))) holidayWork++;
        else work++;
    }
    return { calendar, work, holidayWork };
}

/**
 * The part of an absence inside [first, last] (inclusive days): its days and
 * its hours, split by working days (or calendar days when it has none). Null
 * when it doesn't touch the range.
 */
function absenceShare(
    t: PayrollTimeOff,
    first: string,
    last: string,
    holidays: ReadonlySet<string>,
): { from: string; to: string; days: ReturnType<typeof countDays>; hours: number } | null {
    const from = t.starts_on > first ? t.starts_on : first;
    const to = t.ends_on < last ? t.ends_on : last;
    if (from > to) return null;
    const days = countDays(from, to, holidays);
    const whole = countDays(t.starts_on, t.ends_on, holidays);
    const share = whole.work > 0 ? days.work / whole.work : whole.calendar > 0 ? days.calendar / whole.calendar : 0;
    return { from, to, days, hours: Number(t.hours ?? 0) * share };
}

/** One approved absence's share of the month, or null when it doesn't touch it. */
export function clipAbsence(t: PayrollTimeOff, month: string, holidays: ReadonlySet<string>): PayrollAbsence | null {
    const { first, last } = monthRange(month);
    const part = absenceShare(t, first, last, holidays);
    if (!part) return null;
    const { from, to, days: inMonth } = part;
    return {
        kind: t.kind,
        startsOn: t.starts_on,
        endsOn: t.ends_on,
        from,
        to,
        calendarDays: inMonth.calendar,
        workDays: inMonth.work,
        holidayWorkDays: inMonth.holidayWork,
        hours: round2(part.hours),
    };
}

/** Monday (local) of the week holding `d`. */
function mondayOf(d: Date): Date {
    return new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7));
}

/**
 * The weeks (Monday–Sunday) whose Sunday falls in the month — the weeks the
 * month's overtime is counted on — and their first Monday / last Sunday (the
 * range shifts and absences must be loaded for).
 */
export function overtimeWeeksOf(month: string): { mondays: string[]; from: string; to: string } {
    const [y, m] = month.split('-').map(Number);
    const first = new Date(y, m - 1, 1);
    const mondays: string[] = [];
    let sunday = new Date(y, m - 1, 1 + ((7 - first.getDay()) % 7));
    let lastSunday = sunday;
    while (sunday.getMonth() === m - 1) {
        mondays.push(localDate(mondayOf(sunday)));
        lastSunday = sunday;
        sunday = new Date(sunday.getFullYear(), sunday.getMonth(), sunday.getDate() + 7);
    }
    return { mondays, from: mondays[0], to: localDate(lastSunday) };
}

/**
 * The first day of data the report needs: shifts and absences from
 * `weeksFrom` (the first overtime week, may be in the month before), and for
 * DPP / DPČ people shifts from `yearFrom` (1 January).
 */
export function payrollDataFrom(month: string): { weeksFrom: string; yearFrom: string } {
    return { weeksFrom: overtimeWeeksOf(month).from, yearFrom: `${month.slice(0, 4)}-01-01` };
}

/**
 * The public-holiday dates the report needs: from `weeksFrom` (the first
 * overtime week) to the latest of the day after the month (a night shift on its
 * last day runs into the next month — 31 Dec → 1 Jan, 30 Apr → 1 May), the end
 * day of any loaded shift, and the end of any absence (cross-month leave is
 * split by working days over its whole range).
 */
export function holidayRangeOf(month: string, timeOff: PayrollTimeOff[], shifts: PayrollShift[]): { from: string; to: string } {
    const { last } = monthRange(month);
    const from = timeOff.reduce((a, x) => (x.starts_on < a ? x.starts_on : a), payrollDataFrom(month).weeksFrom);
    let to = addDaysStr(last, 1);
    for (const x of timeOff) if (x.ends_on > to) to = x.ends_on;
    for (const s of shifts) {
        if (!s.ended_at) continue;
        const end = localDate(new Date(s.ended_at));
        if (end > to) to = end;
    }
    return { from, to };
}

function addDaysStr(day: string, n: number): string {
    const d = parseDay(day);
    return localDate(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n));
}

/** Net hours of finished shifts whose local start day is in [from, to]. */
function netHoursBetween(shifts: PayrollShift[], from: string, to: string): number {
    let sum = 0;
    for (const s of shifts) {
        if (!s.ended_at) continue;
        const day = localDate(new Date(s.started_at));
        if (day < from || day > to) continue;
        sum += calculateNetHours(shiftGrossHours(s));
    }
    return sum;
}

/**
 * Kinds where the person is working, just not on site: they stay on the rota
 * (clear_shifts_for_time_off leaves them). A day of these that is also clocked
 * is already in `worked` — it must not lower the limit too.
 */
const WORKING_ABSENCES: ReadonlySet<LeaveKind> = new Set<LeaveKind>(['home_office', 'business_trip']);

/** How much one approved absence lowers the week's overtime limit. */
function limitShare(t: PayrollTimeOff, monday: string, sunday: string, shifts: PayrollShift[], holidays: ReadonlySet<string>): number {
    if (!WORKING_ABSENCES.has(t.kind)) return absenceShare(t, monday, sunday, holidays)?.hours ?? 0;
    const clocked = new Set(shifts.filter((s) => s.ended_at).map((s) => localDate(new Date(s.started_at))));
    let sum = 0;
    for (let d = monday; d <= sunday; d = addDaysStr(d, 1)) {
        if (!clocked.has(d)) sum += absenceShare(t, d, d, holidays)?.hours ?? 0;
    }
    return sum;
}

/**
 * HPP overtime, week by week, for the weeks ending in the month: worked net
 * hours (shift counted on its start day) above the weekly hours less the
 * approved absence hours in that week. Pass one person's shifts and approved
 * absences covering at least `overtimeWeeksOf(month).from` … the month's end.
 */
export function overtimeFor(
    month: string,
    shifts: PayrollShift[],
    timeOff: PayrollTimeOff[],
    weeklyHours: number,
    holidays: ReadonlySet<string>,
): OvertimeWeek[] {
    const out: OvertimeWeek[] = [];
    for (const monday of overtimeWeeksOf(month).mondays) {
        const sunday = addDaysStr(monday, 6);
        const worked = netHoursBetween(shifts, monday, sunday);
        const absent = timeOff.reduce((a, t) => a + limitShare(t, monday, sunday, shifts, holidays), 0);
        const limit = Math.max(0, weeklyHours - absent);
        const over = worked - limit;
        if (over > 0.005) out.push({ monday, worked: round2(worked), limit: round2(limit), over: round2(over) });
    }
    return out;
}

const CONTRACT_ORDER: Record<ContractType, number> = { hpp: 0, dpp: 1, dpc: 2 };

/** Build the month's payroll rows: one per person with a finished shift or an approved absence. */
export function buildPayrollReport(input: PayrollInput): PayrollReport {
    const { month, holidays } = input;
    const { last } = monthRange(month);
    const year = Number(month.slice(0, 4));
    const thresholds = thresholdsFor(year);
    const weeksInMonth = Number(last.slice(8)) / 7;
    const kindsSeen = new Set<LeaveKind>();
    const rows: PayrollRow[] = [];

    for (const person of input.people) {
        const mine = input.shifts.filter((s) => s.user_id === person.id && localDate(new Date(s.started_at)).startsWith(month));
        const finished = mine.filter((s) => !!s.ended_at);

        let gross = 0;
        let net = 0;
        let holiday = 0;
        let weekend = 0;
        let night = 0;
        const days = new Set<string>();
        const holidayWorkday = new Map<string, number>();

        for (const s of finished) {
            const g = shiftGrossHours(s);
            if (g <= 0) continue;
            const n = calculateNetHours(g);
            const ratio = n / g;
            gross += g;
            net += n;
            days.add(localDate(new Date(s.started_at)));
            const split = splitShiftHours(new Date(s.started_at).getTime(), new Date(s.ended_at!).getTime(), holidays);
            holiday += split.holiday * ratio;
            weekend += split.weekend * ratio;
            night += split.night * ratio;
            for (const [d, h] of split.holidayWorkday) holidayWorkday.set(d, (holidayWorkday.get(d) ?? 0) + h * ratio);
        }

        const approved = input.timeOff.filter((t) => t.user_id === person.id && t.status === 'approved');
        const absences = approved
            .map((t) => clipAbsence(t, month, holidays))
            .filter((a): a is PayrollAbsence => a !== null)
            .sort((a, b) => a.from.localeCompare(b.from));

        const contractType = input.contracts?.get(person.id) ?? DEFAULT_CONTRACT_TYPE;
        const agreement = isAgreement(contractType);
        const allMine = input.shifts.filter((s) => s.user_id === person.id);
        // A week ending this month may hold only last month's shifts — its overtime still shows here.
        const overtimeWeeks = agreement
            ? []
            : overtimeFor(month, allMine, approved, input.weeklyHours?.(person.id) ?? STATUTORY_WEEKLY_HOURS, holidays);

        if (finished.length === 0 && mine.length === 0 && absences.length === 0 && overtimeWeeks.length === 0) continue;

        const absenceHours: Partial<Record<LeaveKind, number>> = {};
        for (const a of absences) {
            absenceHours[a.kind] = round2((absenceHours[a.kind] ?? 0) + a.hours);
            kindsSeen.add(a.kind);
        }
        const wage = input.wages?.get(person.id) ?? null;
        const workedHours = round2(net);
        const ytdHours = agreement ? round2(netHoursBetween(allMine, `${year}-01-01`, last)) : null;
        const avgWeeklyHours = contractType === 'dpc' ? round2(net / weeksInMonth) : null;
        const flagOf = (value: number | null, limit: number): LimitFlag =>
            value === null ? null : value > limit + 0.005 ? 'over' : value >= limit * NEAR_LIMIT_SHARE ? 'near' : null;
        const limitFlag =
            contractType === 'dpp' ? flagOf(ytdHours, DPP_MAX_HOURS_PER_YEAR) : contractType === 'dpc' ? flagOf(avgWeeklyHours, DPC_MAX_AVG_WEEKLY_HOURS) : null;
        const estimatedGross = wage ? round2(workedHours * wage.rate) : null;
        const insuranceThreshold =
            agreement && wage && wage.currency.toUpperCase() === 'CZK' ? (contractType === 'dpp' ? thresholds.dppMonthly : thresholds.dpcMonthly) : null;

        rows.push({
            personId: person.id,
            name: person.name,
            personalNumber: person.personalNumber?.trim() || null,
            shiftCount: finished.length,
            daysWorked: days.size,
            regularDays: [...days].filter((d) => !(holidays.has(d) && !isWeekendDay(parseDay(d)))).length,
            grossHours: round2(gross),
            breakHours: round2(gross - net),
            workedHours,
            holidayHours: round2(holiday),
            weekendHours: round2(weekend),
            nightHours: round2(night),
            holidayWorkdayDays: holidayWorkday.size,
            holidayWorkdayHours: round2([...holidayWorkday.values()].reduce((a, b) => a + b, 0)),
            openShifts: mine.length - finished.length,
            absences,
            absenceHours,
            absenceTotalHours: round2(absences.reduce((a, b) => a + b.hours, 0)),
            rate: wage ? wage.rate : null,
            currency: wage ? wage.currency : null,
            contractType,
            overtimeHours: agreement ? null : round2(overtimeWeeks.reduce((a, w) => a + w.over, 0)),
            overtimeWeeks,
            ytdHours,
            avgWeeklyHours,
            limitFlag,
            estimatedGross,
            insuranceThreshold,
            insured: insuranceThreshold !== null && estimatedGross !== null ? estimatedGross >= insuranceThreshold : null,
        });
    }

    rows.sort((a, b) => CONTRACT_ORDER[a.contractType] - CONTRACT_ORDER[b.contractType] || a.name.localeCompare(b.name, 'cs'));
    return { month, rows, kinds: LEAVE_KINDS.filter((k) => kindsSeen.has(k)) };
}
