/**
 * --- MEMBER IMPORT: PURE LOGIC ---
 * Everything about an Excel / CSV member import that doesn't touch React or
 * the network: CSV parsing, header auto-detection (Czech + English), row
 * validation and the plan-limit math. The modal just wires these together.
 */
import { DEFAULT_CONTRACT_TYPE, type ContractType } from '@shared/labourLaw';

export type ImportField = 'email' | 'firstName' | 'lastName' | 'fullName' | 'role' | 'contractType';
export const IMPORT_FIELDS: readonly ImportField[] = ['email', 'firstName', 'lastName', 'fullName', 'role', 'contractType'];

/** Column index per field (-1 = not in the file). */
export type ColumnMapping = Record<ImportField, number>;

export const EMPTY_MAPPING: ColumnMapping = { email: -1, firstName: -1, lastName: -1, fullName: -1, role: -1, contractType: -1 };

/** Lowercase, no diacritics, letters/digits only: "E-mailová adresa" → "emailovaadresa". */
export function normalizeHeader(value: string): string {
    return value
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '');
}

// Normalized header spellings people actually use (Czech + English exports).
const HEADER_ALIASES: Record<ImportField, readonly string[]> = {
    email: ['email', 'mail', 'emailovaadresa', 'emailadresa', 'emailaddress', 'adresa', 'kontaktniemail', 'pracovniemail', 'workemail'],
    firstName: ['jmeno', 'krestnijmeno', 'firstname', 'first', 'givenname', 'forename', 'kjmeno'],
    lastName: ['prijmeni', 'lastname', 'last', 'surname', 'familyname'],
    fullName: [
        'jmenoaprijmeni', 'jmenoprijmeni', 'celejmeno', 'fullname', 'name', 'nazev', 'zamestnanec', 'employee', 'osoba', 'clen', 'member',
        // Surname first — the usual order in Czech HR / payroll exports (see LAST_FIRST_HEADERS).
        'prijmeniajmeno', 'prijmenijmeno', 'lastnamefirstname', 'surnamefirstname', 'surnamename',
    ],
    role: ['role', 'pozice', 'funkce', 'position', 'jobtitle', 'title', 'pracovnipozice', 'uroven', 'level'],
    contractType: [
        'typsmlouvy', 'druhsmlouvy', 'smlouva', 'pracovnipomer', 'typpracovnihopomeru', 'druhpracovnihopomeru', 'pomer',
        'typpomeru', 'druhpomeru', 'typuvazku', 'contract', 'contracttype', 'typeofcontract', 'employmenttype', 'employment',
    ],
};

/** Full-name headers whose cells read "Nováková Jana" (surname first). */
const LAST_FIRST_HEADERS: readonly string[] = ['prijmeniajmeno', 'prijmenijmeno', 'lastnamefirstname', 'surnamefirstname', 'surnamename'];

/**
 * The contract type written in a cell: HPP / pracovní smlouva / plný úvazek →
 * hpp; DPP / dohoda o provedení práce → dpp; DPČ / DPC / dohoda o pracovní
 * činnosti → dpc. Blank → hpp. Anything else → hpp, flagged `unknown` (the
 * row still imports — the type can be changed on the member later).
 */
export function parseContractType(value: string): { type: ContractType; unknown: boolean } {
    const v = normalizeHeader(value);
    if (!v) return { type: DEFAULT_CONTRACT_TYPE, unknown: false };
    // Order matters: "dohoda o pracovní činnosti" also contains "pracovní".
    if (v.startsWith('dpc') || v.includes('pracovnicinnost') || v.includes('workactivit') || v.includes('workingactivit')) return { type: 'dpc', unknown: false };
    if (v.startsWith('dpp') || v.includes('provedeniprace') || v.includes('completeajob') || v.includes('performwork') || v.includes('performajob')) {
        return { type: 'dpp', unknown: false };
    }
    if (
        v.startsWith('hpp') ||
        v === 'pp' ||
        ['smlouv', 'uvazek', 'pracovnipomer', 'employment', 'fulltime', 'parttime'].some((w) => v.includes(w))
    ) {
        return { type: 'hpp', unknown: false };
    }
    return { type: DEFAULT_CONTRACT_TYPE, unknown: true };
}

export const looksLikeEmail = (value: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());

/**
 * Finds the columns in the first row. Without a recognizable header (the
 * file starts straight with data) the email column is guessed from content
 * and `hasHeader` is false, so the first row is imported too.
 */
export function detectMapping(rows: string[][]): { mapping: ColumnMapping; hasHeader: boolean } {
    const mapping: ColumnMapping = { ...EMPTY_MAPPING };
    const first = rows[0] ?? [];
    const normalized = first.map((c) => normalizeHeader(String(c ?? '')));
    let matched = 0;
    for (const field of IMPORT_FIELDS) {
        // Best alias first, not the left-most column: "Adresa" (a street) left of
        // "E-mail" must not win the e-mail column.
        let idx = -1;
        for (const alias of HEADER_ALIASES[field]) {
            idx = normalized.findIndex((h, i) => h === alias && !Object.values(mapping).includes(i));
            if (idx >= 0) break;
        }
        if (idx >= 0) {
            mapping[field] = idx;
            matched++;
        }
    }
    // "Name" + "Surname": the name column holds the first name.
    if (mapping.fullName >= 0 && mapping.lastName >= 0 && mapping.firstName < 0) {
        mapping.firstName = mapping.fullName;
        mapping.fullName = -1;
    }
    // A full-name column is only useful when there are no separate name columns.
    if (mapping.firstName >= 0 && mapping.lastName >= 0) mapping.fullName = -1;
    const firstRowHasEmail = first.some((c) => looksLikeEmail(String(c ?? '')));
    if (matched > 0 && !firstRowHasEmail) return { mapping, hasHeader: true };

    // Headerless: pick the column that holds the most emails.
    const counts = new Map<number, number>();
    for (const row of rows.slice(0, 50)) {
        row.forEach((c, i) => {
            if (looksLikeEmail(String(c ?? ''))) counts.set(i, (counts.get(i) ?? 0) + 1);
        });
    }
    const best = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0];
    return { mapping: { ...EMPTY_MAPPING, email: best ? best[0] : -1 }, hasHeader: false };
}

// ---------------------------------------------------------------------------
// CSV
// ---------------------------------------------------------------------------

/**
 * The delimiter used in the first line: tab (Excel "Unicode text" / a pasted
 * sheet), `;` (Czech Excel) or `,`. Characters inside quotes don't count, and
 * a tie goes to the rarer-in-text delimiter (tab, then `;`): a header like
 * `Příjmení, jméno<TAB>E-mail` used to be split on the comma.
 */
export function detectDelimiter(text: string): string {
    const counts = new Map<string, number>([['\t', 0], [';', 0], [',', 0]]);
    let quoted = false;
    let started = false; // blank lines before the header don't end the first line
    for (const ch of text) {
        if (!quoted && (ch === '\n' || ch === '\r')) {
            if (started) break;
            continue;
        }
        started = true;
        if (ch === '"') quoted = !quoted;
        else if (!quoted && counts.has(ch)) counts.set(ch, counts.get(ch)! + 1);
    }
    let best = ',';
    let bestCount = 0;
    for (const [d, n] of counts) {
        if (n > bestCount) {
            best = d;
            bestCount = n;
        }
    }
    return best;
}

const isBlankRow = (r: readonly string[]) => !r.some((c) => String(c ?? '').trim() !== '');

/** How many blank rows the grid starts with (trimBlankRows drops them; line numbers add them back). */
export function leadingBlankRows(rows: readonly string[][]): number {
    let n = 0;
    while (n < rows.length && isBlankRow(rows[n])) n++;
    return n;
}

/** Drops blank rows at the start and the end; blank rows in between stay, so row numbers match the file. */
export function trimBlankRows(rows: string[][]): string[][] {
    let start = 0;
    let end = rows.length;
    while (start < end && isBlankRow(rows[start])) start++;
    while (end > start && isBlankRow(rows[end - 1])) end--;
    return rows.slice(start, end);
}

/**
 * RFC 4180-ish parser: quoted fields, doubled quotes, CRLF/LF, BOM. Blank
 * lines at the start / end are dropped; those in between stay (as rows of
 * empty cells — buildRows skips them) so the preview's line numbers are the
 * rows the user sees in Excel.
 */
export function parseCsv(input: string, delimiter = detectDelimiter(input.replace(/^\uFEFF/, ''))): string[][] {
    return trimBlankRows(parseCsvRaw(input, delimiter));
}

/** parseCsv without trimming the blank rows at the start / end. */
export function parseCsvRaw(input: string, delimiter = detectDelimiter(input.replace(/^\uFEFF/, ''))): string[][] {
    const text = input.replace(/^\uFEFF/, '');
    const rows: string[][] = [];
    let row: string[] = [];
    let field = '';
    let quoted = false;
    for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        if (quoted) {
            if (ch === '"') {
                if (text[i + 1] === '"') {
                    field += '"';
                    i++;
                } else quoted = false;
            } else field += ch;
        } else if (ch === '"' && field === '') {
            quoted = true;
        } else if (ch === delimiter) {
            row.push(field);
            field = '';
        } else if (ch === '\n' || ch === '\r') {
            if (ch === '\r' && text[i + 1] === '\n') i++;
            row.push(field);
            rows.push(row);
            row = [];
            field = '';
        } else field += ch;
    }
    if (field !== '' || row.length > 0) {
        row.push(field);
        rows.push(row);
    }
    return rows;
}

/**
 * Decodes an uploaded CSV: UTF-16 when it starts with a UTF-16 BOM (Excel's
 * "Unicode text"), else UTF-8 when valid, otherwise Windows-1250 (what Czech
 * Excel writes by default with "CSV (oddělený středníkem)").
 */
export function decodeCsv(bytes: ArrayBuffer | Uint8Array): string {
    const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b);
    if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder('utf-16be').decode(b);
    try {
        return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
        return new TextDecoder('windows-1250').decode(bytes);
    }
}

/** Downloadable template (UTF-8 with BOM so Excel shows the diacritics). */
export function templateCsv(language: 'en' | 'cs'): string {
    const lines =
        language === 'cs'
            ? ['E-mail;Jméno;Příjmení;Role;Typ smlouvy', 'jana.novakova@example.com;Jana;Nováková;Zaměstnanec;HPP', 'petr.svoboda@example.com;Petr;Svoboda;;DPP']
            : ['Email,First name,Last name,Role,Contract type', 'jane.doe@example.com,Jane,Doe,Employee,HPP', 'john.smith@example.com,John,Smith,,DPP'];
    return '\uFEFF' + lines.join('\r\n') + '\r\n';
}

// ---------------------------------------------------------------------------
// Rows + validation
// ---------------------------------------------------------------------------

export interface RoleOption {
    id: string;
    name: string;
    base_role: string;
}

export type RowIssue = 'invalidEmail' | 'duplicate' | 'member' | null;

export interface ImportRow {
    /** 1-based line in the file (as the user sees it in Excel). */
    line: number;
    email: string;
    firstName: string | null;
    lastName: string | null;
    /** The role text from the file, as written. */
    roleText: string | null;
    /** Matched organization role; null → the chosen default role is used. */
    roleId: string | null;
    /** Role text given but not found among the roles you may assign. */
    roleNotFound: boolean;
    /** Contract type (blank or unreadable cell → HPP). */
    contractType: ContractType;
    /** The contract cell as written, when it couldn't be read (a warning, not a skip). */
    contractUnknown: string | null;
    /** Blocking problem: the row is skipped. */
    issue: RowIssue;
}

// Zero-width characters (U+200B–U+200D, U+2060, BOM) ride along when a list is
// copied from a web page or chat; trim() keeps them, and "jana@firma.cz\u200B"
// passed the email check and got invited as a different, undeliverable address.
const cell = (row: string[], idx: number) => (idx >= 0 ? String(row[idx] ?? '').replace(/[\u200B-\u200D\u2060\uFEFF]/g, '').trim() : '');

/**
 * "Jana Nováková" → ["Jana", "Nováková"]; "Nováková, Jana" → ["Jana", "Nováková"].
 * `lastFirst` (a "Příjmení a jméno" column): "Nováková Jana" → ["Jana", "Nováková"].
 */
export function splitFullName(full: string, lastFirst = false): [string | null, string | null] {
    const value = full.trim().replace(/\s+/g, ' ');
    if (!value) return [null, null];
    if (value.includes(',')) {
        const [last, first] = value.split(',').map((s) => s.trim());
        return [first || null, last || null];
    }
    if (lastFirst) {
        const j = value.lastIndexOf(' ');
        return j < 0 ? [null, value] : [value.slice(j + 1), value.slice(0, j)];
    }
    const i = value.indexOf(' ');
    return i < 0 ? [value, null] : [value.slice(0, i), value.slice(i + 1)];
}

/**
 * Turns the sheet into validated rows. `existingEmails` = people already in
 * the organization (lowercase). `roles` = the roles the importer may assign.
 */
export function buildRows(
    rows: string[][],
    mapping: ColumnMapping,
    hasHeader: boolean,
    existingEmails: ReadonlySet<string>,
    roles: readonly RoleOption[],
    /** The file row the grid starts on (1-based) — data that begins lower in the sheet keeps Excel's numbers. */
    firstLine = 1,
): ImportRow[] {
    const byName = new Map<string, RoleOption>();
    for (const r of roles) {
        byName.set(normalizeHeader(r.name), r);
        byName.set(normalizeHeader(r.base_role), byName.get(normalizeHeader(r.base_role)) ?? r);
    }
    // A "Příjmení a jméno" header: the full-name cells start with the surname.
    const lastFirst = hasHeader && mapping.fullName >= 0 && LAST_FIRST_HEADERS.includes(normalizeHeader(String(rows[0]?.[mapping.fullName] ?? '')));
    const seen = new Set<string>();
    const out: ImportRow[] = [];
    rows.forEach((row, i) => {
        if (hasHeader && i === 0) return;
        if (!row.some((c) => String(c ?? '').trim() !== '')) return;
        const email = cell(row, mapping.email).toLowerCase();
        let firstName = cell(row, mapping.firstName) || null;
        let lastName = cell(row, mapping.lastName) || null;
        if (!firstName && !lastName && mapping.fullName >= 0) [firstName, lastName] = splitFullName(cell(row, mapping.fullName), lastFirst);
        // Only a "Jméno" column, holding the whole name → split it.
        else if (firstName && !lastName && mapping.lastName < 0 && firstName.includes(' ')) [firstName, lastName] = splitFullName(firstName);
        const roleText = cell(row, mapping.role) || null;
        const role = roleText ? byName.get(normalizeHeader(roleText)) ?? null : null;
        const contractText = cell(row, mapping.contractType);
        const contract = parseContractType(contractText);

        let issue: RowIssue = null;
        if (!looksLikeEmail(email)) issue = 'invalidEmail';
        else if (seen.has(email)) issue = 'duplicate';
        else if (existingEmails.has(email)) issue = 'member';
        if (looksLikeEmail(email)) seen.add(email);

        out.push({
            line: i + firstLine,
            email,
            firstName,
            lastName,
            roleText,
            roleId: role?.id ?? null,
            roleNotFound: !!roleText && !role,
            contractType: contract.type,
            contractUnknown: contract.unknown ? contractText : null,
            issue,
        });
    });
    return out;
}

/** How many valid rows fit under the plan's member limit (null = unlimited). */
export function limitFit(limit: number | null, currentMembers: number, importable: number): { fits: number; total: number; limited: boolean } {
    if (limit === null) return { fits: importable, total: importable, limited: false };
    const room = Math.max(0, limit - currentMembers);
    return { fits: Math.min(room, importable), total: importable, limited: importable > room };
}

export const isImportable = (row: ImportRow) => row.issue === null;
