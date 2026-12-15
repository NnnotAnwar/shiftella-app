import { describe, expect, it } from 'vitest';
import { billedPrice, changeKind, planFits, planHighlights, quotePlans } from './plans';

describe('billedPrice', () => {
    it('Team: 449 Kč covers up to 15 people, each one above +35 Kč (quantity = members)', () => {
        expect(billedPrice('team', 'month', 14)).toEqual({ quantity: 14, unitCzk: 449, extraMembers: 0, extraUnitCzk: 35, totalCzk: 449 });
        expect(billedPrice('team', 'month', 15)).toMatchObject({ extraMembers: 0, totalCzk: 449 });
        expect(billedPrice('team', 'month', 16)).toMatchObject({ quantity: 16, extraMembers: 1, totalCzk: 484 });
        expect(billedPrice('team', 'month', 40)).toMatchObject({ extraMembers: 25, totalCzk: 449 + 25 * 35 });
        expect(billedPrice('team', 'year', 3)).toEqual({ quantity: 3, unitCzk: 4308, extraMembers: 0, extraUnitCzk: 336, totalCzk: 4308 });
        expect(billedPrice('team', 'year', 23)).toMatchObject({ extraMembers: 8, totalCzk: 4308 + 8 * 336 });
    });

    it('no price jump at the 16th person: each person adds the same 35 Kč', () => {
        for (let n = 15; n < 60; n++) {
            expect(billedPrice('team', 'month', n + 1).totalCzk - billedPrice('team', 'month', n).totalCzk).toBe(35);
        }
    });

    it('Business bills members with a minimum of 10', () => {
        expect(billedPrice('business', 'month', 3)).toMatchObject({ quantity: 10, unitCzk: 45, totalCzk: 450 });
        expect(billedPrice('business', 'month', 23)).toMatchObject({ quantity: 23, unitCzk: 45, totalCzk: 1035 });
        expect(billedPrice('business', 'year', 12)).toMatchObject({ quantity: 12, unitCzk: 432, totalCzk: 5184 });
    });
});

describe('planFits', () => {
    it('Free up to 5 people and 1 location; Team any number of people, up to 3 locations; Business always', () => {
        expect(planFits('free', 5, 1)).toBe(true);
        expect(planFits('free', 6, 1)).toBe(false);
        expect(planFits('free', 2, 2)).toBe(false);
        expect(planFits('team', 100, 3)).toBe(true);
        expect(planFits('team', 4, 4)).toBe(false);
        expect(planFits('business', 500, 40)).toBe(true);
    });
});

describe('quotePlans (landing calculator)', () => {
    it('small team, one location: Free is the cheapest', () => {
        const { quotes, cheapest } = quotePlans(4, 1, 'month');
        expect(cheapest).toBe('free');
        expect(quotes.map((q) => [q.plan, q.fits, q.monthlyCzk])).toEqual([
            ['free', true, 0],
            ['team', true, 449],
            ['business', true, 450],
        ]);
    });

    it('8 people: Team (449) beats Business (10 × 45 = 450)', () => {
        const { quotes, cheapest } = quotePlans(8, 2, 'month');
        expect(cheapest).toBe('team');
        expect(quotes[0].fits).toBe(false);
        expect(quotes[1].perPersonCzk).toBe(56.13);
    });

    it('Team stays cheaper than Business with many people (35 < 45 per extra person)', () => {
        const { quotes, cheapest } = quotePlans(30, 3, 'month');
        expect(cheapest).toBe('team');
        expect(quotes[1].monthlyCzk).toBe(449 + 15 * 35);
        expect(quotes[2].monthlyCzk).toBe(30 * 45);
    });

    it('from 4 locations only Business fits', () => {
        const { quotes, cheapest } = quotePlans(8, 4, 'month');
        expect(cheapest).toBe('business');
        expect(quotes.map((q) => q.fits)).toEqual([false, false, true]);
        expect(quotes[2].monthlyCzk).toBe(450);
    });

    it('yearly: per-month price and the yearly total', () => {
        const { quotes, cheapest } = quotePlans(20, 2, 'year');
        expect(cheapest).toBe('team');
        expect(quotes[0].yearlyTotalCzk).toBeNull();
        expect(quotes[1]).toMatchObject({ monthlyCzk: 359 + 5 * 28, yearlyTotalCzk: 4308 + 5 * 336 });
        expect(quotes[2]).toMatchObject({ monthlyCzk: 20 * 36, yearlyTotalCzk: 20 * 432 });
        expect(quotePlans(20, 2, 'month').quotes[1].yearlyTotalCzk).toBeNull();
    });

    it('clamps nonsense input to at least one person and one location', () => {
        const { quotes, cheapest } = quotePlans(0, 0, 'month');
        expect(cheapest).toBe('free');
        expect(quotes[1].perPersonCzk).toBe(449);
    });
});

describe('changeKind (mirrors prorationForChange in the Edge Functions)', () => {
    const p = (plan: 'team' | 'business', interval: 'month' | 'year') => ({ plan, interval });

    it('a higher plan or a longer interval is an upgrade (charged now)', () => {
        expect(changeKind(p('team', 'month'), p('business', 'month'), false)).toBe('upgrade');
        expect(changeKind(p('team', 'month'), p('team', 'year'), false)).toBe('upgrade');
        expect(changeKind(p('business', 'month'), p('team', 'year'), false)).toBe('upgrade');
    });

    it('anything else is a downgrade (credited)', () => {
        expect(changeKind(p('business', 'month'), p('team', 'month'), false)).toBe('downgrade');
        expect(changeKind(p('team', 'year'), p('team', 'month'), false)).toBe('downgrade');
        expect(changeKind(p('business', 'year'), p('team', 'month'), false)).toBe('downgrade');
    });

    it('nothing is charged while trialing', () => {
        expect(changeKind(p('team', 'month'), p('business', 'year'), true)).toBe('trial');
    });
});

describe('planHighlights (follow the gate they ride on)', () => {
    it('kiosk, venue Wi-Fi, the rota read log and the labour-law warnings are all Team', () => {
        expect(planHighlights('free')).toEqual([]);
        expect(planHighlights('team')).toEqual(['venueNetwork', 'kiosk', 'rotaReadLog', 'labourLaw']);
        expect(planHighlights('business')).toEqual([]);
    });
});
