import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { excelSheetNamer, safeFileStem } from './files';

describe('safeFileStem', () => {
    it('keeps Czech / Slovak names readable (accents dropped, not the letters)', () => {
        expect(safeFileStem('Jiří Šťastný_2026-06')).toBe('Jiri_Stastny_2026-06');
        expect(safeFileStem('Ľubica Ďurčová_Celé období')).toBe('Lubica_Durcova_Cele_obdobi');
        expect(safeFileStem('Podklady_mzdy_2026-12')).toBe('Podklady_mzdy_2026-12');
    });

    it('keeps Cyrillic (й stays й), replaces punctuation and path characters', () => {
        expect(safeFileStem('Schedule_грудень 2026')).toBe('Schedule_грудень_2026');
        expect(safeFileStem('Андрій Йосипенко')).toBe('Андрій_Йосипенко');
        expect(safeFileStem('../a/b:c*?"<>|')).toBe('a_b_c');
    });

    it('falls back when nothing is left', () => {
        expect(safeFileStem('  ///  ')).toBe('export');
        expect(safeFileStem('', 'timesheet')).toBe('timesheet');
    });
});

describe('excelSheetNamer', () => {
    /** SheetJS throws on a name Excel would reject — the whole export used to fail. */
    const writes = (names: string[]) => {
        const wb = XLSX.utils.book_new();
        for (const n of names) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([[1]]), n);
        XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
    };

    it('makes names SheetJS / Excel accept', () => {
        const name = excelSheetNamer();
        const out = [
            name("Bistro and Cafe at St. Mary's Church"), // cut at 28 chars right after the apostrophe
            name("'Jana'"),
            name('History'),
            name('Sklad: zadní [2]/3?'),
            name(''),
            name('x'.repeat(60)),
        ];
        expect(out[0]).toBe('Bistro and Cafe at St. Mary');
        expect(out[1]).toBe('Jana');
        expect(out[2]).toBe('History 1');
        expect(out[3]).toBe('Sklad zadní 2 3');
        expect(out[4]).toBe('Sheet');
        for (const n of out) expect(n.length).toBeLessThanOrEqual(31);
        expect(() => writes(out)).not.toThrow();
    });

    it('keeps names unique ignoring case', () => {
        const name = excelSheetNamer();
        const out = [name('Jana Nováková'), name('jana nováková'), name('Jana Nováková')];
        expect(out).toEqual(['Jana Nováková', 'jana nováková 2', 'Jana Nováková 3']);
        expect(() => writes(out)).not.toThrow();
    });
});
