import { useSyncExternalStore } from 'react';
import { UPDATE_LIST, LATEST_UPDATE, type UpdateMeta } from './updatesMeta';

/**
 * --- WHAT'S NEW: SEEN STATE ---
 * The newest release this device has seen on the What's new page, kept in
 * localStorage (no server round trip, nothing personal). The nav badge counts
 * the posts above it. A device that has never opened the page starts "seen"
 * at the current release — a new user gets no badge for history, only for
 * what ships after they joined.
 */

const KEY = 'shiftella.updatesSeen';
const listeners = new Set<() => void>();

function read(): string | null {
    try {
        return localStorage.getItem(KEY);
    } catch {
        return null;
    }
}

function write(version: string) {
    try {
        localStorage.setItem(KEY, version);
    } catch {
        /* private mode / storage full: the badge just stays */
    }
    listeners.forEach((l) => l());
}

/** Posts newer than `seen` (all of them if `seen` is no longer in the list). */
export function unseenCount(posts: readonly UpdateMeta[], seen: string | null): number {
    if (!seen) return 0;
    const at = posts.findIndex((p) => p.version === seen);
    return at === -1 ? posts.length : at;
}

function subscribe(listener: () => void) {
    listeners.add(listener);
    const onStorage = (e: StorageEvent) => e.key === KEY && listener();
    window.addEventListener('storage', onStorage);
    return () => {
        listeners.delete(listener);
        window.removeEventListener('storage', onStorage);
    };
}

function snapshot(): string | null {
    const seen = read();
    // First run on this device: start at the current release (see above).
    // Stored without notifying — this runs during render, and nothing changes.
    if (seen === null) {
        try {
            localStorage.setItem(KEY, LATEST_UPDATE.version);
        } catch {
            /* ignore */
        }
        return LATEST_UPDATE.version;
    }
    return seen;
}

/** How many releases this device hasn't seen yet (nav badge). */
export function useUnseenUpdates(): number {
    const seen = useSyncExternalStore(subscribe, snapshot, () => LATEST_UPDATE.version);
    return unseenCount(UPDATE_LIST, seen);
}

/** Mark every current post as seen (on opening the page). */
export function markUpdatesSeen() {
    if (read() !== LATEST_UPDATE.version) write(LATEST_UPDATE.version);
}
