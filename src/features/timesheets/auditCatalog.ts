import type { TranslationKey } from '@shared/i18n/translations';

/**
 * --- ACTIVITY LOG CATALOG ---
 * Every action the activity log knows, grouped for the filter. The DB writes
 * them (triggers + RPCs + Edge Functions); keep this list in step when adding
 * a new one — `auditCatalog.test.ts` checks every action has a group + label.
 */
export const AUDIT_GROUPS = {
    shifts: ['create', 'update', 'delete', 'clock_in', 'clock_out', 'clock_switched', 'late_15', 'late_60', 'kiosk_pin_locked'],
    schedule: [
        'schedule_created', 'schedule_updated', 'schedule_removed', 'schedule_published', 'shift_confirmed',
        'open_shift_posted', 'open_shift_edited', 'open_shift_claimed', 'open_shift_released', 'open_shift_removed',
        'template_created', 'template_updated', 'template_deleted', 'coverage_updated',
        'availability_updated', 'availability_removed', 'rota_acknowledged', 'rota_ack_reminder',
    ],
    requests: [
        'timeoff_requested', 'timeoff_approved', 'timeoff_declined', 'timeoff_cancelled',
        'swap_offered', 'swap_taken', 'swap_requested', 'swap_approved', 'swap_declined', 'swap_withdrawn', 'swap_released',
        'name_requested', 'name_request_approved', 'name_request_rejected', 'name_request_cancelled',
        'request_submitted', 'request_approved', 'request_declined', 'request_cancelled',
        'leave_adjusted', 'leave_settings_changed',
    ],
    team: [
        'member_invited', 'members_imported', 'member_removed', 'member_left', 'profile_updated', 'username_change',
        'wage_changed', 'wage_removed', 'roster_added', 'roster_removed', 'calendar_link_reset', 'telegram_linked',
        'telegram_unlinked', 'document_uploaded', 'document_deleted', 'document_expiring', 'personal_number_changed',
        'contract_changed', 'kiosk_pin_reset',
    ],
    roles: ['role_created', 'role_updated', 'role_moved', 'role_deleted', 'role_permissions'],
    announcements: ['announcement_posted', 'announcement_edited', 'announcement_deleted'],
    places: [
        'location_created', 'location_updated', 'location_archived', 'location_restored', 'location_hours',
        'venue_network_added', 'venue_network_removed', 'venue_check_on', 'venue_check_off', 'venue_exemptions_changed',
        'kiosk_paired', 'kiosk_revoked',
        'org_created', 'org_updated',
    ],
    billing: ['plan_changed', 'plan_granted', 'plan_grant_removed'],
} as const;

export type AuditGroup = keyof typeof AUDIT_GROUPS;
export const AUDIT_GROUP_KEYS = Object.keys(AUDIT_GROUPS) as AuditGroup[];

export const groupLabel = (g: AuditGroup): TranslationKey => `audit.group.${g}` as TranslationKey;

/**
 * One event can fan out into a row per recipient (e.g. a time-off request
 * notifies every reviewer). The log shows it once.
 */
const FANOUT = new Set([
    'timeoff_requested', 'swap_requested', 'swap_approved', 'swap_declined', 'request_submitted', 'document_expiring',
    // One org-wide audit row + a row per person told about it (posted → members, claimed → the poster).
    'open_shift_posted', 'open_shift_claimed',
    // The late member + each manager told (subject = the late member, 20261222210000).
    'late_15', 'late_60',
]);

/** Fan-outs where one run writes several SUBJECTS at the same instant: the subject is part of the key. */
const PER_SUBJECT = new Set(['document_expiring', 'late_15', 'late_60']);

export function dedupeFanout<
    T extends { action: string; created_at: string; actor_id: string | null; subject_id?: string | null; details?: { document_id?: string | null } | null },
>(rows: T[]): T[] {
    const seen = new Set<string>();
    return rows.filter((r) => {
        if (!FANOUT.has(r.action)) return true;
        // Older late rows have no subject: several people's alerts of one run would merge — keep them.
        if (PER_SUBJECT.has(r.action) && r.action !== 'document_expiring' && !r.subject_id) return true;
        // One cron run reminds about several documents / late people at the same instant.
        const doc = PER_SUBJECT.has(r.action) ? `|${r.subject_id ?? ''}|${r.details?.document_id ?? ''}` : '';
        const key = `${r.action}|${r.created_at}|${r.actor_id ?? ''}${doc}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
    });
}
