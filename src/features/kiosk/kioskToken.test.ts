import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const native = { on: false };
const prefs = new Map<string, string>();
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => native.on } }));
vi.mock('@capacitor/preferences', () => ({
    Preferences: {
        get: vi.fn(async ({ key }: { key: string }) => ({ value: prefs.get(key) ?? null })),
        set: vi.fn(async ({ key, value }: { key: string; value: string }) => void prefs.set(key, value)),
        remove: vi.fn(async ({ key }: { key: string }) => void prefs.delete(key)),
    },
}));

import { KIOSK_TOKEN_KEY, isKioskToken, kioskToken } from './kioskToken';

const TOKEN = 'a'.repeat(32) + '0123456789abcdef'.repeat(2);

// Node's own (empty) localStorage shadows jsdom's — give the module a real one.
const store = new Map<string, string>();
const ls = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
    clear: () => store.clear(),
};

describe('kiosk device token storage', () => {
    beforeEach(() => {
        native.on = false;
        prefs.clear();
        store.clear();
        vi.stubGlobal('localStorage', ls);
        Object.defineProperty(window, 'localStorage', { value: ls, configurable: true });
    });
    afterEach(() => vi.unstubAllGlobals());

    it('recognises only 64-hex tokens', () => {
        expect(isKioskToken(TOKEN)).toBe(true);
        expect(isKioskToken(TOKEN.toUpperCase())).toBe(false);
        expect(isKioskToken('abc')).toBe(false);
        expect(isKioskToken(null)).toBe(false);
    });

    it('web: keeps the token in localStorage and forgets it', async () => {
        expect(await kioskToken.get()).toBeNull();
        await kioskToken.set(TOKEN);
        expect(ls.getItem(KIOSK_TOKEN_KEY)).toBe(TOKEN);
        expect(await kioskToken.get()).toBe(TOKEN);
        await kioskToken.clear();
        expect(await kioskToken.get()).toBeNull();
    });

    it('treats a tampered value as not paired and refuses to store junk', async () => {
        ls.setItem(KIOSK_TOKEN_KEY, 'not-a-token');
        expect(await kioskToken.get()).toBeNull();
        await expect(kioskToken.set('nope')).rejects.toThrow();
        expect(ls.getItem(KIOSK_TOKEN_KEY)).toBe('not-a-token');
    });

    it('native: uses Preferences, not the WebView storage', async () => {
        native.on = true;
        await kioskToken.set(TOKEN);
        expect(prefs.get(KIOSK_TOKEN_KEY)).toBe(TOKEN);
        expect(ls.getItem(KIOSK_TOKEN_KEY)).toBeNull();
        expect(await kioskToken.get()).toBe(TOKEN);
        await kioskToken.clear();
        expect(prefs.has(KIOSK_TOKEN_KEY)).toBe(false);
    });
});
