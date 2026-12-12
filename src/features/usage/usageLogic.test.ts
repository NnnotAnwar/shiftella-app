import { describe, it, expect } from 'vitest';
import { isNewOpen, periodStart, platformParts, summarize, systemLabel, type AppOpenRow } from './usageLogic';

const row = (p: Partial<AppOpenRow>): AppOpenRow => ({
    day: '2026-12-12',
    platform: 'android',
    app_version: '1.16.0',
    os: 'Android 16',
    country: 'CZ',
    signed_in: true,
    opens: 1,
    ...p,
});

describe('usage logic', () => {
    it('finds the first day of a period, across months', () => {
        expect(periodStart('2026-12-12', 1)).toBe('2026-12-12');
        expect(periodStart('2026-12-12', 14)).toBe('2026-11-29');
        expect(periodStart('2026-03-01', 2)).toBe('2026-02-28');
    });

    it('labels systems from the user agent fragment', () => {
        expect(systemLabel('iPhone OS 18')).toBe('iOS 18');
        expect(systemLabel('CPU OS 17')).toBe('iOS 17');
        expect(systemLabel('Android 16')).toBe('Android 16');
        expect(systemLabel('Mac OS X 10')).toBe('macOS');
        expect(systemLabel('Windows NT 10.0')).toBe('Windows');
        expect(systemLabel(null)).toBeNull();
    });

    it('counts devices per day and platform, with empty days filled in', () => {
        const s = summarize(
            [
                row({ opens: 3 }),
                row({ platform: 'web', app_version: '1.16.0', os: 'Mac OS X 10', signed_in: true }),
                row({ day: '2026-12-11', country: 'PL', signed_in: false, app_version: '1.15.0', os: 'Android 13' }),
                row({ day: '2026-11-01' }), // outside the period
            ],
            '2026-12-12',
            7,
        );
        expect(s.days).toHaveLength(7);
        expect(s.days[0]).toMatchObject({ day: '2026-12-12', devices: 2, opens: 4, byPlatform: { android: 1, ios: 0, web: 1 } });
        expect(s.days[1]).toMatchObject({ day: '2026-12-11', devices: 1 });
        expect(s.days[6]).toMatchObject({ day: '2026-12-06', devices: 0, opens: 0 });
        expect(s.today.devices).toBe(2);
        expect(s.deviceDays).toBe(3);
        expect(s.opens).toBe(5);
        expect(s.avgPerDay).toBeCloseTo(3 / 7);
        expect(s.signedInShare).toBeCloseTo(2 / 3);
        expect(s.countries).toEqual([
            { key: 'CZ', devices: 2 },
            { key: 'PL', devices: 1 },
        ]);
        // Web has no app version of its own; newest version first.
        expect(s.versions).toEqual([
            { key: '1.16.0', devices: 1 },
            { key: '1.15.0', devices: 1 },
        ]);
        expect(s.systems.map((c) => c.key)).toEqual(['Android 13', 'Android 16', 'macOS']);
    });

    it('handles an empty period', () => {
        const s = summarize([], '2026-12-12', 14);
        expect(s.deviceDays).toBe(0);
        expect(s.avgPerDay).toBe(0);
        expect(s.signedInShare).toBe(0);
        expect(s.days.every((d) => d.devices === 0)).toBe(true);
    });

    it('sorts versions numerically, not as text', () => {
        const s = summarize([row({ app_version: '1.9.2' }), row({ app_version: '1.16.0' }), row({ app_version: '1.10.0' })], '2026-12-12', 1);
        expect(s.versions.map((v) => v.key)).toEqual(['1.16.0', '1.10.0', '1.9.2']);
    });

    it('lists platforms in a fixed order and leaves zeros out', () => {
        expect(platformParts({ android: 2, ios: 0, web: 1 })).toEqual([
            { platform: 'android', devices: 2 },
            { platform: 'web', devices: 1 },
        ]);
    });

    it('treats an open as new only after the gap', () => {
        expect(isNewOpen(null, 1000, 500)).toBe(true);
        expect(isNewOpen(1000, 1400, 500)).toBe(false);
        expect(isNewOpen(1000, 1500, 500)).toBe(true);
    });
});
