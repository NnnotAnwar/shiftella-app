import { useEffect, useRef } from 'react';
import { Capacitor, type PluginListenerHandle } from '@capacitor/core';
import { App as CapacitorApp } from '@capacitor/app';
import { useAuthContext } from '@features/auth/AuthContext';
import { IS_DEMO_BUILD } from '@shared/demoBuild';
import { isNewOpen, type UsagePlatform } from './usageLogic';
import { usageService } from './usageService';

/**
 * --- APP OPEN TRACKER ---
 * Counts app opens for the anonymous usage stats (Privacy Policy → "App opens").
 * • Mobile app: on launch and when it comes back to the foreground after
 *   30+ minutes, signed in or not.
 * • Web: only while signed in (the public website is never counted), on load
 *   and when the tab is shown again after 30+ minutes.
 * Nothing is stored on the device; the server de-duplicates per day.
 * Off in dev (local .env points at prod), tests, automation and the demo.
 */

const GAP_MS = 30 * 60 * 1000;

function enabled(): boolean {
    if (IS_DEMO_BUILD || import.meta.env.DEV || import.meta.env.MODE === 'test') return false;
    if (typeof navigator !== 'undefined' && navigator.webdriver) return false;
    return true;
}

function currentPlatform(): UsagePlatform {
    const p = Capacitor.getPlatform();
    return p === 'android' || p === 'ios' ? p : 'web';
}

export function AppOpenTracker() {
    const { user, isAuthChecking } = useAuthContext();
    const signedIn = !!user;
    const lastAt = useRef<number | null>(null);
    const wasSignedIn = useRef<boolean | null>(null);
    const native = Capacitor.isNativePlatform();

    useEffect(() => {
        // Wait for the stored session: a cold start counts once, as signed in or not.
        if (!enabled() || isAuthChecking) return;
        // Web counts only the signed-in app, not landing-page visitors.
        if (!native && !signedIn) return;

        // Signing in right after opening the app marks today's count as signed in.
        const justSignedIn = signedIn && wasSignedIn.current === false;
        wasSignedIn.current = signedIn;

        const count = (force = false) => {
            const now = Date.now();
            if (!force && !isNewOpen(lastAt.current, now, GAP_MS)) return;
            lastAt.current = now;
            // Best effort: a failed count must never bother the user.
            usageService.logOpen(currentPlatform(), __APP_VERSION__).catch(() => {});
        };

        count(justSignedIn);

        let listener: PluginListenerHandle | null = null;
        let cancelled = false;
        const onVisible = () => {
            if (document.visibilityState === 'visible') count();
        };
        if (native) {
            CapacitorApp.addListener('appStateChange', ({ isActive }) => {
                if (isActive) count();
            }).then((l) => {
                if (cancelled) l.remove();
                else listener = l;
            });
        } else {
            document.addEventListener('visibilitychange', onVisible);
        }
        return () => {
            cancelled = true;
            listener?.remove();
            document.removeEventListener('visibilitychange', onVisible);
        };
    }, [native, signedIn, isAuthChecking]);

    return null;
}
