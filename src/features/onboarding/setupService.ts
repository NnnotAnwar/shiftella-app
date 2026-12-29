import { supabase } from '@shared/api/supabaseClient';
import { fetchAllPages } from '@shared/api/paging';
import { scheduleService } from '@features/schedule/scheduleService';
import { monthBounds, monthsOf } from './weekPlan';

/** Rows tagged as demo data never count as the owner's own progress. */
async function countOf(table: 'profiles' | 'scheduled_shifts', orgId: string, publishedOnly = false) {
    let q = supabase.from(table).select('id', { count: 'exact', head: true }).eq('organization_id', orgId).is('demo_batch', null);
    if (publishedOnly) q = q.eq('published', true);
    const { count, error } = await q;
    if (error) throw error;
    return count ?? 0;
}

export interface SetupCounts {
    people: number;
    shifts: number;
    published: number;
}

export const setupService = {
    async counts(orgId: string): Promise<SetupCounts> {
        const [people, shifts, published] = await Promise.all([
            countOf('profiles', orgId),
            countOf('scheduled_shifts', orgId),
            countOf('scheduled_shifts', orgId, true),
        ]);
        return { people, shifts, published };
    },

    async organizationName(orgId: string): Promise<string> {
        const { data, error } = await supabase.from('organizations').select('name').eq('id', orgId).maybeSingle();
        if (error) throw error;
        return (data as { name?: string } | null)?.name ?? '';
    },

    /** The first month with a draft in it ("YYYY-MM"), for the link to the rota. */
    async draftMonths(orgId: string): Promise<string[]> {
        const rows = await fetchAllPages(
            (from, to) =>
                supabase
                    .from('scheduled_shifts')
                    .select('starts_at')
                    .eq('organization_id', orgId)
                    .eq('published', false)
                    .is('demo_batch', null)
                    .order('starts_at', { ascending: true })
                    .order('id', { ascending: true })
                    .range(from, to),
            (data) => data as { starts_at: string }[],
        );
        return monthsOf(rows.map((r) => r.starts_at));
    },

    /** Publishes every draft, one month at a time like the rota page: the notice each person gets names the month. */
    async publishDrafts(orgId: string): Promise<void> {
        for (const month of await setupService.draftMonths(orgId)) {
            const { from, to } = monthBounds(month);
            await scheduleService.publishMonth(from.toISOString(), to.toISOString());
        }
    },
};
