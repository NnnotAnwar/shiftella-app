import { describe, it, expect } from 'vitest';
import type { Shift } from '@shared/types';
import { makeExportLabels, teamTimesheetCsv, timesheetCsv } from './exportShifts';

const t = ((key: string) => key) as never;

const shift = (id: string, start: string, end: string | null, location_id = 'loc1'): Shift => ({
    id,
    user_id: 'u1',
    location_id,
    previous_location_id: null,
    organization_id: 'org1',
    started_at: start,
    ended_at: end,
    role: 'Employee',
});

// 3 × 1 h 20 min = 4 h: rows of 1.33 h (2 decimals, like payroll), total 4.
const shifts = [
    shift('a', '2026-12-01T08:00:00Z', '2026-12-01T09:20:00Z'),
    shift('b', '2026-12-02T08:00:00Z', '2026-12-02T09:20:00Z', 'evil'),
    shift('c', '2026-12-03T08:00:00Z', '2026-12-03T09:20:00Z'),
];
const locationName = (id: string) => (id === 'evil' ? '=HYPERLINK("http://x")' : 'Café, Main St');

const lines = (csv: string) => csv.replace(/^\uFEFF/, '').split('\r\n');

describe('timesheet CSV', () => {
    it('Czech-style for cs: semicolons, decimal comma, 2 decimals', () => {
        const csv = timesheetCsv({ employeeName: 'Anna', periodLabel: '2026-12', shifts, locationName, labels: makeExportLabels(t, 'cs') });
        const rows = lines(csv);
        expect(csv.startsWith('\uFEFF')).toBe(true);
        expect(rows[3].split(';')).toHaveLength(8); // header
        expect(rows[4]).toContain(';Café, Main St;'); // a comma needs no quotes with ";"
        expect(rows[4].endsWith(';1,33;0;1,33')).toBe(true);
        expect(rows[rows.length - 1].endsWith(';4;0;4')).toBe(true);
    });

    it('comma + decimal point for en', () => {
        const csv = timesheetCsv({ employeeName: 'Anna', periodLabel: '2026-12', shifts, locationName, labels: makeExportLabels(t, 'en') });
        const rows = lines(csv);
        expect(rows[4]).toContain(',"Café, Main St",');
        expect(rows[4].endsWith(',1.33,0,1.33')).toBe(true);
    });

    it('a location or name that looks like a formula is neutralised', () => {
        const csv = timesheetCsv({ employeeName: 'Anna', periodLabel: '2026-12', shifts, locationName, labels: makeExportLabels(t, 'en') });
        expect(csv).toContain(`"'=HYPERLINK(""http://x"")"`);
        expect(csv).not.toMatch(/(^|[,;\n])=HYPERLINK/);

        const team = teamTimesheetCsv({
            periodLabel: '2026-12',
            locationName,
            groups: [{ employeeName: '+Mallory', shifts }],
            labels: makeExportLabels(t, 'sk'),
        });
        expect(lines(team)[4].startsWith("'+Mallory;")).toBe(true);
        expect(team).not.toMatch(/(^|[,;\n])[=+]/);
    });
});
