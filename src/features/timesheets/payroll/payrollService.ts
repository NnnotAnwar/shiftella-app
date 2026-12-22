import { z } from 'zod';
import { supabase } from '@shared/api/supabaseClient';
import { inActiveOrg } from '@shared/api/orgScope';
import { payrollDataFrom, type PayrollShift } from './payrollAggregate';

/**
 * --- PAYROLL DATA ---
 * The clocked shifts the payroll report needs, beyond the month itself:
 *   • everyone from the Monday of the first week ending in the month (overtime
 *     is counted on whole weeks, see payrollAggregate);
 *   • DPP / DPČ people from 1 January (hours this year vs the 300 h limit).
 * Read like the Timesheets list (RLS: timesheets read in the organization),
 * narrowed to the active organization for a Superadmin (`inActiveOrg`).
 * Only the three columns the numbers use, paged past PostgREST's row cap.
 */

const RowSchema = z.object({ user_id: z.string(), started_at: z.string(), ended_at: z.string().nullable() });
const PAGE = 1000;

/** Local midnight of a `YYYY-MM-DD` as an ISO instant. */
function startOfDay(day: string): string {
    const [y, m, d] = day.split('-').map(Number);
    return new Date(y, m - 1, d).toISOString();
}

async function shiftsBetween(from: string, to: string, userIds?: string[]): Promise<PayrollShift[]> {
    const out: PayrollShift[] = [];
    for (let offset = 0; ; offset += PAGE) {
        let query = supabase
            .from('shifts')
            .select('user_id, started_at, ended_at')
            .gte('started_at', from)
            .lt('started_at', to)
            .order('started_at', { ascending: true })
            // Unique tie-breaker: shifts entered by hand often share a start
            // (everyone 08:00), and without it rows at a page edge could be
            // read twice or skipped — wrong hours in the payroll file.
            .order('id', { ascending: true })
            .range(offset, offset + PAGE - 1);
        if (userIds) query = query.in('user_id', userIds);
        const { data, error } = await inActiveOrg(query);
        if (error) throw error;
        const rows = z.array(RowSchema).parse(data ?? []);
        out.push(...rows);
        if (rows.length < PAGE) return out;
    }
}

export const payrollService = {
    /** Shifts for the month's report: the overtime weeks for everyone, the year so far for `agreementIds`. */
    async getShifts(month: string, agreementIds: string[]): Promise<PayrollShift[]> {
        const { weeksFrom, yearFrom } = payrollDataFrom(month);
        const [y, m] = month.split('-').map(Number);
        const end = new Date(y, m, 1).toISOString();
        const from = startOfDay(weeksFrom); // on or before the 1st
        // In January the first week may start in December, already before 1 January.
        const [weeks, year] = await Promise.all([
            shiftsBetween(from, end),
            agreementIds.length > 0 && yearFrom < weeksFrom ? shiftsBetween(startOfDay(yearFrom), from, agreementIds) : Promise.resolve([]),
        ]);
        return [...year, ...weeks];
    },
};
