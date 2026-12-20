/**
 * Builds public/nastroje/rozpis-smen-sablona.xlsx — the free Excel rota template
 * offered on /nastroje/sablona-rozpis-smen.html. Re-run after changing it:
 *
 *   node tools/seo/make-template.mjs
 *
 * One sheet per use: "Rozpis směn" (people × days, hours per cell, totals by
 * formula; the month follows the date in cell E1) and "Návod" (how to use it,
 * the limits worth watching). SheetJS community edition: number formats, column
 * widths and merges, no colours.
 */
import * as XLSX from 'xlsx';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const out = path.join(root, 'public/nastroje/rozpis-smen-sablona.xlsx');

const DAYS = 31;
const FIRST_COL = 2; // C
const PEOPLE = 20;
const HEAD = 3; // row index (0-based) of the day numbers
const FIRST_PERSON = HEAD + 2;
const col = (c) => XLSX.utils.encode_col(c);
const addr = (r, c) => XLSX.utils.encode_cell({ r, c });

const ws = {};
const put = (r, c, cell) => {
    ws[addr(r, c)] = cell;
};

put(0, 0, { t: 's', v: 'Rozpis směn' });
put(0, 2, { t: 's', v: 'První den měsíce:' });
// 1 January 2027 as an Excel serial date (days since 1899-12-30).
const serial = (y, m, d) => (Date.UTC(y, m - 1, d) - Date.UTC(1899, 11, 30)) / 86_400_000;
put(0, 4, { t: 'n', v: serial(2027, 1, 1), z: 'd.m.yyyy' });
put(1, 0, { t: 's', v: 'Do buněk pište počet hodin směny (např. 8 nebo 7,5). Měsíc změníte datem v buňce E1.' });

put(HEAD, 0, { t: 's', v: 'Jméno' });
put(HEAD, 1, { t: 's', v: 'Smlouva' });
put(HEAD + 1, 0, { t: 's', v: '' });
put(HEAD + 1, 1, { t: 's', v: '' });
for (let d = 0; d < DAYS; d++) {
    const c = FIRST_COL + d;
    const date = d === 0 ? '$E$1' : `$E$1+${d}`;
    put(HEAD, c, { t: 'n', f: `IF(MONTH(${date})=MONTH($E$1),${date},"")`, z: 'd.' });
    put(HEAD + 1, c, { t: 's', f: `IF(${col(c)}${HEAD + 1}="","",TEXT(${col(c)}${HEAD + 1},"ddd"))` });
}
const totalCol = FIRST_COL + DAYS;
put(HEAD, totalCol, { t: 's', v: 'Hodin celkem' });
put(HEAD, totalCol + 1, { t: 's', v: 'Směn' });

const examples = [
    ['Petra Nováková', 'HPP', { 0: 8, 3: 8, 4: 8, 5: 8, 6: 8 }],
    ['Tomáš Král', 'HPP', { 1: 8, 2: 8, 3: 8, 7: 8, 8: 8 }],
    ['Eva Dvořáková', 'DPP', { 1: 6, 8: 6, 9: 6 }],
];
for (let i = 0; i < PEOPLE; i++) {
    const r = FIRST_PERSON + i;
    const ex = examples[i];
    put(r, 0, { t: 's', v: ex ? ex[0] : '' });
    put(r, 1, { t: 's', v: ex ? ex[1] : '' });
    if (ex) for (const [d, h] of Object.entries(ex[2])) put(r, FIRST_COL + Number(d), { t: 'n', v: h });
    const range = `${col(FIRST_COL)}${r + 1}:${col(FIRST_COL + DAYS - 1)}${r + 1}`;
    put(r, totalCol, { t: 'n', f: `SUM(${range})`, z: '0.0' });
    put(r, totalCol + 1, { t: 'n', f: `COUNT(${range})` });
}

const sumRow = FIRST_PERSON + PEOPLE + 1;
put(sumRow, 0, { t: 's', v: 'Lidí na směně' });
put(sumRow + 1, 0, { t: 's', v: 'Hodin za den' });
for (let d = 0; d < DAYS; d++) {
    const c = FIRST_COL + d;
    const range = `${col(c)}${FIRST_PERSON + 1}:${col(c)}${FIRST_PERSON + PEOPLE}`;
    put(sumRow, c, { t: 'n', f: `COUNT(${range})` });
    put(sumRow + 1, c, { t: 'n', f: `SUM(${range})`, z: '0.0' });
}
const allHours = `${col(totalCol)}${FIRST_PERSON + 1}:${col(totalCol)}${FIRST_PERSON + PEOPLE}`;
put(sumRow + 1, totalCol, { t: 'n', f: `SUM(${allHours})`, z: '0.0' });

ws['!ref'] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: sumRow + 1, c: totalCol + 1 } });
ws['!cols'] = [{ wch: 22 }, { wch: 9 }, ...Array.from({ length: DAYS }, () => ({ wch: 4.5 })), { wch: 12 }, { wch: 7 }];
ws['!merges'] = [{ s: { r: 1, c: 0 }, e: { r: 1, c: 20 } }];

const guide = XLSX.utils.aoa_to_sheet([
    ['Šablona rozpisu směn – návod'],
    [],
    ['1.', 'Do buňky E1 na listu „Rozpis směn“ napište první den měsíce (např. 1.2.2027). Dny a dny v týdnu se přepočítají samy.'],
    ['2.', 'Do sloupce Jméno napište lidi, do sloupce Smlouva typ (HPP, DPP, DPČ).'],
    ['3.', 'Do buňky dne napište délku směny v hodinách (8, 7,5 …). Prázdná buňka = volno.'],
    ['4.', 'Sloupce Hodin celkem a Směn a řádky Lidí na směně a Hodin za den se počítají vzorcem.'],
    ['5.', 'Ukázkové řádky (Petra, Tomáš, Eva) smažte nebo přepište.'],
    [],
    ['Co v rozpisu hlídat (zákoník práce)'],
    ['•', 'Rozvrh směn sdělte zaměstnancům písemně aspoň 2 týdny předem, u DPP a DPČ aspoň 3 dny předem.'],
    ['•', 'Směna smí trvat nejvýš 12 hodin; po nejvýše 6 hodinách práce patří přestávka aspoň 30 minut.'],
    ['•', 'Mezi koncem jedné a začátkem další směny musí být aspoň 11 hodin odpočinku, v týdnu aspoň 35 hodin v kuse.'],
    ['•', 'DPP: nejvýš 300 hodin za rok u jednoho zaměstnavatele. DPČ: v průměru nejvýš 20 hodin týdně.'],
    [],
    ['Excel tohle sám nehlídá. Shiftella ano – upozorní na limity, rozpis zveřejní týmu a spočítá podklady pro mzdy: https://shiftella.app'],
]);
guide['!cols'] = [{ wch: 4 }, { wch: 110 }];

const wb = XLSX.utils.book_new();
wb.Props = { Title: 'Šablona rozpisu směn', Author: 'Shiftella', Company: 'shiftella.app' };
XLSX.utils.book_append_sheet(wb, ws, 'Rozpis směn');
XLSX.utils.book_append_sheet(wb, guide, 'Návod');
mkdirSync(path.dirname(out), { recursive: true });
writeFileSync(out, XLSX.write(wb, { type: 'buffer', bookType: 'xlsx', compression: true }));
console.log(`-> ${path.relative(root, out)}`);
