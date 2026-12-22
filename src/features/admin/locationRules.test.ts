import { describe, expect, it } from 'vitest';
import { locationFormError } from './locationRules';

const siblings = [
    { id: 'a', code: 'D' },
    { id: 'b', code: 'k ' },
    { id: 'c', code: 'X', archived_at: '2026-12-01T10:00:00Z' },
    { id: 'd', code: null },
];
const base = { openTime: '', closeTime: '', code: '', siblings };

describe('locationFormError', () => {
    it('needs both opening times or neither', () => {
        expect(locationFormError({ ...base, openTime: '09:00' })).toBe('locset.bothTimes');
        expect(locationFormError({ ...base, closeTime: '22:00' })).toBe('locset.bothTimes');
        expect(locationFormError({ ...base, openTime: '18:00', closeTime: '02:00' })).toBeNull();
        expect(locationFormError(base)).toBeNull();
    });

    it('refuses a letter another live location of the org uses (any case)', () => {
        expect(locationFormError({ ...base, code: 'd' })).toBe('admin.codeTaken');
        expect(locationFormError({ ...base, code: 'K' })).toBe('admin.codeTaken');
    });

    it('lets a location keep its own letter and reuse an archived one', () => {
        expect(locationFormError({ ...base, code: 'D', locationId: 'a' })).toBeNull();
        expect(locationFormError({ ...base, code: 'X' })).toBeNull();
        expect(locationFormError({ ...base, code: 'Z' })).toBeNull();
    });
});
