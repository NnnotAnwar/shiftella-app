/**
 * --- PROFILE PHOTOS ---
 * Who in the active organization has a photo (one small query, refreshed after
 * a change and when the tab comes back), and the photos themselves: downloaded
 * with the session from the private `avatars` bucket and kept as blob: URLs, so
 * no public links and no CSP change (img-src allows blob:). A new photo has a
 * new random file name, so the cache never shows an old one.
 */
import { useSyncExternalStore } from 'react';
import { supabase } from '@shared/api/supabaseClient';
import { getActiveOrgId } from '@shared/api/orgScope';

export const AVATARS_BUCKET = 'avatars';

let paths: ReadonlyMap<string, string> = new Map();
let loadedOrg: string | null = null;
let loading: Promise<void> | null = null;
let loadedAt = 0;
const listeners = new Set<() => void>();
const urls = new Map<string, Promise<string | null>>();
const ready = new Map<string, string>();

const emit = () => listeners.forEach((l) => l());

/** (Re)load who has a photo in the active organization. */
export function refreshAvatars(): Promise<void> {
    const org = getActiveOrgId();
    if (!org) return Promise.resolve();
    if (loading) return loading;
    loading = (async () => {
        try {
            const { data, error } = await supabase
                .from('profiles')
                .select('id, avatar_path')
                .eq('organization_id', org)
                .not('avatar_path', 'is', null);
            if (error) return;
            paths = new Map(((data ?? []) as { id: string; avatar_path: string | null }[]).filter((r) => r.avatar_path).map((r) => [r.id, r.avatar_path as string]));
            loadedOrg = org;
            loadedAt = Date.now();
            emit();
        } finally {
            loading = null;
        }
    })();
    return loading;
}

/** Set / clear one person's photo locally (right after a change, before the refetch). */
export function setAvatarPath(userId: string, path: string | null): void {
    const next = new Map(paths);
    if (path) next.set(userId, path);
    else next.delete(userId);
    paths = next;
    emit();
}

function subscribe(listener: () => void) {
    listeners.add(listener);
    // First use, another org (Superadmin switched), or stale after 5 minutes.
    if (loadedOrg !== getActiveOrgId() || Date.now() - loadedAt > 5 * 60_000) void refreshAvatars();
    return () => listeners.delete(listener);
}

/** The storage path of a person's photo, or null (initials). */
export function useAvatarPath(userId: string | null | undefined): string | null {
    const map = useSyncExternalStore(subscribe, () => paths);
    return userId ? (map.get(userId) ?? null) : null;
}

/** A blob: URL for a stored photo (downloaded once per path). */
export function avatarUrl(path: string): Promise<string | null> {
    let p = urls.get(path);
    if (!p) {
        p = supabase.storage
            .from(AVATARS_BUCKET)
            .download(path)
            .then(({ data }) => {
                if (!data) return null;
                const url = URL.createObjectURL(data);
                ready.set(path, url);
                return url;
            })
            .catch(() => null);
        urls.set(path, p);
        // A failed download may be retried later (e.g. offline).
        void p.then((u) => {
            if (!u) urls.delete(path);
        });
    }
    return p;
}

/** The URL if it is already downloaded (no flash of initials on re-render). */
export function readyAvatarUrl(path: string | null): string | null {
    return path ? (ready.get(path) ?? null) : null;
}

/** Remember a photo we just made locally, so it shows without a download. */
export function primeAvatarUrl(path: string, blob: Blob): void {
    const url = URL.createObjectURL(blob);
    ready.set(path, url);
    urls.set(path, Promise.resolve(url));
}

if (typeof window !== 'undefined') {
    window.addEventListener('focus', () => {
        if (listeners.size > 0 && Date.now() - loadedAt > 60_000) void refreshAvatars();
    });
}
