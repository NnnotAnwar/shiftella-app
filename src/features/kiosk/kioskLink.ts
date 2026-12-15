import { Capacitor } from '@capacitor/core';
import { APP_URL } from '@shared/brand';
import { DEMO_PATH, IS_DEMO_BUILD } from '@shared/demoBuild';
import { kioskPairLink, normalizePairCode } from './kioskLogic';

/**
 * The link the pairing QR carries. The native app has no web origin of its own,
 * so it points at the public site (the tablet opens it in its browser, or types
 * the code into the app); the browser demo stays inside the demo build.
 */
export function kioskPairUrl(code: string): string {
    if (IS_DEMO_BUILD) return `${window.location.origin}${DEMO_PATH}#/kiosk?code=${normalizePairCode(code)}`;
    const origin = Capacitor.isNativePlatform() ? import.meta.env.VITE_PUBLIC_SITE_URL || APP_URL : window.location.origin;
    return kioskPairLink(origin, code);
}
