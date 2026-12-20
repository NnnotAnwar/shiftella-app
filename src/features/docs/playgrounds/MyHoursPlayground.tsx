import { useMemo, useState } from 'react';
import { ArrowDownRightIcon, ArrowUpRightIcon, ListChecksIcon, MinusIcon, PlusIcon, TrashIcon } from '@phosphor-icons/react';
import type { Language } from '@shared/i18n/translations';
import { usePreferences } from '@shared/preferences/PreferencesContext';
import { formatDateLong, formatWeekdayDate, monthKey, monthLong, monthShort, weekdayShort } from '@shared/utils/date';
import { MAX_SHIFT_HOURS } from '@shared/labourLaw';
import { fmtDuration, fmtHours, monthHours, prevMonthKey, shiftBreakHours, shiftGrossHours, shiftHours } from '@features/shifts/shiftStats';
import { Action, Choice, FOCUS, Outcome, Panel, type Tone } from './kit';
import { HOUR, MIN, at, clock, fill, iso, locName, type LocId } from './attendanceKit';

/**
 * --- PLAYGROUND: your hours and breaks (article my-hours) ---
 * The "My hours" page for Eva Dvořáková with two sample months (December 2026
 * done, January 2027 running, one shift live): the stat cards, the month's
 * plan, the history table with gross / break / net and its totals. Every
 * number comes from the app's own shiftStats (calculateNetHours: 30 min off
 * after 6 h, 1 h after 12 h; the month comparison on the same days), exactly
 * as OverviewPage.tsx computes it. "What if" lets you move a shift's end or
 * add an extra shift and see what the break rule does to the totals. In the
 * app only a manager corrects times (Timesheets); here it is a sandbox.
 */

const NOW = at(2027, 1, 8, 18, 30); // Friday 8 January 2027, 18:30 — the sample "today"
const CURRENT = '2027-01';

interface Row {
    id: string;
    start: number;
    end: number | null;
    loc: LocId;
    extra?: boolean;
}
const row = (d: [number, number, number], from: [number, number], to: [number, number] | null, loc: LocId): Row => ({
    id: `${d.join('-')}`,
    start: at(d[0], d[1], d[2], from[0], from[1]),
    end: to ? at(d[0], d[1], d[2], to[0], to[1]) : null,
    loc,
});
const K: LocId = 'karlin';
const V: LocId = 'vinohrady';
const SHIFTS: Row[] = [
    row([2026, 12, 1], [7, 0], [15, 30], K),
    row([2026, 12, 3], [12, 0], [17, 45], V),
    row([2026, 12, 5], [8, 0], [20, 30], K),
    row([2026, 12, 7], [7, 0], [13, 0], K),
    row([2026, 12, 9], [14, 0], [22, 0], V),
    row([2026, 12, 11], [7, 0], [15, 0], K),
    row([2026, 12, 14], [7, 55], [16, 10], K),
    row([2026, 12, 16], [10, 0], [14, 0], V),
    row([2026, 12, 18], [7, 0], [15, 30], K),
    row([2026, 12, 19], [9, 0], [18, 0], K),
    row([2026, 12, 22], [7, 0], [15, 0], K),
    row([2026, 12, 23], [7, 0], [13, 30], K),
    row([2026, 12, 27], [10, 0], [16, 0], V),
    row([2026, 12, 29], [7, 0], [15, 0], K),
    row([2027, 1, 2], [8, 0], [16, 30], K),
    row([2027, 1, 4], [7, 0], [15, 0], V),
    row([2027, 1, 6], [7, 0], [13, 15], K),
    row([2027, 1, 8], [14, 0], null, K), // live
];
/** The published rota per month (start, end), for "This month's plan". */
const PLAN: Record<string, [number, number][]> = {
    '2026-12': SHIFTS.filter((s) => monthKey(iso(s.start)) === '2026-12').map((s) => [s.start, s.end!]),
    '2027-01': [2, 4, 6, 8, 11, 13, 15, 18, 20, 22, 25, 27].map((d) => [at(2027, 1, d, d === 8 ? 14 : 7, 0), at(2027, 1, d, d === 8 ? 22 : 15, 0)]),
};
/** Free days the "add a shift" button fills, per month (09:00 start). */
const FREE_DAYS: Record<string, number[][]> = {
    '2026-12': [[2026, 12, 30], [2026, 12, 31], [2026, 12, 28], [2026, 12, 26]],
    '2027-01': [[2027, 1, 7], [2027, 1, 5], [2027, 1, 3], [2027, 1, 1]],
};
const LENGTHS = ['240', '360', '390', '750'] as const;
type Len = (typeof LENGTHS)[number];

const span = (r: Row) => ({ started_at: iso(r.start), ended_at: r.end === null ? null : iso(r.end) });
const gross = (r: Row) => shiftGrossHours(span(r), NOW);
const brk = (r: Row) => shiftBreakHours(span(r), NOW);
const net = (r: Row) => shiftHours(span(r), NOW);
const minus = (h: number) => (h > 0 ? `−${fmtDuration(h)}` : '—');
const dayLabel = (ms: number) => {
    const d = new Date(ms);
    return `${weekdayShort(d)} ${d.getDate()} ${monthShort(d)}`;
};
const lenLabel = (min: number) => (min % 60 ? `${Math.floor(min / 60)} h ${min % 60} min` : `${min / 60} h`);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

interface Copy {
    today: string;
    month: string;
    whatIf: string;
    whatIfHint: string;
    endEarlier: string;
    endLater: string;
    remove: string;
    length: string;
    add: string;
    noMore: string;
    extra: string;
    pickRow: string;
    pickWhy: string;
    shiftLine: string;
    brkChanged: string;
    brkSame: string;
    addBrk: string;
    addNoBrk: string;
    removed: string;
    liveTitle: string;
    liveWhy: string;
    long: string;
}

const COPY: Record<Language, Copy> = {
    cs: {
        today: 'Ukázkový „dnešek“: {date}, {time}',
        month: 'Měsíc',
        whatIf: 'Co kdyby…',
        whatIfHint: 'Klepněte na směnu v tabulce a posuňte její konec, nebo přidejte směnu navíc. V aplikaci časy opravuje jen vedoucí; tady jen uvidíte, jak se změní součty.',
        endEarlier: 'Konec −30 min',
        endLater: 'Konec +30 min',
        remove: 'Odebrat',
        length: 'Délka směny navíc',
        add: 'Přidat směnu',
        noMore: 'V tomto měsíci už pro ukázku není volný den.',
        extra: 'navíc',
        pickRow: 'Vybraná směna: {day}',
        pickWhy: 'Teď posuňte její konec tlačítky níže.',
        shiftLine: 'Směna {day}: hrubý čas {gross}, přestávka {brk}, čistý čas {net}.',
        brkChanged: 'Přestávka se změnila z {from} na {to}: hranice jsou 6 h a 12 h hrubého času.',
        brkSame: 'Přestávka zůstala stejná, takže čistý čas se změnil o celých 30 min.',
        addBrk: 'Přes 6 h se odečte přestávka, takže do součtu přibude méně, než kolik jste byli v práci.',
        addNoBrk: 'Do 6 h se nic neodečítá, takže přibude celá délka směny.',
        removed: 'Směna navíc je pryč a součty jsou zpět.',
        liveTitle: 'Tahle směna ještě běží',
        liveWhy: 'Živá směna se počítá do teď ({time}) a čísla rostou, dokud neskončí. Upravit ji tu nejde.',
        long: 'Čistě přes 12 h: tak dlouhou směnu zákoník práce (§ 83) nedovoluje. Shiftella na to upozorní v plánu směn, nic neblokuje — hodiny se započítají celé.',
    },
    en: {
        today: 'Sample “today”: {date}, {time}',
        month: 'Month',
        whatIf: 'What if…',
        whatIfHint: 'Tap a shift in the table and move its end, or add an extra shift. In the app only a manager corrects times; here you just see how the totals change.',
        endEarlier: 'End −30 min',
        endLater: 'End +30 min',
        remove: 'Remove',
        length: 'Extra shift length',
        add: 'Add shift',
        noMore: 'No free sample day left in this month.',
        extra: 'extra',
        pickRow: 'Selected shift: {day}',
        pickWhy: 'Now move its end with the buttons below.',
        shiftLine: 'Shift on {day}: gross {gross}, break {brk}, net {net}.',
        brkChanged: 'The break changed from {from} to {to}: the limits are 6 h and 12 h of gross time.',
        brkSame: 'The break stayed the same, so net time changed by the full 30 min.',
        addBrk: 'Past 6 h a break comes off, so the total grows by less than the time you were at work.',
        addNoBrk: 'Up to 6 h nothing comes off, so the whole shift is added.',
        removed: 'The extra shift is gone and the totals are back.',
        liveTitle: 'This shift is still running',
        liveWhy: 'A live shift counts up to now ({time}) and its numbers grow until it ends. It can’t be changed here.',
        long: 'Over 12 h net: the Czech Labour Code (§ 83) doesn’t allow a shift that long. Shiftella flags it on the rota and never blocks — the hours count in full.',
    },
    sk: {
        today: 'Ukážkový „dnešok“: {date}, {time}',
        month: 'Mesiac',
        whatIf: 'Čo keby…',
        whatIfHint: 'Ťuknite na zmenu v tabuľke a posuňte jej koniec, alebo pridajte zmenu navyše. V aplikácii časy opravuje len vedúci; tu len uvidíte, ako sa zmenia súčty.',
        endEarlier: 'Koniec −30 min',
        endLater: 'Koniec +30 min',
        remove: 'Odobrať',
        length: 'Dĺžka zmeny navyše',
        add: 'Pridať zmenu',
        noMore: 'V tomto mesiaci už na ukážku nie je voľný deň.',
        extra: 'navyše',
        pickRow: 'Vybraná zmena: {day}',
        pickWhy: 'Teraz posuňte jej koniec tlačidlami nižšie.',
        shiftLine: 'Zmena {day}: hrubý čas {gross}, prestávka {brk}, čistý čas {net}.',
        brkChanged: 'Prestávka sa zmenila z {from} na {to}: hranice sú 6 h a 12 h hrubého času.',
        brkSame: 'Prestávka zostala rovnaká, takže čistý čas sa zmenil o celých 30 min.',
        addBrk: 'Cez 6 h sa odpočíta prestávka, takže do súčtu pribudne menej, než koľko ste boli v práci.',
        addNoBrk: 'Do 6 h sa nič neodpočítava, takže pribudne celá dĺžka zmeny.',
        removed: 'Zmena navyše je preč a súčty sú späť.',
        liveTitle: 'Táto zmena ešte beží',
        liveWhy: 'Živá zmena sa počíta do teraz ({time}) a čísla rastú, kým neskončí. Upraviť ju tu nejde.',
        long: 'Čisto cez 12 h: takú dlhú zmenu český zákonník práce (§ 83) nedovoľuje. Shiftella na to upozorní v pláne zmien, nič neblokuje — hodiny sa započítajú celé.',
    },
    uk: {
        today: 'Умовне «сьогодні»: {date}, {time}',
        month: 'Місяць',
        whatIf: 'А якщо…',
        whatIfHint: 'Натисніть зміну в таблиці й пересуньте її кінець або додайте додаткову зміну. У застосунку час виправляє лише керівник; тут ви просто побачите, як зміняться суми.',
        endEarlier: 'Кінець −30 хв',
        endLater: 'Кінець +30 хв',
        remove: 'Прибрати',
        length: 'Тривалість додаткової зміни',
        add: 'Додати зміну',
        noMore: 'У цьому місяці вже немає вільного дня для прикладу.',
        extra: 'додаткова',
        pickRow: 'Вибрана зміна: {day}',
        pickWhy: 'Тепер пересуньте її кінець кнопками нижче.',
        shiftLine: 'Зміна {day}: загальний час {gross}, перерва {brk}, чистий час {net}.',
        brkChanged: 'Перерва змінилася з {from} на {to}: межі — 6 і 12 год загального часу.',
        brkSame: 'Перерва не змінилася, тож чистий час змінився на всі 30 хв.',
        addBrk: 'Понад 6 год віднімається перерва, тож сума зростає менше, ніж ви були на роботі.',
        addNoBrk: 'До 6 год нічого не віднімається, тож додається вся зміна.',
        removed: 'Додаткову зміну прибрано, суми повернулися.',
        liveTitle: 'Ця зміна ще триває',
        liveWhy: 'Поточна зміна рахується до зараз ({time}), і числа ростуть, доки вона не завершиться. Змінити її тут не можна.',
        long: 'Понад 12 год чистого часу: чеський Трудовий кодекс (§ 83) не дозволяє такої довгої зміни. Shiftella попереджає про це в розкладі, нічого не блокує — години зараховуються повністю.',
    },
};

/** OverviewPage's numbers for the picked month (or all time). */
function statsOf(rows: Row[], month: string | null) {
    const shifts = rows.filter((r) => !month || monthKey(iso(r.start)) === month).sort((a, b) => b.start - a.start);
    let totalHours = 0;
    let totalGross = 0;
    let completed = 0;
    let completedHours = 0;
    for (const s of shifts) {
        const h = net(s);
        totalHours += h;
        totalGross += gross(s);
        if (s.end !== null) {
            completed += 1;
            completedHours += h;
        }
    }
    return { shifts, totalHours, totalGross, totalBreak: totalGross - totalHours, avg: completed ? completedHours / completed : 0, count: shifts.length };
}

export default function MyHoursPlayground() {
    const { language, t } = usePreferences();
    const c = COPY[language];
    const [rows, setRows] = useState<Row[]>(SHIFTS);
    const [month, setMonth] = useState<string>(CURRENT); // '' = all time
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [len, setLen] = useState<Len>('390');
    const [result, setResult] = useState<{ tone: Tone; title: string; why: string } | null>(null);

    const filter = month || null;
    const stats = useMemo(() => statsOf(rows, filter), [rows, filter]);
    const selected = rows.find((r) => r.id === selectedId) ?? null;

    // Vs last month: the running month against the same days of last month (OverviewPage).
    const comparison = useMemo(() => {
        if (!filter) return null;
        const prev = prevMonthKey(filter);
        const shaped = rows.map(span);
        if (!shaped.some((s) => monthKey(s.started_at) === prev)) return null;
        const upto = filter === CURRENT ? new Date(NOW).getDate() : undefined;
        return { delta: stats.totalHours - monthHours(shaped, prev, NOW, upto), samePeriod: filter === CURRENT };
    }, [filter, rows, stats.totalHours]);

    const planned = filter ? (PLAN[filter] ?? []) : [];
    const upcoming = planned.filter(([, end]) => end > NOW).sort((a, b) => a[0] - b[0]);

    const line = (r: Row) => fill(c.shiftLine, { day: dayLabel(r.start), gross: fmtDuration(gross(r)), brk: minus(brk(r)), net: fmtDuration(net(r)) });
    const longNote = (r: Row) => (net(r) > MAX_SHIFT_HOURS ? ` ${c.long}` : '');

    /** Apply a change and report the month total before → after. */
    const change = (next: Row[], changed: Row | null, why: string) => {
        const before = stats.totalHours;
        const after = statsOf(next, filter).totalHours;
        setRows(next);
        setResult({
            tone: changed && net(changed) > MAX_SHIFT_HOURS ? 'warn' : 'ok',
            title: `${t('overview.workTime')}: ${fmtHours(before)} → ${fmtHours(after)}`,
            why: changed ? `${line(changed)} ${why}${longNote(changed)}` : why,
        });
    };

    const pickRow = (r: Row) => {
        setSelectedId(r.id);
        if (r.end === null) return setResult({ tone: 'info', title: c.liveTitle, why: fill(c.liveWhy, { time: clock(NOW) }) });
        setResult({ tone: 'info', title: fill(c.pickRow, { day: dayLabel(r.start) }), why: `${line(r)} ${c.pickWhy}${longNote(r)}` });
    };

    const moveEnd = (minutes: number) => {
        if (!selected || selected.end === null) return;
        const end = Math.min(selected.start + 16 * HOUR, Math.max(selected.start + 30 * MIN, selected.end + minutes * MIN));
        if (end === selected.end) return;
        const updated = { ...selected, end };
        const from = brk(selected);
        const to = brk(updated);
        change(
            rows.map((r) => (r.id === selected.id ? updated : r)),
            updated,
            from === to ? c.brkSame : fill(c.brkChanged, { from: minus(from), to: minus(to) }),
        );
    };

    const target = filter ?? CURRENT;
    const freeDay = (FREE_DAYS[target] ?? []).find(([y, m, d]) => !rows.some((r) => r.id === `x-${y}-${m}-${d}`));
    const addShift = () => {
        if (!freeDay) return;
        const [y, m, d] = freeDay;
        const start = at(y, m, d, 9, 0);
        const added: Row = { id: `x-${y}-${m}-${d}`, start, end: start + Number(len) * MIN, loc: 'karlin', extra: true };
        setSelectedId(added.id);
        change([...rows, added], added, brk(added) > 0 ? c.addBrk : c.addNoBrk);
    };
    const removeShift = () => {
        if (!selected?.extra) return;
        setSelectedId(null);
        change(
            rows.filter((r) => r.id !== selected.id),
            null,
            c.removed,
        );
    };

    const monthOptions = [
        { value: '2027-01', label: `${cap(monthLong(new Date(2027, 0, 1)))} 2027` },
        { value: '2026-12', label: `${cap(monthLong(new Date(2026, 11, 1)))} 2026` },
        { value: '', label: t('month.allTime') },
    ];

    const deltaLine =
        comparison &&
        (() => {
            const d = Math.round(comparison.delta * 10) / 10;
            const tone = d > 0 ? 'text-emerald-700 dark:text-emerald-300' : d < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-ink-soft dark:text-slate-400';
            const Arrow = d > 0 ? ArrowUpRightIcon : ArrowDownRightIcon;
            const signed = `${d > 0 ? '+' : '−'}${fmtHours(Math.abs(d))}`;
            return (
                <span className={`mt-1 flex items-start gap-0.5 text-caption font-semibold ${tone}`} title={comparison.samePeriod ? t('overview.vsPrevSameDays') : undefined}>
                    {d !== 0 && <Arrow weight="bold" aria-hidden="true" className="mt-px size-3 shrink-0" />}
                    <span className="min-w-0">{d === 0 ? t('overview.vsPrevSame') : t('overview.vsPrev', { delta: signed })}</span>
                </span>
            );
        })();

    const cards = [
        { label: t('overview.workTime'), value: fmtHours(stats.totalHours), sub: deltaLine },
        { label: t('overview.shifts'), value: String(stats.count) },
        { label: t('overview.avgShift'), value: fmtHours(stats.avg) },
    ];

    const pct = planned.length ? Math.min(100, (stats.count / planned.length) * 100) : 0;

    return (
        <div className="space-y-3">
            <Panel title={`${t('nav.myHours')} · Eva Dvořáková`}>
                <p className="text-caption text-ink-soft dark:text-slate-400">
                    {fill(c.today, { date: formatWeekdayDate(new Date(NOW)), time: clock(NOW) })}
                </p>
                <Choice
                    label={c.month}
                    value={month}
                    options={monthOptions}
                    onChange={(v) => {
                        setMonth(v);
                        setSelectedId(null);
                    }}
                />

                {/* Stat cards */}
                <div className="grid grid-cols-3 gap-2">
                    {cards.map((s) => (
                        <div key={s.label} className="min-w-0 rounded-xl bg-white/70 p-2.5 ring-1 ring-ink/5 dark:bg-white/5 dark:ring-white/6">
                            <p className="text-eyebrow break-words text-ink-soft dark:text-slate-400">{s.label}</p>
                            <p className="mt-1.5 truncate text-metric text-emerald-700 dark:text-emerald-300">{s.value}</p>
                            {s.sub}
                        </div>
                    ))}
                </div>

                {/* This month's plan */}
                {filter && (
                    <div className="rounded-xl bg-white/70 p-2.5 ring-1 ring-ink/5 dark:bg-white/5 dark:ring-white/6">
                        <p className="flex items-center gap-1.5 text-eyebrow text-ink-soft dark:text-slate-400">
                            <ListChecksIcon weight="bold" aria-hidden="true" className="size-3.5 text-emerald-600 dark:text-emerald-300" />
                            {t('overview.plan')}
                        </p>
                        {planned.length === 0 ? (
                            <p className="mt-2 text-meta text-ink-soft dark:text-slate-400">{t('overview.planNone')}</p>
                        ) : (
                            <>
                                <p className="mt-1.5 text-body-strong text-ink dark:text-white">{t('overview.planWorked', { worked: stats.count, planned: planned.length })}</p>
                                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-ink/6 dark:bg-white/8">
                                    <div className="h-full rounded-full bg-linear-to-r from-emerald-500 to-emerald-400 transition-[width] duration-500" style={{ width: `${pct}%` }} />
                                </div>
                                <p className="mt-1.5 text-caption text-ink-soft dark:text-slate-400">
                                    {upcoming.length > 0
                                        ? `${t('overview.planLeft', { n: upcoming.length })} · ${t('overview.planNext', { date: formatDateLong(iso(upcoming[0][0])) })}`
                                        : t('overview.planDone')}
                                </p>
                            </>
                        )}
                    </div>
                )}

                {/* History */}
                <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-body-strong text-ink dark:text-white">{t(filter ? 'overview.historyMonthly' : 'overview.historyAll')}</p>
                        <span className="rounded-full bg-ink/5 px-2 py-0.5 text-micro text-ink-soft dark:bg-white/8 dark:text-slate-400">
                            {t('overview.entries', { count: stats.shifts.length })}
                        </span>
                    </div>
                    <p className="text-caption text-ink-soft dark:text-slate-400">
                        {t('overview.netExplain')} {t('overview.netRule')}
                    </p>
                    <div className="max-h-96 overflow-auto rounded-xl bg-white/70 ring-1 ring-ink/5 dark:bg-white/4 dark:ring-white/6">
                        <table className="w-full table-fixed text-left">
                            <thead className="sticky top-0 bg-white/95 text-micro text-ink-soft dark:bg-slate-900/95 dark:text-slate-400">
                                <tr>
                                    <th scope="col" className="w-14 px-2 py-2 @md:w-20">
                                        {t('overview.colDate')}
                                    </th>
                                    <th scope="col" className="px-2 py-2">
                                        {t('overview.colLocationTime')}
                                    </th>
                                    <th scope="col" className="hidden w-20 px-2 py-2 text-right @md:table-cell">
                                        {t('overview.colGross')}
                                    </th>
                                    <th scope="col" className="hidden w-20 px-2 py-2 text-right @md:table-cell">
                                        {t('overview.colBreak')}
                                    </th>
                                    <th scope="col" className="w-18 px-2 py-2 text-right @md:w-20">
                                        {t('overview.colNet')}
                                    </th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-ink/5 dark:divide-white/6">
                                {stats.shifts.map((r) => {
                                    const d = new Date(r.start);
                                    const on = r.id === selectedId;
                                    const live = r.end === null;
                                    return (
                                        <tr key={r.id} className={on ? 'bg-emerald-500/10' : undefined}>
                                            <td className="px-2 py-1.5 align-top whitespace-nowrap">
                                                <span className="block text-small-strong text-ink dark:text-white">
                                                    {d.getDate()} {monthShort(d)}
                                                </span>
                                                <span className="block text-micro text-ink-soft dark:text-slate-400">{weekdayShort(d)}</span>
                                            </td>
                                            <td className="px-1 py-1 align-top">
                                                <button
                                                    type="button"
                                                    aria-pressed={on}
                                                    onClick={() => pickRow(r)}
                                                    className={`w-full min-w-0 rounded-lg px-1 py-0.5 text-left hover:bg-emerald-500/10 ${FOCUS}`}
                                                >
                                                    <span className="block text-small-strong break-words text-ink dark:text-white">
                                                        {locName(r.loc)}
                                                        {r.extra && (
                                                            <span className="ml-1.5 rounded-full bg-emerald-500/15 px-1.5 py-px text-caption text-emerald-800 dark:text-emerald-200">{c.extra}</span>
                                                        )}
                                                    </span>
                                                    <span className="block text-caption text-ink-soft tabular-nums dark:text-slate-400">
                                                        {clock(r.start)} – {r.end === null ? '…' : clock(r.end)}
                                                    </span>
                                                    <span className="block text-caption text-ink-soft tabular-nums @md:hidden dark:text-slate-400">
                                                        {t('overview.colGross')} {fmtDuration(gross(r))}
                                                        {brk(r) > 0 && <span className="text-amber-600 dark:text-amber-400"> · {minus(brk(r))}</span>}
                                                    </span>
                                                </button>
                                            </td>
                                            <td className="hidden px-2 py-1.5 text-right align-top text-xs font-bold whitespace-nowrap text-ink-soft tabular-nums @md:table-cell dark:text-slate-300">
                                                {fmtDuration(gross(r))}
                                            </td>
                                            <td className="hidden px-2 py-1.5 text-right align-top text-xs font-bold whitespace-nowrap text-amber-600 tabular-nums @md:table-cell dark:text-amber-400">
                                                {minus(brk(r))}
                                            </td>
                                            <td className="px-2 py-1.5 text-right align-top">
                                                <span
                                                    className={`block text-xs font-bold whitespace-nowrap tabular-nums ${live ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-700 dark:text-emerald-300'}`}
                                                >
                                                    {fmtDuration(net(r))}
                                                </span>
                                                {live && <span className="block text-micro text-amber-600 dark:text-amber-400">{t('overview.live')}</span>}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                            <tfoot className="border-t border-ink/10 dark:border-white/10">
                                <tr>
                                    <td className="px-2 py-2 text-micro text-ink-soft dark:text-slate-400">{t('overview.total')}</td>
                                    <td className="px-2 py-2 text-caption text-ink-soft tabular-nums dark:text-slate-400">
                                        <span className="@md:hidden">
                                            {fmtDuration(stats.totalGross)} · {minus(stats.totalBreak)}
                                        </span>
                                    </td>
                                    <td className="hidden px-2 py-2 text-right text-xs font-bold whitespace-nowrap text-ink tabular-nums @md:table-cell dark:text-white">
                                        {fmtDuration(stats.totalGross)}
                                    </td>
                                    <td className="hidden px-2 py-2 text-right text-xs font-bold whitespace-nowrap text-amber-600 tabular-nums @md:table-cell dark:text-amber-400">
                                        {minus(stats.totalBreak)}
                                    </td>
                                    <td className="px-2 py-2 text-right text-xs font-bold whitespace-nowrap text-emerald-700 tabular-nums dark:text-emerald-300">
                                        {fmtDuration(stats.totalHours)}
                                    </td>
                                </tr>
                            </tfoot>
                        </table>
                    </div>
                </div>
            </Panel>

            {/* THE TEST: change things and watch the totals */}
            <Panel title={c.whatIf}>
                <p className="text-caption text-pretty text-ink-soft dark:text-slate-400">{c.whatIfHint}</p>
                {selected && selected.end !== null && (
                    <div className="space-y-1.5">
                        <p className="text-meta font-semibold text-ink dark:text-white">
                            {fill(c.pickRow, { day: dayLabel(selected.start) })} · {clock(selected.start)} – {clock(selected.end)}
                        </p>
                        <div className="flex flex-wrap gap-2">
                            <Action quiet icon={MinusIcon} onClick={() => moveEnd(-30)}>
                                {c.endEarlier}
                            </Action>
                            <Action quiet icon={PlusIcon} onClick={() => moveEnd(30)}>
                                {c.endLater}
                            </Action>
                            {selected.extra && (
                                <Action quiet icon={TrashIcon} onClick={removeShift}>
                                    {c.remove}
                                </Action>
                            )}
                        </div>
                    </div>
                )}
                <div className="space-y-2 border-t border-ink/5 pt-2.5 dark:border-white/6">
                    <Choice label={c.length} value={len} onChange={setLen} options={LENGTHS.map((l) => ({ value: l, label: lenLabel(Number(l)) }))} />
                    <Action icon={PlusIcon} onClick={addShift} disabled={!freeDay}>
                        {c.add}
                    </Action>
                    {!freeDay && <p className="text-caption text-ink-soft dark:text-slate-400">{c.noMore}</p>}
                </div>
                {result && <Outcome tone={result.tone} title={result.title} why={result.why} />}
            </Panel>
        </div>
    );
}
