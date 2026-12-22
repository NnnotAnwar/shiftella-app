import type { Location } from '@shared/types';

/**
 * `id` when it names a live (not archived) location in `locations`, else null.
 * Used where a saved id — the default clock-in place, today's rostered place, a
 * manual pick — would otherwise start a shift at an archived location (or, for
 * a Superadmin, at one of another organization).
 */
export function liveLocationId(id: string | null | undefined, locations: Pick<Location, 'id' | 'archived_at'>[]): string | null {
    return id && locations.some((l) => l.id === id && !l.archived_at) ? id : null;
}
