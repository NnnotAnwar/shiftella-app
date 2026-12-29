import { describe, expect, it } from 'vitest';
import { cellKey, monthBounds, monthsOf, nextWeekDays, plannedRows, splitName } from './weekPlan';
import { currentStep } from './setupSteps';

describe('nextWeekDays', () => {
    it('is the Monday-first week after this one, across a new year', () => {
        const week = ['2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08', '2027-01-09', '2027-01-10'];
        expect(nextWeekDays(new Date(2026, 11, 28, 0, 1))).toEqual(week); // Monday
        expect(nextWeekDays(new Date(2027, 0, 3, 23, 59))).toEqual(week); // Sunday
    });
});

describe('plannedRows', () => {
    it('one timed shift per tapped day', () => {
        const [row] = plannedRows(new Set([cellKey('u1', '2027-01-04')]), '08:00', '16:30');
        expect(row).toEqual({
            user_id: 'u1',
            starts_at: new Date(2027, 0, 4, 8, 0).toISOString(),
            ends_at: new Date(2027, 0, 4, 16, 30).toISOString(),
            all_day: false,
        });
    });
    it('a bar that closes after midnight ends the next day', () => {
        const [row] = plannedRows(new Set([cellKey('u1', '2027-01-31')]), '18:00', '02:00');
        expect(row.ends_at).toBe(new Date(2027, 1, 1, 2, 0).toISOString());
    });
});

it('drafts over a month boundary give both months, once each', () => {
    const at = (m: number, d: number) => new Date(2027, m, d, 8).toISOString();
    expect(monthsOf([at(1, 1), at(0, 31), at(0, 30)])).toEqual(['2027-01', '2027-02']);
    expect(monthBounds('2027-12')).toEqual({ from: new Date(2027, 11, 1), to: new Date(2028, 0, 1) });
});

it('splits a typed name', () => {
    expect(splitName('  Jana  Nováková Malá ')).toEqual({ first_name: 'Jana', last_name: 'Nováková Malá' });
    expect(splitName('Jana')).toEqual({ first_name: 'Jana', last_name: null });
    expect(splitName(' ')).toEqual({ first_name: null, last_name: null });
});

describe('currentStep', () => {
    const none = { location: false, invite: false, plan: false, publish: false };
    it('starts with the location, whatever was tapped', () => {
        expect(currentStep(none, true, 'plan')).toBe('location');
    });
    it('"invite later" moves on and comes back at the end', () => {
        expect(currentStep({ ...none, location: true }, false, null)).toBe('invite');
        expect(currentStep({ ...none, location: true }, true, null)).toBe('plan');
        expect(currentStep({ ...none, location: true }, true, 'invite')).toBe('invite');
        expect(currentStep({ location: true, invite: false, plan: true, publish: true }, true, null)).toBe('invite');
    });
    it('a tapped step that is done no longer counts; all done is null', () => {
        expect(currentStep({ location: true, invite: true, plan: false, publish: false }, false, 'invite')).toBe('plan');
        expect(currentStep({ location: true, invite: true, plan: true, publish: true }, false, null)).toBeNull();
    });
});
