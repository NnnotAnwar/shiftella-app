import { aggregate, isIsoDate, parseRange, pragueToday } from './usage.ts';

function eq(a: unknown, b: unknown) {
    if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`);
}

const NOW = new Date('2026-12-12T23:30:00Z'); // already 13 Dec in Prague (UTC+1)

Deno.test('Prague today', () => eq(pragueToday(NOW), '2026-12-13'));

Deno.test('isIsoDate', () => {
    eq(isIsoDate('2026-12-12'), true);
    eq(isIsoDate('2026-02-30'), false);
    eq(isIsoDate('2026-1-2'), false);
    eq(isIsoDate('yesterday'), false);
});

Deno.test('parseRange defaults, clamp and errors', () => {
    eq(parseRange(new URLSearchParams(''), NOW), { from: '2026-11-14', to: '2026-12-13' });
    eq(parseRange(new URLSearchParams('from=2026-12-01&to=2026-12-05'), NOW), { from: '2026-12-01', to: '2026-12-05' });
    eq(parseRange(new URLSearchParams('from=2020-01-01'), NOW), { from: '2025-11-08', to: '2026-12-13' });
    eq(parseRange(new URLSearchParams('from=2026-13-01'), NOW), { error: 'from must be a date (YYYY-MM-DD)' });
    eq(parseRange(new URLSearchParams('to=x'), NOW), { error: 'to must be a date (YYYY-MM-DD)' });
    eq(parseRange(new URLSearchParams('from=2026-12-10&to=2026-12-01'), NOW), { error: 'from must not be after to' });
});

Deno.test('aggregate groups device rows, keeps nulls, sorts by day', () => {
    const base = { platform: 'android', app_version: '1.15.0', os: 'Android 16', country: 'CZ', signed_in: true };
    eq(
        aggregate([
            { ...base, day: '2026-12-12', opens: 3 },
            { ...base, day: '2026-12-11', opens: 1 },
            { ...base, day: '2026-12-12', opens: 4 },
            { ...base, day: '2026-12-12', country: null, opens: 1 },
        ]),
        [
            { day: '2026-12-11', ...base, devices: 1, opens: 1 },
            { day: '2026-12-12', ...base, country: null, devices: 1, opens: 1 },
            { day: '2026-12-12', ...base, devices: 2, opens: 7 },
        ].map(({ day, platform, app_version, os, country, signed_in, devices, opens }) => ({ day, platform, app_version, os, country, signed_in, devices, opens })),
    );
});
