/**
 * Builds the concrete start and end Date objects from a form's date/time fields.
 * If endTime is on or before startTime, the shift is treated as overnight and the
 * end lands on the next calendar day at that wall-clock time — built from the
 * date parts, not "+ 24 h", so a night across a DST change still ends at the
 * time the manager picked (e.g. 22:00 → 06:00 on the night clocks go back).
 */
export function buildShiftDates(
    date: string,  // "YYYY-MM-DD"
    start: string, // "HH:mm"
    end: string,   // "HH:mm"
): { startDate: Date; endDate: Date } {
    const [y, m, d] = date.split('-').map(Number);
    const [sh, sm] = start.split(':').map(Number);
    const [eh, em] = end.split(':').map(Number);
    const startDate = new Date(y, m - 1, d, sh, sm);
    let endDate = new Date(y, m - 1, d, eh, em);
    if (endDate <= startDate) {
        endDate = new Date(y, m - 1, d + 1, eh, em);
    }
    return { startDate, endDate };
}

/** Leeway for clock skew: an end up to 5 min ahead is fine (mirrors admin_update_shift). */
export const END_FUTURE_LEEWAY_MS = 5 * 60 * 1000;

/**
 * The shift editor's times as the RPC wants them. An empty `end` means the
 * shift is still running (ended_at null — only offered for an open shift). An
 * end more than 5 minutes ahead of `now` is refused: a timesheet records work
 * that happened, so it would be a typo (e.g. an overnight roll nobody meant).
 */
export function shiftEditorTimes(
    date: string,
    start: string,
    end: string,
    now: Date = new Date(),
): { ok: true; started_at: string; ended_at: string | null } | { ok: false; error: 'endInFuture' } {
    if (end === '') {
        const { startDate } = buildShiftDates(date, start, start);
        return { ok: true, started_at: startDate.toISOString(), ended_at: null };
    }
    const { startDate, endDate } = buildShiftDates(date, start, end);
    if (endDate.getTime() > now.getTime() + END_FUTURE_LEEWAY_MS) return { ok: false, error: 'endInFuture' };
    return { ok: true, started_at: startDate.toISOString(), ended_at: endDate.toISOString() };
}
