import { describe, expect, it } from 'vitest';
import { monthDate, monthKeyOf, readLogCsv, readState, readSummary, sortForSheet, stamp, type RotaReadRow } from './rotaReadLog';

const row = (over: Partial<RotaReadRow>): RotaReadRow => ({
    user_id: 'u',
    member_name: 'Eva',
    shift_count: 3,
    first_published_at: '2027-01-01T17:00:00Z',
    last_change_at: '2027-01-01T17:00:00Z',
    acknowledged_at: null,
    stale: false,
    ...over,
});

describe('rota read log', () => {
    it('reads the state: unread, read, changed after reading', () => {
        expect(readState(row({}))).toBe('unread');
        expect(readState(row({ acknowledged_at: '2027-01-02T08:00:00Z' }))).toBe('read');
        expect(readState(row({ acknowledged_at: '2027-01-02T08:00:00Z', stale: true }))).toBe('stale');
    });

    it('counts only fresh confirmations as read ("7 / 9")', () => {
        const rows = [
            row({ user_id: 'a', acknowledged_at: 'x' }),
            row({ user_id: 'b', acknowledged_at: 'x', stale: true }),
            row({ user_id: 'c' }),
        ];
        expect(readSummary(rows)).toEqual({ read: 1, total: 3, stale: 1, outstanding: 2 });
    });

    it('lists who still has to read it first, then by name', () => {
        const rows = [
            row({ user_id: 'a', member_name: 'Adam', acknowledged_at: 'x' }),
            row({ user_id: 'b', member_name: 'Běla', acknowledged_at: 'x', stale: true }),
            row({ user_id: 'c', member_name: 'Cyril' }),
            row({ user_id: 'd', member_name: 'Čeněk' }),
        ];
        expect(sortForSheet(rows).map((r) => r.member_name)).toEqual(['Cyril', 'Čeněk', 'Běla', 'Adam']);
    });

    it('month helpers', () => {
        expect(monthDate('2027-01')).toBe('2027-01-01');
        expect(monthKeyOf(new Date(2026, 11, 31), 1)).toBe('2027-01');
        expect(monthKeyOf(new Date(2026, 11, 31))).toBe('2026-12');
        expect(stamp(null)).toBe('');
        expect(stamp('2027-01-05T13:03:00')).toBe('2027-01-05 13:03');
    });

    it('CSV: BOM, Czech separator, quoting, status words', () => {
        const csv = readLogCsv(
            [row({ member_name: 'Nováková; Petra', acknowledged_at: null })],
            '2027-01',
            { member: 'Člen', month: 'Měsíc', shifts: 'Směny', published: 'Zveřejněno', changed: 'Změna', acknowledged: 'Přečteno', status: 'Stav', state: { read: 'ano', unread: 'ne', stale: 'změna' } },
            true,
        );
        expect(csv.startsWith('﻿Člen;Měsíc;Směny;Zveřejněno;Změna;Přečteno;Stav\r\n')).toBe(true);
        expect(csv).toContain('"Nováková; Petra";2027-01;3;');
        expect(csv.trimEnd().endsWith(';ne')).toBe(true);
    });

    it('CSV: a name Excel would run as a formula is neutralised', () => {
        const labels = { member: 'M', month: 'Mo', shifts: 'S', published: 'P', changed: 'C', acknowledged: 'A', status: 'St', state: { read: 'r', unread: 'u', stale: 's' } };
        const csv = readLogCsv([row({ member_name: '=HYPERLINK("http://x","klik")' }), row({ user_id: 'v', member_name: '+420 Eva' })], '2027-01', labels, false);
        expect(csv).toContain(`"'=HYPERLINK(""http://x"",""klik"")",2027-01,3,`);
        expect(csv).toContain(`'+420 Eva,2027-01,3,`);
        expect(csv).not.toMatch(/(^|\n|,)[=+@-]/);
    });
});
