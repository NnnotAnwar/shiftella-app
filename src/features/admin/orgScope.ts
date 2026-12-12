/**
 * --- ORG SCOPE ---
 * A Superadmin loads every organization, so without a scope the Team tab
 * fills up with strangers (every tester who signs up, the store review
 * account and its demo staff). The scope narrows the Employees/Locations
 * tabs to one organization; "mine" is the default, "all" is the old
 * everything-at-once view, and any other value is an organization id.
 *
 * Non-superadmins only ever load their own organization, so for them every
 * scope resolves to the same single org and nothing changes.
 */
export type OrgScope = 'mine' | 'all' | (string & {});

/**
 * Resolves a scope against the loaded organizations. An id that no longer
 * exists (e.g. the org was just deleted) falls back to "mine" so the list
 * never goes silently empty.
 */
export function resolveOrgScope(scope: OrgScope, orgIds: readonly string[]): OrgScope {
    if (scope === 'mine' || scope === 'all') return scope;
    return orgIds.includes(scope) ? scope : 'mine';
}

/** The organizations a scope shows, in their original order. */
export function scopeOrgs<T extends { id: string }>(orgs: readonly T[], scope: OrgScope, myOrgId: string | null | undefined): T[] {
    const resolved = resolveOrgScope(scope, orgs.map((o) => o.id));
    if (resolved === 'all') return [...orgs];
    const wanted = resolved === 'mine' ? myOrgId : resolved;
    return orgs.filter((o) => o.id === wanted);
}

/** The scope to use when opening an organization from the Organizations tab. */
export function scopeForOrg(orgId: string, myOrgId: string | null | undefined): OrgScope {
    return orgId === myOrgId ? 'mine' : orgId;
}
