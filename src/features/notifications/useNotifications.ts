import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@shared/api/supabaseClient';
import { uniqueChannelName } from '@shared/api/realtimeChannels';
import { useAuthContext } from '@features/auth/AuthContext';
import { notificationsService } from './notificationsService';
import type { RealtimeChannel } from '@supabase/supabase-js';
import type { ShiftAuditLog } from '@shared/types';

const seenKey = (userId: string) => `notifications_seen_at:${userId}`;
const dismissedKey = (userId: string) => `notifications_dismissed:${userId}`;

function loadDismissed(userId: string): Set<string> {
    try {
        const raw = localStorage.getItem(dismissedKey(userId));
        return new Set(raw ? (JSON.parse(raw) as string[]) : []);
    } catch {
        return new Set();
    }
}

// --- Seen watermark + dismissals, shared by every bell of a user -------------------
// The desktop rail and the mobile header each mount a bell; both read and write
// the same per-user state here (and other tabs' changes arrive via `storage`).
interface BellState {
    seenAt: string;
    dismissed: ReadonlySet<string>;
}
const NO_BELL: BellState = { seenAt: '', dismissed: new Set() };
const bellStates = new Map<string, BellState>();
const bellListeners = new Map<string, Set<() => void>>();

function bellState(userId: string): BellState {
    let state = bellStates.get(userId);
    if (!state) {
        state = { seenAt: localStorage.getItem(seenKey(userId)) ?? '', dismissed: loadDismissed(userId) };
        bellStates.set(userId, state);
    }
    return state;
}

function setBellState(userId: string, patch: Partial<BellState>) {
    bellStates.set(userId, { ...bellState(userId), ...patch });
    bellListeners.get(userId)?.forEach((l) => l());
}

function subscribeBell(userId: string, onChange: () => void): () => void {
    let set = bellListeners.get(userId);
    if (!set) bellListeners.set(userId, (set = new Set()));
    set.add(onChange);
    const onStorage = (e: StorageEvent) => {
        if (e.key !== null && e.key !== seenKey(userId) && e.key !== dismissedKey(userId)) return;
        bellStates.delete(userId); // re-read on the next snapshot
        onChange();
    };
    window.addEventListener('storage', onStorage);
    return () => {
        window.removeEventListener('storage', onStorage);
        set.delete(onChange);
        if (set.size === 0) {
            bellListeners.delete(userId);
            bellStates.delete(userId); // the next bell reads storage afresh
        }
    };
}

// --- Realtime: one channel per user, shared by all bells (ref-counted) ---------------
// The retry timer lives on the entry, so it survives the bell that created it
// unmounting while another bell is still there.
interface ChannelEntry {
    channel: RealtimeChannel;
    count: number;
    retry: ReturnType<typeof setTimeout> | null;
}
const notificationChannels = new Map<string, ChannelEntry>();

/**
 * --- useNotifications ---
 * The current user's notification feed (their own audit-log entries), with:
 *  - a per-device "last seen" watermark for the unread state (localStorage),
 *  - per-device dismissals (the audit rows themselves are never deleted), and
 *  - a realtime subscription so new entries arrive without a refresh.
 *
 * The seen watermark is committed by the caller (on panel close) so unread items
 * stay highlighted while the panel is open.
 */
export function useNotifications() {
    const { user } = useAuthContext();
    const userId = user?.id;
    const qc = useQueryClient();

    const query = useQuery({
        queryKey: ['notifications', userId],
        queryFn: () => notificationsService.getMyNotifications(userId!),
        enabled: !!userId,
    });

    useEffect(() => {
        if (!userId) return;
        const key = userId;

        const openChannel = (): RealtimeChannel => {
            const channel = supabase
                .channel(uniqueChannelName(`notifications_${userId}`))
                .on(
                    'postgres_changes',
                    { event: 'INSERT', schema: 'public', table: 'shift_audit_log', filter: `target_user_id=eq.${userId}` },
                    () => qc.invalidateQueries({ queryKey: ['notifications', userId] }),
                );
            channel.subscribe((status, err) => {
                if (status === 'SUBSCRIBED') {
                    console.debug(`[notifications] Realtime subscribed for user ${userId}`);
                } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
                    console.error(`[notifications] Realtime error for user ${userId}:`, err);
                    // Auto-retry after backoff — swap the channel, keep the bells' count.
                    const entry = notificationChannels.get(key);
                    if (!entry || entry.channel !== channel) return;
                    if (entry.retry) clearTimeout(entry.retry);
                    entry.retry = setTimeout(() => {
                        entry.retry = null;
                        if (notificationChannels.get(key) !== entry) return; // every bell left meanwhile
                        supabase.removeChannel(entry.channel);
                        entry.channel = openChannel();
                    }, 5000);
                } else if (status === 'CLOSED') {
                    console.warn(`[notifications] Realtime channel closed for user ${userId}`);
                }
            });
            return channel;
        };

        let entry = notificationChannels.get(key);
        if (!entry) {
            entry = { channel: openChannel(), count: 0, retry: null };
            notificationChannels.set(key, entry);
        } else if (entry.channel.state !== 'joined' && entry.channel.state !== 'joining' && !entry.retry) {
            // Bad state with no retry pending: recreate it (the other bells stay counted).
            supabase.removeChannel(entry.channel);
            entry.channel = openChannel();
        }
        entry.count += 1;

        return () => {
            const current = notificationChannels.get(key);
            if (!current) return;
            current.count -= 1;
            if (current.count <= 0) {
                if (current.retry) clearTimeout(current.retry);
                supabase.removeChannel(current.channel);
                notificationChannels.delete(key);
            }
        };
    }, [userId, qc]);

    // Seen watermark + dismissals: one shared state per user for every bell.
    const subscribe = useCallback((onChange: () => void) => (userId ? subscribeBell(userId, onChange) : () => {}), [userId]);
    const { seenAt, dismissed } = useSyncExternalStore(subscribe, () => (userId ? bellState(userId) : NO_BELL));

    const all = query.data ?? [];
    const notifications = all.filter((n) => !dismissed.has(n.id));
    const seenMs = seenAt ? new Date(seenAt).getTime() : 0;
    const isUnread = (n: ShiftAuditLog) => new Date(n.created_at).getTime() > seenMs;
    const unread = notifications.filter(isUnread).length;

    // The watermark is the newest loaded notification's server time, not the
    // device clock: a phone running fast would otherwise hide what arrives in
    // the next minutes (created_at < a future "seen"). Nothing loaded → nothing to mark.
    const markSeen = () => {
        if (!userId) return;
        const newest = all.reduce((max, n) => Math.max(max, new Date(n.created_at).getTime() || 0), 0);
        if (!newest) return;
        const seen = new Date(newest).toISOString();
        localStorage.setItem(seenKey(userId), seen);
        setBellState(userId, { seenAt: seen });
    };

    const persistDismissed = (next: Set<string>) => {
        if (!userId) return;
        localStorage.setItem(dismissedKey(userId), JSON.stringify([...next]));
        setBellState(userId, { dismissed: next });
    };
    const dismiss = (id: string) => {
        const next = new Set(dismissed);
        next.add(id);
        persistDismissed(next);
    };
    const clearAll = () => {
        const next = new Set(dismissed);
        notifications.forEach((n) => next.add(n.id));
        persistDismissed(next);
    };

    return { notifications, unread, isUnread, markSeen, dismiss, clearAll, isLoading: query.isLoading };
}
