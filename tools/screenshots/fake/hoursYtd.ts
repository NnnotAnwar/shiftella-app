/**
 * Fake `member_hours_ytd` for the screenshot harness / public demo — the same
 * rows the real RPC returns (supabase/migrations/20261215150000_member_hours_ytd.sql):
 * net hours clocked per member and ISO week (Monday, `YYYY-MM-DD`) of a year.
 *
 * The harness only clocks the owner's last three months, so everyone else gets
 * an invented, even weekly history up to last week — tuned so the rota shows
 * the labour-law warnings (src/features/schedule/labourRules.ts):
 *   • Klára (DPP) ends the year at ≈ 282 of 300 h with her planned shifts → "near the limit";
 *   • Martin (HPP) worked 3.5 h a week over 40 → more than 150 h of overtime this year;
 *   • Ondřej (DPP) and Veronika (DPČ) stay comfortably inside their limits.
 */
import type { Row, Tables } from './demoData';

const pad = (n: number) => String(n).padStart(2, '0');
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const net = (gross: number) => (gross <= 0 ? 0 : Math.max(0, gross - Math.floor((gross - 0.0001) / 6) * 0.5));
const r2 = (v: number) => Math.round(v * 100) / 100;

/** Weekly clocked hours by username; Klára's are derived from her year target instead. */
const WEEKLY: Record<string, number> = {
    'tomas.kral': 38,
    'jana.vesela': 37,
    'martin.svoboda': 43.5,
    'eva.dvorakova': 36,
    'lukas.cerny': 29,
    'ondrej.prochazka': 3.5,
    'tereza.kucerova': 34,
    'jakub.marek': 38,
    'veronika.pokorna': 15,
    'david.benes': 37,
};
const KLARA = 'klara.horakova';
const showcase = () => {
    try {
        return localStorage.getItem('demo-showcase') === '1';
    } catch {
        return false;
    }
};
const KLARA_YEAR_TARGET = 282;

export function fakeHoursYtd(db: Tables, args: Row): Row[] {
    const year = Number(args.p_year);
    const now = new Date();
    const yearStart = new Date(year, 0, 1);
    const yearEnd = new Date(year + 1, 0, 1);
    // Mondays of whole past weeks inside the year.
    const thisMonday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));
    const mondays: Date[] = [];
    const first = new Date(year, 0, 1 + ((8 - yearStart.getDay()) % 7)); // first Monday on/after 1 Jan
    for (let d = first; d < yearEnd && d < thisMonday; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 7)) mondays.push(d);

    const rows: Row[] = [];
    const add = (user_id: unknown, monday: Date, hours: number) => {
        if (hours > 0) rows.push({ user_id, week_start: ymd(monday), worked_hours: r2(hours) });
    };

    for (const p of db.profiles) {
        if (p.role === 'Superadmin') continue;
        const username = String(p.username);
        if (username === KLARA) {
            // Whatever her planned shifts to 31 Dec add, she lands on ≈ 282 h.
            const planned = db.scheduled_shifts
                .filter((s) => s.user_id === p.id && Date.parse(s.starts_at as string) >= now.getTime() && Date.parse(s.starts_at as string) < yearEnd.getTime())
                .reduce((sum, s) => sum + net((Date.parse(s.ends_at as string) - Date.parse(s.starts_at as string)) / 3_600_000), 0);
            const worked = year === now.getFullYear() ? Math.max(0, KLARA_YEAR_TARGET - planned) : 0;
            for (const m of mondays) add(p.id, m, worked / Math.max(1, mondays.length));
            continue;
        }
        // Showcase screenshots (localStorage['demo-showcase']): nobody over 40 h a week.
        const weekly = showcase() && WEEKLY[username] !== undefined ? Math.min(WEEKLY[username], 38) : WEEKLY[username];
        if (weekly !== undefined) {
            for (const m of mondays) add(p.id, m, weekly);
            continue;
        }
        // The owner: her real clocked shifts in the harness.
        const byWeek = new Map<string, number>();
        for (const s of db.shifts) {
            if (s.user_id !== p.id || !s.ended_at) continue;
            const start = new Date(s.started_at as string);
            if (start < yearStart || start >= yearEnd) continue;
            const monday = new Date(start.getFullYear(), start.getMonth(), start.getDate() - ((start.getDay() + 6) % 7));
            byWeek.set(ymd(monday), (byWeek.get(ymd(monday)) ?? 0) + net((Date.parse(s.ended_at as string) - start.getTime()) / 3_600_000));
        }
        for (const [week_start, h] of byWeek) rows.push({ user_id: p.id, week_start, worked_hours: r2(h) });
    }
    return rows;
}
