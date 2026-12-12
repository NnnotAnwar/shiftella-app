/** Pure helpers for the role filter (no Supabase import, so tests run anywhere). */

/** '' = every role; NO_ROLE = members without an organization role. */
export const NO_ROLE = '__none';

/**
 * Is a saved filter value still meaningful for these roles? A role can be
 * deleted (or a Superadmin switches org) while it's selected — then the
 * filter would silently show nobody.
 */
export function isStaleRoleFilter(value: string, roleIds: readonly string[]): boolean {
    if (!value || value === NO_ROLE) return false;
    return roleIds.length < 2 || !roleIds.includes(value);
}

/** Does a member pass the role filter? */
export function matchesRole(member: { org_role_id?: string | null } | undefined, filter: string): boolean {
    if (!filter) return true;
    if (!member) return false;
    return filter === NO_ROLE ? !member.org_role_id : member.org_role_id === filter;
}
