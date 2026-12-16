import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';

/**
 * --- KIOSK DEVICE TOKEN ---
 * The tablet's only credential: a 64-hex random token, handed out once by
 * kiosk_pair(). Native keeps it in Preferences (outside the WebView DOM, like
 * the auth session — see authStorage); the web build in localStorage.
 * The server stores only its SHA-256 hash. Never logged.
 */
export const KIOSK_TOKEN_KEY = import.meta.env.VITE_DEMO_BUILD === '1' ? 'shiftella-demo-kiosk-token' : 'shiftella-kiosk-token';

// Same flag as IS_DEMO_BUILD in @shared/demoBuild (not imported: that module pulls in
// @capacitor/browser, too heavy for this tiny storage helper and its tests).
const IS_DEMO_BUILD = import.meta.env.VITE_DEMO_BUILD === '1';
const isNative = () => Capacitor.isNativePlatform();
/**
 * The browser demo (shiftella.app/demo/) shares its origin with the real app:
 * its fake token lives in this tab only, under its own key, so trying the demo
 * kiosk never turns the real app in the same browser into a kiosk.
 */
const webStorage = () => (IS_DEMO_BUILD ? window.sessionStorage : window.localStorage);

/** A token as kiosk_pair() makes them; anything else is treated as "not paired". */
export function isKioskToken(v: unknown): v is string {
    return typeof v === 'string' && /^[a-f0-9]{64}$/.test(v);
}

export const kioskToken = {
    async get(): Promise<string | null> {
        try {
            const value = isNative() ? (await Preferences.get({ key: KIOSK_TOKEN_KEY })).value : webStorage().getItem(KIOSK_TOKEN_KEY);
            return isKioskToken(value) ? value : null;
        } catch {
            return null;
        }
    },
    async set(token: string): Promise<void> {
        if (!isKioskToken(token)) throw new Error('Invalid kiosk token.');
        if (isNative()) await Preferences.set({ key: KIOSK_TOKEN_KEY, value: token });
        else webStorage().setItem(KIOSK_TOKEN_KEY, token);
    },
    async clear(): Promise<void> {
        try {
            if (isNative()) await Preferences.remove({ key: KIOSK_TOKEN_KEY });
            else webStorage().removeItem(KIOSK_TOKEN_KEY);
        } catch {
            /* storage off: nothing to forget */
        }
    },
};
