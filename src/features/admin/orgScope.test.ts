import { describe, expect, it } from 'vitest';
import { orgOptions, rankOrgOptions } from './orgScope';

const org = (id: string, name: string, people: number, demo = 0, created_at = '2026-12-01T10:00:00Z') => ({
    id,
    name,
    created_at,
    profiles: [...Array.from({ length: people }, () => ({ demo_batch: null })), ...Array.from({ length: demo }, () => ({ demo_batch: 'b1' }))],
});

describe('orgOptions', () => {
    it('puts my organization first, then the biggest real teams', () => {
        const opts = orgOptions([org('a', 'Alpha', 1), org('b', 'Beta', 5), org('me', 'Mine', 1)], 'me');
        expect(opts.map((o) => o.id)).toEqual(['me', 'b', 'a']);
        expect(opts[0].mine).toBe(true);
    });

    it('counts demo staff apart from real people', () => {
        const [o] = orgOptions([org('c', 'Cafe Demo', 1, 8)], null);
        expect(o.people).toBe(1);
        expect(o.demo).toBe(8);
    });

    it('flags organizations that share a name, newest first among equals', () => {
        const opts = orgOptions(
            [org('h1', 'Hola', 1, 0, '2026-12-12T03:41:00Z'), org('h2', 'hola ', 1, 0, '2026-12-12T03:41:17Z'), org('x', 'Xyz', 1)],
            null,
        );
        expect(opts.filter((o) => o.duplicate).map((o) => o.id)).toEqual(['h2', 'h1']);
        expect(opts.find((o) => o.id === 'x')?.duplicate).toBe(false);
    });

    it("names the org's highest-ranked real member as its contact", () => {
        const [o] = orgOptions(
            [
                {
                    id: 'c',
                    name: 'Cafe',
                    profiles: [
                        { email: 'staff@x.io', role: { rank: 0 } },
                        { email: 'boss@x.io', role: { rank: 40 } },
                        { email: 'demo@demo.invalid', role: { rank: 90 }, demo_batch: 'b1' },
                    ],
                },
            ],
            null,
        );
        expect(o.contact).toBe('boss@x.io');
    });

    it('ranks server summaries the same way (own first, then by size)', () => {
        const opts = rankOrgOptions(
            [
                { id: 'a', name: 'Hola', people: 1, demo: 0, created_at: '2026-12-12', contact: 'a@x.io' },
                { id: 'b', name: 'hola ', people: 3, demo: 8, created_at: '2026-12-11', contact: 'b@x.io' },
                { id: 'me', name: 'Mine', people: 0, demo: 0, created_at: null, contact: null },
            ],
            'me',
        );
        expect(opts.map((o) => o.id)).toEqual(['me', 'b', 'a']);
        expect(opts.filter((o) => o.duplicate).map((o) => o.id)).toEqual(['b', 'a']);
    });
});
