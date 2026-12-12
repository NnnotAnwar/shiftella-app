import type { Profile } from '@shared/types';
import { getRoleBadgeColor } from '@shared/utils/roleColors';
import { roleLabel } from '@shared/auth/permissions';

/**
 * --- ROLE BADGE ---
 * A member's role as people see it: their organization role (custom roles get
 * their own colour; presets keep the familiar per-level palette).
 */
export function RoleBadge({ profile, className = '' }: { profile: Pick<Profile, 'role' | 'org_role'>; className?: string }) {
    const custom = profile.org_role && !profile.org_role.preset_key ? profile.org_role : null;
    // Sentence case, 11px semibold: the role is secondary to the person's name,
    // so it shouldn't shout (all-caps was heavier than the name on phones with a
    // large system font) and it's ~⅓ shorter. max-w-full + wrap: a long role
    // still breaks by word inside a narrow cell instead of hiding under buttons.
    const base = `inline-block max-w-full whitespace-normal break-words align-middle px-1.5 py-0.5 text-caption font-semibold leading-snug rounded-md ${className}`;
    if (custom) {
        return (
            <span className={base} title={custom.name} style={{ backgroundColor: `${custom.color}24`, color: custom.color }}>
                {custom.name}
            </span>
        );
    }
    const label = roleLabel(profile);
    return <span className={`${base} ${getRoleBadgeColor(profile.role.name)}`} title={label}>{label}</span>;
}
