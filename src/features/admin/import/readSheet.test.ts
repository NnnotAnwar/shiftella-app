import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { MAX_IMPORT_ROWS, readSheet } from './readSheet';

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
    it('reads the first sheet into trimmed strings and drops blank rows', async () => {
        const rows = await readSheet(
            xlsxFile([
                ['Jméno', 'Příjmení', 'E-mail', 'Osobní číslo'],
                ['  Jan ', 'Novák', 'jan@example.com', 42],
                [],
                ['Eva', 'Dvořáková', 'eva@example.com', ''],
            ]),
        );
        expect(rows).toEqual([
            ['Jméno', 'Příjmení', 'E-mail', 'Osobní číslo'],
            ['Jan', 'Novák', 'jan@example.com', '42'],
            ['Eva', 'Dvořáková', 'eva@example.com', ''],
        ]);
    });

    it('caps the rows at MAX_IMPORT_ROWS + header', async () => {
        const aoa = [['email'], ...Array.from({ length: MAX_IMPORT_ROWS + 10 }, (_, i) => [`u${i}@example.com`])];
        const rows = await readSheet(xlsxFile(aoa));
        expect(rows).toHaveLength(MAX_IMPORT_ROWS + 1);
    });

    it('rejects an empty sheet', async () => {
        await expect(readSheet(xlsxFile([[]]))).rejects.toThrow('FILE_EMPTY');
    });

    it('rejects files over the size limit before parsing', async () => {
        const big = fakeFile('big.xlsx', new ArrayBuffer(3 * 1024 * 1024));
        await expect(readSheet(big)).rejects.toThrow('FILE_TOO_LARGE');
    });
});
