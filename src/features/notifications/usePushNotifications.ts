import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Capacitor, type PluginListenerHandle } from '@capacitor/core';
import { useQueryClient } from '@tanstack/react-query';
import { saveDeviceToken } from './pushService';

/**
 * --- usePushNotifications ---
 * Native-only push registration: requests permission, registers with FCM/APNs,
 * stores the device token (per user), and routes a tapped notification to the
 * screen named in its `data.route`. A foreground push just refreshes the
 * in-app notification feed so the bell stays in sync. No-op on web.
 */
export function usePushNotifications(userId: string | undefined): void {
    const navigate = useNavigate();
    const qc = useQueryClient();
    // useNavigate() is a new function on every route change (BrowserRouter): as an
    // effect dependency it re-registered the token and re-asked for permission on
    // every tap. Read it through a ref instead.
    const navRef = useRef(navigate);
    useEffect(() => {
        navRef.current = navigate;
    }, [navigate]);

    useEffect(() => {
        if (!userId || !Capacitor.isNativePlatform()) return;

        const handles: PluginListenerHandle[] = [];
        let active = true;

        (async () => {
            const { PushNotifications } = await import('@capacitor/push-notifications');

            let perm = await PushNotifications.checkPermissions();
            // Ask once; after a "no" ('prompt-with-rationale') don't pop the dialog again.
            if (perm.receive === 'prompt') {
                perm = await PushNotifications.requestPermissions();
            }
            if (perm.receive !== 'granted' || !active) return;

            // Listeners first: the 'registration' event can fire as soon as
            // register() is called, before a listener added after it exists.
            const listeners: Array<() => Promise<PluginListenerHandle>> = [
                () =>
                    PushNotifications.addListener('registration', (token) => {
                        if (!active) return; // signed out meanwhile: don't bind the token to them again
                        localStorage.setItem('push-token', token.value); // so logout can unregister it
                        saveDeviceToken(token.value, Capacitor.getPlatform()).catch((err) => {
                            console.warn('[push] could not register the device token', err);
                        });
                    }),
                () =>
                    PushNotifications.addListener('registrationError', (err) => {
                        console.warn('[push] registration error', err);
                    }),
                // Foreground delivery: keep the in-app feed fresh.
                () =>
                    PushNotifications.addListener('pushNotificationReceived', () => {
                        void qc.invalidateQueries({ queryKey: ['notifications'] });
                    }),
                // Tap: deep-link to the route carried in the payload, if any.
                () =>
                    PushNotifications.addListener('pushNotificationActionPerformed', (action) => {
                        const route = action.notification?.data?.route;
                        void qc.invalidateQueries({ queryKey: ['notifications'] }); // the tapped one may not be loaded yet
                        if (typeof route === 'string' && route.startsWith('/')) navRef.current(route);
                    }),
            ];
            for (const add of listeners) {
                const handle = await add();
                // Cleaned up while we awaited (logout / user switch): drop it now, don't leak it.
                if (!active) {
                    void handle.remove();
                    return;
                }
                handles.push(handle);
            }

            await PushNotifications.register();
        })();

        return () => {
            active = false;
            handles.forEach((h) => h.remove());
        };
    }, [userId, qc]);
}
