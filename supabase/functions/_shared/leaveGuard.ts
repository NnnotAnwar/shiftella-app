// =============================================================================
// Who may leave an organization (delete-account) — pure rules, unit-tested.
// -----------------------------------------------------------------------------
// Rank = the position of the person's organization role (org_roles.sort, Head
// Admin = 40 at the top), else the legacy level's rank; Superadmin = 100. This
// mirrors public.org_role_rank() in the database.
//
//   * The Head Admin (rank 40) owns the organization: while other people are
//     still in it, another Head Admin must be there first (a Superadmin, who
//     only visits, doesn't count).
//   * Any other admin (rank >= 30) needs another admin left behind.
// =============================================================================

export const ADMIN_RANK = 30;
export const OWNER_RANK = 40;
export const SUPERADMIN_RANK = 100;

export interface RankedPerson {
    role: string;
    org_role_id: string | null;
}

/** Same rule as public.org_role_rank(org_role_id, role). */
export function rankOfPerson(
    p: RankedPerson,
    orgRoleSort: ReadonlyMap<string, number>,
    levelRank: ReadonlyMap<string, number>,
): number {
    if (p.role === 'Superadmin') return SUPERADMIN_RANK;
    const sort = p.org_role_id ? orgRoleSort.get(p.org_role_id) : undefined;
    return sort ?? levelRank.get(p.role) ?? 0;
}

export type LeaveBlock = 'LAST_OWNER' | 'LAST_ADMIN';

/**
 * Why the caller may not leave yet, or null. `others` are the other people in
 * the organization with their rank (Superadmins flagged).
 */
export function leaveBlock(callerRank: number, others: readonly { rank: number; superadmin: boolean }[]): LeaveBlock | null {
    const members = others.filter((o) => !o.superadmin);
    if (members.length === 0) return null; // last one out — nobody to orphan
    if (callerRank >= OWNER_RANK && !members.some((o) => o.rank >= OWNER_RANK)) return 'LAST_OWNER';
    if (callerRank >= ADMIN_RANK && !members.some((o) => o.rank >= ADMIN_RANK)) return 'LAST_ADMIN';
    return null;
}
