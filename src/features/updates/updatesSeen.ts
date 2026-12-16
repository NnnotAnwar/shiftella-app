import { useEffect, useSyncExternalStore } from 'react';
import { usePublishedVersions } from './useUpdates';
import { unseenCount } from './types';

/**
 * --- WHAT'S NEW: SEEN STATE ---
 * The newest release this device has seen on the What's new tab, kept in
 * localStorage (no server round trip, nothing personal). The menu badge counts
 * the published posts above it. A device that has never opened the tab starts
 * "seen" at the current release — a new user gets no badge for history, only
 * for what ships after they joined.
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

function subscribe(listener: () => void) {
    listeners.add(listener);
    const onStorage = (e: StorageEvent) => e.key === KEY && listener();
    window.addEventListener('storage', onStorage);
    return () => {
        listeners.delete(listener);
        window.removeEventListener('storage', onStorage);
    };
}

/** How many published releases this device hasn't seen yet (menu badge). */
export function useUnseenUpdates(): number {
    const versions = usePublishedVersions().data;
    const seen = useSyncExternalStore(subscribe, read, () => null);
    const latest = versions?.[0];

    // First run on this device: start at the current release (see above).
    useEffect(() => {
        if (latest && seen === null) write(latest);
    }, [latest, seen]);

    return versions ? unseenCount(versions, seen) : 0;
}

/** Mark everything up to `latest` as seen (on opening the tab). */
export function markUpdatesSeen(latest: string) {
    if (read() !== latest) write(latest);
}
