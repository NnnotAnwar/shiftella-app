import { useState } from 'react';
import { CalendarPlusIcon, CheckIcon, ClockIcon, EraserIcon, LightningIcon, StorefrontIcon, UserPlusIcon, WarningIcon } from '@phosphor-icons/react';
import type { Language } from '@shared/i18n/translations';
import { usePreferences } from '@shared/preferences/PreferencesContext';
import { quickFillDays, type WeekPattern } from '@features/schedule/scheduleLogic';
import { Action, Choice, FOCUS, Outcome, Panel, type Tone } from './kit';
import {
    HOURS_TEXT,
    LOCATION,
    NAMES,
    RotaGrid,
    RotaLegend,
    TEAM,
    TimeField,
    UndoBar,
    WEEK,
    dayName,
    fill,
    fullDay,
    isLetter,
    newId,
    outside,
    timed,
    type PersonId,
    type Shift,
} from './rotaKit';

/**
 * --- PLAYGROUND: plan shifts in the rota grid (article rota-plan) ---
 * Karlín's week as the app's roster grid. A tap follows SchedulePage.cellTap:
 * leave locks the cell, a filled cell is removed at once with Undo (which
 * re-creates it the way the app does — as a draft), a person busy at another
 * location that day is refused, and an empty cell gets the location's full day
 * (fullDayShift: the opening hours). The lightning menu is the app's quickFill
 * (quickFillDays from scheduleLogic.ts, shown for this one week), and "Plan
 * shift" mirrors the day editor (ScheduledShiftEditor): tick people, flip the
 * clock badge to exact times or stamp a template, save the diff.
 */

const ELSEWHERE = { user: 'jakub' as PersonId, date: '2027-01-06', place: 'Vinohrady', time: '08:00–14:00' };
const LEAVE = { user: 'klara' as PersonId, from: '2027-01-07', to: '2027-01-08' };

const SEED: Shift[] = [
    { id: 's1', user: 'eva', date: '2027-01-04', ...fullDay('2027-01-04'), published: true },
    { id: 's2', user: 'eva', date: '2027-01-05', ...fullDay('2027-01-05'), published: true },
    { id: 's3', user: 'tomas', date: '2027-01-06', ...timed('2027-01-06', '13:00', '19:00'), published: true },
    { id: 's4', user: 'klara', date: '2027-01-09', ...fullDay('2027-01-09'), published: true },
];

interface Copy {
    period: string;
    hint: string;
    added: string;
    addedWhy: string;
    removedWhy: string;
    removedPublished: string;
    undone: string;
    undoneWhy: string;
    undoneDraftWhy: string;
    busyWhy: string;
    leaveWhy: string;
    filled: string;
    fillWhy: string;
    cleared: string;
    clearWhy: string;
    addRow: string;
    addRowWhy: string;
    day: string;
    saved: string;
    savedWhy: string;
    savedPublishedWhy: string;
    nothingChanged: string;
    tpl: [string, string];
}

const COPY: Record<Language, Copy> = {
    cs: {
        period: '4.–10. 1. 2027',
        hint: 'Klepnutím na prázdné políčko naplánujete celý den, klepnutím na vyplněné ho odeberete.',
        added: 'Naplánováno: {name}, {day}',
        addedWhy: 'Prázdné políčko dostane celý den na Karlíně, tedy jeho otevírací dobu ({hours}). Místo bez otevírací doby by dostalo značku na celý den. Do zveřejnění je to koncept (čárkovaný okraj).',
        removedWhy: 'Klepnutí na vyplněné políčko směnu hned odebere, bez ptaní. Tlačítko Zpět ve zprávě ji vrátí.',
        removedPublished: 'Byla zveřejněná, takže {name} dostane upozornění.',
        undone: 'Směna je zpět',
        undoneWhy: 'Zpět vrátí stejný den i časy.',
        undoneDraftWhy: 'Vrátí se ale jako koncept, takže ji {name} znovu uvidí až po zveřejnění.',
        busyWhy: '{name} má ten den směnu na jiném místě, proto toto políčko druhou nepřijme.',
        leaveWhy: '{name} má ten den schválenou dovolenou, proto je políčko zamčené.',
        filled: 'Vyplněné dny ({count}) pro {name}: {days}',
        fillWhy: 'Leden 2027 začíná v pátek, takže tohle je jeho 2. týden. Týdny se střídají: krátký je St–Čt, dlouhý Po, Út, Pá–Ne. Vzor nahradí dřívější celé dny; dny s přesným časem, jiným místem nebo volnem přeskočí. V aplikaci vyplní celý měsíc.',
        cleared: 'Týden vymazán: {name}',
        clearWhy: 'V aplikaci se tak vymaže celý měsíc tohoto člověka na tomto místě.',
        addRow: '{name} je na Karlíně',
        addRowWhy: 'Řádek je připravený: klepnutím na políčko plánujete.',
        day: 'Den',
        saved: 'Uloženo: přidáno {added}, změněno {changed}, odebráno {removed}',
        savedWhy: 'Nové směny jsou koncepty. Každý má vlastní časy; odznak s hodinami přepíná mezi celým dnem a přesným časem.',
        savedPublishedWhy: 'Změna nebo odebrání zveřejněné směny daného člověka upozorní.',
        nothingChanged: 'Nic se nezměnilo',
        tpl: ['Ranní', 'Odpolední'],
    },
    en: {
        period: '4–10 Jan 2027',
        hint: 'Tap an empty cell to plan a full day; tap a filled one to remove it.',
        added: 'Planned: {name}, {day}',
        addedWhy: 'An empty cell gets the full day at Karlín, which means its opening hours ({hours}). A place without opening hours would get an all-day mark. It stays a draft (dashed edge) until you publish.',
        removedWhy: 'A tap on a filled cell removes the shift at once, without asking. Undo in the message puts it back.',
        removedPublished: 'It was published, so {name} gets a notification.',
        undone: 'The shift is back',
        undoneWhy: 'Undo puts back the same day and times.',
        undoneDraftWhy: 'It comes back as a draft, though, so {name} sees it again only after you publish.',
        busyWhy: '{name} already has a shift at another location that day, so this cell won’t take a second one.',
        leaveWhy: '{name} has approved vacation that day, so the cell is locked.',
        filled: 'Days filled for {name} ({count}): {days}',
        fillWhy: 'January 2027 starts on a Friday, so this is its 2nd week. Weeks alternate: a short week is Wed–Thu, a long one Mon, Tue, Fri–Sun. The pattern replaces earlier full days and skips days with exact times, another location or leave. In the app it fills the whole month.',
        cleared: 'Week cleared: {name}',
        clearWhy: 'In the app this clears the person’s whole month at this location.',
        addRow: '{name} is now at Karlín',
        addRowWhy: 'The row is ready: tap a cell to plan.',
        day: 'Day',
        saved: 'Saved: {added} added, {changed} changed, {removed} removed',
        savedWhy: 'New shifts are drafts. Everyone has their own times; the clock badge switches between the full day and exact times.',
        savedPublishedWhy: 'Changing or removing a published shift notifies the person.',
        nothingChanged: 'Nothing changed',
        tpl: ['Morning', 'Afternoon'],
    },
    sk: {
        period: '4.–10. 1. 2027',
        hint: 'Ťuknutím na prázdne políčko naplánujete celý deň, ťuknutím na vyplnené ho odoberiete.',
        added: 'Naplánované: {name}, {day}',
        addedWhy: 'Prázdne políčko dostane celý deň v Karlíne, teda jeho otváracie hodiny ({hours}). Miesto bez otváracích hodín by dostalo značku na celý deň. Do zverejnenia je to koncept (čiarkovaný okraj).',
        removedWhy: 'Ťuknutie na vyplnené políčko zmenu hneď odoberie, bez pýtania. Tlačidlo Späť v správe ju vráti.',
        removedPublished: 'Bola zverejnená, takže {name} dostane upozornenie.',
        undone: 'Zmena je späť',
        undoneWhy: 'Späť vráti ten istý deň aj časy.',
        undoneDraftWhy: 'Vráti sa však ako koncept, takže ju {name} znova uvidí až po zverejnení.',
        busyWhy: '{name} má v ten deň zmenu na inom mieste, preto toto políčko druhú neprijme.',
        leaveWhy: '{name} má v ten deň schválenú dovolenku, preto je políčko zamknuté.',
        filled: 'Vyplnené dni ({count}) pre {name}: {days}',
        fillWhy: 'Január 2027 začína v piatok, takže toto je jeho 2. týždeň. Týždne sa striedajú: krátky je St–Št, dlhý Po, Ut, Pi–Ne. Vzor nahradí skoršie celé dni a preskočí dni s presným časom, iným miestom alebo voľnom. V aplikácii vyplní celý mesiac.',
        cleared: 'Týždeň vymazaný: {name}',
        clearWhy: 'V aplikácii sa takto vymaže celý mesiac tohto človeka na tomto mieste.',
        addRow: '{name} je v Karlíne',
        addRowWhy: 'Riadok je pripravený: ťuknutím na políčko plánujete.',
        day: 'Deň',
        saved: 'Uložené: pridané {added}, zmenené {changed}, odobraté {removed}',
        savedWhy: 'Nové zmeny sú koncepty. Každý má vlastné časy; odznak s hodinami prepína medzi celým dňom a presným časom.',
        savedPublishedWhy: 'Zmena alebo odobratie zverejnenej zmeny daného človeka upozorní.',
        nothingChanged: 'Nič sa nezmenilo',
        tpl: ['Ranná', 'Poobedná'],
    },
    uk: {
        period: '04–10.01.2027',
        hint: 'Натисніть порожню клітинку, щоб запланувати повний день; натисніть заповнену, щоб її прибрати.',
        added: 'Заплановано: {name}, {day}',
        addedWhy: 'Порожня клітинка отримує повний день у Karlín, тобто години роботи локації ({hours}). Локація без годин роботи отримала б позначку на весь день. До публікації це чернетка (пунктирна рамка).',
        removedWhy: 'Натискання заповненої клітинки одразу прибирає зміну, без запитань. «Скасувати» в повідомленні її повертає.',
        removedPublished: 'Її було опубліковано, тож {name} отримає сповіщення.',
        undone: 'Зміну повернуто',
        undoneWhy: 'Скасування повертає той самий день і час.',
        undoneDraftWhy: 'Але вона повертається як чернетка, тож {name} знову побачить її лише після публікації.',
        busyWhy: '{name} цього дня вже має зміну в іншій локації, тож ця клітинка другої не прийме.',
        leaveWhy: '{name} цього дня має схвалену відпустку, тож клітинку заблоковано.',
        filled: 'Заповнені дні ({count}) для {name}: {days}',
        fillWhy: 'Січень 2027 починається в п’ятницю, тож це його 2-й тиждень. Тижні чергуються: короткий — Ср–Чт, довгий — Пн, Вт, Пт–Нд. Заповнення замінює попередні повні дні й пропускає дні з точним часом, іншою локацією чи відпусткою. У застосунку заповнюється весь місяць.',
        cleared: 'Тиждень очищено: {name}',
        clearWhy: 'У застосунку так очищається весь місяць цієї людини в цій локації.',
        addRow: '{name} тепер у Karlín',
        addRowWhy: 'Рядок готовий: натисніть клітинку, щоб планувати.',
        day: 'День',
        saved: 'Збережено: додано {added}, змінено {changed}, прибрано {removed}',
        savedWhy: 'Нові зміни — чернетки. Кожен має власний час; значок годинника перемикає між повним днем і точним часом.',
        savedPublishedWhy: 'Зміна або видалення опублікованої зміни сповіщає людину.',
        nothingChanged: 'Нічого не змінилося',
        tpl: ['Ранкова', 'Пообідня'],
    },
};

const TEMPLATES: { start: string; end: string }[] = [
    { start: '07:00', end: '15:00' },
    { start: '12:00', end: '19:00' },
];

interface RowState {
    selected: boolean;
    withTime: boolean;
    start: string;
    end: string;
}

const onLeave = (user: PersonId, date: string) => user === LEAVE.user && date >= LEAVE.from && date <= LEAVE.to;

/** The day editor's seed: who is already planned at Karlín that day (letter = full day). */
const seedRows = (shifts: Shift[], date: string) => {
    const map = new Map<PersonId, RowState>();
    for (const s of shifts.filter((x) => x.date === date)) {
        const full = isLetter(s);
        map.set(s.user, { selected: true, withTime: !full, start: full ? '08:00' : s.starts_at.slice(11, 16), end: full ? '16:00' : s.ends_at.slice(11, 16) });
    }
    return map;
};

export default function RotaPlanPlayground() {
    const { language, t } = usePreferences();
    const c = COPY[language];
    const [rows, setRows] = useState<PersonId[]>(TEAM);
    const [shifts, setShifts] = useState<Shift[]>(SEED);
    const [undo, setUndo] = useState<Shift[] | null>(null);
    const [fillFor, setFillFor] = useState<PersonId | null>(null);
    const [result, setResult] = useState<{ tone: Tone; title: string; why?: string } | null>(null);
    // Day editor ("Plan shift")
    const [editorOpen, setEditorOpen] = useState(false);
    const [date, setDate] = useState(WEEK[0]);
    const [edit, setEdit] = useState<Map<PersonId, RowState>>(new Map());
    const [editError, setEditError] = useState<string | null>(null);

    const vacation = t('timeoff.vacation');
    const leaveFor = (user: PersonId, d: string) => (onLeave(user, d) ? t('timeoff.short_vacation') : undefined);
    const busyOn = (user: PersonId, d: string) =>
        onLeave(user, d) ? vacation : user === ELSEWHERE.user && d === ELSEWHERE.date ? `${ELSEWHERE.place} · ${ELSEWHERE.time}` : undefined;

    const cellTap = (user: PersonId, d: string) => {
        setFillFor(null);
        const name = NAMES[user];
        if (onLeave(user, d)) {
            return setResult({ tone: 'info', title: t('schedule.busyAt', { where: vacation }), why: fill(c.leaveWhy, { name }) });
        }
        const here = shifts.filter((s) => s.user === user && s.date === d);
        if (here.length > 0) {
            setShifts((list) => list.filter((s) => !here.includes(s)));
            setUndo(here);
            const published = here.some((s) => s.published);
            return setResult({ tone: 'info', title: t('schedule.shiftRemoved'), why: [c.removedWhy, published ? fill(c.removedPublished, { name }) : ''].filter(Boolean).join(' ') });
        }
        setUndo(null);
        const busy = busyOn(user, d);
        if (busy) return setResult({ tone: 'warn', title: t('schedule.busyAt', { where: busy }), why: fill(c.busyWhy, { name }) });
        setShifts((list) => [...list, { id: newId(), user, date: d, ...fullDay(d), published: false }]);
        setResult({ tone: 'ok', title: `${fill(c.added, { name, day: dayName(d, language) })} · ${HOURS_TEXT}`, why: fill(c.addedWhy, { hours: HOURS_TEXT }) });
    };

    const undoRemove = () => {
        if (!undo) return;
        // The app re-creates the removed rows (createMany), and new rows start as drafts.
        setShifts((list) => [...list, ...undo.map((s) => ({ ...s, id: newId(), published: false }))]);
        const wasPublished = undo.some((s) => s.published);
        setResult({ tone: wasPublished ? 'warn' : 'ok', title: c.undone, why: wasPublished ? `${c.undoneWhy} ${fill(c.undoneDraftWhy, { name: NAMES[undo[0].user] })}` : c.undoneWhy });
        setUndo(null);
    };

    /** SchedulePage.quickFill, for this week only. */
    const quickFill = (user: PersonId, action: WeekPattern | 'clear') => {
        setFillFor(null);
        setUndo(null);
        const name = NAMES[user];
        const mine = shifts.filter((s) => s.user === user);
        if (action === 'clear') {
            if (mine.length === 0) return setResult({ tone: 'info', title: t('schedule.nothingToFill') });
            setShifts((list) => list.filter((s) => s.user !== user));
            return setResult({ tone: 'ok', title: fill(c.cleared, { name }), why: c.clearWhy });
        }
        const removeIds = new Set(mine.filter(isLetter).map((s) => s.id));
        const blocked = new Set(mine.filter((s) => !removeIds.has(s.id)).map((s) => s.date));
        if (user === ELSEWHERE.user) blocked.add(ELSEWHERE.date);
        const days = quickFillDays('2027-01', action)
            .map((n) => `2027-01-${String(n).padStart(2, '0')}`)
            .filter((d) => WEEK.includes(d) && !blocked.has(d) && !onLeave(user, d));
        if (days.length === 0 && removeIds.size === 0) return setResult({ tone: 'info', title: t('schedule.nothingToFill') });
        setShifts((list) => [...list.filter((s) => !removeIds.has(s.id)), ...days.map((d) => ({ id: newId(), user, date: d, ...fullDay(d), published: false }))]);
        const list = days.map((d) => dayName(d, language).split(' ')[0]).join(', ') || '—';
        setResult({ tone: 'ok', title: fill(c.filled, { name, count: days.length, days: list }), why: c.fillWhy });
    };

    const addRow = (user: PersonId) => {
        setRows((r) => [...r, user]);
        setResult({ tone: 'ok', title: fill(c.addRow, { name: NAMES[user] }), why: c.addRowWhy });
    };

    // --- Day editor -----------------------------------------------------------
    const openDay = (d: string) => {
        setDate(d);
        setEdit(seedRows(shifts, d));
        setEditError(null);
    };
    const toggleEditor = () => {
        if (!editorOpen) openDay(date);
        setEditorOpen((o) => !o);
    };
    const rowOf = (id: PersonId): RowState => edit.get(id) ?? { selected: false, withTime: false, start: '08:00', end: '16:00' };
    const patch = (id: PersonId, p: Partial<RowState>) =>
        setEdit((prev) => {
            const next = new Map(prev);
            next.set(id, { ...rowOf(id), ...p });
            return next;
        });
    const timesOf = (r: RowState) => (r.withTime ? timed(date, r.start, r.end) : fullDay(date));
    const existing = shifts.filter((s) => s.date === date);
    const selectedIds = rows.filter((id) => rowOf(id).selected);

    const applyTemplate = (start: string, end: string) => {
        if (selectedIds.length === 0) return setEditError(t('tpl.tickFirst'));
        setEditError(null);
        setEdit((prev) => {
            const next = new Map(prev);
            for (const id of selectedIds) next.set(id, { ...rowOf(id), withTime: true, start, end });
            return next;
        });
    };

    const save = () => {
        setEditError(null);
        const added: Shift[] = [];
        const updated = new Map<string, ReturnType<typeof timesOf>>();
        for (const id of rows) {
            const r = rowOf(id);
            const prev = existing.find((s) => s.user === id);
            if (r.selected && !prev) added.push({ id: newId(), user: id, date, ...timesOf(r), published: false });
            else if (r.selected && prev) {
                const next = timesOf(r);
                if (next.starts_at !== prev.starts_at || next.ends_at !== prev.ends_at || next.all_day !== prev.all_day) updated.set(prev.id, next);
            }
        }
        const removed = existing.filter((s) => !rowOf(s.user).selected);
        if (added.length === 0 && updated.size === 0 && removed.length === 0) {
            if (existing.length === 0) return setEditError(t('schedule.chooseMember'));
            setEditorOpen(false);
            return setResult({ tone: 'info', title: c.nothingChanged });
        }
        // An edited row keeps its published flag (the update doesn't touch it).
        setShifts((list) => [...list.filter((s) => !removed.includes(s)).map((s) => (updated.has(s.id) ? { ...s, ...updated.get(s.id)! } : s)), ...added]);
        setUndo(null);
        setEditorOpen(false);
        const touchedPublished = removed.some((s) => s.published) || existing.some((s) => s.published && updated.has(s.id));
        setResult({
            tone: 'ok',
            title: fill(c.saved, { added: added.length, changed: updated.size, removed: removed.length }),
            why: [c.savedWhy, touchedPublished ? c.savedPublishedWhy : ''].filter(Boolean).join(' '),
        });
    };

    const missing = (['jana'] as PersonId[]).filter((p) => !rows.includes(p));

    return (
        <div className="space-y-3">
            <Panel title={`${t('schedule.viewGrid')} · ${LOCATION} · ${c.period}`}>
                <p className="text-caption text-pretty text-ink-soft dark:text-slate-400">{c.hint}</p>
                <RotaGrid
                    label={`${t('schedule.viewGrid')} · ${LOCATION}`}
                    rows={rows}
                    shifts={shifts}
                    onCell={cellTap}
                    leaveFor={leaveFor}
                    flagFor={(s) => (outside(s) ? 'amber' : undefined)}
                    rowAction={(user) => (
                        <button
                            type="button"
                            onClick={() => setFillFor((f) => (f === user ? null : user))}
                            aria-expanded={fillFor === user}
                            aria-label={`${t('schedule.quickFill')}: ${NAMES[user]}`}
                            title={t('schedule.quickFill')}
                            className={`grid size-7 shrink-0 place-items-center rounded-md text-ink-soft hover:bg-emerald-500/10 hover:text-emerald-600 dark:text-slate-400 ${FOCUS} ${fillFor === user ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : ''}`}
                        >
                            <LightningIcon weight="fill" aria-hidden="true" className="size-3.5" />
                        </button>
                    )}
                />
                {fillFor && (
                    <div className="space-y-1 rounded-xl bg-white/70 p-1.5 ring-1 ring-ink/8 dark:bg-white/5 dark:ring-white/10">
                        <p className="px-1.5 pt-0.5 text-caption font-semibold text-ink-soft dark:text-slate-400">
                            {t('schedule.quickFill')} · {NAMES[fillFor]}
                        </p>
                        {(['short', 'long'] as const).map((a) => (
                            <button
                                key={a}
                                type="button"
                                onClick={() => quickFill(fillFor, a)}
                                className={`flex min-h-9 w-full items-center gap-2 rounded-lg px-2 text-left text-meta text-ink hover:bg-emerald-500/10 dark:text-slate-200 ${FOCUS}`}
                            >
                                <LightningIcon weight="bold" aria-hidden="true" className="size-4 shrink-0 text-emerald-600 dark:text-emerald-300" />
                                {t(a === 'short' ? 'schedule.shortWeekFirst' : 'schedule.longWeekFirst')}
                            </button>
                        ))}
                        <button
                            type="button"
                            onClick={() => quickFill(fillFor, 'clear')}
                            className={`flex min-h-9 w-full items-center gap-2 rounded-lg px-2 text-left text-meta text-rose-600 hover:bg-rose-500/10 dark:text-rose-300 ${FOCUS}`}
                        >
                            <EraserIcon weight="bold" aria-hidden="true" className="size-4 shrink-0" />
                            {t('schedule.clearPerson')}
                        </button>
                    </div>
                )}
                {undo && <UndoBar message={t('schedule.shiftRemoved')} undo={t('common.undo')} onUndo={undoRemove} />}
                <RotaLegend leave />
                <div className="flex flex-wrap items-center gap-2 border-t border-ink/5 pt-2.5 dark:border-white/6">
                    <Action icon={CalendarPlusIcon} quiet={editorOpen} onClick={toggleEditor}>
                        {editorOpen ? t('common.cancel') : t('schedule.add')}
                    </Action>
                    {missing.length > 0 && (
                        <span className="flex flex-wrap items-center gap-1.5">
                            <span className="text-caption text-ink-soft dark:text-slate-400">{t('schedule.addToLocation')}</span>
                            {missing.map((p) => (
                                <button
                                    key={p}
                                    type="button"
                                    onClick={() => addRow(p)}
                                    className={`inline-flex items-center gap-1 rounded-full bg-white/70 px-2.5 py-1 text-caption font-semibold text-ink ring-1 ring-ink/10 hover:bg-emerald-500/10 dark:bg-white/6 dark:text-white dark:ring-white/10 ${FOCUS}`}
                                >
                                    <UserPlusIcon weight="bold" aria-hidden="true" className="size-3.5" />
                                    {NAMES[p]}
                                </button>
                            ))}
                        </span>
                    )}
                </div>
            </Panel>

            {editorOpen && (
                <Panel title={`${existing.length > 0 ? t('schedule.editTitle') : t('schedule.addTitle')} · ${LOCATION}`}>
                    <Choice label={c.day} value={date} onChange={openDay} options={WEEK.map((d) => ({ value: d, label: dayName(d, language) }))} />
                    <div className="space-y-1.5">
                        <p className="text-meta font-semibold text-ink dark:text-white">{t('tpl.title')}</p>
                        <div className="flex flex-wrap gap-1.5">
                            {TEMPLATES.map((tpl, i) => (
                                <button
                                    key={tpl.start}
                                    type="button"
                                    onClick={() => applyTemplate(tpl.start, tpl.end)}
                                    className={`rounded-lg bg-emerald-500/10 px-2 py-1 text-meta font-semibold text-emerald-800 ring-1 ring-emerald-500/15 hover:bg-emerald-500/15 dark:text-emerald-200 ${FOCUS}`}
                                >
                                    {c.tpl[i]}{' '}
                                    <span className="font-medium text-emerald-700/70 tabular-nums dark:text-emerald-300/70">
                                        {tpl.start}–{tpl.end}
                                    </span>
                                </button>
                            ))}
                        </div>
                        <p className="text-caption text-ink-soft dark:text-slate-400">{t('tpl.hint')}</p>
                    </div>
                    <div className="space-y-1.5">
                        <p className="text-meta font-semibold text-ink dark:text-white">{t('schedule.members')}</p>
                        <ul className="divide-y divide-ink/5 rounded-xl bg-white/60 ring-1 ring-ink/8 dark:divide-white/6 dark:bg-white/3 dark:ring-white/8">
                            {rows.map((id) => {
                                const r = rowOf(id);
                                const busy = !r.selected ? busyOn(id, date) : undefined;
                                const next = r.selected ? timesOf(r) : null;
                                const out = next && r.withTime && outside(next);
                                return (
                                    <li key={id} className={`px-2.5 py-2 ${busy ? 'opacity-60' : ''}`}>
                                        <div className="flex items-center gap-2">
                                            <button
                                                type="button"
                                                disabled={!!busy}
                                                aria-pressed={r.selected}
                                                onClick={() => patch(id, { selected: !r.selected })}
                                                className={`flex min-h-9 min-w-0 flex-1 items-center gap-2.5 rounded-lg text-left disabled:cursor-not-allowed ${FOCUS}`}
                                            >
                                                <span
                                                    aria-hidden="true"
                                                    className={`grid size-4.5 shrink-0 place-items-center rounded-md border ${r.selected ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-ink/25 dark:border-white/25'}`}
                                                >
                                                    {r.selected && <CheckIcon weight="bold" className="size-3" />}
                                                </span>
                                                <span className="min-w-0">
                                                    <span className={`block text-meta break-words ${r.selected ? 'font-semibold text-ink dark:text-white' : 'text-ink-soft dark:text-slate-300'}`}>{NAMES[id]}</span>
                                                    {busy && (
                                                        <span className="flex items-start gap-1 text-caption text-amber-700 dark:text-amber-300">
                                                            <WarningIcon weight="fill" aria-hidden="true" className="mt-px size-3 shrink-0" />
                                                            {t('schedule.busyAt', { where: busy })}
                                                        </span>
                                                    )}
                                                </span>
                                            </button>
                                            {r.selected && (
                                                <button
                                                    type="button"
                                                    onClick={() => patch(id, { withTime: !r.withTime })}
                                                    aria-pressed={r.withTime}
                                                    aria-label={`${t('schedule.setTime')}: ${NAMES[id]}`}
                                                    title={r.withTime ? `${t('locset.hours')} ${HOURS_TEXT}` : t('schedule.setTime')}
                                                    className={`inline-flex h-8 shrink-0 items-center gap-1 rounded-lg px-2 text-caption font-bold tabular-nums transition-colors ${FOCUS} ${
                                                        r.withTime ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300' : 'bg-ink/5 text-ink-soft dark:bg-white/8 dark:text-slate-300'
                                                    }`}
                                                >
                                                    <ClockIcon weight="bold" aria-hidden="true" className="size-3" />
                                                    {r.withTime ? `${r.start}–${r.end}` : HOURS_TEXT}
                                                </button>
                                            )}
                                        </div>
                                        {r.selected && r.withTime && (
                                            <div className="mt-2 grid grid-cols-2 gap-2 pl-7">
                                                <TimeField value={r.start} onChange={(v) => patch(id, { start: v })} label={`${t('shiftEditor.startTime')}: ${NAMES[id]}`} />
                                                <TimeField value={r.end} onChange={(v) => patch(id, { end: v })} label={`${t('shiftEditor.endTime')}: ${NAMES[id]}`} />
                                                {r.end <= r.start && <p className="col-span-2 text-caption text-amber-700 dark:text-amber-300">{t('shiftEditor.overnight')}</p>}
                                                {out && (
                                                    <p className="col-span-2 flex items-center gap-1 text-caption font-medium text-amber-700 dark:text-amber-300">
                                                        <StorefrontIcon weight="bold" aria-hidden="true" className="size-3.5 shrink-0" />
                                                        {t('locset.outside', { hours: HOURS_TEXT })}
                                                    </p>
                                                )}
                                            </div>
                                        )}
                                    </li>
                                );
                            })}
                        </ul>
                    </div>
                    {editError && <p className="text-caption font-semibold text-rose-600 dark:text-rose-300">{editError}</p>}
                    <div className="flex flex-wrap gap-2">
                        <Action quiet onClick={() => setEditorOpen(false)}>
                            {t('common.cancel')}
                        </Action>
                        <Action icon={CheckIcon} onClick={save}>
                            {t('shiftEditor.saveChanges')}
                        </Action>
                    </div>
                </Panel>
            )}

            {result && <Outcome tone={result.tone} title={result.title} why={result.why} />}
        </div>
    );
}
