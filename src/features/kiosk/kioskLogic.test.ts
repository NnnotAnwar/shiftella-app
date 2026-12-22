import { describe, expect, it } from 'vitest';
import {
    PIN_MAX,
    filterKioskMembers,
    formatPairCode,
    formatWorked,
    isValidPin,
    isWeakPin,
    kioskErrorText,
    kioskGreeting,
    kioskPairLink,
    kioskRouteFromLink,
    normalizePairCode,
    pairCodeFromScan,
    pairCodeFromSearch,
    pressPinKey,
    todaySections,
} from './kioskLogic';
import { qrPath } from './qrPath';

// Echoes the key and its variables so the assertions read the wiring, not copy.
const t = (k: string, v?: Record<string, string | number>) => (v ? `${k}|${Object.entries(v).map(([a, b]) => `${a}=${b}`).join(',')}` : k);
const clock = (iso: string) => iso.slice(11, 16);

describe('PIN pad', () => {
    it('appends digits up to the maximum, back deletes, clear empties', () => {
        let pin = '';
        for (const d of ['1', '2', '3', '4', '5', '6', '7'] as const) pin = pressPinKey(pin, d);
        expect(pin).toHaveLength(PIN_MAX);
        expect(pin).toBe('123456');
        expect(pressPinKey(pin, 'back')).toBe('12345');
        expect(pressPinKey('', 'back')).toBe('');
        expect(pressPinKey(pin, 'clear')).toBe('');
    });

    it('accepts 4–6 digits only', () => {
        expect(isValidPin('123')).toBe(false);
        expect(isValidPin('1234')).toBe(true);
        expect(isValidPin('123456')).toBe(true);
        expect(isValidPin('1234567')).toBe(false);
        expect(isValidPin('12a4')).toBe(false);
    });

    it('flags easy PINs without blocking odd ones', () => {
        for (const p of ['1111', '1234', '4321', '7890', '0987', '999999']) expect(isWeakPin(p)).toBe(true);
        for (const p of ['2580', '1357', '4096', '123']) expect(isWeakPin(p)).toBe(false);
    });
});

describe('result copy', () => {
    it('formats worked time', () => {
        expect(formatWorked(509)).toBe('8 h 29 min');
        expect(formatWorked(45)).toBe('45 min');
        expect(formatWorked(60)).toBe('1 h 0 min');
        expect(formatWorked(-3)).toBe('0 min');
    });

    it('greets on clock-in', () => {
        const g = kioskGreeting({ ok: true, action: 'in', name: 'Jana', at: '2026-12-15T08:02:00Z', started_at: '2026-12-15T08:02:00Z', worked_minutes: null }, t as never, clock);
        expect(g).toEqual({ tone: 'in', title: 'kiosk.hello|name=Jana', detail: 'kiosk.clockedIn|time=08:02' });
    });

    it('says goodbye with the worked time on clock-out', () => {
        const g = kioskGreeting({ ok: true, action: 'out', name: 'Jana', at: '2026-12-15T16:31:00Z', started_at: '2026-12-15T08:02:00Z', worked_minutes: 509 }, t as never, clock);
        expect(g.tone).toBe('out');
        expect(g.title).toBe('kiosk.bye|name=Jana');
        expect(g.detail).toBe('kiosk.clockedOut|time=16:31,worked=8 h 29 min');
    });

    it('falls back to start/end when the server sent no minutes', () => {
        const g = kioskGreeting({ ok: true, action: 'out', name: 'Jana', at: '2026-12-15T09:00:00Z', started_at: '2026-12-15T08:15:00Z', worked_minutes: null }, t as never, clock);
        expect(g.detail).toContain('worked=45 min');
    });

    it('never tells "no PIN" or "not a member" apart from a wrong PIN', () => {
        expect(kioskErrorText('wrong_pin', t as never)).toBe('kiosk.err.wrongPin');
        expect(kioskErrorText('not_member', t as never)).toBe('kiosk.err.wrongPin');
    });

    it('maps the other refusals', () => {
        expect(kioskErrorText('locked', t as never, { until: '08:30' })).toBe('kiosk.err.lockedUntil|time=08:30');
        expect(kioskErrorText('locked', t as never)).toBe('kiosk.err.locked');
        expect(kioskErrorText('rate_limited', t as never)).toBe('kiosk.err.slowDown');
        expect(kioskErrorText('device_locked', t as never)).toBe('kiosk.err.slowDown');
        expect(kioskErrorText('too_soon', t as never, { started: '08:02' })).toBe('kiosk.err.tooSoon|time=08:02');
        expect(kioskErrorText('already_in', t as never)).toBe('kiosk.err.alreadyIn');
        expect(kioskErrorText('offline', t as never)).toBe('kiosk.err.offline');
        expect(kioskErrorText('network_required', t as never)).toBe('kiosk.err.network');
        expect(kioskErrorText('plan', t as never)).toBe('kiosk.err.plan');
        expect(kioskErrorText('unpaired', t as never)).toBe('kiosk.err.unpaired');
        expect(kioskErrorText('invalid', t as never)).toBe('kiosk.err.badCode');
        expect(kioskErrorText('boom', t as never)).toBe('kiosk.err.generic');
    });
});

describe('name search', () => {
    const members = [
        { id: '1', name: 'Jana N.', has_pin: true },
        { id: '2', name: 'Šárka K.', has_pin: false },
        { id: '3', name: 'Petr Č.', has_pin: true },
    ];
    it('ignores case and accents', () => {
        expect(filterKioskMembers(members, 'sar').map((m) => m.id)).toEqual(['2']);
        expect(filterKioskMembers(members, 'JANA').map((m) => m.id)).toEqual(['1']);
        expect(filterKioskMembers(members, '  ')).toHaveLength(3);
        expect(filterKioskMembers(members, 'xyz')).toEqual([]);
    });
});

describe('pairing code', () => {
    it('normalises what people type', () => {
        expect(normalizePairCode(' abcd-2345 ')).toBe('ABCD2345');
        expect(normalizePairCode('abcd2345xyz')).toBe('ABCD2345');
        expect(formatPairCode('abcd2345')).toBe('ABCD-2345');
        expect(formatPairCode('ab')).toBe('AB');
    });

    it('reads the code from the QR link only when complete', () => {
        expect(pairCodeFromSearch('?code=abcd-2345')).toBe('ABCD2345');
        expect(pairCodeFromSearch('?code=ABC')).toBeNull();
        expect(pairCodeFromSearch('')).toBeNull();
    });

    it('builds the QR link', () => {
        expect(kioskPairLink('https://shiftella.app/', 'abcd-2345')).toBe('https://shiftella.app/kiosk?code=ABCD2345');
    });
});

describe('scanned QR → pairing code', () => {
    it('accepts the full pairing link (prod, preprod, local, demo hash route)', () => {
        expect(pairCodeFromScan('https://shiftella.app/kiosk?code=ABCD2345')).toBe('ABCD2345');
        expect(pairCodeFromScan(kioskPairLink('https://shiftella.app', 'abcd-2345'))).toBe('ABCD2345');
        expect(pairCodeFromScan('  https://dev.shiftella.app/kiosk/?code=abcd-2345\n')).toBe('ABCD2345');
        expect(pairCodeFromScan('http://127.0.0.1:5199/kiosk?code=ABCD2345')).toBe('ABCD2345');
        expect(pairCodeFromScan('https://shiftella.app/demo/index.html#/kiosk?code=ABCD2345')).toBe('ABCD2345');
    });

    it('accepts the bare code, with or without the dash', () => {
        expect(pairCodeFromScan('ABCD2345')).toBe('ABCD2345');
        expect(pairCodeFromScan('abcd-2345')).toBe('ABCD2345');
        expect(pairCodeFromScan(' ABCD 2345 ')).toBe('ABCD2345');
    });

    it('rejects junk: other links, incomplete codes, free text, product barcodes', () => {
        expect(pairCodeFromScan('')).toBeNull();
        expect(pairCodeFromScan('hello world 123')).toBeNull();
        expect(pairCodeFromScan('ABC2345')).toBeNull();
        expect(pairCodeFromScan('ABCD23456')).toBeNull();
        expect(pairCodeFromScan('8594001234567')).toBeNull();
        expect(pairCodeFromScan('https://example.com/?code=ABCD2345')).toBeNull();
        expect(pairCodeFromScan('https://shiftella.app/login?code=ABCD2345')).toBeNull();
        expect(pairCodeFromScan('https://shiftella.app/kiosk')).toBeNull();
        expect(pairCodeFromScan('https://shiftella.app/kiosk?code=ABC')).toBeNull();
        expect(pairCodeFromScan('javascript:alert(1)//kiosk?code=ABCD2345')).toBeNull();
        expect(pairCodeFromScan('WIFI:S:cafe;T:WPA;P:secret;;')).toBeNull();
    });
});

describe('opened link → app route (App Links)', () => {
    const host = 'shiftella.app';
    it('routes the kiosk link into the app, keeping a valid code', () => {
        expect(kioskRouteFromLink('https://shiftella.app/kiosk?code=abcd-2345', host)).toBe('/kiosk?code=ABCD2345');
        expect(kioskRouteFromLink('https://shiftella.app/kiosk', host)).toBe('/kiosk');
        expect(kioskRouteFromLink('https://shiftella.app/kiosk/?code=bad', host)).toBe('/kiosk');
    });

    it('leaves every other link alone', () => {
        expect(kioskRouteFromLink('https://shiftella.app/login', host)).toBeNull();
        expect(kioskRouteFromLink('https://evil.example/kiosk?code=ABCD2345', host)).toBeNull();
        expect(kioskRouteFromLink('http://shiftella.app/kiosk?code=ABCD2345', host)).toBeNull();
        expect(kioskRouteFromLink('not a url', host)).toBeNull();
    });
});

describe('QR drawing', () => {
    it('draws one square per dark module', () => {
        expect(qrPath([
            [true, false],
            [false, true],
        ])).toBe('M0 0h1v1h-1zM1 1h1v1h-1z');
    });
});

describe('Today sections', () => {
    const row = (user_id: string, status: 'arrived' | 'late' | 'upcoming' = 'upcoming') => ({
        user_id, name: user_id, starts_at: '2026-12-15T08:00:00Z', ends_at: '2026-12-15T16:00:00Z', arrived_at: null, status,
    });
    const own = { id: 'own', name: 'Vinohrady' };

    it('an older server (no locations) gives one own section', () => {
        const s = todaySections({ today: [row('jana')] }, own);
        expect(s).toEqual([{ id: 'own', name: 'Vinohrady', own: true, rows: [row('jana')], alsoAtWork: [], atWork: 0 }]);
    });

    it('puts the own location first, keeps it even when empty, drops other empty ones', () => {
        const s = todaySections(
            {
                today: [],
                locations: [
                    { id: 'a', name: 'Anděl', own: false, present: [], today: [row('petr', 'late')] },
                    { id: 'own', name: 'Vinohrady', own: true, present: [], today: [] },
                    { id: 'b', name: 'Brno', own: false, present: [], today: [] },
                ],
            },
            own,
        );
        expect(s.map((x) => x.id)).toEqual(['own', 'a']);
        expect(s[0].rows).toEqual([]);
    });

    it('lists people at work without a rota row there, and counts everyone at work', () => {
        const s = todaySections(
            {
                today: [],
                locations: [
                    {
                        id: 'own', name: 'Vinohrady', own: true,
                        present: [{ id: 'jana', name: 'Jana N.', since: '2026-12-15T07:58:00Z' }, { id: 'eva', name: 'Eva K.', since: '2026-12-15T09:00:00Z' }],
                        today: [row('jana', 'arrived')],
                    },
                    { id: 'c', name: 'Cheb', own: false, present: [{ id: 'ota', name: 'Ota B.', since: '2026-12-15T10:00:00Z' }], today: [] },
                ],
            },
            own,
        );
        expect(s[0].alsoAtWork.map((p) => p.id)).toEqual(['eva']);
        expect(s[0].atWork).toBe(2);
        expect(s[1]).toMatchObject({ id: 'c', rows: [], atWork: 1 });
        expect(s[1].alsoAtWork.map((p) => p.id)).toEqual(['ota']);
    });
});
