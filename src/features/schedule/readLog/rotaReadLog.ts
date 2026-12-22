import { z } from 'zod';
import { csvFormat } from '@shared/utils/csv';

/**
 * --- ROTA READ LOG ---
 * Proof for § 84 ZP (the rota must reach employees in writing in advance):
 * when each member's month was published, when it last changed, and when they
 * confirmed reading it. A confirmation made before the latest change is
 * "stale" — kept, but it no longer counts as read. Warn, never block.
 * Server side: migration 20261215130000_rota_read_log.sql.
 */

export const RotaReadRowSchema = z.object({
    user_id: z.string(),
    member_name: z.string().nullable(),
    shift_count: z.number(),
    first_published_at: z.string().nullable(),
    last_change_at: z.string().nullable(),
    acknowledged_at: z.string().nullable(),
    stale: z.boolean(),
});
export type RotaReadRow = z.infer<typeof RotaReadRowSchema>;

export type RotaReadState = 'read' | 'unread' | 'stale';

export const readState = (r: Pick<RotaReadRow, 'acknowledged_at' | 'stale'>): RotaReadState =>
    !r.acknowledged_at ? 'unread' : r.stale ? 'stale' : 'read';

/** "2027-01" → "2027-01-01" (the date the RPCs take). */
export const monthDate = (monthKey: string): string => `${monthKey.slice(0, 7)}-01`;

/** The local month key of a date, plus `offset` months. */
export function monthKeyOf(d: Date, offset = 0): string {
    const x = new Date(d.getFullYear(), d.getMonth() + offset, 1);
    return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}`;
}

/** "Přečetlo 7 / 9": fresh confirmations out of members with a published rota. */
export function readSummary(rows: RotaReadRow[]): { read: number; total: number; stale: number; outstanding: number } {
    let read = 0;
    let stale = 0;
    for (const r of rows) {
        const s = readState(r);
        if (s === 'read') read++;
        else if (s === 'stale') stale++;
    }
    return { read, total: rows.length, stale, outstanding: rows.length - read };
}

const ORDER: Record<RotaReadState, number> = { unread: 0, stale: 1, read: 2 };

/** Who still needs to read it first, then by name. */
export function sortForSheet(rows: RotaReadRow[]): RotaReadRow[] {
    return [...rows].sort(
        (a, b) => ORDER[readState(a)] - ORDER[readState(b)] || (a.member_name ?? '').localeCompare(b.member_name ?? '', 'cs'),
    );
}

/** Local "2027-01-05 14:03" — unambiguous in a spreadsheet, sorts as text. */
export function stamp(iso: string | null): string {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const p = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** Evidence for an inspection (SÚIP): one line per member. */
export function readLogCsv(
    rows: RotaReadRow[],
    monthKey: string,
    labels: { member: string; month: string; shifts: string; published: string; changed: string; acknowledged: string; status: string; state: Record<RotaReadState, string> },
    /** `;` separator (cs / sk / uk Excel) — pass csvDecimalComma(language). */
    czech: boolean,
): string {
    // Quoting + formula neutralising (a name like "=HYPERLINK(…)"): shared/utils/csv.ts.
    const { row } = csvFormat(czech);
    const header = [labels.member, labels.month, labels.shifts, labels.published, labels.changed, labels.acknowledged, labels.status];
    const lines = sortForSheet(rows).map((r) => [
        r.member_name ?? '—',
        monthKey.slice(0, 7),
        r.shift_count,
        stamp(r.first_published_at),
        stamp(r.last_change_at),
        stamp(r.acknowledged_at),
        labels.state[readState(r)],
    ]);
    // UTF-8 BOM so Excel reads Czech names correctly.
    return '﻿' + [header, ...lines].map(row).join('\r\n') + '\r\n';
}
