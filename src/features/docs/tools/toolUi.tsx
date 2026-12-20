import type { ReactNode } from 'react';
import { CheckCircleIcon, WarningIcon } from '@phosphor-icons/react';
import { YEARS, type Year } from '@/seo/law';

/** Small building blocks shared by the docs tools: labelled field, year switch, result card, note. */

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
    return (
        <label className="block min-w-0">
            <span className="mb-1 block text-caption text-ink-soft dark:text-slate-400">{label}</span>
            {children}
            {hint && <span className="mt-1 block text-caption text-ink-soft/80 dark:text-slate-500">{hint}</span>}
        </label>
    );
}

/** 2026 | 2027 — a segmented control (the years law.ts has figures for). */
export function YearSwitch({ value, onChange, label }: { value: Year; onChange: (y: Year) => void; label: string }) {
    return (
        <div role="radiogroup" aria-label={label} className="inline-flex rounded-xl bg-ink/5 p-0.5 dark:bg-white/6">
            {YEARS.map((y) => (
                <button
                    key={y}
                    type="button"
                    role="radio"
                    aria-checked={value === y}
                    onClick={() => onChange(y)}
                    className="h-8 rounded-[10px] px-3.5 text-meta font-semibold text-ink-soft tabular-nums transition-colors hover:text-ink focus-visible:outline-2 focus-visible:outline-emerald-500 aria-checked:bg-white aria-checked:text-ink aria-checked:shadow-sm dark:text-slate-400 dark:hover:text-white dark:aria-checked:bg-white/12 dark:aria-checked:text-white"
                >
                    {y}
                </button>
            ))}
        </div>
    );
}

/** A label/value list inside a result card. Values never truncate: long dates wrap under the label. */
export function ResultCard({ title, rows, children }: { title: string; rows: [string, string][]; children?: ReactNode }) {
    return (
        <section className="glass rounded-2xl p-4">
            <h3 className="text-card-title text-ink dark:text-white">{title}</h3>
            <dl className="mt-2.5 divide-y divide-ink/5 dark:divide-white/6">
                {rows.map(([k, v]) => (
                    <div key={k} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 py-1.5">
                        <dt className="text-meta text-ink-soft dark:text-slate-400">{k}</dt>
                        <dd className="text-metric-sm text-ink dark:text-white">{v}</dd>
                    </div>
                ))}
            </dl>
            {children}
        </section>
    );
}

export function Note({ tone, children }: { tone: 'ok' | 'warn'; children: ReactNode }) {
    const Icon = tone === 'ok' ? CheckCircleIcon : WarningIcon;
    return (
        <p
            className={`mt-3 flex gap-2 rounded-xl px-3 py-2 text-meta ${
                tone === 'ok'
                    ? 'bg-emerald-500/8 text-ink dark:bg-emerald-400/10 dark:text-slate-200'
                    : 'bg-amber-500/10 text-ink dark:bg-amber-400/10 dark:text-slate-200'
            }`}
        >
            <Icon weight="fill" aria-hidden="true" className={`mt-0.5 size-4 shrink-0 ${tone === 'ok' ? 'text-emerald-600 dark:text-emerald-300' : 'text-amber-500'}`} />
            <span>{children}</span>
        </p>
    );
}

/** A heading + paragraph/list block in the tools' explanatory text. */
export function ProseSection({ title, children }: { title: string; children: ReactNode }) {
    return (
        <section className="mt-8">
            <h2 className="font-display text-lg font-bold tracking-tight text-ink dark:text-white">{title}</h2>
            <div className="mt-2.5 space-y-2.5 text-body leading-relaxed text-ink-soft dark:text-slate-300">{children}</div>
        </section>
    );
}

/** A bullet list for prose sections. */
export function Bullets({ items }: { items: ReactNode[] }) {
    return (
        <ul className="space-y-1.5">
            {items.map((item, i) => (
                <li key={i} className="flex gap-2">
                    <span aria-hidden="true" className="mt-[0.55em] size-1.5 shrink-0 rounded-full bg-emerald-500/70" />
                    <span className="min-w-0">{item}</span>
                </li>
            ))}
        </ul>
    );
}
