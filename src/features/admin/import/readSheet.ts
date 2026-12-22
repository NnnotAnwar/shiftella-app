import { decodeCsv, parseCsv, trimBlankRows } from './importLogic';

/** Largest file we read (a member list is a few KB; this stops accidental huge uploads). */
export const MAX_IMPORT_BYTES = 2 * 1024 * 1024;
/** More rows than any team needs — keeps the preview and the invite loop sane. */
export const MAX_IMPORT_ROWS = 500;

/**
 * Reads an uploaded .csv / .xlsx / .xls into a grid of strings (first sheet).
 * CSV is parsed here (handles `;` + Windows-1250 from Czech Excel); Excel goes
 * through SheetJS, loaded only now so it stays out of the main bundle.
 * Blank rows between data rows stay in the grid (buildRows skips them), so the
 * preview's line numbers are the rows the user sees in Excel.
 */
export async function readSheet(file: File): Promise<string[][]> {
    if (file.size > MAX_IMPORT_BYTES) throw new Error('FILE_TOO_LARGE');
    const buffer = await file.arrayBuffer();
    const isCsv = /\.(csv|txt)$/i.test(file.name) || file.type === 'text/csv';
    let rows: string[][];
    if (isCsv) {
        rows = parseCsv(decodeCsv(buffer));
    } else {
        const XLSX = await import('xlsx');
        const book = XLSX.read(buffer, { type: 'array', cellDates: false, cellFormula: false, cellHTML: false });
        const sheet = book.Sheets[book.SheetNames[0]];
        if (!sheet) throw new Error('FILE_UNREADABLE');
        const grid = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: false, defval: '', blankrows: true });
        rows = trimBlankRows(grid.map((r) => (r ?? []).map((c) => String(c ?? '').trim())));
    }
    if (rows.length === 0) throw new Error('FILE_EMPTY');
    // At most MAX_IMPORT_ROWS filled rows + the header (blank rows don't count).
    let filled = 0;
    for (let i = 0; i < rows.length; i++) {
        if (rows[i].some((c) => c.trim() !== '') && ++filled > MAX_IMPORT_ROWS + 1) return rows.slice(0, i);
    }
    return rows;
}
