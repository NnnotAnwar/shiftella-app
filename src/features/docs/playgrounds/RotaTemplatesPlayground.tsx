import { useState } from 'react';
import { BookmarkSimpleIcon, CopySimpleIcon, GearSixIcon, PaintBrushIcon, PlusIcon, TrashIcon } from '@phosphor-icons/react';
import type { Language } from '@shared/i18n/translations';
import { usePreferences } from '@shared/preferences/PreferencesContext';
import { copyTargetDay, firstDowOffset, monthDayCount, mondayFirstDow } from '@features/schedule/scheduleLogic';
import type { ShiftTemplate } from '@features/schedule/templates/types';
import { MAX_TEMPLATES, templateFor, tplTime } from '@features/schedule/templates/templateTime';
import { Action, FOCUS, Outcome, Panel, type Tone } from './kit';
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
    newId,
    outside,
    timed,
    when,
    type PersonId,
    type Shift,
} from './rotaKit';

/**
 * --- PLAYGROUND: shift templates and copying a month (article rota-templates) ---
 * The template bar above the grid (TemplateBrush) decides what a tap on an
 * empty cell puts down; "Manage templates" is the TemplatesDialog inline (8 at
 * most, a blank name becomes the times, removing is immediate); the day
 * editor's bookmark saves a row's times as a template (templateFor /
 * MAX_TEMPLATES from templateTime.ts). "Copy last month" runs the app's
 * copyLastMonth rule on sample months: copyTargetDay keeps a shift on the same
 * weekday of the same week, days already holding something for that person are
 * skipped, and everything copied is a draft.
 */

const ORG = 'demo';
const tpl = (id: string, name: string, start: string, end: string): ShiftTemplate => ({
    id,
    organization_id: ORG,
    name,
    start_time: `${start}:00`,
    end_time: `${end}:00`,
    created_at: '2026-12-01T09:00:00Z',
});

// --- Copy last month: December 2026 (published) → January 2027 -------------------
interface MonthShift {
    user: PersonId;
    day: number;
    start: string | null; // null = full day (opening hours)
    end: string | null;
    published: boolean;
}
const PATTERN: Record<Exclude<PersonId, 'jana'>, { dows: number[]; start: string | null; end: string | null }> = {
    eva: { dows: [0, 1, 2], start: '07:00', end: '15:00' },
    tomas: { dows: [2, 3, 4], start: '12:00', end: '19:00' },
    klara: { dows: [5, 6], start: null, end: null },
    jakub: { dows: [1, 3, 5], start: '07:00', end: '15:00' },
};
const CLOSED = [24, 25, 26]; // Christmas: the café is closed
const DECEMBER: MonthShift[] = (() => {
    const out: MonthShift[] = [];
    for (let day = 1; day <= 31; day++) {
        if (CLOSED.includes(day)) continue;
        const dow = mondayFirstDow(new Date(2026, 11, day));
        for (const user of TEAM) {
            const p = PATTERN[user as Exclude<PersonId, 'jana'>];
            if (p.dows.includes(dow)) out.push({ user, day, start: p.start, end: p.end, published: true });
        }
    }
    return out;
})();
const JANUARY_SEED: MonthShift[] = [
    { user: 'klara', day: 9, start: null, end: null, published: false },
    { user: 'eva', day: 11, start: '10:00', end: '18:00', published: false },
];

/** SchedulePage.copyLastMonth on the sample months. */
function copyMonth(prev: MonthShift[], target: MonthShift[]) {
    const prevOffset = firstDowOffset('2026-12');
    const targetOffset = firstDowOffset('2027-01');
    const daysInTarget = monthDayCount('2027-01');
    const taken = new Set(target.map((s) => `${s.user}|${s.day}`));
    const added: MonthShift[] = [];
    let skippedTaken = 0;
    let skippedOut = 0;
    for (const s of prev) {
        const day = copyTargetDay(new Date(2026, 11, s.day), prevOffset, targetOffset);
        if (day < 1 || day > daysInTarget) {
            skippedOut++;
            continue;
        }
        const key = `${s.user}|${day}`;
        if (taken.has(key)) {
            skippedTaken++;
            continue;
        }
        taken.add(key);
        added.push({ ...s, day, published: false });
    }
    return { added, skippedTaken, skippedOut };
}

const DOT: Record<PersonId, string> = {
    eva: 'bg-emerald-500',
    tomas: 'bg-sky-500',
    klara: 'bg-amber-500',
    jakub: 'bg-violet-500',
    jana: 'bg-rose-500',
};

interface Copy {
    period: string;
    brushAll: string;
    brushTpl: string;
    planned: string;
    warnOnly: string;
    removedWhy: string;
    savedWhy: string;
    removedTplWhy: string;
    rowSavedWhy: string;
    dec: string;
    jan: string;
    from: string;
    to: string;
    copied: string;
    copyWhy: string;
    takenWhy: string;
    outWhy: string;
    draftWhy: string;
    copiedNone: string;
    noneWhy: string;
    copyHint: string;
    dashed: string;
    tpl: [string, string];
}

const COPY: Record<Language, Copy> = {
    cs: {
        period: '4.–10. 1. 2027',
        brushAll: 'Celý den vloží celý den na Karlíně: jeho otevírací dobu ({hours}).',
        brushTpl: 'Každé klepnutí na prázdné políčko vloží to, co je vybrané v liště: {tpl}. Jiným čipem vložíte jiné časy.',
        planned: '{name}, {day}: {time}',
        warnOnly: 'Rozpis jen upozorní, směna se naplánuje i tak.',
        removedWhy: 'Klepnutí na vyplněné políčko směnu odebere; Zpět ji vrátí.',
        savedWhy: 'Každá šablona je čip v liště nad tabulkou i v editoru dne.',
        removedTplWhy: 'Smazání platí hned. Už naplánované směny si své časy nechají.',
        rowSavedWhy: 'Jmenuje se podle časů; přejmenujete ji v „{manage}“. V liště nad tabulkou už je.',
        dec: 'Prosinec 2026',
        jan: 'Leden 2027',
        from: 'prosince 2026',
        to: 'ledna 2027',
        copied: 'Zkopírováno do ledna: {n}',
        copyWhy: 'Každá směna padne na stejný den v týdnu ve stejném týdnu (pondělí zůstane pondělím) a ponechá si své časy.',
        takenWhy: 'Přeskočeno {n}: ten člověk už ten den směnu měl.',
        outWhy: 'Přeskočeno {n}: první dny prosince (Út–Čt) nemají v lednu odpovídající týden.',
        draftWhy: 'Zkopírované směny jsou koncepty — zkontrolujte je a zveřejněte.',
        copiedNone: 'Není co kopírovat',
        noneWhy: 'Všechny odpovídající dny v lednu jsou už obsazené a obsazené dny zůstávají, jak jsou.',
        copyHint: 'Leden už má dva koncepty: Eva v pondělí 11., Klára v sobotu 9.',
        dashed: 'Čárkovaně = koncept',
        tpl: ['Ranní', 'Odpolední'],
    },
    en: {
        period: '4–10 Jan 2027',
        brushAll: 'All day puts down Karlín’s full day: its opening hours ({hours}).',
        brushTpl: 'Every tap on an empty cell puts down what the bar holds: {tpl}. Pick another chip for other times.',
        planned: '{name}, {day}: {time}',
        warnOnly: 'The rota only warns; the shift is planned anyway.',
        removedWhy: 'A tap on a filled cell removes the shift; Undo puts it back.',
        savedWhy: 'Each template is a chip in the bar above the grid and in the day editor.',
        removedTplWhy: 'Removing takes effect at once. Shifts already planned with it keep their times.',
        rowSavedWhy: 'It is named after its times; rename it in “{manage}”. It is already in the bar above the grid.',
        dec: 'December 2026',
        jan: 'January 2027',
        from: 'December 2026',
        to: 'January 2027',
        copied: 'Copied into January: {n}',
        copyWhy: 'Each shift lands on the same weekday of the same week (Mondays stay Mondays) and keeps its times.',
        takenWhy: '{n} skipped: that person already had a shift that day.',
        outWhy: '{n} skipped: December’s first days (Tue–Thu) have no matching week in January.',
        draftWhy: 'Copied shifts are drafts — check them, then publish.',
        copiedNone: 'Nothing new to copy',
        noneWhy: 'Every matching day in January is already filled, and filled days stay as they are.',
        copyHint: 'January already has two drafts: Eva on Monday 11, Klára on Saturday 9.',
        dashed: 'Dashed = draft',
        tpl: ['Morning', 'Afternoon'],
    },
    sk: {
        period: '4.–10. 1. 2027',
        brushAll: 'Celý deň vloží celý deň v Karlíne: jeho otváracie hodiny ({hours}).',
        brushTpl: 'Každé ťuknutie na prázdne políčko vloží to, čo je vybrané v lište: {tpl}. Iným čipom vložíte iné časy.',
        planned: '{name}, {day}: {time}',
        warnOnly: 'Rozpis len upozorní, zmena sa naplánuje aj tak.',
        removedWhy: 'Ťuknutie na vyplnené políčko zmenu odoberie; Späť ju vráti.',
        savedWhy: 'Každá šablóna je čip v lište nad tabuľkou aj v editore dňa.',
        removedTplWhy: 'Zmazanie platí hneď. Už naplánované zmeny si svoje časy nechajú.',
        rowSavedWhy: 'Volá sa podľa časov; premenujete ju v „{manage}“. V lište nad tabuľkou už je.',
        dec: 'December 2026',
        jan: 'Január 2027',
        from: 'decembra 2026',
        to: 'januára 2027',
        copied: 'Skopírované do januára: {n}',
        copyWhy: 'Každá zmena padne na ten istý deň v týždni v tom istom týždni (pondelok zostane pondelkom) a ponechá si svoje časy.',
        takenWhy: 'Preskočené {n}: ten človek už v ten deň zmenu mal.',
        outWhy: 'Preskočené {n}: prvé dni decembra (Ut–Št) nemajú v januári zodpovedajúci týždeň.',
        draftWhy: 'Skopírované zmeny sú koncepty — skontrolujte ich a zverejnite.',
        copiedNone: 'Nie je čo kopírovať',
        noneWhy: 'Všetky zodpovedajúce dni v januári sú už obsadené a obsadené dni zostávajú tak, ako sú.',
        copyHint: 'Január už má dva koncepty: Eva v pondelok 11., Klára v sobotu 9.',
        dashed: 'Čiarkovane = koncept',
        tpl: ['Ranná', 'Poobedná'],
    },
    uk: {
        period: '04–10.01.2027',
        brushAll: '«Увесь день» ставить повний день у Karlín: години роботи ({hours}).',
        brushTpl: 'Кожне натискання порожньої клітинки ставить те, що вибрано на панелі: {tpl}. Виберіть інший шаблон, щоб ставити інший час.',
        planned: '{name}, {day}: {time}',
        warnOnly: 'Графік лише попереджає, зміну все одно заплановано.',
        removedWhy: 'Натискання заповненої клітинки прибирає зміну; «Скасувати» її повертає.',
        savedWhy: 'Кожен шаблон — це кнопка на панелі над таблицею та в редакторі дня.',
        removedTplWhy: 'Видалення діє одразу. Уже заплановані зміни зберігають свій час.',
        rowSavedWhy: 'Його названо за часом; перейменувати можна в «{manage}». На панелі над таблицею він уже є.',
        dec: 'Грудень 2026',
        jan: 'Січень 2027',
        from: 'грудня 2026',
        to: 'січень 2027',
        copied: 'Скопійовано в січень: {n}',
        copyWhy: 'Кожна зміна потрапляє на той самий день тижня того самого тижня (понеділок лишається понеділком) і зберігає свій час.',
        takenWhy: 'Пропущено {n}: у цієї людини того дня вже була зміна.',
        outWhy: 'Пропущено {n}: перші дні грудня (Вт–Чт) не мають відповідного тижня в січні.',
        draftWhy: 'Скопійовані зміни — чернетки: перевірте їх і опублікуйте.',
        copiedNone: 'Нічого нового копіювати',
        noneWhy: 'Усі відповідні дні в січні вже заповнені, а заповнені дні лишаються як є.',
        copyHint: 'У січні вже є дві чернетки: Eva в понеділок 11-го, Klára в суботу 9-го.',
        dashed: 'Пунктир = чернетка',
        tpl: ['Ранкова', 'Пообідня'],
    },
};

const WD: Record<Language, string[]> = {
    cs: ['Po', 'Út', 'St', 'Čt', 'Pá', 'So', 'Ne'],
    en: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
    sk: ['Po', 'Ut', 'St', 'Št', 'Pi', 'So', 'Ne'],
    uk: ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Нд'],
};

/** A month as a small calendar: each day lists who works (a dot per person; dashed = draft). */
function MonthView({ monthKey, title, shifts }: { monthKey: string; title: string; shifts: MonthShift[] }) {
    const { language } = usePreferences();
    const offset = firstDowOffset(monthKey);
    const days = monthDayCount(monthKey);
    const cells: (number | null)[] = [...Array.from({ length: offset }, () => null), ...Array.from({ length: days }, (_, i) => i + 1)];
    while (cells.length % 7) cells.push(null);
    const weeks = Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7));
    return (
        <div className="min-w-0 space-y-1.5">
            <p className="text-meta font-semibold text-ink dark:text-white">{title}</p>
            <table className="w-full table-fixed border-collapse text-center">
                <caption className="sr-only">{title}</caption>
                <thead>
                    <tr>
                        {WD[language].map((d, i) => (
                            <th key={d} scope="col" className={`pb-1 text-micro text-ink-soft dark:text-slate-400 ${i >= 5 ? 'text-amber-700 dark:text-amber-300' : ''}`}>
                                {d}
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    {weeks.map((week, wi) => (
                        <tr key={wi}>
                            {week.map((day, di) => {
                                const here = day ? shifts.filter((s) => s.day === day) : [];
                                return (
                                    <td key={di} className="h-11 border border-ink/5 p-0.5 align-top dark:border-white/6">
                                        {day && (
                                            <>
                                                <span className="block text-left text-caption leading-none text-ink-soft tabular-nums dark:text-slate-400">{day}</span>
                                                <span aria-hidden="true" className="mt-1 flex flex-wrap justify-center gap-0.5">
                                                    {here.map((s) => (
                                                        <span
                                                            key={s.user}
                                                            className={`size-2.5 rounded-full ${DOT[s.user]} ${s.published ? '' : 'opacity-60 outline-1 outline-offset-1 outline-dashed outline-ink/50 dark:outline-white/60'}`}
                                                        />
                                                    ))}
                                                </span>
                                                {here.length > 0 && <span className="sr-only">{here.map((s) => NAMES[s.user]).join(', ')}</span>}
                                            </>
                                        )}
                                    </td>
                                );
                            })}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

export default function RotaTemplatesPlayground() {
    const { language, t } = usePreferences();
    const c = COPY[language];
    const [templates, setTemplates] = useState<ShiftTemplate[]>(() => [tpl('t1', c.tpl[0], '07:00', '15:00'), tpl('t2', c.tpl[1], '12:00', '19:00')]);
    const [brushId, setBrushId] = useState<string | null>('t1');
    const brush = templates.find((x) => x.id === brushId) ?? null;
    const [shifts, setShifts] = useState<Shift[]>([]);
    const [undo, setUndo] = useState<Shift[] | null>(null);
    const [result, setResult] = useState<{ tone: Tone; title: string; why?: string } | null>(null);
    // Manage templates (the dialog, inline)
    const [managing, setManaging] = useState(false);
    const [drafts, setDrafts] = useState<{ id: string | null; name: string; start: string; end: string }[]>([]);
    const [manageError, setManageError] = useState<string | null>(null);
    // Day editor row
    const [row, setRow] = useState({ start: '10:00', end: '18:00' });
    // Copy last month
    const [january, setJanuary] = useState<MonthShift[]>(JANUARY_SEED);
    const [asking, setAsking] = useState(false);
    const [copyResult, setCopyResult] = useState<{ tone: Tone; title: string; why: string } | null>(null);

    // --- The brush on the grid ---------------------------------------------------
    const cellTap = (user: PersonId, d: string) => {
        const name = NAMES[user];
        const here = shifts.filter((s) => s.user === user && s.date === d);
        if (here.length) {
            setShifts((list) => list.filter((s) => !here.includes(s)));
            setUndo(here);
            return setResult({ tone: 'info', title: t('schedule.shiftRemoved'), why: c.removedWhy });
        }
        setUndo(null);
        const times = brush ? timed(d, tplTime(brush.start_time), tplTime(brush.end_time)) : fullDay(d);
        const shift: Shift = { id: newId(), user, date: d, ...times, published: false };
        setShifts((list) => [...list, shift]);
        const title = fill(c.planned, { name, day: dayName(d, language), time: when(shift) });
        if (outside(shift)) return setResult({ tone: 'warn', title, why: `${t('locset.outside', { hours: HOURS_TEXT })}. ${c.warnOnly}` });
        setResult({ tone: 'ok', title, why: brush ? fill(c.brushTpl, { tpl: `${brush.name} ${when(shift)}` }) : fill(c.brushAll, { hours: HOURS_TEXT }) });
    };
    const undoRemove = () => {
        if (!undo) return;
        setShifts((list) => [...list, ...undo.map((s) => ({ ...s, id: newId() }))]);
        setUndo(null);
        setResult(null);
    };

    // --- Manage templates ---------------------------------------------------------
    const openManage = () => {
        setDrafts(templates.map((x) => ({ id: x.id, name: x.name, start: tplTime(x.start_time), end: tplTime(x.end_time) })));
        setManageError(null);
        setManaging((m) => !m);
    };
    const patchDraft = (i: number, p: Partial<(typeof drafts)[number]>) => setDrafts((prev) => prev.map((d, j) => (j === i ? { ...d, ...p } : d)));
    const dropDraft = (i: number) => {
        const d = drafts[i];
        // The dialog removes a saved template right away, even before Save.
        if (d.id) {
            setTemplates((list) => list.filter((x) => x.id !== d.id));
            setResult({ tone: 'info', title: t('tpl.removed'), why: c.removedTplWhy });
        }
        setDrafts((prev) => prev.filter((_, j) => j !== i));
    };
    const saveManage = () => {
        if (drafts.some((d) => !d.start || !d.end)) return setManageError(t('avail.badTime'));
        setTemplates(drafts.map((d) => tpl(d.id ?? newId(), d.name.trim() || `${d.start}–${d.end}`, d.start, d.end)));
        setManaging(false);
        setResult({ tone: 'ok', title: t('tpl.saved'), why: c.savedWhy });
    };

    // --- Save a day-editor row as a template --------------------------------------
    const savedRow = templateFor(templates, row.start, row.end);
    const atLimit = templates.length >= MAX_TEMPLATES;
    const saveRow = () => {
        if (savedRow || atLimit) return;
        const name = `${row.start}–${row.end}`;
        setTemplates((list) => [...list, tpl(newId(), name, row.start, row.end)]);
        setResult({ tone: 'ok', title: `${t('tpl.saved')} ${name}`, why: fill(c.rowSavedWhy, { manage: t('tpl.manage') }) });
    };

    // --- Copy last month -----------------------------------------------------------
    const runCopy = () => {
        setAsking(false);
        const { added, skippedTaken, skippedOut } = copyMonth(DECEMBER, january);
        if (added.length === 0) return setCopyResult({ tone: 'info', title: c.copiedNone, why: c.noneWhy });
        setJanuary((list) => [...list, ...added]);
        setCopyResult({
            tone: 'ok',
            title: fill(c.copied, { n: added.length }),
            why: [c.copyWhy, skippedTaken ? fill(c.takenWhy, { n: skippedTaken }) : '', skippedOut ? fill(c.outWhy, { n: skippedOut }) : '', c.draftWhy].filter(Boolean).join(' '),
        });
    };

    const chip = (on: boolean) =>
        `inline-flex max-w-full items-center gap-1 rounded-lg px-2 py-1 text-meta font-semibold transition-colors ${FOCUS} ${
            on ? 'bg-emerald-600 text-white shadow-sm shadow-emerald-600/25' : 'bg-white/60 text-ink-soft ring-1 ring-ink/10 hover:text-ink dark:bg-white/5 dark:text-slate-300 dark:ring-white/10 dark:hover:text-white'
        }`;
    const field =
        'h-9 min-w-0 rounded-xl border border-ink/10 bg-white/70 px-2 text-meta text-ink outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 dark:border-white/10 dark:bg-white/5 dark:text-white';

    return (
        <div className="space-y-3">
            <Panel title={`${t('schedule.viewGrid')} · ${LOCATION} · ${c.period}`}>
                {/* THE TEMPLATE BAR (TemplateBrush) */}
                <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-white/60 px-2.5 py-2 ring-1 ring-ink/5 dark:bg-white/4 dark:ring-white/6">
                    <span className="mr-0.5 flex items-center gap-1 text-eyebrow text-ink-soft dark:text-slate-400">
                        <PaintBrushIcon weight="bold" aria-hidden="true" className="size-3.5" />
                        {t('tpl.brush')}
                    </span>
                    <button type="button" aria-pressed={brushId === null} onClick={() => setBrushId(null)} className={chip(brushId === null)}>
                        {t('schedule.allDay')}
                    </button>
                    {templates.map((x) => (
                        <button key={x.id} type="button" aria-pressed={brushId === x.id} onClick={() => setBrushId(x.id)} className={chip(brushId === x.id)}>
                            <span className="break-words">{x.name}</span>
                            <span className={`tabular-nums ${brushId === x.id ? 'text-white/75' : 'text-ink-soft/70 dark:text-slate-500'}`}>
                                {tplTime(x.start_time)}–{tplTime(x.end_time)}
                            </span>
                        </button>
                    ))}
                    <button
                        type="button"
                        onClick={openManage}
                        aria-expanded={managing}
                        className={`ml-auto inline-flex items-center gap-1 rounded-lg px-2 py-1 text-meta font-semibold text-ink-soft hover:bg-ink/5 hover:text-ink dark:text-slate-400 dark:hover:bg-white/8 dark:hover:text-white ${FOCUS}`}
                    >
                        <GearSixIcon weight="bold" aria-hidden="true" className="size-3.5" />
                        {t('tpl.manage')}
                    </button>
                </div>

                {/* MANAGE TEMPLATES (the dialog, inline) */}
                {managing && (
                    <div className="space-y-2.5 rounded-xl bg-white/70 p-2.5 ring-1 ring-emerald-500/20 dark:bg-white/5">
                        <p className="text-meta font-semibold text-ink dark:text-white">{t('tpl.manage')}</p>
                        <p className="text-caption text-pretty text-ink-soft dark:text-slate-400">{t('tpl.manageHint')}</p>
                        {drafts.length === 0 && <p className="text-caption text-ink-soft dark:text-slate-400">{t('tpl.empty')}</p>}
                        <ul className="space-y-2">
                            {drafts.map((d, i) => (
                                <li key={d.id ?? `new-${i}`} className="grid grid-cols-[1fr_auto] gap-1.5 @md:grid-cols-[1fr_6rem_6rem_auto]">
                                    <input
                                        value={d.name}
                                        onChange={(e) => patchDraft(i, { name: e.target.value })}
                                        placeholder={t('tpl.namePh')}
                                        maxLength={40}
                                        aria-label={t('tpl.name')}
                                        className={`${field} w-full`}
                                    />
                                    <button
                                        type="button"
                                        onClick={() => dropDraft(i)}
                                        title={t('tpl.remove')}
                                        aria-label={`${t('tpl.remove')}: ${d.name || `${d.start}–${d.end}`}`}
                                        className={`grid size-9 place-items-center rounded-lg text-ink-soft hover:bg-rose-500/10 hover:text-rose-600 @md:order-last dark:text-slate-400 ${FOCUS}`}
                                    >
                                        <TrashIcon weight="bold" aria-hidden="true" className="size-4" />
                                    </button>
                                    <div className="col-span-2 grid grid-cols-2 gap-1.5 @md:col-span-2">
                                        <TimeField value={d.start} onChange={(v) => patchDraft(i, { start: v })} label={t('shiftEditor.startTime')} />
                                        <TimeField value={d.end} onChange={(v) => patchDraft(i, { end: v })} label={t('shiftEditor.endTime')} />
                                    </div>
                                </li>
                            ))}
                        </ul>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <Action quiet icon={PlusIcon} disabled={drafts.length >= MAX_TEMPLATES} onClick={() => setDrafts((prev) => [...prev, { id: null, name: '', start: '08:00', end: '16:00' }])}>
                                {t('tpl.add')}
                            </Action>
                            <span className={`text-caption tabular-nums ${drafts.length >= MAX_TEMPLATES ? 'text-amber-700 dark:text-amber-300' : 'text-ink-soft dark:text-slate-400'}`}>
                                {drafts.length >= MAX_TEMPLATES ? t('tpl.limitShort', { max: MAX_TEMPLATES }) : t('tpl.count', { n: drafts.length, max: MAX_TEMPLATES })}
                            </span>
                        </div>
                        {manageError && <p className="text-caption font-semibold text-rose-600 dark:text-rose-300">{manageError}</p>}
                        <div className="flex flex-wrap gap-2">
                            <Action quiet onClick={() => setManaging(false)}>
                                {t('common.cancel')}
                            </Action>
                            <Action onClick={saveManage}>{t('common.save')}</Action>
                        </div>
                    </div>
                )}

                <RotaGrid label={`${t('schedule.viewGrid')} · ${LOCATION}`} rows={TEAM} shifts={shifts} onCell={cellTap} flagFor={(s) => (outside(s) ? 'amber' : undefined)} />
                {undo && <UndoBar message={t('schedule.shiftRemoved')} undo={t('common.undo')} onUndo={undoRemove} />}
                <RotaLegend />
            </Panel>

            {/* DAY EDITOR ROW: save a person's times as a template */}
            <Panel title={`${t('schedule.addTitle')} · ${dayName(WEEK[2], language)}`}>
                <div className="space-y-2 rounded-xl bg-white/60 p-2.5 ring-1 ring-ink/8 dark:bg-white/3 dark:ring-white/8">
                    <p className="text-meta font-semibold text-ink dark:text-white">{NAMES.tomas}</p>
                    <div className="grid grid-cols-2 gap-2">
                        <TimeField value={row.start} onChange={(v) => setRow((r) => ({ ...r, start: v }))} label={`${t('shiftEditor.startTime')}: ${NAMES.tomas}`} />
                        <TimeField value={row.end} onChange={(v) => setRow((r) => ({ ...r, end: v }))} label={`${t('shiftEditor.endTime')}: ${NAMES.tomas}`} />
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                        {templates.map((x) => {
                            const on = tplTime(x.start_time) === row.start && tplTime(x.end_time) === row.end;
                            return (
                                <button
                                    key={x.id}
                                    type="button"
                                    aria-pressed={on}
                                    onClick={() => setRow({ start: tplTime(x.start_time), end: tplTime(x.end_time) })}
                                    className={`rounded-md px-2 py-1 text-caption font-semibold transition-colors ${FOCUS} ${on ? 'bg-emerald-600 text-white' : 'bg-emerald-500/10 text-emerald-800 hover:bg-emerald-500/15 dark:text-emerald-200'}`}
                                >
                                    {x.name}
                                </button>
                            );
                        })}
                        {!savedRow && atLimit ? (
                            <span className="text-caption text-ink-soft dark:text-slate-400">{t('tpl.limit')}</span>
                        ) : (
                            <button
                                type="button"
                                onClick={saveRow}
                                disabled={!!savedRow}
                                title={savedRow ? savedRow.name : t('tpl.saveRow')}
                                aria-label={savedRow ? `${t('tpl.saveRow')}: ${savedRow.name}` : t('tpl.saveRow')}
                                className={`inline-flex h-8 items-center gap-1 rounded-md px-2 text-caption font-semibold text-ink-soft hover:bg-ink/5 hover:text-ink disabled:hover:bg-transparent dark:text-slate-400 dark:hover:bg-white/8 ${FOCUS}`}
                            >
                                <BookmarkSimpleIcon weight={savedRow ? 'fill' : 'bold'} aria-hidden="true" className={`size-3.5 ${savedRow ? 'text-emerald-600 dark:text-emerald-300' : ''}`} />
                                {savedRow ? savedRow.name : t('tpl.save')}
                            </button>
                        )}
                    </div>
                </div>
            </Panel>

            {result && <Outcome tone={result.tone} title={result.title} why={result.why} />}

            {/* COPY LAST MONTH */}
            <Panel title={`${t('schedule.copyLast')} · ${LOCATION}`}>
                <p className="text-caption text-pretty text-ink-soft dark:text-slate-400">{c.copyHint}</p>
                <div className="grid gap-3 @2xl:grid-cols-2">
                    <MonthView monthKey="2026-12" title={c.dec} shifts={DECEMBER} />
                    <MonthView monthKey="2027-01" title={c.jan} shifts={january} />
                </div>
                <ul className="flex flex-wrap gap-x-3 gap-y-1 text-caption text-ink-soft dark:text-slate-400">
                    {TEAM.map((p) => (
                        <li key={p} className="flex items-center gap-1.5">
                            <span aria-hidden="true" className={`size-2.5 rounded-full ${DOT[p]}`} />
                            {NAMES[p]}
                        </li>
                    ))}
                    <li>{c.dashed}</li>
                </ul>
                {asking ? (
                    <div className="space-y-2 rounded-xl bg-white/70 p-2.5 ring-1 ring-emerald-500/20 dark:bg-white/5">
                        <p className="text-meta text-pretty text-ink dark:text-white">{t('schedule.confirmCopyLast', { from: c.from, to: c.to })}</p>
                        <div className="flex flex-wrap gap-2">
                            <Action quiet onClick={() => setAsking(false)}>
                                {t('common.cancel')}
                            </Action>
                            <Action icon={CopySimpleIcon} onClick={runCopy}>
                                {t('schedule.copyLast')}
                            </Action>
                        </div>
                    </div>
                ) : (
                    <Action quiet icon={CopySimpleIcon} onClick={() => setAsking(true)}>
                        {t('schedule.copyLast')}
                    </Action>
                )}
                {copyResult && <Outcome tone={copyResult.tone} title={copyResult.title} why={copyResult.why} />}
            </Panel>
        </div>
    );
}
