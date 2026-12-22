import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { fetchAllPages } from '@shared/api/paging';
import { supabase } from '@shared/api/supabaseClient';
import type { ScheduledShift } from '@shared/types';
import { useAuthContext } from '@features/auth/AuthContext';
import { contractOf as contractFrom, useContractTypes } from '@features/leave/contractTypes';
import { useLeaveSettings, useMemberWeeklyHours } from '@features/leave/useLeave';
import { scheduleService } from './scheduleService';
import { DEFAULT_WEEKLY_HOURS, isoWeeksSpan, monthWeeks } from './rotaCost';
import { labourIssues, type LabourContext, type LabourResult, type WorkedWeek } from './labourRules';

/**
 * --- useLabourRules ---
 * Loads what the labour-law warnings (./labourRules.ts) need for the visible
 * month and runs them:
 *   - contract types (member_contract_types) and the konto pracovní doby flag;
 *   - weekly hours (member_leave → org default), as the rota cost does;
 *   - hours clocked this year, by ISO week (RPC member_hours_ytd — rota readers);
 *   - the rota: the weeks around the month (weekly overtime) and every shift
 *     still planned to 31 Dec (DPP year, yearly overtime). Both live under the
 *     ['schedule'] key, so every rota change refreshes the warnings.
 * Off (empty result) below the Business plan or outside the team view.
 */

const WorkedRow = z.object({ user_id: z.string(), week_start: z.string(), worked_hours: z.coerce.number() });

export const labourService = {
    async hoursYtd(year: number): Promise<WorkedWeek[]> {
        // One row per member and week: 50 people pass PostgREST's 1000-row cap by
        // autumn, and a cut list under-counts DPP / overtime hours — read it in pages.
        const rows = await fetchAllPages(
            (from, to) =>
                supabase.rpc('member_hours_ytd', { p_year: year }).order('user_id').order('week_start').range(from, to),
            (data) => z.array(WorkedRow).parse(data),
        );
        return rows.map((r) => ({ user_id: r.user_id, week_start: r.week_start.slice(0, 10), hours: r.worked_hours }));
    },
};

const EMPTY: LabourResult = { byShift: new Map(), byPerson: new Map() };
const NO_WORKED: WorkedWeek[] = [];

export function useLabourRules({ enabled, monthKey, monthShifts, now }: { enabled: boolean; monthKey: string; monthShifts: ScheduledShift[]; now: number }) {
    const { user } = useAuthContext();
    const on = enabled && !!user;
    const year = Number(monthKey.slice(0, 4));

    const contracts = useContractTypes(on);
    const settings = useLeaveSettings();
    const memberWeekly = useMemberWeeklyHours(on);
    const konto = !!settings.data?.working_time_account;

    const workedQ = useQuery({
        queryKey: ['labour-hours', user?.organization_id ?? '', year],
        queryFn: () => labourService.hoursYtd(year),
        enabled: on,
        staleTime: 5 * 60_000,
        retry: false, // e.g. the migration isn't on this database yet: warn from the rota alone
    });

    // The same query (key + fetch) the rota cost uses for its overtime weeks.
    const span = useMemo(() => isoWeeksSpan(monthKey), [monthKey]);
    const weeksQ = useQuery({
        queryKey: ['schedule', monthKey, 'weeks'],
        queryFn: () => scheduleService.getRange(span.from.toISOString(), span.to.toISOString()),
        enabled: on,
    });

    // Everything still planned this year (from today, or from 1 Jan for a future year).
    const restFrom = useMemo(() => {
        const d = new Date(now);
        const today = new Date(d.getFullYear(), d.getMonth(), d.getDate());
        return new Date(Math.max(today.getTime(), new Date(year, 0, 1).getTime()));
    }, [now, year]);
    const restTo = useMemo(() => new Date(year + 1, 0, 1), [year]);
    const restQ = useQuery({
        queryKey: ['schedule', 'labour-rest', restFrom.toISOString(), year],
        queryFn: () => scheduleService.getRange(restFrom.toISOString(), restTo.toISOString()),
        enabled: on && restFrom < restTo,
    });

    const orgWeekly = settings.data?.weekly_hours ?? DEFAULT_WEEKLY_HOURS;
    const weekly = memberWeekly.data;
    const ctx = useMemo<LabourContext>(() => {
        const [y, m] = monthKey.split('-').map(Number);
        return {
            now,
            year,
            periodEnd: new Date(y, m, 1).getTime(),
            weeks: monthWeeks(monthKey),
            contractOf: (id) => contractFrom(contracts, id),
            weeklyOf: (id) => weekly?.get(id) ?? orgWeekly,
            worked: workedQ.data ?? NO_WORKED,
        };
    }, [now, year, monthKey, contracts, weekly, orgWeekly, workedQ.data]);

    /** Every planned shift the rules look at, once each. */
    const shifts = useMemo(() => {
        if (!on) return [] as ScheduledShift[];
        const byId = new Map<string, ScheduledShift>();
        for (const list of [monthShifts, weeksQ.data ?? [], restQ.data ?? []]) for (const s of list) byId.set(s.id, s);
        return [...byId.values()];
    }, [on, monthShifts, weeksQ.data, restQ.data]);

    const result = useMemo(() => (on ? labourIssues(shifts, ctx) : EMPTY), [on, shifts, ctx]);

    return { on, result, ctx, shifts, konto };
}
