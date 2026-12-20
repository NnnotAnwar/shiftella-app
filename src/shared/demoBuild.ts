import { Browser } from '@capacitor/browser';
import { Capacitor } from '@capacitor/core';
import { APP_URL } from '@shared/brand';
import type { Language } from '@shared/i18n/translations';

/**
 * True only in the public in-browser demo build (shiftella.app/demo/, see
 * tools/screenshots/vite.config.ts — DEMO_BUILD=1). A compile-time constant, so
 * demo-only UI is dropped from the real app bundle.
 */
/**
 * Where the demo lives. The file itself, not the folder: the server's SPA
 * fallback answers /demo/ with the real app (which then redirects here).
 */
export const DEMO_PATH = '/demo/index.html';

/**
 * The demo as a link target. The native app bundles no demo, so it opens the
 * hosted one (see openDemoInApp); the web app stays on its own origin.
 */
export const DEMO_URL = Capacitor.isNativePlatform() ? `${APP_URL}${DEMO_PATH}` : DEMO_PATH;

/**
 * Click handler for "Open the demo" links. In the native app the hosted demo
 * opens in an in-app browser over the app (Chrome Custom Tabs / Safari view,
 * closed with ×) instead of sending people out to the phone's browser; on the
 * web the link's own href does the job.
 */
export function openDemoInApp(event: { preventDefault: () => void }, url: string = DEMO_URL): void {
    if (!Capacitor.isNativePlatform()) return;
    event.preventDefault();
    void Browser.open({ url });
}

/**
 * The demo opened straight on one screen: the demo build uses hash routing, so
 * `/schedule` becomes `/demo/index.html#/schedule`. No route = the demo's home.
 */
export const demoUrlAt = (route?: string): string => (route ? `${DEMO_URL}#${route}` : DEMO_URL);

export const IS_DEMO_BUILD = import.meta.env.VITE_DEMO_BUILD === '1';

/**
 * The demo kiosk: the fake backend's paired device in Karlín (tools/screenshots/fake/
 * demoData.ts, token 'd' × 64) and the PIN every demo member has (DEMO_KIOSK_PIN
 * there). DEMO_KIOSK_URL opens the demo straight on that kiosk (KioskPage reads
 * ?demo in the demo build only).
 */
export const DEMO_KIOSK_TOKEN = 'd'.repeat(64);
export const DEMO_KIOSK_PIN = '1234';
export const DEMO_KIOSK_URL = `${DEMO_PATH}#/kiosk?demo=1`;

/**
 * The demo's invented texts (notes, announcements, roles, templates) exist in
 * Czech and English: English for English readers, Czech for Czech, Slovak and
 * Ukrainian ones, whatever the UI language came from (a saved choice or the browser).
 */
export const demoContentLanguage = (lang: Language): 'cs' | 'en' => (lang === 'en' ? 'en' : 'cs');
