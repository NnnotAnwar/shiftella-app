/**
 * --- FILE NAMES, SHEET NAMES, DOWNLOADS ---
 * Shared by every exporter (timesheets, payroll, schedule, read log, GDPR):
 *   • safeFileStem — a file name that keeps the person / month readable:
 *     Czech/Slovak letters lose only their accents ("Jiří Šťastný" →
 *     "Jiri_Stastny"; `[^\w]` used to cut them out: "Ji_i_astn"), Cyrillic
 *     stays as it is, everything else becomes "_".
 *   • excelSheetNamer — Excel's sheet-name rules (≤31 chars, none of : \ / ? * [ ],
 *     no apostrophe at either end, not "History", unique ignoring case). SheetJS
 *     throws on a bad name, which killed the whole export — e.g. a location
 *     name cut at 28 characters right after "Mary'".
 *   • downloadBlob — browser download; the object URL is revoked a moment
 *     later, since Safari cancels a download whose URL is revoked at once.
 */

/** Readable, filesystem-safe stem: accents dropped from Latin letters, other letters kept, the rest → "_". */
export function safeFileStem(value: string, fallback = 'export'): string {
    const stem = value
        .normalize('NFD')
        .replace(/(\p{Script=Latin})\p{M}+/gu, '$1')
        .normalize('NFC')
        .replace(/[^\p{L}\p{N}_-]+/gu, '_')
        .replace(/_{2,}/g, '_')
        .replace(/^[_-]+|[_-]+$/g, '');
    return stem || fallback;
}

const SHEET_MAX = 31;

/** Returns a namer that turns any text into a valid, unique (per workbook) Excel sheet name. */
export function excelSheetNamer(fallback = 'Sheet'): (name: string) => string {
    const used = new Set<string>();
    const clean = (s: string) =>
        s
            .replace(/[[\]:*?/\\]/g, ' ')
            .replace(/\s+/g, ' ')
            .trim()
            .replace(/^'+|'+$/g, '')
            .trim();
    return (name: string) => {
        let base = clean(clean(name).slice(0, SHEET_MAX - 3)) || fallback;
        if (base.toLowerCase() === 'history') base = `${base} 1`;
        let candidate = base;
        let i = 1;
        while (used.has(candidate.toLowerCase())) candidate = `${clean(base.slice(0, SHEET_MAX - 4)) || fallback} ${++i}`;
        used.add(candidate.toLowerCase());
        return candidate;
    };
}

/** Download a Blob in the browser (web only — native goes through the share sheet). */
export function downloadBlob(blob: Blob, fileName: string): void {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}
