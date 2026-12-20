/* eslint-disable react-refresh/only-export-components */
import type { ReactNode } from 'react';
import { formatTime, weekdayShort } from '@shared/utils/date';
import { FOCUS } from './kit';

/**
 * --- SCHEDULE PLAYGROUND KIT (swap-shift, open-shifts, my-schedule) ---
 * Shared sample data and the app's shift row for the rota playgrounds.
 * Times are local wall-clock ISO strings without a zone ("2026-12-22T07:00:00"),
 * so every visitor sees 07:00 in Prague terms whatever their own time zone,
 * and the app's pure helpers (formatTime, restRules) read them as local time.
 * "Now" is fixed, never the real clock.
 */

export const NOW = '2026-12-20T12:00:00'; // Sunday noon
export const LOCATION = 'Karlín';

export type PersonId = 'eva' | 'tomas' | 'klara' | 'jakub';
export const NAMES: Record<PersonId, string> = {
    eva: 'Eva Dvořáková',
    tomas: 'Tomáš Král',
    klara: 'Klára Horáková',
    jakub: 'Jakub Marek',
};

/** "2026-12-22" + "07:00" → local ISO. */
export const at = (day: string, hm: string) => `${day}T${hm}:00`;

/** The no-overlap rule of the rota (tstzrange '[)' &&): touching ends don't clash. */
export const overlaps = (a: { starts_at: string; ends_at: string }, b: { starts_at: string; ends_at: string }) =>
    Date.parse(a.starts_at) < Date.parse(b.ends_at) && Date.parse(b.starts_at) < Date.parse(a.ends_at);

export const isAfterNow = (iso: string) => Date.parse(iso) > Date.parse(NOW);

export const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k] ?? ''));

export const timeRange = (s: { starts_at: string; ends_at: string }) => `${formatTime(s.starts_at)}–${formatTime(s.ends_at)}`;

/** The day chip the app puts in front of a shift (date number + weekday). */
export function DateChip({ iso, green }: { iso: string; green?: boolean }) {
    const d = new Date(iso);
    return (
        <span className={`flex h-9 w-10 shrink-0 flex-col items-center justify-center rounded-lg ${green ? 'bg-emerald-500/10' : 'bg-ink/5 dark:bg-white/6'}`}>
            <span className={`text-meta leading-none font-bold tabular-nums ${green ? 'text-emerald-800 dark:text-emerald-200' : 'text-ink dark:text-white'}`}>{d.getDate()}</span>
            <span
                className={`mt-0.5 text-eyebrow leading-none tracking-wide ${green ? 'text-emerald-700/70 dark:text-emerald-300/70' : 'text-ink-soft dark:text-slate-400'}`}
            >
                {weekdayShort(d)}
            </span>
        </span>
    );
}

/** One shift line as the app lists it: chip, place · time, a sub line, then actions (wrap below on a phone). */
export function ShiftLine({ iso, title, sub, green, highlight, children }: { iso: string; title: ReactNode; sub?: ReactNode; green?: boolean; highlight?: boolean; children?: ReactNode }) {
    return (
        <li
            className={`flex flex-wrap items-center gap-2.5 rounded-xl p-1.5 pr-2 ring-1 transition-colors ${
                highlight ? 'bg-emerald-500/8 ring-emerald-500/25 dark:bg-emerald-400/10' : 'bg-white/55 ring-ink/5 dark:bg-white/4 dark:ring-white/6'
            }`}
        >
            <DateChip iso={iso} green={green} />
            <span className="min-w-0 flex-1 basis-32">
                <span className="block text-meta font-semibold break-words text-ink dark:text-white">{title}</span>
                {sub && <span className="block text-caption break-words text-ink-soft dark:text-slate-400">{sub}</span>}
            </span>
            {children && <span className="ml-auto flex shrink-0 flex-wrap items-center justify-end gap-1">{children}</span>}
        </li>
    );
}

/** A small status pill (amber = waiting, emerald = done / yours). */
export function Pill({ tone, children }: { tone: 'amber' | 'emerald' | 'rose' | 'ink'; children: ReactNode }) {
    const cls = {
        amber: 'bg-amber-500/12 text-amber-700 dark:text-amber-300',
        emerald: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
        rose: 'bg-rose-500/12 text-rose-700 dark:text-rose-300',
        ink: 'bg-ink/5 text-ink-soft dark:bg-white/6 dark:text-slate-300',
    }[tone];
    return <span className={`inline-flex max-w-full rounded-full px-2 py-0.5 text-caption font-semibold break-words ${cls}`}>{children}</span>;
}

/** A small in-row button (the app's size="sm"), h-9 for touch. */
export function RowButton({ children, onClick, tone = 'tonal', label, icon }: { children?: ReactNode; onClick: () => void; tone?: 'tonal' | 'ghost' | 'danger'; label?: string; icon?: ReactNode }) {
    const cls = {
        tonal: 'bg-emerald-500/12 text-emerald-800 hover:bg-emerald-500/20 dark:text-emerald-200',
        ghost: 'text-ink-soft hover:bg-ink/5 hover:text-ink dark:text-slate-300 dark:hover:bg-white/8 dark:hover:text-white',
        danger: 'text-ink-soft hover:bg-rose-500/10 hover:text-rose-600 dark:text-slate-400',
    }[tone];
    return (
        <button
            type="button"
            onClick={onClick}
            aria-label={label}
            title={label}
            className={`inline-flex h-9 min-w-9 items-center justify-center gap-1.5 rounded-lg px-2.5 text-meta font-semibold transition-colors ${FOCUS} ${cls}`}
        >
            {icon}
            {children}
        </button>
    );
}
