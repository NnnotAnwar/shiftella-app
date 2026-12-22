import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { MAX_IMPORT_ROWS, readSheet, readSheetAt } from './readSheet';
import { buildRows, detectMapping } from './importLogic';

/** Minimal File stand-in: readSheet only uses name, type, size and arrayBuffer(). */
function fakeFile(name: string, data: ArrayBuffer, type = ''): File {
    return { name, type, size: data.byteLength, arrayBuffer: async () => data } as unknown as File;
}

function xlsxFile(aoa: unknown[][], name = 'members.xlsx'): File {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), 'Sheet1');
    const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
    return fakeFile(name, out);
}

describe('readSheet (Excel via SheetJS)', () => {
    it('reads the first sheet into trimmed strings; a blank row in between stays so line numbers match Excel', async () => {
        const rows = await readSheet(
            xlsxFile([
                ['Jméno', 'Příjmení', 'E-mail', 'Osobní číslo'],
                ['  Jan ', 'Novák', 'jan@example.com', 42],
                [],
                ['Eva', 'Dvořáková', 'eva@example.com', ''],
                [],
            ]),
        );
        expect(rows).toEqual([
            ['Jméno', 'Příjmení', 'E-mail', 'Osobní číslo'],
            ['Jan', 'Novák', 'jan@example.com', '42'],
            ['', '', '', ''],
            ['Eva', 'Dvořáková', 'eva@example.com', ''],
        ]);
        const { mapping, hasHeader } = detectMapping(rows);
        // Eva is on row 4 in Excel (row 3 is empty).
        expect(buildRows(rows, mapping, hasHeader, new Set(), []).map((r) => [r.line, r.email])).toEqual([
            [2, 'jan@example.com'],
            [4, 'eva@example.com'],
        ]);
    });

    it('blank rows do not count towards MAX_IMPORT_ROWS', async () => {
        const aoa = [['email'], ...Array.from({ length: MAX_IMPORT_ROWS }, (_, i) => (i % 2 ? [`u${i}@example.com`] : []))];
        const rows = await readSheet(xlsxFile(aoa));
        expect(rows.filter((r) => r.some((c) => c !== ''))).toHaveLength(MAX_IMPORT_ROWS / 2 + 1);
    });

    it('caps the rows at MAX_IMPORT_ROWS + header', async () => {
        const aoa = [['email'], ...Array.from({ length: MAX_IMPORT_ROWS + 10 }, (_, i) => [`u${i}@example.com`])];
        const rows = await readSheet(xlsxFile(aoa));
        expect(rows).toHaveLength(MAX_IMPORT_ROWS + 1);
    });

    it('reads a UTF-16 "Unicode text" export (tab separated, BOM) from Excel', async () => {
        const text = '\uFEFFPříjmení, jméno\tE-mail\r\nNováková Jana\tjana@example.com\r\n';
        const bytes = new Uint8Array(text.length * 2);
        for (let i = 0; i < text.length; i++) {
            bytes[i * 2] = text.charCodeAt(i) & 0xff;
            bytes[i * 2 + 1] = text.charCodeAt(i) >> 8;
        }
        const rows = await readSheet(fakeFile('clenove.txt', bytes.buffer));
        expect(rows).toEqual([
            ['Příjmení, jméno', 'E-mail'],
            ['Nováková Jana', 'jana@example.com'],
        ]);
    });

    it('rejects an empty sheet', async () => {
        await expect(readSheet(xlsxFile([[]]))).rejects.toThrow('FILE_EMPTY');
    });

    it('rejects files over the size limit before parsing', async () => {
        const big = fakeFile('big.xlsx', new ArrayBuffer(3 * 1024 * 1024));
        await expect(readSheet(big)).rejects.toThrow('FILE_TOO_LARGE');
    });

    it('preview line numbers follow the sheet when the table does not start on row 1', async () => {
        const wb = XLSX.utils.book_new();
        // Header on Excel row 3; rows 1–2 are empty.
        const ws = XLSX.utils.aoa_to_sheet([['email'], ['a@example.com'], [], ['b@example.com']], { origin: 'A3' });
        XLSX.utils.book_append_sheet(wb, ws, 'Sheet1');
        const file = fakeFile('members.xlsx', XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer);
        const { rows, firstLine } = await readSheetAt(file);
        expect(firstLine).toBe(3);
        const { mapping, hasHeader } = detectMapping(rows);
        const built = buildRows(rows, mapping, hasHeader, new Set(), [], firstLine);
        expect(built.map((r) => [r.line, r.email])).toEqual([
            [4, 'a@example.com'],
            [6, 'b@example.com'],
        ]);
    });

    it('CSV: blank lines before the header shift the line numbers too', async () => {
        const bytes = new TextEncoder().encode('\n\nemail\na@example.com\n');
        const { rows, firstLine } = await readSheetAt(fakeFile('m.csv', bytes.buffer as ArrayBuffer));
        expect(firstLine).toBe(3);
        expect(rows[0]).toEqual(['email']);
    });
});

describe('readSheet: text files by content', () => {
    it('a UTF-8 .tsv keeps its diacritics (read as text, not by SheetJS)', async () => {
        const data = new TextEncoder().encode('Jméno\tE-mail\nJana Nováková\tjana@example.com\n');
        const rows = await readSheet(fakeFile('lide.tsv', data.buffer as ArrayBuffer, 'text/tab-separated-values'));
        expect(rows).toEqual([
            ['Jméno', 'E-mail'],
            ['Jana Nováková', 'jana@example.com'],
        ]);
    });

    it('a CSV with no extension or type is read as text too', async () => {
        const data = new TextEncoder().encode('E-mail;Jméno\neva@example.com;Eva Dvořáková\n');
        const rows = await readSheet(fakeFile('export', data.buffer as ArrayBuffer));
        expect(rows[1]).toEqual(['eva@example.com', 'Eva Dvořáková']);
    });
});
