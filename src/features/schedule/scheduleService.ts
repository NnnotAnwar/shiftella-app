import { supabase } from '@shared/api/supabaseClient';
import { inActiveOrg } from '@shared/api/orgScope';
import { fetchAllPages } from '@shared/api/paging';
import { z } from 'zod';
import { ScheduledShiftSchema, type ScheduledShift, TimeOffSchema, type TimeOff } from '@shared/types';

/**
 * --- SCHEDULE SERVICE ---
 * Data access for planned shifts (the rota). RLS scopes reads automatically:
 * a member only sees their own rows, a manager sees their whole organization.
 */

export interface ScheduledInput {
    user_id: string;
    location_id: string | null;
    starts_at: string; // ISO
    ends_at: string; // ISO
    /** "Works that day" — times are just the day bounds, not shown. */
    all_day: boolean;
    note?: string | null;
}

// Embed the member profile via the user_id FK for the manager's roster view.
const SELECT = '*, profiles:user_id(username, first_name, last_name)';

/** Ids per delete request (each uuid is ~37 characters of URL). */
const REMOVE_CHUNK = 150;

/** Publish one location only; null = the shifts without a location. */
export interface PublishScope {
    locationId: string | null;
}

export const scheduleService = {
    /** Planned shifts starting in [startISO, endISO). Paged: a big team's month
     *  passes PostgREST's 1000-row cap, which cut the rota, its export and
     *  "copy month" short without a word. */
    async getRange(startISO: string, endISO: string): Promise<ScheduledShift[]> {
        return fetchAllPages(
            (from, to) =>
                inActiveOrg(
                    supabase
                        .from('scheduled_shifts')
                        .select(SELECT)
                        .gte('starts_at', startISO)
                        .lt('starts_at', endISO),
                )
                    .order('starts_at', { ascending: true })
                    .order('id', { ascending: true })
                    .range(from, to),
            (data) => z.array(ScheduledShiftSchema).parse(data),
        );
    },

    /** Planned assignments to insert in ONE statement (all land or none) — each
     *  member can have their own times. A row's own location / note override
     *  `common`; `published` restores a removed shift as it was (default: draft). */
    async createMany(
        orgId: string,
        createdBy: string,
        rows: Array<
            Pick<ScheduledInput, 'user_id' | 'starts_at' | 'ends_at' | 'all_day'> & {
                /** Undo puts a removed shift back under its own id (its confirmation can follow). */
                id?: string;
                location_id?: string | null;
                note?: string | null;
                published?: boolean;
            }
        >,
        common: { location_id: string | null; note?: string | null },
    ): Promise<void> {
        if (rows.length === 0) return;
        const { error } = await supabase.from('scheduled_shifts').insert(
            rows.map((r) => ({
                ...(r.id ? { id: r.id } : {}),
                user_id: r.user_id,
                organization_id: orgId,
                location_id: r.location_id !== undefined ? r.location_id : common.location_id,
                starts_at: r.starts_at,
                ends_at: r.ends_at,
                all_day: r.all_day,
                note: (r.note !== undefined ? r.note : common.note) ?? null,
                published: r.published ?? false,
                created_by: createdBy,
            })),
        );
        // 23P01 = the no-overlap exclusion constraint: someone is already
        // scheduled then. Marker string is translated at the form.
        if (error) throw new Error(error.code === '23P01' ? 'SCHEDULE_OVERLAP' : error.message);
    },

    async update(id: string, values: ScheduledInput): Promise<void> {
        const { error } = await supabase
            .from('scheduled_shifts')
            .update({
                user_id: values.user_id,
                location_id: values.location_id,
                starts_at: values.starts_at,
                ends_at: values.ends_at,
                all_day: values.all_day,
                note: values.note ?? null,
                updated_at: new Date().toISOString(),
            })
            .eq('id', id);
        if (error) throw new Error(error.code === '23P01' ? 'SCHEDULE_OVERLAP' : error.message);
    },

    async remove(id: string): Promise<void> {
        await scheduleService.removeMany([id]);
    },

    /** Unassign several rows at once (unticking members in the day editor). */
    async removeMany(ids: string[]): Promise<void> {
        if (ids.length === 0) return;
        // The ids travel in the URL (in.(…)); clearing a big team's month is
        // hundreds of them — send them in chunks so no request gets too long.
        let deleted = 0;
        for (let i = 0; i < ids.length; i += REMOVE_CHUNK) {
            const { data, error } = await supabase.from('scheduled_shifts').delete().in('id', ids.slice(i, i + REMOVE_CHUNK)).select('id');
            if (error) throw new Error(error.message);
            deleted += (data ?? []).length;
        }
        // RLS (rota → delete) filters the rows silently: a role that may plan but
        // not delete got "nothing happened". Say so instead.
        // Zero rows can also mean they were already gone (a double tap, another
        // admin, a stale cache) — only a row that still exists means no right.
        if (deleted === 0) {
            const { data: left, error: e2 } = await supabase.from('scheduled_shifts').select('id').in('id', ids.slice(0, REMOVE_CHUNK));
            if (e2) throw new Error(e2.message);
            if ((left ?? []).length > 0) throw new Error('NO_DELETE_RIGHT');
        }
    },

    /** Take a free member into (or release one from) the caller's team.
     *  Authorization lives in the claim_member RPC (rank/org/ownership checks). */
    async claimMember(memberId: string, claim: boolean): Promise<void> {
        const { error } = await supabase.rpc('claim_member', { p_member: memberId, p_claim: claim });
        if (error) throw new Error(error.message);
    },

    /** Publish every draft in [startISO, endISO) — members can then see them.
     *  The RPC also notifies every member whose shifts went live. */
    async publishMonth(startISO: string, endISO: string, only?: PublishScope): Promise<void> {
        const { error } = await supabase.rpc('publish_schedule', {
            p_from: startISO,
            p_to: endISO,
            ...(only && (only.locationId ? { p_location_id: only.locationId } : { p_unassigned: true })),
        });
        if (error) throw new Error(error.message);
    },

    /** Location rosters for the caller's org: location_id -> member ids. */
    async getRoster(): Promise<Map<string, Set<string>>> {
        const query = supabase.from('location_roster').select('location_id, user_id');
        const { data, error } = await inActiveOrg(query);
        if (error) throw error;
        const map = new Map<string, Set<string>>();
        for (const row of (data ?? []) as { location_id: string; user_id: string }[]) {
            const set = map.get(row.location_id) ?? new Set<string>();
            set.add(row.user_id);
            map.set(row.location_id, set);
        }
        return map;
    },

    async addToRoster(orgId: string, addedBy: string, locationId: string, userId: string): Promise<void> {
        const { error } = await supabase
            .from('location_roster')
            .insert({ location_id: locationId, user_id: userId, organization_id: orgId, added_by: addedBy });
        if (error && error.code !== '23505') throw new Error(error.message); // already on the roster = fine
    },

    async removeFromRoster(locationId: string, userId: string): Promise<void> {
        const { error } = await supabase
            .from('location_roster')
            .delete()
            .eq('location_id', locationId)
            .eq('user_id', userId);
        if (error) throw new Error(error.message);
    },

    // ------------------------------------------------------------------
    // TIME OFF (vacation, sick leave, náhradní volno, …)
    // ------------------------------------------------------------------

    /** Leave entries overlapping [fromDate, toDate] (YYYY-MM-DD, inclusive). */
    async getTimeOff(fromDate: string, toDate: string): Promise<TimeOff[]> {
        // Home office / doctor / sick days are a row each: a team of 50 passes the
        // 1000-row cap over the inbox's 15 months, and the cut rows were the newest.
        return fetchAllPages(
            (from, to) =>
                inActiveOrg(
                    supabase
                        .from('time_off')
                        .select('*, profiles:user_id(username, first_name, last_name)')
                        .lte('starts_on', toDate)
                        .gte('ends_on', fromDate)
                        .order('starts_on', { ascending: true })
                        .order('id', { ascending: true }),
                ).range(from, to),
            (data) => z.array(TimeOffSchema).parse(data),
        );
    },

    /** File a leave request. Managers entering leave for others pre-approve it. */
    async requestTimeOff(input: {
        user_id: string;
        organization_id: string;
        kind: TimeOff['kind'];
        starts_on: string;
        ends_on: string;
        /** Part of one day (doctor 2 h); null/undefined = the DB counts the planned shifts. */
        hours?: number | null;
        note?: string | null;
        approved?: boolean;
        reviewed_by?: string | null;
    }): Promise<void> {
        const { error } = await supabase.from('time_off').insert({
            user_id: input.user_id,
            organization_id: input.organization_id,
            kind: input.kind,
            starts_on: input.starts_on,
            ends_on: input.ends_on,
            ...(input.hours != null ? { hours: input.hours } : {}),
            note: input.note ?? null,
            status: input.approved ? 'approved' : 'pending',
            reviewed_by: input.approved ? (input.reviewed_by ?? null) : null,
        });
        // 23P01 = the no-overlap exclusion constraint: this person already has
        // pending/approved leave covering (part of) the requested period.
        if (error) throw new Error(error.code === '23P01' ? 'TIMEOFF_OVERLAP' : error.message);
    },

    async reviewTimeOff(id: string, approve: boolean, reviewerId: string, note?: string | null): Promise<void> {
        const { data, error } = await supabase
            .from('time_off')
            .update({
                status: approve ? 'approved' : 'declined',
                reviewed_by: reviewerId,
                review_note: note?.trim() || null,
                reviewed_at: new Date().toISOString(),
            })
            .eq('id', id)
            // A decision is taken once: only while the request still waits. Another
            // reviewer deciding first (or the member withdrawing) leaves no row to
            // update — the DB trigger a0_time_off_decide_once refuses the rest.
            .eq('status', 'pending')
            .select('id');
        if (error) {
            if (error.code === '23P01') throw new Error('TIMEOFF_OVERLAP');
            throw new Error(error.message.includes('TIMEOFF_ALREADY_DECIDED') ? 'TIMEOFF_ALREADY_DECIDED' : error.message);
        }
        if (!data?.length) throw new Error('TIMEOFF_ALREADY_DECIDED');
    },

    /** Withdraw (member, pending only per RLS) or remove (manager) leave. */
    async deleteTimeOff(id: string): Promise<void> {
        const { data, error } = await supabase.from('time_off').delete().eq('id', id).select('id');
        if (error) throw new Error(error.message);
        // Nothing deleted: already gone, or (a member) already decided — RLS hides it.
        if (!data?.length) throw new Error('TIMEOFF_ALREADY_DECIDED');
    },
};
