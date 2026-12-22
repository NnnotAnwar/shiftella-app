import type { Language } from '@shared/i18n/translations';

/**
 * --- CSV CELLS ---
 * One place for the CSV files people open in Excel (timesheets, payroll):
 *   • Czech / Slovak / Ukrainian Excel reads `;` as the separator and a decimal
 *     comma; English Excel reads `,` and a decimal point.
 *   • Text that starts with = + - @ (or a tab / CR) would run as a formula when
 *     opened ("CSV injection" — a location or name like `=HYPERLINK(…)`), so it
 *     gets a leading apostrophe. Numbers are written as numbers, never touched.
 *   • A cell with the separator, a quote, or a line break is quoted.
 */

/** `;` + decimal comma for every UI language except English (what that Excel expects). */
export const csvDecimalComma = (language: Language): boolean => language !== 'en';

export type CsvValue = string | number;

export function csvFormat(decimalComma: boolean): { sep: string; cell: (v: CsvValue) => string; row: (vs: CsvValue[]) => string } {
    const sep = decimalComma ? ';' : ',';
    const cell = (v: CsvValue): string => {
        if (typeof v === 'number') return decimalComma ? String(v).replace('.', ',') : String(v);
        const s = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
        return s.includes(sep) || /["\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    return { sep, cell, row: (vs) => vs.map(cell).join(sep) };
}
