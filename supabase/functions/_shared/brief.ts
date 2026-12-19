// The manager's morning brief as a Telegram message (HTML): who is on today,
// who is away, open shifts nobody took, clock-ins left open, requests waiting.
// The data comes from manager_brief(user) (migration 20261219150000); push and
// the bell keep the short numbers (notify.ts digestBody).

import { leaveKindName, pragueClock, type Lang } from './notify.ts';

export interface Brief {
    day: string;
    shifts: { name: string; starts_at: string; ends_at: string; all_day?: boolean; location?: string | null }[];
    away: { name: string; kind: string; until?: string | null }[];
    open: { starts_at: string; ends_at: string; location?: string | null; role?: string | null }[];
    forgot: { name: string; started_at: string }[];
    /** null for managers who don't decide requests. */
    requests: number | null;
}

const LIMIT = { shifts: 15, away: 10, open: 5, forgot: 10 };

const T: Record<Lang, {
    title: string;
    on: string;
    nobody: string;
    allDay: string;
    away: string;
    until: string;
    open: string;
    forgot: string;
    since: string;
    requests: string;
    calm: string;
}> = {
    en: {
        title: 'Morning brief', on: 'On shift today', nobody: 'Nobody is on shift today.', allDay: 'all day',
        away: 'Away', until: 'until', open: 'Open shifts nobody took', forgot: 'Still clocked in since',
        since: 'since', requests: 'Requests waiting for you', calm: 'Nothing else needs you this morning.',
    },
    cs: {
        title: 'Ranní přehled', on: 'Dnes ve směně', nobody: 'Dnes nikdo nemá směnu.', allDay: 'celý den',
        away: 'Nepřítomní', until: 'do', open: 'Neobsazené volné směny', forgot: 'Zapomenutý odchod',
        since: 'od', requests: 'Žádosti čekají na vás', calm: 'Nic dalšího dnes ráno nečeká.',
    },
    sk: {
        title: 'Ranný prehľad', on: 'Dnes v zmene', nobody: 'Dnes nikto nemá zmenu.', allDay: 'celý deň',
        away: 'Neprítomní', until: 'do', open: 'Neobsadené voľné zmeny', forgot: 'Zabudnutý odchod',
        since: 'od', requests: 'Žiadosti čakajú na vás', calm: 'Nič ďalšie dnes ráno nečaká.',
    },
    uk: {
        title: 'Ранкове зведення', on: 'Сьогодні на зміні', nobody: 'Сьогодні ніхто не на зміні.', allDay: 'весь день',
        away: 'Відсутні', until: 'до', open: 'Вільні зміни без людини', forgot: 'Забули відмітити вихід',
        since: 'з', requests: 'Запити чекають на вас', calm: 'Більше нічого не чекає на вас зранку.',
    },
};

const LOCALE: Record<Lang, string> = { en: 'en-GB', cs: 'cs-CZ', sk: 'sk-SK', uk: 'uk-UA' };

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** "pá 19. 12." / "Fri 19 Dec" — a calendar day (YYYY-MM-DD) or an instant in Prague. */
export function briefDay(value: string, lang: Lang, withWeekday = true): string {
    const d = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T12:00:00Z`) : new Date(value);
    if (Number.isNaN(d.getTime())) return value;
    return new Intl.DateTimeFormat(LOCALE[lang], {
        timeZone: 'Europe/Prague',
        ...(withWeekday ? { weekday: 'short' as const } : {}),
        day: 'numeric',
        month: lang === 'en' ? 'short' : 'numeric',
    }).format(d).replace(/,/g, '');
}

const more = (n: number) => (n > 0 ? [`<i>+${n}</i>`] : []);

export function formatBrief(b: Brief, lang: Lang): string {
    const t = T[lang];
    const range = (s: string, e: string) => `${pragueClock(s, lang)}–${pragueClock(e, lang)}`;
    const out: string[] = [`☀️ <b>${esc(t.title)} · ${esc(briefDay(b.day, lang))}</b>`];

    if (b.shifts.length === 0) {
        out.push('', esc(t.nobody));
    } else {
        out.push('', `👥 <b>${esc(t.on)} (${b.shifts.length})</b>`);
        for (const s of b.shifts.slice(0, LIMIT.shifts)) {
            const when = s.all_day ? t.allDay : range(s.starts_at, s.ends_at);
            out.push(`${esc(when)} ${esc(s.name)}${s.location ? ` · ${esc(s.location)}` : ''}`);
        }
        out.push(...more(b.shifts.length - LIMIT.shifts));
    }

    if (b.away.length > 0) {
        out.push('', `🌴 <b>${esc(t.away)} (${b.away.length})</b>`);
        for (const a of b.away.slice(0, LIMIT.away)) {
            const until = a.until && a.until !== b.day ? `, ${t.until} ${briefDay(a.until, lang, false)}` : '';
            out.push(`${esc(a.name)} — ${esc(leaveKindName(a.kind, lang))}${esc(until)}`);
        }
        out.push(...more(b.away.length - LIMIT.away));
    }

    if (b.open.length > 0) {
        out.push('', `🙋 <b>${esc(t.open)} (${b.open.length})</b>`);
        for (const o of b.open.slice(0, LIMIT.open)) {
            out.push([range(o.starts_at, o.ends_at), o.location, o.role].filter(Boolean).map((x) => esc(String(x))).join(' · '));
        }
        out.push(...more(b.open.length - LIMIT.open));
    }

    if (b.forgot.length > 0) {
        out.push('', `⚠️ <b>${esc(t.forgot)} (${b.forgot.length})</b>`);
        for (const f of b.forgot.slice(0, LIMIT.forgot)) {
            out.push(`${esc(f.name)} — ${esc(t.since)} ${esc(briefDay(f.started_at, lang))} ${esc(pragueClock(f.started_at, lang))}`);
        }
        out.push(...more(b.forgot.length - LIMIT.forgot));
    }

    if (b.requests) out.push('', `📥 <b>${esc(t.requests)}: ${b.requests}</b>`);
    else if (b.open.length === 0 && b.forgot.length === 0) out.push('', esc(t.calm));

    return out.join('\n');
}
