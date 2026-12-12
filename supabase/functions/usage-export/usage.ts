// =============================================================================
// usage-export — pure helpers (date range + aggregation). See index.ts.
// =============================================================================

import { pragueDate } from '../_shared/prague.ts';

export const MAX_DAYS_BACK = 400;

export interface RawRow {
    day: string;
    platform: string;
    app_version: string | null;
    os: string | null;
    country: string | null;
    signed_in: boolean;
    opens: number;
}

export interface ExportRow {
    day: string;
    platform: string;
    app_version: string | null;
    os: string | null;
    country: string | null;
    signed_in: boolean;
    devices: number;
    opens: number;
}

const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** YYYY-MM-DD from UTC parts. */
function iso(y: number, m: number, d: number): string {
    const t = new Date(Date.UTC(y, m - 1, d));
    return t.toISOString().slice(0, 10);
}

/** A real calendar date in YYYY-MM-DD form (rejects 2026-02-30). */
export function isIsoDate(s: string): boolean {
    if (!ISO.test(s)) return false;
    const [y, m, d] = s.split('-').map(Number);
    return iso(y, m, d) === s;
}

/** Today in Europe/Prague. */
export function pragueToday(now: Date): string {
    const { y, m, d } = pragueDate(now);
    return iso(y, m, d);
}

export function addDays(day: string, n: number): string {
    const [y, m, d] = day.split('-').map(Number);
    return iso(y, m, d + n);
}

/**
 * Validates ?from / ?to. `to` defaults to today (Prague); `from` defaults to 30
 * days before `to` and is clamped to today − 400 days. Returns an error message
 * for bad input.
 */
export function parseRange(params: URLSearchParams, now: Date): { from: string; to: string } | { error: string } {
    const today = pragueToday(now);
    const rawTo = params.get('to');
    const rawFrom = params.get('from');
    if (rawTo !== null && !isIsoDate(rawTo)) return { error: 'to must be a date (YYYY-MM-DD)' };
    if (rawFrom !== null && !isIsoDate(rawFrom)) return { error: 'from must be a date (YYYY-MM-DD)' };
    const to = rawTo ?? today;
    let from = rawFrom ?? addDays(to, -29);
    const floor = addDays(today, -MAX_DAYS_BACK);
    if (from < floor) from = floor;
    if (from > to) return { error: 'from must not be after to' };
    return { from, to };
}

/** Group device-day rows by (day, platform, app_version, os, country, signed_in); day ascending. */
export function aggregate(rows: RawRow[]): ExportRow[] {
    const m = new Map<string, ExportRow>();
    for (const r of rows) {
        const key = JSON.stringify([r.day, r.platform, r.app_version, r.os, r.country, r.signed_in]);
        const cur = m.get(key);
        if (cur) {
            cur.devices += 1;
            cur.opens += r.opens;
        } else {
            m.set(key, {
                day: r.day,
                platform: r.platform,
                app_version: r.app_version,
                os: r.os,
                country: r.country,
                signed_in: r.signed_in,
                devices: 1,
                opens: r.opens,
            });
        }
    }
    const order = (x: ExportRow) => JSON.stringify([x.day, x.platform, x.app_version ?? '', x.os ?? '', x.country ?? '', x.signed_in]);
    return [...m.values()].sort((a, b) => (order(a) < order(b) ? -1 : order(a) > order(b) ? 1 : 0));
}
