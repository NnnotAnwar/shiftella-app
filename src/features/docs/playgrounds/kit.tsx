import { useState, type ReactNode } from 'react';
import { ArrowCounterClockwiseIcon, CheckCircleIcon, CursorClickIcon, InfoIcon, WarningCircleIcon, XCircleIcon } from '@phosphor-icons/react';

/**
 * --- PLAYGROUND KIT (docs how-tos) ---
 * Small, self-contained try-it blocks under a how-to's steps: just the part of
 * the app the article is about, rebuilt from the app's own logic and labels
 * (pure functions and translation keys, never the network or the database),
 * with prepared sample data. Nothing is saved; "Start over" resets it.
 *
 * Every playground lives in its own file in this folder and is registered in
 * ./index.ts (lazy, so /docs stays light). Build them from these pieces so they
 * look alike: Frame (added by the page), Panel, Choice, Switch, Outcome.
 * Layout reacts to the frame's own width (@container), not the screen, because
 * the docs column is narrower than the window on desktop.
 */

export const FOCUS = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500';

/** The card around a playground. `run` remounts the body = start over. */
export function PlaygroundFrame({ title, note, reset, children }: { title: string; note: string; reset: string; children: (run: number) => ReactNode }) {
    const [run, setRun] = useState(0);
    return (
        <section aria-label={title} className="glass mt-4 overflow-hidden rounded-2xl ring-1 ring-emerald-500/20">
            <header className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-ink/5 px-3 py-2 dark:border-white/6">
                <p className="flex min-w-0 flex-1 basis-56 items-center gap-2 text-meta text-ink-soft dark:text-slate-400">
                    <CursorClickIcon weight="duotone" aria-hidden="true" className="size-4.5 shrink-0 text-emerald-600 dark:text-emerald-300" />
                    <span>
                        <span className="font-semibold text-ink dark:text-white">{title}</span> · {note}
                    </span>
                </p>
                <button
                    type="button"
                    onClick={() => setRun((n) => n + 1)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-caption font-semibold text-ink-soft hover:bg-ink/5 dark:text-slate-400 dark:hover:bg-white/8 ${FOCUS}`}
                >
                    <ArrowCounterClockwiseIcon weight="bold" aria-hidden="true" className="size-3.5" />
                    {reset}
                </button>
            </header>
            <div key={run} className="@container p-3 sm:p-4">
                {children(run)}
            </div>
        </section>
    );
}

/** A labelled block inside a playground (an app card, or the "test it" side). */
export function Panel({ title, children, className = '' }: { title: ReactNode; children: ReactNode; className?: string }) {
    return (
        <div className={`min-w-0 space-y-2.5 rounded-xl bg-white/55 p-3 ring-1 ring-ink/5 dark:bg-white/4 dark:ring-white/6 ${className}`}>
            <p className="text-eyebrow leading-snug text-ink-soft dark:text-slate-400">{title}</p>
            {children}
        </div>
    );
}

/** One-of-many as wrapping chips (radiogroup). */
export function Choice<T extends string>({
    label,
    value,
    options,
    onChange,
}: {
    label: string;
    value: T;
    options: { value: T; label: ReactNode; hint?: string }[];
    onChange: (v: T) => void;
}) {
    return (
        <div role="radiogroup" aria-label={label} className="space-y-1.5">
            <p className="text-meta font-semibold text-ink dark:text-white">{label}</p>
            <div className="flex flex-wrap gap-1.5">
                {options.map((o) => {
                    const on = o.value === value;
                    return (
                        <button
                            key={o.value}
                            type="button"
                            role="radio"
                            aria-checked={on}
                            title={o.hint}
                            onClick={() => onChange(o.value)}
                            className={`max-w-full rounded-full px-3 py-1.5 text-left text-caption font-semibold transition-colors ${FOCUS} ${
                                on
                                    ? 'bg-emerald-600 text-white shadow-sm shadow-emerald-600/25'
                                    : 'bg-white/70 text-ink ring-1 ring-ink/10 hover:bg-emerald-500/10 dark:bg-white/6 dark:text-white dark:ring-white/10'
                            }`}
                        >
                            {o.label}
                        </button>
                    );
                })}
            </div>
        </div>
    );
}

/** The app's on/off switch, with its label and hint. */
export function Switch({ label, hint, on, disabled, onChange }: { label: string; hint?: string; on: boolean; disabled?: boolean; onChange: (on: boolean) => void }) {
    return (
        <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
                <p className={`text-meta font-semibold text-ink dark:text-white ${disabled ? 'opacity-50' : ''}`}>{label}</p>
                {hint && <p className="text-caption text-pretty text-ink-soft dark:text-slate-400">{hint}</p>}
            </div>
            <button
                type="button"
                role="switch"
                aria-checked={on}
                aria-label={label}
                disabled={disabled}
                onClick={() => onChange(!on)}
                className={`relative mt-0.5 h-5 w-9 shrink-0 rounded-full transition-colors disabled:opacity-40 ${FOCUS} ${on ? 'bg-emerald-500' : 'bg-gray-300 dark:bg-gray-600'}`}
            >
                <span className={`absolute top-0.5 left-0.5 size-4 rounded-full bg-white shadow-sm transition-transform ${on ? 'translate-x-4' : ''}`} />
            </button>
        </div>
    );
}

export type Tone = 'ok' | 'warn' | 'error' | 'info';

const TONE: Record<Tone, { box: string; icon: typeof CheckCircleIcon; color: string }> = {
    ok: { box: 'bg-emerald-500/10 ring-emerald-500/25', icon: CheckCircleIcon, color: 'text-emerald-600 dark:text-emerald-300' },
    warn: { box: 'bg-amber-500/10 ring-amber-500/30', icon: WarningCircleIcon, color: 'text-amber-600 dark:text-amber-300' },
    error: { box: 'bg-rose-500/10 ring-rose-500/30', icon: XCircleIcon, color: 'text-rose-600 dark:text-rose-300' },
    info: { box: 'bg-ink/4 ring-ink/10 dark:bg-white/5 dark:ring-white/10', icon: InfoIcon, color: 'text-ink-soft dark:text-slate-400' },
};

/** What just happened, and why (the "why" is the lesson). Announced politely. */
export function Outcome({ tone, title, why, children }: { tone: Tone; title: ReactNode; why?: ReactNode; children?: ReactNode }) {
    const s = TONE[tone];
    const Icon = s.icon;
    return (
        <div role="status" className={`flex gap-2.5 rounded-xl px-3 py-2.5 ring-1 ${s.box}`}>
            <Icon weight="fill" aria-hidden="true" className={`mt-0.5 size-5 shrink-0 ${s.color}`} />
            <div className="min-w-0 space-y-1">
                <p className="text-meta font-semibold text-pretty text-ink dark:text-white">{title}</p>
                {why && <p className="text-caption text-pretty text-ink-soft dark:text-slate-300">{why}</p>}
                {children}
            </div>
        </div>
    );
}

/** A primary or quiet action button, app-sized (h-9). */
export function Action({ children, onClick, quiet, disabled, icon: Icon }: { children: ReactNode; onClick: () => void; quiet?: boolean; disabled?: boolean; icon?: typeof CheckCircleIcon }) {
    return (
        <button
            type="button"
            onClick={onClick}
            disabled={disabled}
            className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-xl px-3 text-meta font-semibold transition-colors disabled:opacity-40 ${FOCUS} ${
                quiet
                    ? 'bg-emerald-500/10 text-emerald-800 hover:bg-emerald-500/15 dark:text-emerald-200'
                    : 'bg-emerald-600 text-white shadow-sm shadow-emerald-600/25 hover:bg-emerald-700'
            }`}
        >
            {Icon && <Icon weight="bold" aria-hidden="true" className="size-4" />}
            {children}
        </button>
    );
}
