import { beforeEach, describe, expect, it, vi } from 'vitest';

// A recording stand-in for the supabase query builder.
type Call = [string, ...unknown[]];
const calls: Call[] = [];
let result: { data: unknown; error: unknown } = { data: [], error: null };
function builder(table: string) {
    calls.push(['from', table]);
    const q: Record<string, unknown> = {};
    for (const m of ['select', 'eq', 'update', 'delete']) {
        q[m] = (...args: unknown[]) => {
            calls.push([m, ...args]);
            return q;
        };
    }
    q.then = (ok: (v: unknown) => unknown) => Promise.resolve(result).then(ok);
    return q;
}
vi.mock('@shared/api/supabaseClient', () => ({ supabase: { from: (t: string) => builder(t) } }));
vi.mock('@shared/api/orgScope', () => ({ inActiveOrg: (q: unknown) => q }));

import { scheduleService } from './scheduleService';

beforeEach(() => {
    calls.length = 0;
    result = { data: [{ id: 't1' }], error: null };
});

describe('time off decisions are taken once', () => {
    it('decides only a still-pending request and asks for the row back', async () => {
        await scheduleService.reviewTimeOff('t1', true, 'boss', ' ok ');
        expect(calls).toContainEqual(['eq', 'id', 't1']);
        expect(calls).toContainEqual(['eq', 'status', 'pending']);
        expect(calls).toContainEqual(['select', 'id']);
        const update = calls.find((c) => c[0] === 'update')![1] as Record<string, unknown>;
        expect(update).toMatchObject({ status: 'approved', reviewed_by: 'boss', review_note: 'ok' });
    });

    it('no row back (decided by someone else, or withdrawn) → TIMEOFF_ALREADY_DECIDED', async () => {
        result = { data: [], error: null };
        await expect(scheduleService.reviewTimeOff('t1', false, 'boss')).rejects.toThrow('TIMEOFF_ALREADY_DECIDED');
    });

    it('the database trigger refusing it maps to the same code; overlap keeps its own', async () => {
        result = { data: null, error: { code: 'P0001', message: 'TIMEOFF_ALREADY_DECIDED' } };
        await expect(scheduleService.reviewTimeOff('t1', true, 'boss')).rejects.toThrow('TIMEOFF_ALREADY_DECIDED');
        result = { data: null, error: { code: '23P01', message: 'conflicting key value' } };
        await expect(scheduleService.reviewTimeOff('t1', true, 'boss')).rejects.toThrow('TIMEOFF_OVERLAP');
    });

    it('withdrawing something already decided or gone says so instead of pretending', async () => {
        await scheduleService.deleteTimeOff('t1');
        expect(calls).toContainEqual(['select', 'id']);
        result = { data: [], error: null };
        await expect(scheduleService.deleteTimeOff('t1')).rejects.toThrow('TIMEOFF_ALREADY_DECIDED');
    });
});
