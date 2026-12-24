/* eslint-disable react-refresh/only-export-components */
import type { ReactNode } from 'react';
import { ArrowCounterClockwiseIcon } from '@phosphor-icons/react';
import type { Language } from '@shared/i18n/translations';
import { usePreferences } from '@shared/preferences/PreferencesContext';
import { fullDayShift, isHoursShift, isOutsideHours, openingHours } from '@features/locations/settings/openingHours';
import { buildShiftDates } from '@features/timesheets/shiftTimes';
import { FOCUS } from './kit';

/**
 * --- ROTA PLAYGROUND KIT (rota-plan, rota-templates, rota-publish) ---
 * Sample data and a small copy of the app's roster grid (RosterGrid.tsx): one
 * location, people in rows, days in columns; a full day shows the location's
 * letter, a timed shift its start / end, and a draft is faded with a dashed
 * edge. Times are local wall-clock ISO strings ("2027-01-04T07:00:00"), so the
 * app's pure helpers (openingHours.ts, shiftTimes.ts) read them as local time
 * and every visitor sees the same 07:00. Dates are fixed: the week of
 * 4–10 January 2027 (no public holiday in it).
 */

export const LOCATION = 'Karlín';
export const CODE = 'K';
/** Karlín's opening hours — what a "full day" means there (location settings). */
export const HOURS = openingHours('07:00', '19:00');
export const HOURS_TEXT = '07:00–19:00';

export type PersonId = 'eva' | 'tomas' | 'klara' | 'jakub' | 'jana';
export const NAMES: Record<PersonId, string> = {
    eva: 'Eva Dvořáková',
    tomas: 'Tomáš Král',
    klara: 'Klára Horáková',
    jakub: 'Jakub Marek',
    jana: 'Jana Veselá',
};
export const TEAM: PersonId[] = ['eva', 'tomas', 'klara', 'jakub'];

export const WEEK = ['2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08', '2027-01-09', '2027-01-10'];

export interface Shift {
    id: string;
    user: PersonId;
    date: string; // YYYY-MM-DD (start day)
    starts_at: string; // local ISO
    ends_at: string;
    all_day: boolean;
    published: boolean;
}

let seq = 0;
/** A fresh id for a shift made in the playground (event handlers only). */
export const newId = () => `p${++seq}`;

const pad = (n: number) => String(n).padStart(2, '0');
/** Any ISO / Date → local wall-clock ISO without a zone. */
export const wall = (d: Date | string) => {
    const x = typeof d === 'string' ? new Date(d) : d;
    return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}T${pad(x.getHours())}:${pad(x.getMinutes())}:00`;
};
export const hm = (iso: string) => iso.slice(11, 16);

/** The app's "full day" for a date at Karlín (opening hours → real times). */
export const fullDay = (date: string) => {
    const s = fullDayShift(date, HOURS);
    return { starts_at: wall(s.starts_at), ends_at: wall(s.ends_at), all_day: s.all_day };
};
/** Exact times on a date; an end at or before the start runs past midnight (the app's rule). */
export const timed = (date: string, start: string, end: string) => {
    const { startDate, endDate } = buildShiftDates(date, start, end);
    return { starts_at: wall(startDate), ends_at: wall(endDate), all_day: false };
};
/** Shown as the location letter: all day, or exactly the opening hours. */
export const isLetter = (s: Pick<Shift, 'starts_at' | 'ends_at' | 'all_day'>) => s.all_day || isHoursShift(s.starts_at, s.ends_at, s.all_day, HOURS);
export const outside = (s: Pick<Shift, 'starts_at' | 'ends_at' | 'all_day'>) => isOutsideHours(s.starts_at, s.ends_at, HOURS, s.all_day);
/** "07:00–15:00", or the opening hours for a letter shift. */
export const when = (s: Pick<Shift, 'starts_at' | 'ends_at'>) => `${hm(s.starts_at)}–${hm(s.ends_at)}`;

export const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k] ?? ''));

interface Words {
    wd: string[]; // Mon-first
    month: string[]; // short, Jan-first
    draft: string;
    published: string;
    empty: string;
    legendDraft: string;
    legendPublished: string;
    legendLetter: string;
    legendLeave: string;
    people: string;
}

const WORDS: Record<Language, Words> = {
    cs: {
        wd: ['Po', 'Út', 'St', 'Čt', 'Pá', 'So', 'Ne'],
        month: [],
        draft: 'koncept',
        published: 'zveřejněno',
        empty: 'prázdné',
        legendDraft: 'Koncept',
        legendPublished: 'Zveřejněno',
        legendLetter: 'K = celý den (otevírací doba)',
        legendLeave: 'D = dovolená',
        people: 'Lidé',
    },
    en: {
        wd: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
        month: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
        draft: 'draft',
        published: 'published',
        empty: 'empty',
        legendDraft: 'Draft',
        legendPublished: 'Published',
        legendLetter: 'K = full day (opening hours)',
        legendLeave: 'V = vacation',
        people: 'People',
    },
    sk: {
        wd: ['Po', 'Ut', 'St', 'Št', 'Pi', 'So', 'Ne'],
        month: [],
        draft: 'koncept',
        published: 'zverejnené',
        empty: 'prázdne',
        legendDraft: 'Koncept',
        legendPublished: 'Zverejnené',
        legendLetter: 'K = celý deň (otváracie hodiny)',
        legendLeave: 'D = dovolenka',
        people: 'Ľudia',
    },
    uk: {
        wd: ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Нд'],
        month: [],
        draft: 'чернетка',
        published: 'опубліковано',
        empty: 'порожньо',
        legendDraft: 'Чернетка',
        legendPublished: 'Опубліковано',
        legendLetter: 'K = повний день (години роботи)',
        legendLeave: 'В = відпустка',
        people: 'Люди',
    },
};

const dowOf = (date: string) => {
    const [y, m, d] = date.split('-').map(Number);
    return (new Date(y, m - 1, d).getDay() + 6) % 7;
};

/** "Po 4. 1." / "Mon 4 Jan" / "Пн 04.01" for a YYYY-MM-DD date. */
export function dayName(date: string, lang: Language) {
    const w = WORDS[lang];
    const [, m, d] = date.split('-').map(Number);
    const wd = w.wd[dowOf(date)];
    if (lang === 'en') return `${wd} ${d} ${w.month[m - 1]}`;
    if (lang === 'uk') return `${wd} ${pad(d)}.${pad(m)}`;
    return `${wd} ${d}. ${m}.`;
}

/** The shift mark inside a grid cell, styled like RosterGrid. */
export function ShiftMark({ shift, flag }: { shift: Pick<Shift, 'starts_at' | 'ends_at' | 'all_day' | 'published'>; flag?: 'amber' | 'rose' }) {
    const draft = shift.published ? '' : 'opacity-55 outline-1 outline-dashed outline-offset-1 outline-emerald-600 dark:outline-emerald-400';
    const ring = flag === 'rose' ? 'ring-2 ring-rose-500' : flag === 'amber' ? 'ring-2 ring-amber-400' : '';
    if (isLetter(shift)) {
        return (
            <span aria-hidden="true" className={`inline-grid size-6 place-items-center rounded-lg bg-emerald-500 text-caption font-bold text-white shadow-sm shadow-emerald-500/30 ${draft} ${ring}`}>
                {CODE}
            </span>
        );
    }
    return (
        <span
            aria-hidden="true"
            className={`inline-flex flex-col items-center rounded-md bg-emerald-100 px-0.5 py-0.5 text-caption leading-none font-bold text-emerald-800 tabular-nums dark:bg-emerald-900/40 dark:text-emerald-300 ${draft} ${ring}`}
        >
            <span>{hm(shift.starts_at)}</span>
            <span>{hm(shift.ends_at)}</span>
        </span>
    );
}

/**
 * One location's week as the app's roster grid. Every cell is a real button
 * (the app's cells are tappable too); `onCell` decides what a tap does.
 */
export function RotaGrid({
    rows,
    shifts,
    onCell,
    label,
    days = WEEK,
    leaveFor,
    flagFor,
    selectedId,
    rowAction,
}: {
    rows: PersonId[];
    shifts: Shift[];
    onCell: (user: PersonId, date: string) => void;
    label: string;
    days?: string[];
    leaveFor?: (user: PersonId, date: string) => string | undefined;
    flagFor?: (s: Shift) => 'amber' | 'rose' | undefined;
    selectedId?: string | null;
    rowAction?: (user: PersonId) => ReactNode;
}) {
    const { language } = usePreferences();
    const w = WORDS[language];
    return (
        <div className="overflow-x-auto rounded-xl bg-white/70 ring-1 ring-ink/5 dark:bg-white/3 dark:ring-white/6">
            <table aria-label={label} className="w-full min-w-92 table-fixed border-collapse text-center">
                <thead>
                    <tr>
                        <th scope="col" className="sticky left-0 z-10 w-24 border-b border-ink/5 bg-white/90 px-2 py-1 text-left backdrop-blur-sm dark:bg-slate-900/90 text-eyebrow text-ink-soft @md:w-36 dark:border-white/6 dark:text-slate-400">
                            <span className="sr-only">{w.people}</span>
                        </th>
                        {days.map((d) => {
                            const dow = dowOf(d);
                            return (
                                <th
                                    key={d}
                                    scope="col"
                                    className={`border-b border-l border-ink/5 px-0 pt-1.5 pb-1 dark:border-white/6 ${dow >= 5 ? 'bg-amber-100/60 dark:bg-amber-900/15' : ''}`}
                                >
                                    <span className="block text-micro text-ink-soft dark:text-slate-400">{w.wd[dow]}</span>
                                    <span className="mt-0.5 block text-caption font-bold text-ink tabular-nums dark:text-slate-200">{Number(d.slice(8))}</span>
                                </th>
                            );
                        })}
                    </tr>
                </thead>
                <tbody>
                    {rows.map((user, ri) => (
                        <tr key={user} className={ri % 2 ? 'bg-ink/2 dark:bg-white/2' : ''}>
                            <th scope="row" className="sticky left-0 z-10 border-b border-ink/5 bg-white/90 px-2 py-1 text-left backdrop-blur-sm dark:border-white/6 dark:bg-slate-900/90">
                                <span className="flex flex-wrap items-center gap-1">
                                    <span className="min-w-0 flex-1 basis-16 text-caption font-semibold break-words text-ink dark:text-white">{NAMES[user]}</span>
                                    {rowAction?.(user)}
                                </span>
                            </th>
                            {days.map((d) => {
                                const here = shifts.filter((s) => s.user === user && s.date === d);
                                const s = here[0];
                                const leave = !s ? leaveFor?.(user, d) : undefined;
                                const dow = dowOf(d);
                                const state = s ? `${isLetter(s) ? `${CODE} ${when(s)}` : when(s)}, ${s.published ? w.published : w.draft}` : (leave ?? w.empty);
                                const selected = !!s && s.id === selectedId;
                                return (
                                    <td key={d} className={`h-11 border-b border-l border-ink/5 p-0 dark:border-white/6 ${dow >= 5 ? 'bg-amber-100/40 dark:bg-amber-900/10' : ''}`}>
                                        <button
                                            type="button"
                                            onClick={() => onCell(user, d)}
                                            aria-label={`${NAMES[user]}, ${dayName(d, language)}: ${state}`}
                                            className={`grid h-full w-full place-items-center transition-colors hover:bg-emerald-100/70 dark:hover:bg-emerald-900/25 ${FOCUS} ${
                                                selected ? 'bg-emerald-500/15 ring-2 ring-emerald-500 ring-inset' : ''
                                            }`}
                                        >
                                            {s && <ShiftMark shift={s} flag={flagFor?.(s)} />}
                                            {leave && (
                                                <span aria-hidden="true" className="inline-grid size-6 place-items-center rounded-lg bg-ink/8 text-caption font-bold text-ink-soft dark:bg-white/10 dark:text-slate-300">
                                                    {leave}
                                                </span>
                                            )}
                                        </button>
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

/** What the marks mean: draft vs published, the letter, (leave). */
export function RotaLegend({ leave }: { leave?: boolean }) {
    const { language } = usePreferences();
    const w = WORDS[language];
    const sample = { ...fullDay(WEEK[0]) };
    return (
        <ul className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-caption text-ink-soft dark:text-slate-400">
            <li className="flex items-center gap-1.5">
                <ShiftMark shift={{ ...sample, published: true }} />
                {w.legendPublished}
            </li>
            <li className="flex items-center gap-1.5">
                <ShiftMark shift={{ ...sample, published: false }} />
                {w.legendDraft}
            </li>
            <li>{w.legendLetter}</li>
            {leave && <li>{w.legendLeave}</li>}
        </ul>
    );
}

/** The app's Undo toast, inline: a message and one Undo button. */
export function UndoBar({ message, undo, onUndo }: { message: ReactNode; undo: string; onUndo: () => void }) {
    return (
        <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-ink px-3 py-2 text-meta text-white shadow-lg shadow-ink/20 dark:bg-slate-800 dark:ring-1 dark:ring-white/10">
            <span className="min-w-0 flex-1 text-pretty">{message}</span>
            <button
                type="button"
                onClick={onUndo}
                className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-meta font-semibold text-emerald-300 hover:bg-white/10 ${FOCUS}`}
            >
                <ArrowCounterClockwiseIcon weight="bold" aria-hidden="true" className="size-3.5" />
                {undo}
            </button>
        </div>
    );
}

/** A time field like the app's (24 h), labelled. */
export function TimeField({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
    return (
        <input
            type="time"
            value={value}
            onChange={(e) => e.target.value && onChange(e.target.value)}
            aria-label={label}
            className="h-9 w-full min-w-0 rounded-xl border border-ink/10 bg-white/70 px-2 text-meta text-ink tabular-nums outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 dark:border-white/10 dark:bg-white/5 dark:text-white"
        />
    );
}
