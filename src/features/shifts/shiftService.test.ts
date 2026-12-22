import { beforeEach, describe, expect, it, vi } from 'vitest';

// A recording stand-in for the supabase query builder: `.range()` serves a page
// of `table` rows, anything else resolves to `result`.
type Call = [string, ...unknown[]];
const calls: Call[] = [];
let table: unknown[] = [];
let result: { data: unknown; error: unknown } = { data: [], error: null };
let rpcResult: { data: unknown; error: unknown } = { data: null, error: null };

function builder(name: string) {
    calls.push(['from', name]);
    let page: [number, number] | null = null;
    const q: Record<string, unknown> = {};
    for (const m of ['select', 'eq', 'is', 'gte', 'lt', 'order', 'limit', 'insert', 'update', 'single', 'maybeSingle']) {
        q[m] = (...args: unknown[]) => {
            calls.push([m, ...args]);
            return q;
        };
    }
    q.range = (from: number, to: number) => {
        calls.push(['range', from, to]);
        page = [from, to];
        return q;
    };
    q.then = (ok: (v: unknown) => unknown) =>
        Promise.resolve(page ? { data: table.slice(page[0], page[1] + 1), error: null } : result).then(ok);
    return q;
}
vi.mock('@shared/api/supabaseClient', () => ({
    supabase: { from: (t: string) => builder(t) },
    kioskClient: () => ({ rpc: () => Promise.resolve(rpcResult) }),
}));

import { shiftService } from './shiftService';
import { AlreadyClockedInError } from './clockErrors';
import { timesheetService } from '@features/timesheets/timesheetService';
import { kioskService } from '@features/kiosk/kioskService';

const row = (i: number) => ({
    id: `s${String(i).padStart(5, '0')}`,
    user_id: 'u1',
    location_id: 'loc1',
    previous_location_id: null,
    organization_id: 'org1',
    started_at: new Date(Date.UTC(2020, 0, 1) + i * 3_600_000).toISOString(),
    ended_at: null,
    role: 'Employee',
});

const user = {
    id: 'u1',
    username: 'alice',
    first_name: 'Alice',
    last_name: 'A',
    email: 'a@x.io',
    role: { name: 'Employee', is_admin: false, rank: 0 },
    organization_id: 'org1',
};

beforeEach(() => {
    calls.length = 0;
    table = [];
    result = { data: [], error: null };
    rpcResult = { data: null, error: null };
});

describe('long lists are read page by page (PostgREST stops at 1000 rows)', () => {
    it('getAllUserShifts reads every page, newest first with a tie-breaker', async () => {
        table = Array.from({ length: 2345 }, (_, i) => row(i));
        const all = await shiftService.getAllUserShifts('u1');
        expect(all).toHaveLength(2345);
        expect(calls.filter((c) => c[0] === 'range')).toEqual([
            ['range', 0, 999],
            ['range', 1000, 1999],
            ['range', 2000, 2999],
        ]);
        expect(calls).toContainEqual(['order', 'started_at', { ascending: false }]);
        expect(calls).toContainEqual(['order', 'id', { ascending: true }]);
    });

    it('exactly 1000 rows ask once more and stop at the empty page', async () => {
        table = Array.from({ length: 1000 }, (_, i) => row(i));
        expect(await timesheetService.getMemberShifts('u1')).toHaveLength(1000);
        expect(calls.filter((c) => c[0] === 'range')).toHaveLength(2);
    });

    it('getMonthShifts pages too, inside the month', async () => {
        table = Array.from({ length: 1500 }, (_, i) => row(i));
        expect(await timesheetService.getMonthShifts('2026-12')).toHaveLength(1500);
        expect(calls.filter((c) => c[0] === 'gte' && c[1] === 'started_at')).toHaveLength(2);
    });
});

describe('one open shift per person', () => {
    it('a clock-in that hits the unique index (23505) is "already clocked in"', async () => {
        result = { data: null, error: { code: '23505', message: 'duplicate key value violates unique constraint "shifts_one_open_per_user"' } };
        await expect(shiftService.startShift(user, 'loc1')).rejects.toBeInstanceOf(AlreadyClockedInError);
    });

    it('other errors pass through unchanged', async () => {
        const err = { code: 'P0001', message: 'VENUE_NETWORK_REQUIRED: …' };
        result = { data: null, error: err };
        await expect(shiftService.startShift(user, 'loc1')).rejects.toBe(err);
    });

    it('getActiveShift asks for the newest one only, so two open rows cannot crash it', async () => {
        result = { data: row(1), error: null };
        expect((await shiftService.getActiveShift('u1'))?.id).toBe('s00001');
        expect(calls).toContainEqual(['order', 'started_at', { ascending: false }]);
        expect(calls).toContainEqual(['limit', 1]);
    });

    it('the kiosk answers a clock-in race with already_in', async () => {
        rpcResult = { data: null, error: { code: '23505', message: 'duplicate key value' } };
        expect(await kioskService.clock('token', 'u1', '1234')).toEqual({ ok: false, error: 'already_in' });
    });
});
