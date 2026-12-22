import { czechHolidays } from '@/seo/law';
import { calculateNetHours } from '@features/shifts/shiftStats';
import { clearsRota, type LeaveKind } from '@features/schedule/timeOffShared';
import type { LeaveBalance } from '@features/leave/leaveService';
import { agreementHoursMissing, agreementVacationHours, AGREEMENT_VACATION_MIN_WORKED_HOURS, AGREEMENT_VACATION_WEEKLY_HOURS, isAgreement, type ContractType } from '@shared/labourLaw';
import { INTL_LOCALE, type Language } from '@shared/i18n/translations';

/**
 * --- TIME-OFF PLAYGROUNDS: SHARED SAMPLE + RULES ---
 * Sample café in Prague (location Karlín), its people, their planned rota and
 * leave, and the leave rules the four time-off playgrounds share. The rules
 * live in SQL in the app, so they are mirrored here faithfully (keep in step):
 *   - leaveDays / leaveHours        ← public._leave_hours (20261125203000):
 *     a day counts the net hours of the shifts planned on it; a weekday with
 *     nothing planned counts weekly hours ÷ 5; weekends and public holidays 0.
 *   - weeklyHoursOf                 ← public._weekly_hours (20261215140000):
 *     member override → 20 h for DPP / DPČ → organization default.
 *   - balanceOf                     ← public.leave_balances (20261222020400):
 *     vacation = entitlement + adjustments − approved vacation in that year
 *     (a range over New Year: its share of the hours inside the year; own
 *     hours count in the start year), pending shown apart; náhradní volno =
 *     hours clocked on public holidays + adjustments − approved comp_time (all time).
 *   - overlaps                      ← constraint time_off_no_overlap
 *     (pending / approved entries of one person may not overlap; declined don't).
 *   - plannedOn / removedOnApproval ← trigger clear_shifts_for_time_off
 *     (20261222020300: approved leave removes the person's planned shifts on
 *     those days — not for home office, a business trip or part of a day).
 * Pure: no React, no network. Fixed dates (Dec 2026 / Jan 2027).
 */

export type PersonId = 'eva' | 'tomas' | 'klara' | 'jakub';

export interface SamplePerson {
    id: PersonId;
    name: string;
    contract: ContractType;
    /** member_leave.weekly_hours (null = default). */
    weekly: number | null;
    /** member_leave.vacation_hours (null = computed). */
    customVacation: number | null;
    /** Clocked net hours per calendar year (DPP / DPČ vacation). */
    worked: Record<number, number>;
    /** Net hours clocked on public holidays (náhradní volno earned, all time). */
    holidayHours: number;
    /** Manual adjustments: vacation per year, comp all time. */
    adjust: { vacation: Record<number, number>; comp: number };
}

export const PEOPLE: SamplePerson[] = [
    // 28 Oct 2026 07:00–15:30 (8 h net) + 17 Nov 2026 08:00–14:00 (6 h) on public holidays.
    { id: 'eva', name: 'Eva Dvořáková', contract: 'hpp', weekly: null, customVacation: null, worked: { 2026: 1580 }, holidayHours: 14, adjust: { vacation: { 2026: 8 }, comp: 0 } },
    { id: 'tomas', name: 'Tomáš Král', contract: 'hpp', weekly: 30, customVacation: null, worked: { 2026: 1210 }, holidayHours: 12, adjust: { vacation: {}, comp: 0 } },
    { id: 'klara', name: 'Klára Horáková', contract: 'dpp', weekly: null, customVacation: null, worked: { 2026: 64 }, holidayHours: 0, adjust: { vacation: {}, comp: 0 } },
    { id: 'jakub', name: 'Jakub Marek', contract: 'hpp', weekly: null, customVacation: null, worked: { 2026: 1640 }, holidayHours: 0, adjust: { vacation: {}, comp: 0 } },
];

export const personOf = (id: PersonId) => PEOPLE.find((p) => p.id === id)!;

export interface OrgLeave {
    weeklyHours: number;
    vacationWeeks: number;
    holidayComp: boolean;
}

/** The sample organization (the app's defaults: 40 h, 4 weeks, holiday work earns náhradní volno). */
export const ORG: OrgLeave = { weeklyHours: 40, vacationWeeks: 4, holidayComp: true };

export const weeklyHoursOf = (p: SamplePerson, org: OrgLeave = ORG) => p.weekly ?? (isAgreement(p.contract) ? AGREEMENT_VACATION_WEEKLY_HOURS : org.weeklyHours);

// ---------------------------------------------------------------------------
// Rota (planned shifts, Karlín)
// ---------------------------------------------------------------------------

export interface PlannedShift {
    id: string;
    person: PersonId;
    date: string;
    start: string;
    end: string;
}

const shift = (person: PersonId, date: string, start: string, end: string): PlannedShift => ({ id: `${person}-${date}`, person, date, start, end });

export const ROTA: PlannedShift[] = [
    shift('eva', '2026-12-21', '07:00', '15:30'),
    shift('eva', '2026-12-22', '07:00', '15:30'),
    shift('eva', '2026-12-23', '07:00', '15:30'),
    shift('eva', '2027-01-04', '07:00', '15:30'),
    shift('eva', '2027-01-05', '07:00', '15:30'),
    shift('eva', '2027-01-06', '12:00', '20:30'),
    shift('eva', '2027-01-07', '07:00', '15:30'),
    shift('eva', '2027-01-09', '09:00', '15:00'),
    shift('tomas', '2026-12-28', '14:00', '20:00'),
    shift('tomas', '2026-12-29', '14:00', '20:00'),
    shift('tomas', '2026-12-30', '14:00', '20:00'),
    shift('tomas', '2027-01-02', '08:00', '14:00'),
    shift('klara', '2027-01-09', '10:00', '16:00'),
    shift('klara', '2027-01-10', '10:00', '16:00'),
    shift('jakub', '2026-12-21', '12:00', '20:30'),
    shift('jakub', '2027-01-11', '07:00', '15:30'),
    shift('jakub', '2027-01-12', '07:00', '15:30'),
];

const minutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
/** Net hours of a planned shift (breaks deducted like everywhere: 30 min per started 6 h). */
export const shiftNetHours = (s: PlannedShift) => calculateNetHours((minutes(s.end) - minutes(s.start)) / 60);

// ---------------------------------------------------------------------------
// Dates
// ---------------------------------------------------------------------------

const DAY_MS = 86_400_000;
const utc = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
const isoOf = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export const addDays = (iso: string, n: number) => isoOf(utc(iso) + n * DAY_MS);

export function daysBetween(from: string, to: string): string[] {
    const out: string[] = [];
    for (let ms = utc(from); ms <= utc(to); ms += DAY_MS) out.push(isoOf(ms));
    return out;
}

/** ISO weekday: 1 = Monday … 7 = Sunday. */
export const isoDow = (iso: string) => ((new Date(utc(iso)).getUTCDay() + 6) % 7) + 1;

const HOLIDAYS = new Map<string, string>([...czechHolidays(2026), ...czechHolidays(2027)].map((h) => [h.date, h.name]));
export const isHoliday = (iso: string) => HOLIDAYS.has(iso);

/** "21 Dec" / "21. 12." in the reader's language (UTC, so never shifted by the device clock). */
export const fmtDay = (iso: string, lang: Language) =>
    new Intl.DateTimeFormat(INTL_LOCALE[lang], { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(utc(iso)));

/** "Mon 21 Dec". */
export const fmtDayWd = (iso: string, lang: Language) =>
    new Intl.DateTimeFormat(INTL_LOCALE[lang], { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(utc(iso)));

export const fmtRange = (from: string, to: string, lang: Language) => (from === to ? fmtDay(from, lang) : `${fmtDay(from, lang)} – ${fmtDay(to, lang)}`);

export const dayCount = (from: string, to: string) => Math.round((utc(to) - utc(from)) / DAY_MS) + 1;

// ---------------------------------------------------------------------------
// Leave hours (mirror of _leave_hours)
// ---------------------------------------------------------------------------

export type DaySource = 'shift' | 'weekday' | 'weekend' | 'holiday';
export interface LeaveDay {
    date: string;
    hours: number;
    source: DaySource;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export function leaveDays(p: SamplePerson, from: string, to: string, rota: PlannedShift[] = ROTA, org: OrgLeave = ORG): LeaveDay[] {
    if (to < from) return [];
    return daysBetween(from, to).map((date) => {
        const planned = rota.filter((s) => s.person === p.id && s.date === date);
        const h = planned.reduce((sum, s) => sum + shiftNetHours(s), 0);
        if (h > 0) return { date, hours: round2(h), source: 'shift' };
        if (isHoliday(date)) return { date, hours: 0, source: 'holiday' };
        if (isoDow(date) <= 5) return { date, hours: round2(weeklyHoursOf(p, org) / 5), source: 'weekday' };
        return { date, hours: 0, source: 'weekend' };
    });
}

export const leaveHours = (days: LeaveDay[]) => round2(days.reduce((s, d) => s + d.hours, 0));

/** Planned shifts of a person on those days. */
export const plannedOn = (person: PersonId, from: string, to: string, rota: PlannedShift[] = ROTA) =>
    rota.filter((s) => s.person === person && s.date >= from && s.date <= to);

// ---------------------------------------------------------------------------
// Leave entries + balances (mirror of leave_balances)
// ---------------------------------------------------------------------------

export type LeaveStatus = 'pending' | 'approved' | 'declined';

export interface SampleLeave {
    id: string;
    person: PersonId;
    kind: LeaveKind;
    from: string;
    to: string;
    hours: number;
    /** true = counted from the rota; false = a part-day entry with its own hours. */
    hoursAuto: boolean;
    status: LeaveStatus;
    /** The person's note (Decide: a key into the playground's copy, so it follows the language). */
    note?: string;
    /** A key into the playground's copy for a sample decline reason. */
    reviewKey?: string;
    review?: string;
    reviewer?: string;
    submitted: string;
}

/** What approving this leave removes from the rota (work elsewhere and part of a day: nothing). */
export const removedOnApproval = (l: Pick<SampleLeave, 'person' | 'kind' | 'from' | 'to' | 'hoursAuto'>, rota: PlannedShift[] = ROTA) =>
    clearsRota(l.kind, !l.hoursAuto && l.from === l.to) ? plannedOn(l.person, l.from, l.to, rota) : [];

/**
 * Hours of one entry inside `year` (mirror of _leave_hours_in_year): an entry
 * over New Year splits its hours by the working hours of each part (calendar
 * days when those are 0); own hours stay whole in the start year.
 */
export function hoursInYear(p: SamplePerson, l: SampleLeave, year: number, org: OrgLeave = ORG): number {
    const y0 = Number(l.from.slice(0, 4));
    if (!l.hoursAuto || y0 === Number(l.to.slice(0, 4))) return y0 === year ? l.hours : 0;
    const from = l.from > `${year}-01-01` ? l.from : `${year}-01-01`;
    const to = l.to < `${year}-12-31` ? l.to : `${year}-12-31`;
    if (from > to) return 0;
    // Approved leave has had its rota cleared, so only weekdays weigh (as in the database).
    const rota = l.status === 'approved' ? [] : ROTA;
    const whole = leaveHours(leaveDays(p, l.from, l.to, rota, org));
    if (whole > 0) return round2((l.hours * leaveHours(leaveDays(p, from, to, rota, org))) / whole);
    return round2((l.hours * dayCount(from, to)) / dayCount(l.from, l.to));
}

/** The time_off_no_overlap constraint: pending / approved entries of one person may not overlap. */
export const overlaps = (leaves: SampleLeave[], person: PersonId, from: string, to: string) =>
    leaves.some((l) => l.person === person && l.status !== 'declined' && l.from <= to && from <= l.to);

export function balanceOf(p: SamplePerson, leaves: SampleLeave[], year: number, org: OrgLeave = ORG): LeaveBalance {
    const wk = weeklyHoursOf(p, org);
    const worked = p.worked[year] ?? 0;
    const agreement = isAgreement(p.contract);
    const ent = p.customVacation ?? (agreement ? agreementVacationHours(worked, org.vacationWeeks) : wk * org.vacationWeeks);
    const status = p.customVacation != null ? 'custom' : agreement && worked < AGREEMENT_VACATION_MIN_WORKED_HOURS ? 'agreement_not_yet_eligible' : agreement ? 'agreement' : 'standard';
    const mine = leaves.filter((l) => l.person === p.id);
    const sum = (kind: LeaveKind, st: LeaveStatus, inYear: boolean) =>
        round2(mine.filter((l) => l.kind === kind && l.status === st).reduce((s, l) => s + (inYear ? hoursInYear(p, l, year, org) : l.hours), 0));
    const vAdj = p.adjust.vacation[year] ?? 0;
    const vUsed = sum('vacation', 'approved', true);
    const cEarn = org.holidayComp ? p.holidayHours : 0;
    const cUsed = sum('comp_time', 'approved', false);
    return {
        user_id: p.id,
        name: p.name,
        weekly_hours: wk,
        vacation_entitlement: ent,
        vacation_custom: p.customVacation != null,
        vacation_adjust: vAdj,
        vacation_used: vUsed,
        vacation_pending: sum('vacation', 'pending', true),
        vacation_left: round2(ent + vAdj - vUsed),
        comp_earned: cEarn,
        comp_adjust: p.adjust.comp,
        comp_used: cUsed,
        comp_pending: sum('comp_time', 'pending', false),
        comp_left: round2(cEarn + p.adjust.comp - cUsed),
        contract_type: p.contract,
        worked_hours_ytd: worked,
        vacation_status: status,
        vacation_hours_missing: status === 'agreement_not_yet_eligible' ? agreementHoursMissing(worked) : 0,
    };
}

/** Leave already on file (approved earlier this year, one declined, one waiting). */
export const SAMPLE_LEAVES: SampleLeave[] = [
    // Eva: 2026 vacation used 120 + 16 = 136 h of 160 + 8 carried over → 32 h left.
    { id: 'e1', person: 'eva', kind: 'vacation', from: '2026-07-13', to: '2026-07-31', hours: 120, hoursAuto: true, status: 'approved', reviewer: 'Jakub Marek', submitted: '2026-05-04' },
    { id: 'e2', person: 'eva', kind: 'vacation', from: '2026-10-26', to: '2026-10-27', hours: 16, hoursAuto: true, status: 'approved', reviewer: 'Jakub Marek', submitted: '2026-10-01' },
    // Eva: part of a day of náhradní volno (6 of her 14 h).
    { id: 'e3', person: 'eva', kind: 'comp_time', from: '2026-12-04', to: '2026-12-04', hours: 6, hoursAuto: false, status: 'approved', reviewer: 'Jakub Marek', submitted: '2026-11-30' },
    { id: 'e4', person: 'eva', kind: 'vacation', from: '2026-12-24', to: '2026-12-31', hours: 32, hoursAuto: true, status: 'declined', reviewKey: 'declineXmas', reviewer: 'Jakub Marek', submitted: '2026-11-20' },
    { id: 'e5', person: 'eva', kind: 'comp_time', from: '2027-01-08', to: '2027-01-08', hours: 8, hoursAuto: true, status: 'pending', submitted: '2026-12-10' },
    // Tomáš: 2026 vacation 72 of 120 h used.
    { id: 't1', person: 'tomas', kind: 'vacation', from: '2026-08-03', to: '2026-08-14', hours: 60, hoursAuto: true, status: 'approved', reviewer: 'Jakub Marek', submitted: '2026-06-15' },
    { id: 't2', person: 'tomas', kind: 'vacation', from: '2026-11-12', to: '2026-11-13', hours: 12, hoursAuto: true, status: 'approved', reviewer: 'Jakub Marek', submitted: '2026-11-02' },
    // Jakub: 2026 vacation 120 of 160 h used.
    { id: 'j1', person: 'jakub', kind: 'vacation', from: '2026-06-15', to: '2026-06-26', hours: 80, hoursAuto: true, status: 'approved', reviewer: 'Eva Dvořáková', submitted: '2026-05-11' },
    { id: 'j2', person: 'jakub', kind: 'vacation', from: '2026-09-21', to: '2026-09-25', hours: 40, hoursAuto: true, status: 'approved', reviewer: 'Eva Dvořáková', submitted: '2026-09-01' },
];

/** Inputs shared by the date pickers: first and last day the sample covers. */
export const SAMPLE_MIN = '2026-12-01';
export const SAMPLE_MAX = '2027-01-31';
export const clampSample = (iso: string) => (iso < SAMPLE_MIN ? SAMPLE_MIN : iso > SAMPLE_MAX ? SAMPLE_MAX : iso);
