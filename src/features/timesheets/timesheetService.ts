import { supabase } from '@shared/api/supabaseClient';
import { inActiveOrg } from '@shared/api/orgScope';
import { fetchAllPages } from '@shared/api/paging';
import {
    type Shift,
    type Profile,
    type Location,
    type ShiftAuditLog,
    ShiftSchema,
    ProfileSchema,
    LocationSchema,
    ShiftAuditLogSchema,
} from '@shared/types';
import { z } from 'zod';

/** Audit rows that only notify someone (bell / push / Telegram); never shown in the Activity Log. */
export const NOTIFICATION_ONLY_ACTIONS = ['shift_reminder', 'daily_digest', 'feedback_new'] as const;

/**
 * --- TIMESHEET SERVICE ---
 * Data access for the Timesheets surface (managers+) and the Activity Log
 * (admins+). All administrative writes go through SECURITY DEFINER RPCs
 * (`admin_*_shift`) which enforce the rank/org rules and write the audit log
 * atomically — the client never UPDATEs `shifts` for other members directly.
 */

const MEMBER_SELECT =
    'id, username, first_name, last_name, email, role(name, is_admin, rank), organization_id, username_changed_at, manager_id, org_role_id, org_role:org_roles!profiles_org_role_id_fkey(id, name, color, base_role, preset_key, sort)';

export interface ShiftInput {
    user_id: string;
    location_id: string;
    started_at: string; // ISO
    ended_at: string | null; // ISO or null (open shift)
    role?: string | null;
}

export interface AuditLogQuery {
    targetUserId?: string | null;
    /** Only these actions (a filter group). */
    actions?: readonly string[] | null;
    sort?: 'asc' | 'desc';
    limit?: number;
    offset?: number;
}

/**
 * [start, end) ISO bounds for a `YYYY-MM` month, based on the *local* calendar
 * month (converted to UTC instants for the query). Matches the UI's local-month
 * filter, so a shift at e.g. 01:56 on Jul 1 local lands in July, not June.
 */
function monthBounds(month: string): { start: string; end: string } {
    const [y, m] = month.split('-').map(Number);
    return {
        start: new Date(y, m - 1, 1).toISOString(),
        end: new Date(y, m, 1).toISOString(),
    };
}

export const timesheetService = {
    /**
     * Org members the caller can see (RLS scopes to their organization;
     * Superadmin sees everyone). Sorted by name for the picker.
     */
    async getMembers(): Promise<Profile[]> {
        const query = supabase
            .from('profiles')
            .select(MEMBER_SELECT)
            .order('first_name', { ascending: true })
            .order('username', { ascending: true });
        const { data, error } = await inActiveOrg(query);

        if (error) throw error;
        return z.array(ProfileSchema).parse(data ?? []);
    },

    /**
     * Locations for one organization (incl. archived, so historical shift names
     * still resolve). The editor's picker filters archived ones out itself.
     */
    async getOrgLocations(organizationId: string): Promise<Location[]> {
        const { data, error } = await supabase
            .from('locations')
            .select('*')
            .eq('organization_id', organizationId)
            .order('name', { ascending: true });

        if (error) throw error;
        return z.array(LocationSchema).parse(data ?? []);
    },

    /** Every shift for one member, newest first (paged). Filtering by month is done in the UI. */
    async getMemberShifts(userId: string): Promise<Shift[]> {
        return fetchAllPages(
            (from, to) =>
                supabase
                    .from('shifts')
                    .select('*')
                    .eq('user_id', userId)
                    .order('started_at', { ascending: false })
                    .order('id', { ascending: true })
                    .range(from, to),
            (data) => z.array(ShiftSchema).parse(data),
        );
    },

    /** Create a shift for a member (RPC enforces authorization + audits). */
    async createShift(input: ShiftInput): Promise<void> {
        const { error } = await supabase.rpc('admin_create_shift', {
            p_user_id: input.user_id,
            p_location_id: input.location_id,
            p_started_at: input.started_at,
            p_ended_at: input.ended_at,
            p_role: input.role ?? null,
        });
        if (error) throw new Error(error.message);
    },

    /** Update a member's shift. */
    async updateShift(
        shiftId: string,
        values: { started_at: string; ended_at: string | null; location_id: string },
    ): Promise<void> {
        const { error } = await supabase.rpc('admin_update_shift', {
            p_shift_id: shiftId,
            p_started_at: values.started_at,
            p_ended_at: values.ended_at,
            p_location_id: values.location_id,
        });
        if (error) throw new Error(error.message);
    },

    /** Delete a member's shift. */
    async deleteShift(shiftId: string): Promise<void> {
        const { error } = await supabase.rpc('admin_delete_shift', { p_shift_id: shiftId });
        if (error) throw new Error(error.message);
    },

    /** All accessible locations (across orgs for Superadmin), for name resolution. */
    async getAllLocations(): Promise<Location[]> {
        const query = supabase.from('locations').select('*');
        const { data, error } = await inActiveOrg(query);
        if (error) throw error;
        return z.array(LocationSchema).parse(data ?? []);
    },

    /**
     * Every shift in a month (all members in the caller's org; Superadmin: all),
     * for the "export everyone" action. `month` is `YYYY-MM`, or null for all-time.
     */
    async getMonthShifts(month: string | null): Promise<Shift[]> {
        const bounds = month ? monthBounds(month) : null;
        return fetchAllPages(
            (from, to) => {
                let query = supabase.from('shifts').select('*');
                if (bounds) query = query.gte('started_at', bounds.start).lt('started_at', bounds.end);
                return inActiveOrg(query)
                    .order('started_at', { ascending: false })
                    .order('id', { ascending: true })
                    .range(from, to);
            },
            (data) => z.array(ShiftSchema).parse(data),
        );
    },

    /**
     * Administrative shift changes for the Activity Log (admins+), with optional
     * filters, sort and offset pagination.
     */
    async getAuditLog(q: AuditLogQuery = {}): Promise<ShiftAuditLog[]> {
        const { targetUserId = null, actions = null, sort = 'desc', limit = 50, offset = 0 } = q;
        let query = supabase.from('shift_audit_log').select('*');
        // About this person, or notifying them (older entries have no subject).
        if (targetUserId) query = query.or(`subject_id.eq.${targetUserId},target_user_id.eq.${targetUserId}`);
        if (actions && actions.length > 0) query = query.in('action', [...actions]);
        // Reminders and the morning digest are notifications, not activity.
        else query = query.not('action', 'in', `(${NOTIFICATION_ONLY_ACTIONS.join(',')})`);
        query = query
            .order('created_at', { ascending: sort === 'asc' })
            // Tiebreaker: rows sharing a timestamp (one action logs several) keep a
            // stable order, so offset pages never repeat or skip one.
            .order('id', { ascending: sort === 'asc' })
            .range(offset, offset + limit - 1);

        const { data, error } = await inActiveOrg(query);
        if (error) throw error;
        return z.array(ShiftAuditLogSchema).parse(data ?? []);
    },
};
