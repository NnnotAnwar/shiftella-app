/**
 * --- ORG PICKER (Superadmin) ---
 * A Superadmin works inside one organization at a time (server:
 * superadmin_view / get_my_org_id()); the app-wide scope is simply
 * `user.organization_id`. These helpers build the picker's options so the
 * list stays readable once testers sign up in numbers: their own org first,
 * real people counted apart from demo staff, and orgs that share a name told
 * apart by their admin's email (two testers often pick the same name within
 * seconds, so a creation date doesn't separate them).
 */
export interface PickerOrg {
    id: string;
    name: string;
    created_at?: string | null;
    profiles: { demo_batch?: string | null; email?: string; role?: { rank?: number } }[];
}

export interface OrgOption {
    id: string;
    name: string;
    /** Real members (demo staff not counted). */
    people: number;
    /** Demo staff from "Try demo data". */
    demo: number;
    created_at: string | null;
    mine: boolean;
    /** Another org has the same name — show `contact` to tell them apart. */
    duplicate: boolean;
    /** Email of the org's highest-ranked real member (its owner, usually). */
    contact: string | null;
}

/** One organization as the server summarises it (`superadmin_org_list`). */
export interface OrgSummary {
    id: string;
    name: string;
    people: number;
    demo: number;
    created_at: string | null;
    contact: string | null;
}

/** Mark the Superadmin's own org and same-name orgs, then sort: own first, biggest next. */
export function rankOrgOptions(orgs: readonly OrgSummary[], homeOrgId: string | null | undefined): OrgOption[] {
    const nameCount = new Map<string, number>();
    for (const o of orgs) {
        const key = o.name.trim().toLowerCase();
        nameCount.set(key, (nameCount.get(key) ?? 0) + 1);
    }
    return orgs
        .map((o) => ({
            ...o,
            mine: o.id === homeOrgId,
            duplicate: (nameCount.get(o.name.trim().toLowerCase()) ?? 0) > 1,
        }))
        .sort(
            (a, b) =>
                Number(b.mine) - Number(a.mine) ||
                b.people - a.people ||
                (b.created_at ?? '').localeCompare(a.created_at ?? '') ||
                a.name.localeCompare(b.name),
        );
}

export function orgOptions(orgs: readonly PickerOrg[], homeOrgId: string | null | undefined): OrgOption[] {
    return rankOrgOptions(
        orgs.map((o) => {
            const real = o.profiles.filter((p) => !p.demo_batch);
            const owner = [...real].sort((a, b) => (b.role?.rank ?? 0) - (a.role?.rank ?? 0))[0];
            return {
                id: o.id,
                name: o.name,
                people: real.length,
                demo: o.profiles.length - real.length,
                created_at: o.created_at ?? null,
                contact: owner?.email ?? null,
            };
        }),
        homeOrgId,
    );
}
