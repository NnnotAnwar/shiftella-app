import { supabase } from "@/shared/api/supabaseClient";
import { appOrigin } from '@shared/utils/appOrigin';
import { inActiveOrg } from '@shared/api/orgScope';
import {
    type Organization,
    type Role,
    type NameChangeRequest,
    OrganizationSchema,
    RoleSchema,
    NameChangeRequestSchema,
    type User,
} from '@shared/types';
import { z } from 'zod';

/**
 * --- ADMIN SERVICE ---
 * All direct Supabase communication for the Admin Panel lives here.
 * Components/hooks never talk to Supabase directly — they go through this service.
 *
 * Note on permissions: Superadmins have full (RLS) access to every organization.
 * Org-scoped admins (Admin/Manager) can manage their own organization once the
 * companion migration `*_admin_org_management.sql` is applied.
 */

// Shared select used to hydrate the full organization tree (locations + members).
// The FK hints are required: tables like rota_acknowledgements, member_kiosk_pin and
// location_network_exemptions also link organizations to profiles/locations, and
// without a hint PostgREST answers 300 (ambiguous embedding, PGRST201).
const ORG_TREE_SELECT =
    '*, locations!locations_organization_id_fkey(id, name, code, organization_id, archived_at), profiles!profiles_organization_id_fkey(id, role(name, is_admin, rank), email, username, first_name, last_name, phone, telegram_username, organization_id, manager_id, org_role_id, demo_batch, org_role:org_roles!profiles_org_role_id_fkey(id, name, color, base_role, preset_key, sort))';

export interface EmployeeUpdate {
    first_name: string | null;
    last_name: string | null;
    /** The member's organization role; its level becomes `role` (DB trigger). */
    org_role_id?: string;
    /** Legacy level-only change (e.g. moving orgs): the level's preset role is used. */
    role?: string;
    organization_id?: string;
    /** Manager this member reports to (rota scoping); null clears it. */
    manager_id?: string | null;
}

export interface EmployeeInvite {
    email: string;
    organization_id: string;
    /** The level (kept for older servers); `org_role_id` decides when given. */
    role: string;
    org_role_id?: string;
    first_name?: string | null;
    last_name?: string | null;
    /** Language of the invitation email ("en" | "cs"). */
    language?: 'en' | 'cs';
}

export const adminService = {
    // ----------------------------------------------------------------
    // READS
    // ----------------------------------------------------------------

    /**
     * Fetches the organization tree. Superadmins get every organization;
     * regular admins only get their own.
     */
    async getAdminData(isSuperAdmin: boolean, user: User): Promise<Organization[]> {
        const query = isSuperAdmin
            ? supabase.from('organizations').select(ORG_TREE_SELECT)
            : supabase.from('organizations').select(ORG_TREE_SELECT).eq('id', user.organization_id);

        const { data, error } = await query;
        if (error) throw error;
        return z.array(OrganizationSchema).parse(data ?? []);
    },

    /** Fetches all assignable roles (admin roles first, then alphabetical). */
    async getRoles(): Promise<Role[]> {
        const { data, error } = await supabase
            .from('roles')
            .select('name, color, description, is_admin, rank')
            .order('rank', { ascending: false })
            .order('name', { ascending: true });

        if (error) throw error;
        return z.array(RoleSchema).parse(data ?? []);
    },

    /** True if anyone is currently clocked in at this location (open shift). */
    async hasActiveShiftsAtLocation(locationId: string): Promise<boolean> {
        const { count, error } = await supabase
            .from('shifts')
            .select('id', { count: 'exact', head: true })
            .eq('location_id', locationId)
            .is('ended_at', null);
        if (error) throw error;
        return (count ?? 0) > 0;
    },

    /** Planned (rota) shifts at this location that haven't ended yet. */
    async upcomingPlannedShiftsAtLocation(locationId: string): Promise<number> {
        const { count, error } = await supabase
            .from('scheduled_shifts')
            .select('id', { count: 'exact', head: true })
            .eq('location_id', locationId)
            .gt('ends_at', new Date().toISOString());
        if (error) throw error;
        return count ?? 0;
    },

    // ----------------------------------------------------------------
    // ORGANIZATIONS (Superadmin only)
    // ----------------------------------------------------------------

    async createOrganization(name: string, slug: string): Promise<void> {
        const { error } = await supabase.from('organizations').insert({ name, slug });
        if (error) throw error;
    },

    async updateOrganization(id: string, values: { name: string; slug: string }): Promise<void> {
        const { error } = await supabase.from('organizations').update(values).eq('id', id);
        if (error) throw error;
    },

    /** Deletes an organization nobody is in — with its (archived) locations. */
    async deleteOrganization(id: string): Promise<void> {
        const { error } = await supabase.rpc('delete_organization', { p_org: id });
        if (error) {
            if (error.message.includes('org_has_members')) throw new Error('ORG_HAS_MEMBERS');
            throw error;
        }
    },

    // ----------------------------------------------------------------
    // LOCATIONS
    // ----------------------------------------------------------------

    /** Returns the new location's id. */
    async createLocation(values: { organization_id: string; name: string; code?: string | null }): Promise<string> {
        const { data, error } = await supabase.from('locations').insert(values).select('id').single();
        if (error) throw error;
        return (data as { id: string }).id;
    },

    async updateLocation(id: string, values: { name: string; organization_id?: string; code?: string | null }): Promise<void> {
        const patch: { name: string; organization_id?: string; code?: string | null } = { name: values.name, code: values.code ?? null };
        if (values.organization_id) patch.organization_id = values.organization_id; // Superadmin only (RLS)
        const { error } = await supabase.from('locations').update(patch).eq('id', id);
        if (error) throw error;
    },

    /**
     * "Deletes" a location by archiving it (soft delete). Hard-deleting would
     * CASCADE-remove every shift there — wiping active shifts and payroll
     * history. Archiving hides it from pickers/admin while keeping all history,
     * and is what the realtime subscription propagates to dashboards.
     */
    async deleteLocation(id: string): Promise<void> {
        const { error } = await supabase
            .from('locations')
            .update({ archived_at: new Date().toISOString() })
            .eq('id', id);
        if (error) throw error;
    },

    // ----------------------------------------------------------------
    // EMPLOYEES (profiles)
    // ----------------------------------------------------------------

    async updateEmployee(id: string, values: EmployeeUpdate): Promise<void> {
        const { error } = await supabase.from('profiles').update(values).eq('id', id);
        if (error) throw error;
    },

    /**
     * Fully removes a member via the `delete-employee` Edge Function, which
     * deletes the auth.users row (cascades to profiles + shifts) using the
     * service_role and enforces caller > target rank. Deleting only the profiles
     * row client-side left an orphaned, still-loggable auth user.
     */
    async deleteEmployee(id: string): Promise<void> {
        const { error } = await supabase.functions.invoke('delete-employee', {
            body: { user_id: id },
        });
        if (error) throw await toFunctionError(error);
    },

    // ----------------------------------------------------------------
    // NAME CHANGE REQUESTS
    // ----------------------------------------------------------------

    /**
     * Pending name-change requests visible to the caller (RLS scopes them to the
     * admin's organization; Superadmin sees all). Includes the requester profile.
     */
    async getNameChangeRequests(): Promise<NameChangeRequest[]> {
        const query = supabase
            .from('name_change_requests')
            .select(
                'id, user_id, organization_id, current_first_name, current_last_name, requested_first_name, requested_last_name, note, review_note, status, reviewed_at, created_at, requester:profiles!name_change_requests_user_id_fkey(username, email, first_name, last_name)',
            )
            .eq('status', 'pending')
            .order('created_at', { ascending: true });
        const { data, error } = await inActiveOrg(query);

        if (error) throw error;
        return z.array(NameChangeRequestSchema).parse(data ?? []);
    },

    /** Approve or reject a request (SECURITY DEFINER RPC enforces authorization). */
    async reviewNameChange(id: string, approve: boolean, note?: string | null): Promise<void> {
        const { error } = await supabase.rpc('review_name_change_request', {
            p_id: id,
            p_approve: approve,
            p_review_note: note ?? null,
        });
        if (error) throw new Error(error.message);
    },

    /**
     * Invites a new user by email via the `invite-employee` Edge Function.
     * The function enforces role/organization scoping based on the caller.
     * Resolves to the new user's id (the profile exists right away), when sent.
     */
    async inviteEmployee(payload: EmployeeInvite): Promise<string | null> {
        // Not window.location.origin: in the Android app that is https://localhost.
        const redirect_to = `${appOrigin()}/accept-invite`;
        const { data, error } = await supabase.functions.invoke('invite-employee', {
            body: { ...payload, redirect_to },
        });
        if (error) throw await toFunctionError(error);
        const id = (data as { user_id?: unknown } | null)?.user_id;
        return typeof id === 'string' ? id : null;
    },

    /** Members of the active org invited but not accepted yet (id → when invited). Member managers only. */
    async pendingInvites(): Promise<Map<string, string>> {
        const { data, error } = await supabase.rpc('org_pending_invites');
        if (error) throw new Error(error.message);
        const rows = (Array.isArray(data) ? data : []) as Array<{ user_id: string; invited_at: string }>;
        return new Map(rows.map((r) => [r.user_id, r.invited_at]));
    },

    /** One activity-log summary after a bulk (Excel / CSV) import. */
    async logMembersImported(organizationId: string, invited: number, failed: number): Promise<void> {
        const { error } = await supabase.rpc('log_members_imported', { p_org: organizationId, p_invited: invited, p_failed: failed });
        if (error) throw new Error(error.message);
    },
};

/** An Edge Function's error, with its machine-readable `code` / `limit` when it sent them. */
export class FunctionError extends Error {
    code?: string;
    limit?: number;
    constructor(message: string, extra: { code?: string; limit?: number } = {}) {
        super(message);
        this.name = 'FunctionError';
        Object.assign(this, extra);
    }
}

/**
 * Edge Functions return their error body with a non-2xx status, which supabase-js
 * surfaces as a FunctionsHttpError whose `context` is the raw Response. Pull the
 * server's `error` message (and `code`) out of it so the UI can show something
 * meaningful.
 */
async function toFunctionError(error: unknown): Promise<Error> {
    const context = (error as { context?: Response }).context;
    if (context && typeof context.json === 'function') {
        try {
            const body = await context.json();
            if (body?.error) {
                return new FunctionError(String(body.error), {
                    code: typeof body.code === 'string' ? body.code : undefined,
                    limit: typeof body.limit === 'number' ? body.limit : undefined,
                });
            }
        } catch {
            // fall through to the generic message
        }
    }
    return error instanceof Error ? error : new Error('Failed to send invitation.');
}
