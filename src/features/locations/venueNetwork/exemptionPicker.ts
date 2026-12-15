import type { VenueMember } from './venueNetworkService';

/** "Jana Nováková", or the username when there's no name. */
export function memberLabel(m: VenueMember): string {
    return [m.first_name, m.last_name].filter(Boolean).join(' ') || m.username;
}

/** Strip accents + lowercase, so "nova" finds "Nováková". */
const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** People matching `query` (name or username) who aren't picked yet, at most `limit`. */
export function pickableMembers(members: readonly VenueMember[], selected: readonly string[], query: string, limit = 8): VenueMember[] {
    const q = fold(query.trim());
    if (!q) return [];
    const taken = new Set(selected);
    return members
        .filter((m) => !taken.has(m.id) && (fold(memberLabel(m)).includes(q) || fold(m.username).includes(q)))
        .slice(0, limit);
}
