import { z } from 'zod';
import type { PermissionArea, PermissionAction } from '@shared/types';
import type { Language } from '@shared/i18n/translations';

/** Every area a role can be granted, in the order the editor shows them. */
export const AREAS: PermissionArea[] = ['rota', 'timesheets', 'requests', 'announcements', 'members', 'wages', 'locations', 'activity', 'roles'];
export const ACTIONS: PermissionAction[] = ['read', 'write', 'delete'];

/** Position = hierarchy rank: Head Admin 40 (top), the default role 0 (bottom). */
export const TOP = 40;
export const isLockedTop = (r: Pick<OrgRole, 'preset_key'>) => r.preset_key === 'head_admin';
export const isDefaultRole = (r: Pick<OrgRole, 'preset_key'>) => r.preset_key === 'employee';

export const ROLE_COLORS = ['#22c55e', '#0ea5e9', '#3b82f6', '#8b5cf6', '#ec4899', '#ef4444', '#f97316', '#eab308', '#14b8a6', '#64748b'];

const PermissionRowSchema = z.object({
    area: z.string(),
    can_read: z.boolean(),
    can_write: z.boolean(),
    can_delete: z.boolean(),
});

/** An organization role (preset or custom) with its permission rows. */
export const OrgRoleSchema = z.object({
    id: z.string(),
    organization_id: z.string(),
    name: z.string(),
    color: z.string(),
    base_role: z.string(),
    preset_key: z.string().nullable().optional(),
    sort: z.number().default(0),
    created_at: z.string(),
    permissions: z.array(PermissionRowSchema).default([]),
});
export type OrgRole = z.infer<typeof OrgRoleSchema>;

/** Editor state: area → granted actions. */
export type Grants = Record<PermissionArea, { read: boolean; write: boolean; delete: boolean }>;

export const emptyGrants = (): Grants =>
    Object.fromEntries(AREAS.map((a) => [a, { read: false, write: false, delete: false }])) as Grants;

export const grantsOf = (role: Pick<OrgRole, 'permissions'>): Grants => {
    const g = emptyGrants();
    for (const p of role.permissions) {
        if (p.area in g) g[p.area as PermissionArea] = { read: p.can_read, write: p.can_write, delete: p.can_delete };
    }
    return g;
};

/**
 * Toggle one cell keeping the matrix valid (as the DB requires): write needs
 * read, delete needs write — turning a higher right on turns the lower ones
 * on, turning a lower one off turns the higher ones off.
 */
export function toggleGrant(g: Grants, area: PermissionArea, action: PermissionAction): Grants {
    const cur = { ...g[area] };
    const on = !cur[action];
    if (action === 'read') {
        cur.read = on;
        if (!on) cur.write = cur.delete = false;
    } else if (action === 'write') {
        cur.write = on;
        if (on) cur.read = true;
        else cur.delete = false;
    } else {
        cur.delete = on;
        if (on) cur.read = cur.write = true;
    }
    return { ...g, [area]: cur };
}

/**
 * Whether you may flip this cell: the flip — with the cells it switches along
 * (see toggleGrant) — may only change rights you hold yourself, as the DB
 * guard requires. E.g. without Delete on an area you can't turn its Read off
 * while the role has Delete there: that would remove Delete too, and saving
 * would fail.
 */
export function canToggleGrant(
    g: Grants,
    area: PermissionArea,
    action: PermissionAction,
    mayGrant: (area: PermissionArea, action: PermissionAction) => boolean,
): boolean {
    const next = toggleGrant(g, area, action);
    return ACTIONS.every((x) => next[area][x] === g[area][x] || mayGrant(area, x));
}

/**
 * Plural key for a head-count, by the language's CLDR plural rules:
 * one → _one ("1 člověk", uk also 21, 31 …), few → _few ("2–4 lidé", uk 22–24 …),
 * anything else → the base ("5 lidí" / "people").
 */
export const peopleKey = (n: number, language: Language = 'cs'): 'roles.members_one' | 'roles.members_few' | 'roles.members' => {
    const cat = new Intl.PluralRules(language).select(n);
    return cat === 'one' ? 'roles.members_one' : cat === 'few' ? 'roles.members_few' : 'roles.members';
};
