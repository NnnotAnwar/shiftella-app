import type { TranslationKey } from '@shared/i18n/translations';
import { KIND_KEYS } from '@features/schedule/timeOffShared';
import { DPC_MAX_AVG_WEEKLY_HOURS, DPP_MAX_HOURS_PER_YEAR, OVERTIME_MAX_PER_WEEK } from '@shared/labourLaw';
import type { PayrollReport, PayrollRow } from './payrollAggregate';
import { buildMoneyS3Xml } from './moneyS3Xml';

/**
 * --- PAYROLL EXPORT FILES ---
 * "Podklady pro mzdy" for the accountant:
 *   • excel — sheet 1: one row per person; sheet 2: every absence with dates
 *   • csv   — the per-person table (Czech: `;` separated, decimal comma, as
 *             Czech Excel opens it; English: `,` and a decimal point)
 *   • money — Money S3 attendance XML (see moneyS3Xml.ts)
 * Builders return the file contents; the page downloads or shares them.
 */

export type PayrollFormat = 'excel' | 'csv' | 'money';

type Translate = (key: TranslationKey, params?: Record<string, string | number>) => string;
type Cell = string | number;

export interface PayrollFile {
    fileName: string;
    mime: string;
    /** Text formats (CSV, XML). */
    text?: string;
    /** Binary formats (XLSX), base64. */
    base64?: string;
}

/** Numbers inside text cells: decimal comma for the Czech-style files. */
const decimal = (czech: boolean) => (n: number) => (czech ? String(n).replace('.', ',') : String(n));

/** `12 000` — thousands grouped with a no-break space (reads the same in cs and en). */
export const groupThousands = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0');

/** The row's flags as short sentences for the accountant (empty when there is nothing to flag). */
export function rowNotes(
    r: PayrollRow,
    t: Translate,
    fmt: (n: number) => string = String,
    /** Formats a week's Monday (`YYYY-MM-DD`); the files keep ISO dates. */
    day: (iso: string) => string = (iso) => iso,
): string[] {
    const notes: string[] = [];
    if (r.contractType === 'dpp' && r.limitFlag && r.ytdHours !== null) {
        notes.push(t(r.limitFlag === 'over' ? 'payroll.flagDppOver' : 'payroll.flagDppNear', { hours: fmt(r.ytdHours), limit: DPP_MAX_HOURS_PER_YEAR }));
    }
    if (r.contractType === 'dpc' && r.limitFlag && r.avgWeeklyHours !== null) {
        notes.push(t(r.limitFlag === 'over' ? 'payroll.flagDpcOver' : 'payroll.flagDpcNear', { hours: fmt(r.avgWeeklyHours), limit: DPC_MAX_AVG_WEEKLY_HOURS }));
    }
    const bigWeeks = r.overtimeWeeks.filter((w) => w.over > OVERTIME_MAX_PER_WEEK + 0.005);
    if (bigWeeks.length > 0) {
        notes.push(t('payroll.flagOvertimeWeek', { limit: OVERTIME_MAX_PER_WEEK, weeks: bigWeeks.map((w) => day(w.monday)).join(', ') }));
    }
    if (r.insured) notes.push(t('payroll.flagInsured', { threshold: groupThousands(r.insuranceThreshold ?? 0) }));
    return notes;
}

/** "Odvody (DPP/DPČ)" cell: yes / no against the threshold; empty where it doesn't apply. */
export function insuranceCell(r: PayrollRow, t: Translate): string {
    if (r.insured === null || r.insuranceThreshold === null) return '';
    return t(r.insured ? 'payroll.insuredYes' : 'payroll.insuredNo', { threshold: groupThousands(r.insuranceThreshold) });
}

/** Header + body rows of the per-person table, numbers left as numbers. */
export function summaryTable(
    report: PayrollReport,
    t: Translate,
    showWages: boolean,
    fmt: (n: number) => string = String,
): { header: string[]; rows: Cell[][]; total: Cell[] } {
    const h = (key: TranslationKey) => `${t(key)} (h)`;
    const header = [
        t('payroll.colPersonalNumber'),
        t('payroll.colEmployee'),
        t('payroll.colContract'),
        t('payroll.colDays'),
        h('payroll.colWorked'),
        h('payroll.colOvertime'),
        h('payroll.colHoliday'),
        h('payroll.colWeekend'),
        h('payroll.colNight'),
        h('payroll.colBreaks'),
        ...report.kinds.map((k) => `${t(KIND_KEYS[k])} (h)`),
        h('payroll.colAbsenceTotal'),
        t('payroll.colOpenShifts'),
        h('payroll.colYtd'),
        h('payroll.colDpcAvg'),
        t('payroll.colNotes'),
        ...(showWages ? [t('payroll.colRate'), t('payroll.colCurrency'), t('payroll.colGross'), t('payroll.colInsurance')] : []),
    ];
    const rows = report.rows.map((r) => [
        r.personalNumber ?? '',
        r.name,
        t(`contract.short.${r.contractType}`),
        r.daysWorked,
        r.workedHours,
        r.overtimeHours ?? '',
        r.holidayHours,
        r.weekendHours,
        r.nightHours,
        r.breakHours,
        ...report.kinds.map((k) => r.absenceHours[k] ?? 0),
        r.absenceTotalHours,
        r.openShifts,
        r.ytdHours ?? '',
        r.avgWeeklyHours ?? '',
        rowNotes(r, t, fmt).join('; '),
        ...(showWages ? [r.rate ?? '', r.currency ?? '', r.estimatedGross ?? '', insuranceCell(r, t)] : []),
    ]);
    const sum = (f: (r: PayrollRow) => number) => Math.round(report.rows.reduce((a, r) => a + f(r), 0) * 100) / 100;
    // Pay is summed only when every priced row shares one currency.
    const currencies = new Set(report.rows.filter((r) => r.estimatedGross !== null).map((r) => r.currency));
    const total = [
        '',
        t('overview.total'),
        '',
        sum((r) => r.daysWorked),
        sum((r) => r.workedHours),
        sum((r) => r.overtimeHours ?? 0),
        sum((r) => r.holidayHours),
        sum((r) => r.weekendHours),
        sum((r) => r.nightHours),
        sum((r) => r.breakHours),
        ...report.kinds.map((k) => sum((r) => r.absenceHours[k] ?? 0)),
        sum((r) => r.absenceTotalHours),
        sum((r) => r.openShifts),
        '',
        '',
        '',
        ...(showWages ? ['', currencies.size === 1 ? ([...currencies][0] ?? '') : '', currencies.size === 1 ? sum((r) => r.estimatedGross ?? 0) : '', ''] : []),
    ];
    return { header, rows, total };
}

/** One row per absence (dates as recorded + the part in the month). */
export function absenceTable(report: PayrollReport, t: Translate): { header: string[]; rows: Cell[][] } {
    const header = [
        t('payroll.colPersonalNumber'),
        t('payroll.colEmployee'),
        t('payroll.colKind'),
        t('payroll.colFrom'),
        t('payroll.colTo'),
        t('payroll.colInMonthFrom'),
        t('payroll.colInMonthTo'),
        t('payroll.colCalendarDays'),
        t('payroll.colWorkDays'),
        `${t('payroll.colHours')} (h)`,
    ];
    const rows = report.rows.flatMap((r) =>
        r.absences.map((a) => [
            r.personalNumber ?? '',
            r.name,
            t(KIND_KEYS[a.kind]),
            a.startsOn,
            a.endsOn,
            a.from,
            a.to,
            a.calendarDays,
            a.workDays,
            a.hours,
        ]),
    );
    return { header, rows };
}

/** CSV text. `czech` picks `;` + decimal comma (what Czech Excel expects). */
export function payrollCsv(report: PayrollReport, t: Translate, showWages: boolean, czech: boolean): string {
    const sep = czech ? ';' : ',';
    const cell = (v: Cell) => {
        const s = typeof v === 'number' ? (czech ? String(v).replace('.', ',') : String(v)) : v;
        return s.includes(sep) || /["\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const { header, rows, total } = summaryTable(report, t, showWages, decimal(czech));
    const lines = [header, ...rows, total].map((r) => r.map(cell).join(sep));
    // UTF-8 BOM so Excel reads Czech names correctly.
    return '﻿' + lines.join('\r\n') + '\r\n';
}

function stem(t: Translate, month: string): string {
    return `${t('payroll.fileStem')}_${month}`.replace(/[^\w-]+/g, '_');
}

async function payrollXlsx(report: PayrollReport, t: Translate, showWages: boolean, czech: boolean): Promise<string> {
    const XLSX = await import('xlsx');
    const wb = XLSX.utils.book_new();
    const s = summaryTable(report, t, showWages, decimal(czech));
    const title = `${t('payroll.title')} — ${report.month}`;
    const notes = [[t('payroll.legend')], [t('payroll.noteOvertime')], [t('payroll.noteAgreements')], ...(showWages ? [[t('payroll.noteGross')]] : [])];
    const ws1 = XLSX.utils.aoa_to_sheet([[title], ...notes, [], s.header, ...s.rows, s.total]);
    const notesCol = s.header.indexOf(t('payroll.colNotes'));
    ws1['!cols'] = s.header.map((_, i) => ({ wch: i === 1 ? 24 : i === notesCol ? 40 : 12 }));
    XLSX.utils.book_append_sheet(wb, ws1, t('payroll.sheetSummary').slice(0, 31));

    const a = absenceTable(report, t);
    const ws2 = XLSX.utils.aoa_to_sheet([a.header, ...a.rows]);
    ws2['!cols'] = a.header.map((_, i) => ({ wch: i === 1 || i === 2 ? 22 : 12 }));
    XLSX.utils.book_append_sheet(wb, ws2, t('payroll.sheetAbsences').slice(0, 31));

    const buffer = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
    let bin = '';
    for (const byte of new Uint8Array(buffer)) bin += String.fromCharCode(byte);
    return btoa(bin);
}

/** Build the file for a format. Money S3 also reports who had no osobní číslo. */
export async function buildPayrollFile(
    format: PayrollFormat,
    report: PayrollReport,
    t: Translate,
    opts: { showWages: boolean; czech: boolean },
): Promise<{ file: PayrollFile; missing: string[] }> {
    const name = stem(t, report.month);
    if (format === 'csv') {
        return {
            file: { fileName: `${name}.csv`, mime: 'text/csv;charset=utf-8', text: payrollCsv(report, t, opts.showWages, opts.czech) },
            missing: [],
        };
    }
    if (format === 'money') {
        const { xml, missing } = buildMoneyS3Xml(report);
        return {
            file: { fileName: `${name}_MoneyS3.xml`, mime: 'application/xml;charset=utf-8', text: xml },
            missing: missing.map((r) => r.name),
        };
    }
    return {
        file: {
            fileName: `${name}.xlsx`,
            mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            base64: await payrollXlsx(report, t, opts.showWages, opts.czech),
        },
        missing: [],
    };
}
