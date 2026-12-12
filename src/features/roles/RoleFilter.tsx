import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Select } from '@shared/components/Select';
import { useTranslation } from '@shared/preferences/PreferencesContext';
import { rolesService } from './rolesService';
import { roleKeys } from './useOrgRoles';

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

/**
 * --- ROLE FILTER ---
 * Narrow a people list (Team, Schedule, Timesheets) to one organization role —
 * "only baristas", "only shift leads". Shown to anyone who can open those
 * pages; hidden while the org has a single role (nothing to filter).
 */
export function RoleFilter({
    organizationId,
    value,
    onChange,
    className = '',
}: {
    organizationId: string | null | undefined;
    value: string;
    onChange: (roleId: string) => void;
    className?: string;
}) {
    const t = useTranslation();
    const orgId = organizationId ?? '';
    const { data: roles = [], isSuccess } = useQuery({
        queryKey: roleKeys.list(orgId),
        queryFn: () => rolesService.list(orgId),
        enabled: !!organizationId,
        staleTime: 5 * 60_000,
    });
    // The selected role was deleted / belongs to another org: back to everyone.
    const stale = isSuccess && isStaleRoleFilter(value, roles.map((r) => r.id));
    useEffect(() => {
        if (stale) onChange('');
    }, [stale, onChange]);
    if (roles.length < 2) return null;

    return (
        <div className={className}>
            <Select size="sm" wrap value={value} onChange={(e) => onChange(e.target.value)} aria-label={t('filter.roleLabel')}>
                <option value="">{t('filter.allRoles')}</option>
                {roles.map((r) => (
                    <option key={r.id} value={r.id}>
                        {r.name}
                    </option>
                ))}
                <option value={NO_ROLE}>{t('filter.noRole')}</option>
            </Select>
        </div>
    );
}
