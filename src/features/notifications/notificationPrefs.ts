import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '@shared/api/supabaseClient';
import { useAuthContext } from '@features/auth/AuthContext';
import { useTranslation } from '@shared/preferences/PreferencesContext';
import { toast } from '@shared/toast/toastStore';

/**
 * Per-user push notification preferences (gates push delivery; the in-app feed
 * always shows everything). A missing row means "all on".
 */
export interface NotificationPrefs {
    push_enabled: boolean;
    shifts: boolean;
    account: boolean;
    requests: boolean;
}

type PrefKey = keyof NotificationPrefs;

export const DEFAULT_NOTIFICATION_PREFS: NotificationPrefs = {
    push_enabled: true,
    shifts: true,
    account: true,
    requests: true,
};

async function fetchPrefs(userId: string): Promise<NotificationPrefs> {
    const { data, error } = await supabase
        .from('notification_preferences')
        .select('push_enabled, shifts, account, requests')
        .eq('user_id', userId)
        .maybeSingle();
    if (error) throw error;
    return { ...DEFAULT_NOTIFICATION_PREFS, ...(data ?? {}) };
}

/**
 * Load + optimistically update the current user's notification preferences.
 * Switches stay disabled until `loaded` (a tap before that would act on the
 * defaults). A failed load keeps them disabled and sets `failed` — showing the
 * defaults (all on) would claim settings the person may have turned off;
 * `retry()` loads again. A change writes only the switched key (a new row gets the DB
 * defaults, all on, for the rest) and rolls back with a toast if it fails —
 * unless the same switch was flipped again meanwhile.
 */
export function useNotificationPrefs() {
    const { user } = useAuthContext();
    const t = useTranslation();
    const [prefs, setPrefs] = useState<NotificationPrefs>(DEFAULT_NOTIFICATION_PREFS);
    const [loaded, setLoaded] = useState(false);
    const [failed, setFailed] = useState(false);
    const [attempt, setAttempt] = useState(0);
    // Latest change per key, so a late failure doesn't undo a newer flip.
    const versions = useRef<Partial<Record<PrefKey, number>>>({});

    // Keyed on the id: a refreshed profile object is the same person, no reload.
    const userId = user?.id;
    useEffect(() => {
        if (!userId) return;
        let active = true;
        fetchPrefs(userId)
            .then((p) => {
                if (!active) return;
                setPrefs(p);
                setFailed(false);
                setLoaded(true);
            })
            .catch((err) => {
                console.error('Failed to load notification settings:', err);
                if (!active) return;
                // Lock the switches too: they'd show values we couldn't load.
                setLoaded(false);
                setFailed(true);
            });
        return () => {
            active = false;
        };
    }, [userId, attempt]);

    const retry = useCallback(() => {
        setFailed(false);
        setAttempt((n) => n + 1);
    }, []);

    const update = useCallback(
        (patch: Partial<NotificationPrefs>) => {
            if (!user) return;
            const keys = Object.keys(patch) as PrefKey[];
            const previous: Partial<NotificationPrefs> = {};
            const stamp: Partial<Record<PrefKey, number>> = {};
            for (const k of keys) {
                previous[k] = prefs[k];
                stamp[k] = versions.current[k] = (versions.current[k] ?? 0) + 1;
            }
            setPrefs((prev) => ({ ...prev, ...patch }));

            const rollback = () => {
                setPrefs((cur) => {
                    const next = { ...cur };
                    for (const k of keys) if (versions.current[k] === stamp[k]) next[k] = previous[k]!;
                    return next;
                });
                toast(t('settings.notif.saveFailed'), 'error');
            };
            void (async () => {
                try {
                    const { error } = await supabase
                        .from('notification_preferences')
                        .upsert({ user_id: user.id, ...patch, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
                    if (error) rollback();
                } catch {
                    rollback();
                }
            })();
        },
        [user, prefs, t],
    );

    return { prefs, loaded, failed, retry, update };
}
