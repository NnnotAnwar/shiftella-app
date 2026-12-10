import { describe, expect, it } from 'vitest';
import { BUSINESS, businessLine, isRegistered } from './business';

const REGISTERED = { name: 'Jan Novák', address: 'Dlouhá 1, 110 00 Praha 1', ico: '12345678' };

describe('business registration', () => {
    it('is empty until the živnost is registered', () => {
        expect(isRegistered(BUSINESS)).toBe(false);
        expect(businessLine('cs')).toBeNull();
    });

    it('needs a name, an address and an 8-digit IČO', () => {
        expect(isRegistered(REGISTERED)).toBe(true);
        expect(isRegistered({ ...REGISTERED, ico: '1234567' })).toBe(false);
        expect(isRegistered({ ...REGISTERED, ico: '1234567a' })).toBe(false);
        expect(isRegistered({ ...REGISTERED, address: ' ' })).toBe(false);
        expect(isRegistered({ ...REGISTERED, name: '' })).toBe(false);
    });

    it('names the business with its IČO and register in each language', () => {
        expect(businessLine('cs', REGISTERED)).toBe('Jan Novák, Dlouhá 1, 110 00 Praha 1, IČO 12345678, fyzická osoba zapsaná v živnostenském rejstříku');
        expect(businessLine('en', REGISTERED)).toContain('IČO 12345678, a sole trader registered in the Czech Trade Register');
        expect(businessLine('sk', REGISTERED)).toContain('IČO 12345678');
        expect(businessLine('uk', REGISTERED)).toContain('IČO 12345678');
    });
});
