import { Capacitor } from '@capacitor/core';

/**
 * The web origin for links that leave the device (auth emails, invites). The
 * native app has no web origin of its own — Android's WebView is
 * https://localhost — so it uses the public web URL (VITE_PUBLIC_SITE_URL),
 * falling back to https://shiftella.app.
 */
export function appOrigin(): string {
    if (!Capacitor.isNativePlatform()) return window.location.origin;
    return import.meta.env.VITE_PUBLIC_SITE_URL || 'https://shiftella.app';
}
