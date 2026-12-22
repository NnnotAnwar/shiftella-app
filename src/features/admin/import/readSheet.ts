import { decodeCsv, leadingBlankRows, parseCsvRaw, trimBlankRows } from './importLogic';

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
    return (await readSheetAt(file)).rows;
}

/** readSheet + `firstLine`: the file row (1-based) the returned grid starts on. */
export async function readSheetAt(file: File): Promise<{ rows: string[][]; firstLine: number }> {
    if (file.size > MAX_IMPORT_BYTES) throw new Error('FILE_TOO_LARGE');
    const buffer = await file.arrayBuffer();
    // By content, not by name / type (.tsv, or a picker that sends no type):
    // xlsx / ods are zip files ("PK"), old .xls is OLE2 (D0 CF 11 E0); anything
    // else is text — read by our CSV reader, which handles UTF-8 and Windows-1250.
    const head = new Uint8Array(buffer, 0, Math.min(4, buffer.byteLength));
    const isZip = head[0] === 0x50 && head[1] === 0x4b;
    const isOle = head[0] === 0xd0 && head[1] === 0xcf && head[2] === 0x11 && head[3] === 0xe0;
    const isCsv = !isZip && !isOle;
    let raw: string[][];
    let origin = 0; // 0-based sheet row of the grid's first row
    if (isCsv) {
        raw = parseCsvRaw(decodeCsv(buffer));
    } else {
        const XLSX = await import('xlsx');
        const book = XLSX.read(buffer, { type: 'array', cellDates: false, cellFormula: false, cellHTML: false });
        const sheet = book.Sheets[book.SheetNames[0]];
        if (!sheet) throw new Error('FILE_UNREADABLE');
        const grid = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: false, defval: '', blankrows: true });
        raw = grid.map((r) => (r ?? []).map((c) => String(c ?? '').trim()));
        if (sheet['!ref']) origin = XLSX.utils.decode_range(sheet['!ref']).s.r;
    }
    const rows = trimBlankRows(raw);
    const firstLine = origin + leadingBlankRows(raw) + 1;
    if (rows.length === 0) throw new Error('FILE_EMPTY');
    // At most MAX_IMPORT_ROWS filled rows + the header (blank rows don't count).
    let filled = 0;
    for (let i = 0; i < rows.length; i++) {
        if (rows[i].some((c) => c.trim() !== '') && ++filled > MAX_IMPORT_ROWS + 1) return { rows: rows.slice(0, i), firstLine };
    }
    return { rows, firstLine };
}
