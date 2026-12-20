/**
 * Builds the free Excel rota template offered on /nastroje/sablona-rozpis-smen.html
 * and /docs/rota-template, once per language:
 *   public/nastroje/rozpis-smen-sablona.xlsx      (cs, the original name)
 *   public/nastroje/rozpis-smen-sablona-en.xlsx   (en, sk, uk: suffixed)
 * Re-run after changing it:
 *
 *   node tools/seo/make-template.mjs
 *
 * One sheet per use: the rota (people × days, hours per cell, totals by formula;
 * the month follows the date in cell E1) and a how-to (how to use it, the Czech
 * labour-law limits worth watching). SheetJS community edition: number formats,
 * column widths and merges, no colours.
 */
import * as XLSX from 'xlsx';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

const TEXT = {
    cs: {
        file: 'rozpis-smen-sablona.xlsx', dateFormat: 'd.m.yyyy',
        title: 'Rozpis směn', sheet: 'Rozpis směn', guideSheet: 'Návod', firstDay: 'První den měsíce:',
        hint: 'Do buněk pište počet hodin směny (např. 8 nebo 7,5). Měsíc změníte datem v buňce E1.',
        name: 'Jméno', contract: 'Smlouva', total: 'Hodin celkem', shifts: 'Směn', onShift: 'Lidí na směně', perDay: 'Hodin za den',
        examples: [['Petra Nováková', 'HPP'], ['Tomáš Král', 'HPP'], ['Eva Dvořáková', 'DPP']],
        guide: [
            'Šablona rozpisu směn – návod',
            ['1.', 'Do buňky E1 na listu „Rozpis směn“ napište první den měsíce (např. 1.2.2027). Dny a dny v týdnu se přepočítají samy.'],
            ['2.', 'Do sloupce Jméno napište lidi, do sloupce Smlouva typ (HPP, DPP, DPČ).'],
            ['3.', 'Do buňky dne napište délku směny v hodinách (8, 7,5 …). Prázdná buňka = volno.'],
            ['4.', 'Sloupce Hodin celkem a Směn a řádky Lidí na směně a Hodin za den se počítají vzorcem.'],
            ['5.', 'Ukázkové řádky (Petra, Tomáš, Eva) smažte nebo přepište.'],
            'Co v rozpisu hlídat (zákoník práce)',
            ['•', 'Rozvrh směn sdělte zaměstnancům písemně aspoň 2 týdny předem, u DPP a DPČ aspoň 3 dny předem.'],
            ['•', 'Směna smí trvat nejvýš 12 hodin; po nejvýše 6 hodinách práce patří přestávka aspoň 30 minut.'],
            ['•', 'Mezi koncem jedné a začátkem další směny musí být aspoň 11 hodin odpočinku, v týdnu aspoň 35 hodin v kuse.'],
            ['•', 'DPP: nejvýš 300 hodin za rok u jednoho zaměstnavatele. DPČ: v průměru nejvýš 20 hodin týdně.'],
            'Excel tohle sám nehlídá. Shiftella ano – upozorní na limity, rozpis zveřejní týmu a spočítá podklady pro mzdy: https://shiftella.app',
        ],
    },
    en: {
        file: 'rozpis-smen-sablona-en.xlsx', dateFormat: 'd mmm yyyy',
        title: 'Shift rota', sheet: 'Shift rota', guideSheet: 'How to', firstDay: 'First day of month:',
        hint: 'Type the shift length in hours into the cells (e.g. 8 or 7.5). Change the month with the date in cell E1.',
        name: 'Name', contract: 'Contract', total: 'Total hours', shifts: 'Shifts', onShift: 'People on shift', perDay: 'Hours per day',
        examples: [['Petra Nováková', 'HPP'], ['Tomáš Král', 'HPP'], ['Eva Dvořáková', 'DPP']],
        guide: [
            'Shift rota template – how to',
            ['1.', 'Type the first day of the month into cell E1 on the “Shift rota” sheet (e.g. 1 Feb 2027). Days and weekdays update themselves.'],
            ['2.', 'Put people in the Name column and their contract type in Contract (HPP = employment contract, DPP, DPČ).'],
            ['3.', 'Type the shift length in hours into a day’s cell (8, 7.5 …). An empty cell = day off.'],
            ['4.', 'Total hours, Shifts, People on shift and Hours per day are formulas.'],
            ['5.', 'Delete or overwrite the sample rows (Petra, Tomáš, Eva).'],
            'What to watch in the rota (Czech Labour Code)',
            ['•', 'Give employees the rota in writing at least 2 weeks ahead; for DPP and DPČ at least 3 days ahead.'],
            ['•', 'A shift may last at most 12 hours; after at most 6 hours of work a break of at least 30 minutes is due.'],
            ['•', 'At least 11 hours of rest between the end of one shift and the start of the next, and at least 35 hours in a row each week.'],
            ['•', 'DPP: at most 300 hours a year with one employer. DPČ: at most 20 hours a week on average.'],
            'A spreadsheet doesn’t check this. Shiftella does – it flags the limits, publishes the rota to the team and prepares payroll data: https://shiftella.app',
        ],
    },
    sk: {
        file: 'rozpis-smen-sablona-sk.xlsx', dateFormat: 'd.m.yyyy',
        title: 'Rozpis zmien', sheet: 'Rozpis zmien', guideSheet: 'Návod', firstDay: 'Prvý deň mesiaca:',
        hint: 'Do buniek píšte počet hodín zmeny (napr. 8 alebo 7,5). Mesiac zmeníte dátumom v bunke E1.',
        name: 'Meno', contract: 'Zmluva', total: 'Hodín spolu', shifts: 'Zmien', onShift: 'Ľudí na zmene', perDay: 'Hodín za deň',
        examples: [['Petra Nováková', 'HPP'], ['Tomáš Král', 'HPP'], ['Eva Dvořáková', 'DPP']],
        guide: [
            'Šablóna rozpisu zmien – návod',
            ['1.', 'Do bunky E1 na hárku „Rozpis zmien“ napíšte prvý deň mesiaca (napr. 1.2.2027). Dni a dni v týždni sa prepočítajú samy.'],
            ['2.', 'Do stĺpca Meno napíšte ľudí, do stĺpca Zmluva typ (HPP, DPP, DPČ).'],
            ['3.', 'Do bunky dňa napíšte dĺžku zmeny v hodinách (8, 7,5 …). Prázdna bunka = voľno.'],
            ['4.', 'Stĺpce Hodín spolu a Zmien a riadky Ľudí na zmene a Hodín za deň sa počítajú vzorcom.'],
            ['5.', 'Ukážkové riadky (Petra, Tomáš, Eva) zmažte alebo prepíšte.'],
            'Čo v rozpise sledovať (český Zákonník práce)',
            ['•', 'Rozvrh zmien oznámte zamestnancom písomne aspoň 2 týždne vopred, pri DPP a DPČ aspoň 3 dni vopred.'],
            ['•', 'Zmena smie trvať najviac 12 hodín; po najviac 6 hodinách práce patrí prestávka aspoň 30 minút.'],
            ['•', 'Medzi koncom jednej a začiatkom ďalšej zmeny musí byť aspoň 11 hodín odpočinku, v týždni aspoň 35 hodín v kuse.'],
            ['•', 'DPP: najviac 300 hodín ročne u jedného zamestnávateľa. DPČ: v priemere najviac 20 hodín týždenne.'],
            'Excel toto sám nestráži. Shiftella áno – upozorní na limity, rozpis zverejní tímu a spočíta podklady pre mzdy: https://shiftella.app',
        ],
    },
    uk: {
        file: 'rozpis-smen-sablona-uk.xlsx', dateFormat: 'dd.mm.yyyy',
        title: 'Графік змін', sheet: 'Графік змін', guideSheet: 'Інструкція', firstDay: 'Перший день місяця:',
        hint: 'У клітинки пишіть тривалість зміни в годинах (напр. 8 або 7,5). Місяць змінюється датою в клітинці E1.',
        name: 'Ім’я', contract: 'Договір', total: 'Усього годин', shifts: 'Змін', onShift: 'Людей на зміні', perDay: 'Годин за день',
        examples: [['Petra Nováková', 'HPP'], ['Tomáš Král', 'HPP'], ['Eva Dvořáková', 'DPP']],
        guide: [
            'Шаблон графіка змін – інструкція',
            ['1.', 'У клітинку E1 на аркуші «Графік змін» впишіть перший день місяця (напр. 01.02.2027). Числа й дні тижня перерахуються самі.'],
            ['2.', 'У стовпець Ім’я впишіть людей, у стовпець Договір — тип (HPP — трудовий договір, DPP, DPČ).'],
            ['3.', 'У клітинку дня впишіть тривалість зміни в годинах (8, 7,5 …). Порожня клітинка = вихідний.'],
            ['4.', 'Стовпці «Усього годин» і «Змін» та рядки «Людей на зміні» і «Годин за день» рахуються формулами.'],
            ['5.', 'Рядки-приклади (Petra, Tomáš, Eva) видаліть або перепишіть.'],
            'За чим стежити в графіку (Трудовий кодекс ЧР)',
            ['•', 'Графік змін повідомте працівникам письмово щонайменше за 2 тижні, для DPP і DPČ — щонайменше за 3 дні.'],
            ['•', 'Зміна може тривати не більше 12 годин; щонайпізніше після 6 годин роботи — перерва щонайменше 30 хвилин.'],
            ['•', 'Між кінцем однієї зміни й початком наступної — щонайменше 11 годин відпочинку, на тиждень — щонайменше 35 годин поспіль.'],
            ['•', 'DPP: не більше 300 годин на рік в одного роботодавця. DPČ: у середньому не більше 20 годин на тиждень.'],
            'Excel цього сам не перевіряє. Shiftella — так: попередить про ліміти, опублікує графік команді й підготує дані для зарплати: https://shiftella.app',
        ],
    },
};

const DAYS = 31;
const FIRST_COL = 2; // C
const PEOPLE = 20;
const HEAD = 3; // row index (0-based) of the day numbers
const FIRST_PERSON = HEAD + 2;
const col = (c) => XLSX.utils.encode_col(c);
const addr = (r, c) => XLSX.utils.encode_cell({ r, c });

for (const [lang, L] of Object.entries(TEXT)) {
const out = path.join(root, 'public/nastroje', L.file);
const ws = {};
const put = (r, c, cell) => {
    ws[addr(r, c)] = cell;
};

put(0, 0, { t: 's', v: L.title });
put(0, 2, { t: 's', v: L.firstDay });
// 1 January 2027 as an Excel serial date (days since 1899-12-30).
const serial = (y, m, d) => (Date.UTC(y, m - 1, d) - Date.UTC(1899, 11, 30)) / 86_400_000;
put(0, 4, { t: 'n', v: serial(2027, 1, 1), z: L.dateFormat });
put(1, 0, { t: 's', v: L.hint });

put(HEAD, 0, { t: 's', v: L.name });
put(HEAD, 1, { t: 's', v: L.contract });
put(HEAD + 1, 0, { t: 's', v: '' });
put(HEAD + 1, 1, { t: 's', v: '' });
for (let d = 0; d < DAYS; d++) {
    const c = FIRST_COL + d;
    const date = d === 0 ? '$E$1' : `$E$1+${d}`;
    put(HEAD, c, { t: 'n', f: `IF(MONTH(${date})=MONTH($E$1),${date},"")`, z: 'd.' });
    put(HEAD + 1, c, { t: 's', f: `IF(${col(c)}${HEAD + 1}="","",TEXT(${col(c)}${HEAD + 1},"ddd"))` });
}
const totalCol = FIRST_COL + DAYS;
put(HEAD, totalCol, { t: 's', v: L.total });
put(HEAD, totalCol + 1, { t: 's', v: L.shifts });

const days = [{ 0: 8, 3: 8, 4: 8, 5: 8, 6: 8 }, { 1: 8, 2: 8, 3: 8, 7: 8, 8: 8 }, { 1: 6, 8: 6, 9: 6 }];
const examples = L.examples.map(([n, c], i) => [n, c, days[i]]);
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
put(sumRow, 0, { t: 's', v: L.onShift });
put(sumRow + 1, 0, { t: 's', v: L.perDay });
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

// Headings get a blank row before them; [n, text] rows are steps and rules.
const guide = XLSX.utils.aoa_to_sheet(L.guide.flatMap((row, i) => (typeof row === 'string' ? (i === 0 ? [[row]] : [[], [row]]) : [row])));
guide['!cols'] = [{ wch: 4 }, { wch: 110 }];

const wb = XLSX.utils.book_new();
wb.Props = { Title: L.title, Author: 'Shiftella', Company: 'shiftella.app', Language: lang };
XLSX.utils.book_append_sheet(wb, ws, L.sheet);
XLSX.utils.book_append_sheet(wb, guide, L.guideSheet);
mkdirSync(path.dirname(out), { recursive: true });
writeFileSync(out, XLSX.write(wb, { type: 'buffer', bookType: 'xlsx', compression: true }));
console.log(`-> ${path.relative(root, out)}`);
}
