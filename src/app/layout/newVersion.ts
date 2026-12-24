import { Capacitor } from '@capacitor/core';

const ENTRY = /<script[^>]+type="module"[^>]+src="([^"]+)"/;

/** The main script a built index.html loads; its name carries a hash, so it changes with every release. */
export const entryOf = (html: string): string | null => ENTRY.exec(html)?.[1] ?? null;

/**
 * Has a newer version been released since this page was opened? A tab can stay
 * open for days on a phone. The installed app carries its own files, and offline
 * or on a dev server there is nothing to compare: then no.
 */
export async function newVersionReady(): Promise<boolean> {
    if (Capacitor.isNativePlatform() || !import.meta.env.PROD) return false;
    const mine = document.querySelector('script[type="module"][src]')?.getAttribute('src');
    if (!mine) return false;
    try {
        const res = await fetch(`${import.meta.env.BASE_URL}index.html`, { cache: 'no-store', signal: AbortSignal.timeout(4000) });
        const live = res.ok ? entryOf(await res.text()) : null;
        return live !== null && live !== mine;
    } catch {
        return false;
    }
}
