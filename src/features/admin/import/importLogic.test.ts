import { describe, expect, it } from 'vitest';
import {
    buildRows,
    decodeCsv,
    detectDelimiter,
    detectMapping,
    limitFit,
    normalizeHeader,
    parseContractType,
    parseCsv,
    splitFullName,
    templateCsv,
    type RoleOption,
} from './importLogic';

const ROLES: RoleOption[] = [
    { id: 'r-emp', name: 'Zaměstnanec', base_role: 'Employee' },
    { id: 'r-bar', name: 'Barista', base_role: 'Employee' },
    { id: 'r-man', name: 'Vedoucí směny', base_role: 'Manager' },
];

describe('header detection', () => {
    it('normalizes diacritics, case and punctuation', () => {
        expect(normalizeHeader(' E-mailová adresa ')).toBe('emailovaadresa');
        expect(normalizeHeader('Příjmení')).toBe('prijmeni');
    });

    it('finds Czech headers', () => {
        const { mapping, hasHeader } = detectMapping([['Příjmení', 'Jméno', 'E-mail', 'Pozice']]);
        expect(hasHeader).toBe(true);
        expect(mapping).toEqual({ email: 2, firstName: 1, lastName: 0, fullName: -1, role: 3, contractType: -1 });
    });

    it('finds English headers and a full-name column', () => {
        const { mapping } = detectMapping([['Name', 'Email address', 'Role']]);
        expect(mapping).toMatchObject({ email: 1, fullName: 0, firstName: -1, lastName: -1, role: 2 });
    });

    it('treats a file without a header as data and guesses the email column', () => {
        const rows = [
            ['Jana', 'jana@example.com'],
            ['Petr', 'petr@example.com'],
        ];
        const { mapping, hasHeader } = detectMapping(rows);
        expect(hasHeader).toBe(false);
        expect(mapping.email).toBe(1);
    });
});

describe('CSV parsing', () => {
    it('detects the delimiter', () => {
        expect(detectDelimiter('a;b;c\n1;2;3')).toBe(';');
        expect(detectDelimiter('a,b,c')).toBe(',');
        expect(detectDelimiter('a\tb')).toBe('\t');
        expect(detectDelimiter('single')).toBe(',');
    });

    it('handles BOM, quotes, doubled quotes, CRLF and blank lines', () => {
        const text = '\uFEFFE-mail;Jméno\r\n"a@x.cz";"Nováková; Jana"\r\n\r\n"b@x.cz";"Řekl ""ahoj"""\n';
        expect(parseCsv(text)).toEqual([
            ['E-mail', 'Jméno'],
            ['a@x.cz', 'Nováková; Jana'],
            // The blank line in between stays (buildRows skips it) so line numbers match Excel.
            [''],
            ['b@x.cz', 'Řekl "ahoj"'],
        ]);
        // Blank lines at the start and the end are dropped.
        expect(parseCsv('\r\n\r\nE-mail;Jméno\r\na@x.cz;Anna\r\n\r\n;\r\n')).toEqual([['E-mail', 'Jméno'], ['a@x.cz', 'Anna']]);
    });

    it('line numbers in the preview are the rows in Excel, blank rows included', () => {
        const rows = parseCsv('E-mail;Jméno\r\na@x.cz;Anna\r\n\r\nb@x.cz;"Bára\r\nB."\r\nc@x.cz;Cyril\r\n');
        const { mapping, hasHeader } = detectMapping(rows);
        expect(buildRows(rows, mapping, hasHeader, new Set(), ROLES).map((r) => [r.line, r.email])).toEqual([
            [2, 'a@x.cz'],
            [4, 'b@x.cz'],
            [5, 'c@x.cz'],
        ]);
    });

    it('delimiter: a tie goes to tab, then `;`; quoted text does not count', () => {
        expect(detectDelimiter('Příjmení, jméno\tE-mail\nNováková, Jana\tj@x.cz')).toBe('\t');
        expect(detectDelimiter('"Příjmení, jméno";E-mail')).toBe(';');
        expect(detectDelimiter('"a;b;c",E-mail,Role')).toBe(',');
        expect(detectDelimiter('Jméno, příjmení;E-mail')).toBe(';');
    });

    it('decodes a UTF-16 file (Excel "Unicode text") by its BOM', () => {
        const le = new Uint8Array([0xff, 0xfe, 0x50, 0x00, 0x59, 0x01, 0x09, 0x00, 0x78, 0x00]); // "Př\tx"
        expect(decodeCsv(le)).toBe('Př\tx');
        const be = new Uint8Array([0xfe, 0xff, 0x00, 0x50, 0x01, 0x59]);
        expect(decodeCsv(be)).toBe('Př');
    });

    it('decodes UTF-8, and Windows-1250 from Czech Excel', () => {
        expect(decodeCsv(new TextEncoder().encode('Příjmení'))).toBe('Příjmení');
        // "Příjmení" in Windows-1250: P=50 ř=F8 í=ED j=6A m=6D e=65 n=6E í=ED
        expect(decodeCsv(new Uint8Array([0x50, 0xf8, 0xed, 0x6a, 0x6d, 0x65, 0x6e, 0xed]))).toBe('Příjmení');
    });

    it('the template round-trips through the parser + detector', () => {
        for (const lang of ['cs', 'en'] as const) {
            const rows = parseCsv(templateCsv(lang));
            const { mapping, hasHeader } = detectMapping(rows);
            expect(hasHeader).toBe(true);
            expect(mapping).toMatchObject({ email: 0, firstName: 1, lastName: 2, role: 3, contractType: 4 });
            expect(rows).toHaveLength(3);
            const built = buildRows(rows, mapping, hasHeader, new Set(), ROLES);
            expect(built.map((r) => r.contractType)).toEqual(['hpp', 'dpp']);
        }
    });
});

describe('row validation', () => {
    const sheet = [
        ['E-mail', 'Jméno', 'Příjmení', 'Role'],
        ['Jana@Example.com ', 'Jana', 'Nováková', 'barista'],
        ['not-an-email', 'X', '', ''],
        ['jana@example.com', 'Jana', 'N.', ''],
        ['boss@example.com', 'Šéf', '', ''],
        ['petr@example.com', 'Petr', 'Svoboda', 'Ředitel'],
        ['', '', '', ''],
        ['eva@example.com', '', '', 'employee'],
    ];
    const { mapping, hasHeader } = detectMapping(sheet);
    const rows = buildRows(sheet, mapping, hasHeader, new Set(['boss@example.com']), ROLES);

    it('skips the header and blank rows, keeps file line numbers', () => {
        expect(rows.map((r) => r.line)).toEqual([2, 3, 4, 5, 6, 8]);
    });

    it('lowercases emails and flags bad email, duplicates and existing members', () => {
        expect(rows[0]).toMatchObject({ email: 'jana@example.com', issue: null });
        expect(rows[1].issue).toBe('invalidEmail');
        expect(rows[2].issue).toBe('duplicate');
        expect(rows[3].issue).toBe('member');
    });

    it('matches roles by name or base level, ignoring case and diacritics', () => {
        expect(rows[0]).toMatchObject({ roleId: 'r-bar', roleNotFound: false });
        expect(rows[4]).toMatchObject({ roleId: null, roleNotFound: true, roleText: 'Ředitel', issue: null });
        expect(rows[5]).toMatchObject({ roleId: 'r-emp', roleNotFound: false });
        expect(rows[2]).toMatchObject({ roleId: null, roleNotFound: false });
    });

    it('splits a full-name column, or a lone "Jméno" column holding both names', () => {
        expect(splitFullName('Nováková, Jana')).toEqual(['Jana', 'Nováková']);
        expect(splitFullName('  Jan   van  Dijk ')).toEqual(['Jan', 'van Dijk']);
        const full = [['Name', 'Email'], ['Jana Nováková', 'j@x.cz']];
        const m1 = detectMapping(full);
        expect(buildRows(full, m1.mapping, m1.hasHeader, new Set(), ROLES)[0]).toMatchObject({ firstName: 'Jana', lastName: 'Nováková' });
        // "Příjmení a jméno": the surname comes first.
        const czech = [['Příjmení a jméno', 'E-mail'], ['Nováková Jana', 'j@x.cz'], ['van Dijk Jan', 'v@x.cz'], ['Svoboda, Petr', 's@x.cz']];
        const m3 = detectMapping(czech);
        expect(m3.mapping.fullName).toBe(0);
        expect(buildRows(czech, m3.mapping, m3.hasHeader, new Set(), ROLES).map((r) => [r.firstName, r.lastName])).toEqual([
            ['Jana', 'Nováková'],
            ['Jan', 'van Dijk'],
            ['Petr', 'Svoboda'],
        ]);
        const lone = [['Jméno', 'E-mail'], ['Petr Svoboda', 'p@x.cz']];
        const m2 = detectMapping(lone);
        expect(buildRows(lone, m2.mapping, m2.hasHeader, new Set(), ROLES)[0]).toMatchObject({ firstName: 'Petr', lastName: 'Svoboda' });
    });
});

describe('invisible characters', () => {
    it('zero-width spaces copied from a web page are dropped from the e-mail', () => {
        const sheet = [['E-mail'], ['\u200Bjana@firma.cz\u200B'], ['petr@firma.cz\uFEFF']];
        const m = detectMapping(sheet);
        expect(buildRows(sheet, m.mapping, m.hasHeader, new Set(), ROLES).map((r) => [r.email, r.issue])).toEqual([
            ['jana@firma.cz', null],
            ['petr@firma.cz', null],
        ]);
    });
});

describe('contract type', () => {
    it('finds the contract column by Czech and English headers', () => {
        for (const head of ['Typ smlouvy', 'Pracovní poměr', 'Smlouva', 'Contract', 'Contract type']) {
            expect(detectMapping([['E-mail', head]]).mapping.contractType, head).toBe(1);
        }
    });

    it('reads the usual spellings', () => {
        const cases: [string, string][] = [
            ['HPP', 'hpp'],
            ['pracovní smlouva', 'hpp'],
            ['Plný úvazek', 'hpp'],
            ['hlavní pracovní poměr', 'hpp'],
            ['Full-time', 'hpp'],
            ['DPP', 'dpp'],
            ['dpp ', 'dpp'],
            ['Dohoda o provedení práce', 'dpp'],
            ['Agreement to complete a job', 'dpp'],
            ['DPČ', 'dpc'],
            ['DPC', 'dpc'],
            ['dohoda o pracovní činnosti', 'dpc'],
            ['Agreement to perform work activity', 'dpc'],
        ];
        for (const [text, type] of cases) expect(parseContractType(text), text).toEqual({ type, unknown: false });
    });

    it('blank means HPP; anything else is HPP with a warning', () => {
        expect(parseContractType('')).toEqual({ type: 'hpp', unknown: false });
        expect(parseContractType('brigáda')).toEqual({ type: 'hpp', unknown: true });
    });

    it('a row with an unreadable contract still imports, with the text kept for the warning', () => {
        const sheet = [
            ['E-mail', 'Typ smlouvy'],
            ['a@x.cz', 'DPČ'],
            ['b@x.cz', 'brigáda'],
            ['c@x.cz', ''],
        ];
        const m = detectMapping(sheet);
        const rows = buildRows(sheet, m.mapping, m.hasHeader, new Set(), ROLES);
        expect(rows.map((r) => [r.contractType, r.contractUnknown, r.issue])).toEqual([
            ['dpc', null, null],
            ['hpp', 'brigáda', null],
            ['hpp', null, null],
        ]);
    });
});

describe('plan limit math', () => {
    it('unlimited plans fit everything', () => {
        expect(limitFit(null, 40, 12)).toEqual({ fits: 12, total: 12, limited: false });
    });
    it('counts the room left', () => {
        expect(limitFit(5, 2, 10)).toEqual({ fits: 3, total: 10, limited: true });
        expect(limitFit(15, 2, 10)).toEqual({ fits: 10, total: 10, limited: false });
        expect(limitFit(15, 5, 10)).toEqual({ fits: 10, total: 10, limited: false });
    });
    it('never goes negative when already over the limit', () => {
        expect(limitFit(5, 8, 3)).toEqual({ fits: 0, total: 3, limited: true });
        expect(limitFit(5, 5, 0)).toEqual({ fits: 0, total: 0, limited: false });
    });
});

describe('detectMapping: tricky headers', () => {
    it('a postal "Adresa" left of "E-mail" does not take the e-mail column', () => {
        const { mapping } = detectMapping([['Jméno', 'Příjmení', 'Adresa', 'E-mail'], ['Jan', 'Novák', 'Praha 1', 'jan@example.com']]);
        expect(mapping.email).toBe(3);
    });

    it('"Name" + "Surname" keeps the first name', () => {
        const sheet = [['Name', 'Surname', 'Email'], ['Jane', 'Doe', 'jane@example.com']];
        const { mapping, hasHeader } = detectMapping(sheet);
        expect(mapping.firstName).toBe(0);
        expect(mapping.fullName).toBe(-1);
        const [row] = buildRows(sheet, mapping, hasHeader, new Set(), ROLES);
        expect([row.firstName, row.lastName]).toEqual(['Jane', 'Doe']);
    });
});
