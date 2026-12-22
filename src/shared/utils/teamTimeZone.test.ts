import { describe, it, expect, afterEach, vi } from 'vitest';
import { formatUtcOffset, timeZoneMismatch, zoneOffsetMinutes } from './teamTimeZone';

describe('team time zone', () => {
    afterEach(() => vi.restoreAllMocks());

    it('knows Prague in winter and summer', () => {
        expect(zoneOffsetMinutes('Europe/Prague', new Date('2026-12-22T12:00:00Z'))).toBe(60);
        expect(zoneOffsetMinutes('Europe/Prague', new Date('2026-07-01T12:00:00Z'))).toBe(120);
        expect(zoneOffsetMinutes('Asia/Kolkata', new Date('2026-12-22T12:00:00.789Z'))).toBe(330);
        expect(zoneOffsetMinutes('America/New_York', new Date('2026-12-22T12:00:00Z'))).toBe(-300);
    });

    it('formats offsets', () => {
        expect(formatUtcOffset(60)).toBe('UTC+1');
        expect(formatUtcOffset(330)).toBe('UTC+5:30');
        expect(formatUtcOffset(-180)).toBe('UTC−3');
        expect(formatUtcOffset(0)).toBe('UTC');
    });

    it('a device on Czech (or the same) time sees no mismatch', () => {
        const at = new Date('2026-12-22T12:00:00Z');
        vi.spyOn(at, 'getTimezoneOffset').mockReturnValue(-60);
        expect(timeZoneMismatch(at)).toBeNull();
    });

    it('a device elsewhere does', () => {
        const at = new Date('2026-12-22T12:00:00Z');
        vi.spyOn(at, 'getTimezoneOffset').mockReturnValue(-180);
        expect(timeZoneMismatch(at)).toEqual({ device: 180, team: 60 });
    });
});
