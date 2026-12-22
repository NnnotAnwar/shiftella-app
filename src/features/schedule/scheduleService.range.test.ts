import { beforeEach, describe, expect, it, vi } from 'vitest';

// A stand-in query builder serving `rows` page by page through .range(from, to).
type Call = [string, ...unknown[]];
const calls: Call[] = [];
let rows: unknown[] = [];
function builder(table: string) {
    calls.push(['from', table]);
    let from = 0;
    let to = Infinity;
    const q: Record<string, unknown> = {};
    for (const m of ['select', 'gte', 'lt', 'order']) {
        q[m] = (...args: unknown[]) => {
            calls.push([m, ...args]);
            return q;
        };
    }
    q.range = (f: number, t: number) => {
        calls.push(['range', f, t]);
        from = f;
        to = t;
        return q;
    };
    q.then = (ok: (v: unknown) => unknown) => Promise.resolve({ data: rows.slice(from, to + 1), error: null }).then(ok);
    return q;
}
vi.mock('@shared/api/supabaseClient', () => ({ supabase: { from: (t: string) => builder(t) } }));
vi.mock('@shared/api/orgScope', () => ({ inActiveOrg: (q: unknown) => q }));

import { scheduleService } from './scheduleService';

const shift = (i: number) => ({
    id: `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`,
    user_id: '00000000-0000-4000-8000-000000000001',
    organization_id: '00000000-0000-4000-8000-000000000002',
    location_id: null,
    starts_at: '2027-01-04T07:00:00+00:00',
    ends_at: '2027-01-04T15:00:00+00:00',
    all_day: false,
    note: null,
    published: true,
    created_by: null,
    created_at: '2026-12-01T10:00:00+00:00',
    updated_at: '2026-12-01T10:00:00+00:00',
});

beforeEach(() => {
    calls.length = 0;
});

describe('scheduleService.getRange', () => {
    it('reads past the 1000-row cap, page by page, in a stable order', async () => {
        rows = Array.from({ length: 2345 }, (_, i) => shift(i));
        const out = await scheduleService.getRange('2027-01-01T00:00:00Z', '2027-02-01T00:00:00Z');
        expect(out).toHaveLength(2345);
        expect(calls.filter((c) => c[0] === 'range')).toEqual([
            ['range', 0, 999],
            ['range', 1000, 1999],
            ['range', 2000, 2999],
        ]);
        // Same start for everyone at 08:00 → the id must break ties, or pages overlap.
        expect(calls).toContainEqual(['order', 'id', { ascending: true }]);
    });
});
