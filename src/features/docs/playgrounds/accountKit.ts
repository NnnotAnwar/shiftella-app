/**
 * --- ACCOUNT PLAYGROUNDS: shared bits (other-requests, profile-account, gdpr) ---
 * The fixed "now" of the sample, the sample team's roles (as _seed_org_roles
 * creates them, migration 20261107100800) and the app's text-field look.
 * Nothing here reads the real clock, the network or the signed-in user.
 */

/** Sunday noon, local wall-clock time (no zone), like the other samples. */
export const NOW = '2026-12-20T12:00:00';

export type RoleId = 'head' | 'admin' | 'manager' | 'supervisor' | 'employee';
export type RoleLevel = 'Head Admin' | 'Admin' | 'Manager' | 'Supervisor' | 'Employee';

/** sort = position in the hierarchy (Head Admin 40 … the default role 0). */
export const ROLES: {
    id: RoleId;
    level: RoleLevel;
    color: string;
    sort: number;
}[] = [
    { id: 'head', level: 'Head Admin', color: '#f59e0b', sort: 40 },
    { id: 'admin', level: 'Admin', color: '#ef4444', sort: 30 },
    { id: 'manager', level: 'Manager', color: '#eab308', sort: 20 },
    { id: 'supervisor', level: 'Supervisor', color: '#3b82f6', sort: 10 },
    { id: 'employee', level: 'Employee', color: '#22c55e', sort: 0 },
];
export const roleOf = (id: RoleId) => ROLES.find((r) => r.id === id)!;

/** Rank from which someone is an admin (useProfileEditing, delete-account). */
export const ADMIN_RANK = 30;

/** The app's text field (Input), compact. */
export const INPUT =
    'h-9 w-full min-w-0 rounded-xl border border-ink/10 bg-white/70 px-3 text-sm text-ink outline-none placeholder:text-ink-soft/70 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 disabled:opacity-60 dark:border-white/10 dark:bg-white/5 dark:text-white';
export const TEXTAREA =
    'w-full min-w-0 resize-y rounded-xl border border-ink/10 bg-white/70 px-3 py-2 text-sm text-ink outline-none placeholder:text-ink-soft/70 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 dark:border-white/10 dark:bg-white/5 dark:text-white';
export const LABEL = 'mb-1 block text-caption font-semibold text-ink-soft dark:text-slate-400';
