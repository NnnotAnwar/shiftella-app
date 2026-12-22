/**
 * --- SCHEDULE LOGIC (pure) ---
 * Date/pattern math for the rota, extracted from SchedulePage so it can be unit
 * tested in isolation. No React, no I/O — just calendar arithmetic.
 */

export type WeekPattern = 'short' | 'long';

/** Monday-first weekday index (0 = Mon … 6 = Sun) for a Date. */
export function mondayFirstDow(date: Date): number {
    return (date.getDay() + 6) % 7;
}

/** Number of days in the month `YYYY-MM`. */
export function monthDayCount(monthKey: string): number {
    const [y, m] = monthKey.split('-').map(Number);
    return new Date(y, m, 0).getDate();
}

/** Monday-first weekday offset of the 1st of the month (0 = starts Monday). */
export function firstDowOffset(monthKey: string): number {
    const [y, m] = monthKey.split('-').map(Number);
    return mondayFirstDow(new Date(y, m - 1, 1));
}

/**
 * The days (1-based) a restaurant quick-fill should mark for one person.
 *   - 'short' starts with a SHORT week (Wed+Thu only), alternating;
 *   - 'long' starts with a LONG week (all days except Wed+Thu), alternating.
 * Week parity is computed Monday-first from the 1st of the month. This is the
 * pattern only — callers still skip days that are blocked or on approved leave.
 */
export function quickFillDays(monthKey: string, action: WeekPattern): number[] {
    const [y, m] = monthKey.split('-').map(Number);
    const days = monthDayCount(monthKey);
    const offset = firstDowOffset(monthKey);
    const out: number[] = [];
    for (let day = 1; day <= days; day++) {
        const dow = mondayFirstDow(new Date(y, m - 1, day));
        const weekIndex = Math.floor((day - 1 + offset) / 7);
        const isShortWeek = action === 'short' ? weekIndex % 2 === 0 : weekIndex % 2 === 1;
        const included = isShortWeek ? dow === 2 || dow === 3 : dow !== 2 && dow !== 3;
        if (included) out.push(day);
    }
    return out;
}

/**
 * Map a source-month shift date to the same (week-index, weekday) slot in the
 * target month, so a Monday in week 2 lands on the target's week-2 Monday.
 * Returns a 1-based day number that may be out of range (caller must bound it).
 */
export function copyTargetDay(sourceDate: Date, prevOffset: number, targetOffset: number): number {
    const dow = mondayFirstDow(sourceDate);
    const weekIdx = Math.floor((sourceDate.getDate() - 1 + prevOffset) / 7);
    return weekIdx * 7 + dow - targetOffset + 1;
}

// ---------------------------------------------------------------------------
// Rota writes that must not lose data when the database rejects one of them.
// ---------------------------------------------------------------------------

/** A shift to write: who, when (ISO), all day or not. */
export interface PlannedRow {
    user_id: string;
    starts_at: string;
    ends_at: string;
    all_day: boolean;
}

/** An existing shift (what the rota already holds). */
export interface ExistingRow extends PlannedRow {
    id: string;
    location_id: string | null;
}

/** `YYYY-MM-DD` of the local day an ISO instant starts on. */
export function localDayKey(iso: string): string {
    const d = new Date(iso);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const sameTimes = (a: PlannedRow, b: PlannedRow) =>
    a.all_day === b.all_day && Date.parse(a.starts_at) === Date.parse(b.starts_at) && Date.parse(a.ends_at) === Date.parse(b.ends_at);

/** Same member, time ranges intersect — what the no-overlap constraint rejects. */
const overlaps = (a: PlannedRow, b: PlannedRow) =>
    a.user_id === b.user_id && Date.parse(a.starts_at) < Date.parse(b.ends_at) && Date.parse(b.starts_at) < Date.parse(a.ends_at);

/**
 * Replace a member's pattern shifts (`old`) with a new set (`next`) without a
 * delete-first window: identical rows stay as they are, a row on a day that
 * already holds an old one re-times that row, everything else is inserted, and
 * only the old rows nobody reused are removed. Run inserts → updates → removes,
 * so a rejected insert leaves the old pattern intact.
 */
export function planPatternReplace<T extends ExistingRow>(
    old: T[],
    next: PlannedRow[],
): { insert: PlannedRow[]; update: Array<{ shift: T; row: PlannedRow }>; remove: string[] } {
    const byDay = new Map<string, T[]>();
    for (const o of old) {
        const k = localDayKey(o.starts_at);
        byDay.set(k, [...(byDay.get(k) ?? []), o]);
    }
    const used = new Set<string>();
    const insert: PlannedRow[] = [];
    const update: Array<{ shift: T; row: PlannedRow }> = [];
    for (const row of next) {
        const free = (byDay.get(localDayKey(row.starts_at)) ?? []).filter((o) => !used.has(o.id) && o.user_id === row.user_id);
        const same = free.find((o) => sameTimes(o, row));
        if (same) {
            used.add(same.id);
            continue;
        }
        const reuse = free[0];
        if (reuse) {
            used.add(reuse.id);
            update.push({ shift: reuse, row });
            continue;
        }
        insert.push(row);
    }
    return { insert, update, remove: old.filter((o) => !used.has(o.id)).map((o) => o.id) };
}

/**
 * "Copy last month": the previous month's shifts moved to the same (week,
 * weekday) slot of `monthKey`, one copy per shift (a split day copies both parts).
 * Skipped:
 *   - members the caller can't plan for;
 *   - days the member has approved leave that locks the day;
 *   - days the member already has their own planning on — unless every shift
 *     there is one this copy would create (an earlier, interrupted copy), in
 *     which case only the missing shifts are added;
 *   - shifts that would overlap anything known (the database rejects those).
 * Timed shifts keep their local time of day and duration; all-day ones fill the day.
 */
export function planCopyMonth(opts: {
    monthKey: string;
    source: ExistingRow[];
    existing: ExistingRow[];
    /** Other known shifts the copies must not overlap (e.g. last month's night shifts). */
    others?: PlannedRow[];
    canPlan: (userId: string) => boolean;
    dayLocked: (userId: string, dateKey: string) => boolean;
}): Array<PlannedRow & { location_id: string | null }> {
    const [y, m] = opts.monthKey.split('-').map(Number);
    const daysInTarget = new Date(y, m, 0).getDate();
    const prevOffset = mondayFirstDow(new Date(y, m - 2, 1));
    const targetOffset = mondayFirstDow(new Date(y, m - 1, 1));

    type Candidate = PlannedRow & { location_id: string | null };
    const byUserDay = new Map<string, Candidate[]>();
    for (const s of [...opts.source].sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at))) {
        if (!opts.canPlan(s.user_id)) continue;
        const src = new Date(s.starts_at);
        const day = copyTargetDay(src, prevOffset, targetOffset);
        if (day < 1 || day > daysInTarget) continue;
        const dateKey = `${opts.monthKey}-${String(day).padStart(2, '0')}`;
        if (opts.dayLocked(s.user_id, dateKey)) continue;
        let starts: Date;
        let ends: Date;
        if (s.all_day) {
            starts = new Date(y, m - 1, day);
            ends = new Date(y, m - 1, day + 1);
        } else {
            starts = new Date(y, m - 1, day, src.getHours(), src.getMinutes());
            // The same wall-clock end (and number of days later), not the same
            // elapsed time: a 22:00–06:00 copied onto a DST night stays 06:00.
            const srcEnd = new Date(s.ends_at);
            const dayShift = Math.round(
                (Date.UTC(srcEnd.getFullYear(), srcEnd.getMonth(), srcEnd.getDate()) - Date.UTC(src.getFullYear(), src.getMonth(), src.getDate())) / 86_400_000,
            );
            ends = new Date(y, m - 1, day + dayShift, srcEnd.getHours(), srcEnd.getMinutes());
        }
        const key = `${s.user_id}|${dateKey}`;
        byUserDay.set(key, [
            ...(byUserDay.get(key) ?? []),
            { user_id: s.user_id, location_id: s.location_id ?? null, starts_at: starts.toISOString(), ends_at: ends.toISOString(), all_day: s.all_day },
        ]);
    }

    const existingByUserDay = new Map<string, ExistingRow[]>();
    for (const e of opts.existing) {
        const key = `${e.user_id}|${localDayKey(e.starts_at)}`;
        existingByUserDay.set(key, [...(existingByUserDay.get(key) ?? []), e]);
    }

    const isCopy = (e: ExistingRow, c: Candidate) => (e.location_id ?? null) === c.location_id && sameTimes(e, c);
    const known: PlannedRow[] = [...opts.existing, ...(opts.others ?? [])];
    const out: Candidate[] = [];
    for (const [key, candidates] of byUserDay) {
        const there = existingByUserDay.get(key) ?? [];
        // The member's own planning that day wins; a previous copy only gets completed.
        if (there.some((e) => !candidates.some((c) => isCopy(e, c)))) continue;
        for (const c of candidates) {
            if (there.some((e) => isCopy(e, c))) continue;
            if (known.some((k) => overlaps(k, c)) || out.some((o) => overlaps(o, c))) continue;
            out.push(c);
        }
    }
    return out;
}
