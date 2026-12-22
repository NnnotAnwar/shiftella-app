/**
 * --- PAGED READS ---
 * PostgREST returns at most `max_rows` (1000 on Supabase) rows per request and
 * says nothing when it cuts a list short. Long lists (a member's whole shift
 * history, a big team's month) are read page by page until a short page.
 * The query must have a deterministic order (end it with a unique column) or
 * rows can repeat or go missing between pages.
 */
export const PAGE_SIZE = 1000;

export async function fetchAllPages<T>(
    /** One page: the query with `.range(from, to)` applied. */
    page: (from: number, to: number) => PromiseLike<{ data: unknown; error: unknown }>,
    parse: (data: unknown) => T[],
): Promise<T[]> {
    const out: T[] = [];
    for (let from = 0; ; from += PAGE_SIZE) {
        const { data, error } = await page(from, from + PAGE_SIZE - 1);
        if (error) throw error;
        const rows = parse(data ?? []);
        out.push(...rows);
        if (rows.length < PAGE_SIZE) return out;
    }
}
