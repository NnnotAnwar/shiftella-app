/**
 * --- ORG PICKER (Superadmin) ---
 * A Superadmin works inside one organization at a time (server:
 * superadmin_view / get_my_org_id()); the app-wide scope is simply
 * `user.organization_id`. These helpers build the picker's options so the
 * list stays readable once testers sign up in numbers: their own org first,
 * real people counted apart from demo staff, and orgs that share a name told
 * apart by the day they were created.
 */
export interface PickerOrg {
    id: string;
    name: string;
    created_at?: string | null;
    profiles: { demo_batch?: string | null }[];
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
    /** Another org has the same name — show the creation day to tell them apart. */
    duplicate: boolean;
}

export function orgOptions(orgs: readonly PickerOrg[], homeOrgId: string | null | undefined): OrgOption[] {
    const nameCount = new Map<string, number>();
    for (const o of orgs) {
        const key = o.name.trim().toLowerCase();
        nameCount.set(key, (nameCount.get(key) ?? 0) + 1);
    }
    return orgs
        .map((o) => {
            const demo = o.profiles.filter((p) => !!p.demo_batch).length;
            return {
                id: o.id,
                name: o.name,
                people: o.profiles.length - demo,
                demo,
                created_at: o.created_at ?? null,
                mine: o.id === homeOrgId,
                duplicate: (nameCount.get(o.name.trim().toLowerCase()) ?? 0) > 1,
            };
        })
        .sort(
            (a, b) =>
                Number(b.mine) - Number(a.mine) ||
                b.people - a.people ||
                (b.created_at ?? '').localeCompare(a.created_at ?? '') ||
                a.name.localeCompare(b.name),
        );
}
