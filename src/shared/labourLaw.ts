/**
 * --- CZECH LABOUR LAW: CONSTANTS ---
 * The numbers Shiftella's compliance hints are built on, from zákon
 * č. 262/2006 Sb., zákoník práce (ZP), as amended through 2026, and the
 * social / health insurance participation thresholds.
 *
 * ⚠ RE-CHECK EVERY JANUARY: the insurance thresholds follow the average wage
 * (government decree each autumn) and the Labour Code is amended often. Add the
 * new year to INSURANCE_THRESHOLDS and review the hour limits below.
 *
 * Shiftella only WARNS about these limits — it never blocks saving or
 * publishing (owner's rule). See docs/labour-law.md.
 * Pure module: no React, no network.
 */

// ---------------------------------------------------------------------------
// Contract types
// ---------------------------------------------------------------------------

/**
 * hpp = pracovní smlouva (employment contract, full or part time),
 * dpp = dohoda o provedení práce (§ 75), dpc = dohoda o pracovní činnosti (§ 76).
 * Stored in member_leave.contract_type; a member without a row is HPP.
 */
export const CONTRACT_TYPES = ['hpp', 'dpp', 'dpc'] as const;
export type ContractType = (typeof CONTRACT_TYPES)[number];
export const DEFAULT_CONTRACT_TYPE: ContractType = 'hpp';

export const isContractType = (v: unknown): v is ContractType => typeof v === 'string' && (CONTRACT_TYPES as readonly string[]).includes(v);

/** DPP and DPČ are "dohody" — agreements outside an employment relationship (§ 74). */
export const isAgreement = (t: ContractType): t is 'dpp' | 'dpc' => t === 'dpp' || t === 'dpc';

// ---------------------------------------------------------------------------
// Working time
// ---------------------------------------------------------------------------

/** § 79(1): statutory weekly working time (shorter for some shift patterns; 40 h is the base). */
export const STATUTORY_WEEKLY_HOURS = 40;

/** § 75: DPP — at most 300 hours in a calendar year with one employer (all DPPs there together). */
export const DPP_MAX_HOURS_PER_YEAR = 300;

/**
 * § 76(2)–(3): DPČ — at most half of the statutory weekly working time
 * (40 / 2 = 20 h), judged on average over the whole agreement, at most over 52 weeks.
 */
export const DPC_MAX_AVG_WEEKLY_HOURS = STATUTORY_WEEKLY_HOURS / 2;
export const DPC_AVERAGING_MAX_WEEKS = 52;

/** § 83: one shift may last at most 12 hours. */
export const MAX_SHIFT_HOURS = 12;

/** § 93(2): ordered overtime — at most 8 h a week and 150 h a calendar year (more only by agreement, § 93(3)–(4)). */
export const OVERTIME_MAX_PER_WEEK = 8;
export const OVERTIME_MAX_PER_YEAR = 150;

// ---------------------------------------------------------------------------
// Rota notice (rozvrh pracovní doby)
// ---------------------------------------------------------------------------

/**
 * How many days before the period starts the rota must be announced:
 * - HPP: 2 weeks (§ 84);
 * - HPP with konto pracovní doby: 1 week (§ 84);
 * - DPP / DPČ: 3 days before the shift (§ 74(2), since 1 Oct 2023).
 * In every case a different period may be agreed with the employee.
 */
export const ROTA_NOTICE_DAYS = { hpp: 14, hppWorkingTimeAccount: 7, agreement: 3 } as const;

export function rotaNoticeDays(type: ContractType, opts: { workingTimeAccount?: boolean } = {}): number {
    if (isAgreement(type)) return ROTA_NOTICE_DAYS.agreement;
    return opts.workingTimeAccount ? ROTA_NOTICE_DAYS.hppWorkingTimeAccount : ROTA_NOTICE_DAYS.hpp;
}

// ---------------------------------------------------------------------------
// Vacation on DPP / DPČ (since 1 Jan 2024)
// ---------------------------------------------------------------------------

/**
 * § 77(2) + (5): DPP / DPČ people are entitled to vacation since 2024, counted
 * from a fictitious weekly working time of 20 h. The year's entitlement arises
 * after working at least 4 × that week = 80 h for the employer in the calendar
 * year (§ 211–213 applied with the fictitious week).
 */
export const AGREEMENT_VACATION_WEEKLY_HOURS = 20;
export const AGREEMENT_VACATION_MIN_WORKED_HOURS = 4 * AGREEMENT_VACATION_WEEKLY_HOURS;
/** § 211–213: 1/52 of the yearly vacation for every whole (fictitious) week worked, at most 52 of them. */
export const WEEKS_PER_YEAR = 52;

/**
 * Vacation hours a DPP / DPČ person has earned in a calendar year from the
 * hours they worked there (clocked, net of breaks). Mirrors the SQL
 * `_agreement_vacation_hours` (migration 20261215140000) — keep them in step.
 *   below 80 h → 0;
 *   otherwise floor(worked / 20) (max 52) × (vacationWeeks × 20 h) / 52,
 *   rounded UP to whole hours (the Labour Code rounds vacation hours up).
 * Example, 4 weeks a year: 100 h worked → 5 × 80 / 52 = 7.69 → 8 h.
 */
export function agreementVacationHours(workedHours: number, vacationWeeks: number): number {
    if (!(workedHours >= AGREEMENT_VACATION_MIN_WORKED_HOURS) || !(vacationWeeks > 0)) return 0;
    const weeks = Math.min(Math.floor(workedHours / AGREEMENT_VACATION_WEEKLY_HOURS), WEEKS_PER_YEAR);
    // Multiply before dividing (a full year is exactly weeks × 20 h); the epsilon
    // keeps float noise from rounding up a whole hour.
    return Math.ceil((weeks * vacationWeeks * AGREEMENT_VACATION_WEEKLY_HOURS) / WEEKS_PER_YEAR - 1e-6);
}

/** Hours a DPP / DPČ person still has to work this year before vacation arises (0 once there). */
export function agreementHoursMissing(workedHours: number): number {
    return Math.max(0, Math.round((AGREEMENT_VACATION_MIN_WORKED_HOURS - workedHours) * 100) / 100);
}

// ---------------------------------------------------------------------------
// Insurance participation thresholds (monthly gross income, CZK)
// ---------------------------------------------------------------------------

export interface InsuranceThresholds {
    /**
     * DPP: from this monthly income the person takes part in social + health
     * insurance — 25 % of the average wage, rounded down to 500 Kč
     * (zákon 187/2006 Sb., § 7a; zákon 48/1997 Sb.).
     */
    dppMonthly: number;
    /** DPČ (and zaměstnání malého rozsahu): rozhodný příjem (zákon 155/1995 Sb., § 6(1)(b)). */
    dpcMonthly: number;
}

/** Year-keyed; add the new year every January. */
export const INSURANCE_THRESHOLDS: Readonly<Record<number, InsuranceThresholds>> = {
    2024: { dppMonthly: 10_500, dpcMonthly: 4_000 },
    2025: { dppMonthly: 11_500, dpcMonthly: 4_500 },
    2026: { dppMonthly: 12_000, dpcMonthly: 4_500 },
};

const KNOWN_YEARS = Object.keys(INSURANCE_THRESHOLDS)
    .map(Number)
    .sort((a, b) => a - b);

/**
 * Thresholds for a calendar year. A year not in the table falls back to the
 * latest known year before it (or the earliest known one for older years);
 * `year` in the result says which year's values were used.
 */
export function thresholdsFor(year: number): InsuranceThresholds & { year: number } {
    const known = [...KNOWN_YEARS].reverse().find((y) => y <= year) ?? KNOWN_YEARS[0];
    return { ...INSURANCE_THRESHOLDS[known], year: known };
}
