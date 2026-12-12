/**
 * --- ACTIVE ORGANIZATION ---
 * The organization the app is working in right now: the member's own org, or —
 * for a Superadmin — the one they picked (server: superadmin_view /
 * get_my_org_id()). AuthContext keeps it in sync with the loaded user.
 *
 * RLS already limits everyone else to their own org, but it lets a Superadmin
 * read every org, so list queries that don't name an org go through
 * `inActiveOrg` — otherwise the Superadmin would see every tester's data at once.
 */
let activeOrgId: string | null = null;

export function setActiveOrgId(id: string | null): void {
    activeOrgId = id;
}

export function getActiveOrgId(): string | null {
    return activeOrgId;
}

/** Narrow a Supabase query to the active organization (no-op before sign-in). */
// Loose on purpose: checking supabase-js's deeply generic builder against a
// self-referencing constraint blows the type checker's depth limit.
interface Narrowable {
    eq(column: string, value: string): unknown;
}

export function inActiveOrg<Q extends Narrowable>(query: Q): Q {
    return activeOrgId ? (query.eq('organization_id', activeOrgId) as Q) : query;
}
