/* eslint-disable react-refresh/only-export-components */
import type { ReactNode } from 'react';
import type { CheckIcon } from '@phosphor-icons/react';
import type { Language, TranslationKey } from '@shared/i18n/translations';
import { LIMITS, type Plan } from '@features/billing/plans';
import { fitsLimit, type LimitKind } from '@features/billing/entitlements';
import { FOCUS } from './kit';

/**
 * --- SETUP PLAYGROUND KIT (first-steps, owner-setup, invite-people, locations) ---
 * Sample people of the demo café (emails on example.com), a text field and a
 * time field in the app's size, and the plan picker with the app's own limits
 * (plans.ts LIMITS + entitlements.ts fitsLimit). The free beta (app_settings.
 * free_beta) gives every organization Business with no limits — buildEntitlements().
 */

export type PersonId = 'eva' | 'tomas' | 'klara' | 'jakub' | 'jana';
export interface SamplePerson {
    id: PersonId;
    first: string;
    last: string;
    email: string;
    /** Username as the provisioning trigger makes it: the email's local part. */
    username: string;
}
const person = (id: PersonId, first: string, last: string, local: string): SamplePerson => ({ id, first, last, email: `${local}@example.com`, username: local });
export const PEOPLE: Record<PersonId, SamplePerson> = {
    eva: person('eva', 'Eva', 'Dvořáková', 'eva.dvorakova'),
    tomas: person('tomas', 'Tomáš', 'Král', 'tomas.kral'),
    klara: person('klara', 'Klára', 'Horáková', 'klara.horakova'),
    jakub: person('jakub', 'Jakub', 'Marek', 'jakub.marek'),
    jana: person('jana', 'Jana', 'Veselá', 'jana.vesela'),
};
export const fullName = (p: Pick<SamplePerson, 'first' | 'last'>) => `${p.first} ${p.last}`.trim();

export const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k] ?? ''));

// ---------------------------------------------------------------------------
// Plans
// ---------------------------------------------------------------------------

/** 'beta' = the free beta (everything on, no limits); the rest are real plans. */
export type PlanPick = 'beta' | Exclude<Plan, 'business'>;
const PLAN_KEY: Record<Exclude<PlanPick, 'beta'>, TranslationKey> = { free: 'billing.plan.free', team: 'billing.plan.team' };

export const BETA_LABEL: Record<Language, string> = { cs: 'Beta zdarma (teď)', en: 'Free beta (now)', sk: 'Beta zadarmo (teraz)', uk: 'Безкоштовна бета (зараз)' };

export const planLabel = (p: PlanPick, language: Language, t: (k: TranslationKey) => string) => (p === 'beta' ? BETA_LABEL[language] : t(PLAN_KEY[p]));

/** The plan's cap for members / active locations; null = none (free beta: Business, no limits). */
export const limitOf = (p: PlanPick, kind: LimitKind): number | null => (p === 'beta' ? null : LIMITS[p][kind]);

/** May one more be added? (entitlements.ts canAdd: beta → always.) */
export const canAddOne = (p: PlanPick, kind: LimitKind, current: number) => p === 'beta' || fitsLimit(p, kind, current);

/** "3 / 5" usage bar; no bar without a limit. */
export function LimitMeter({ used, max, label, none }: { used: number; max: number | null; label: string; none: string }) {
    const full = max !== null && used >= max;
    return (
        <div className="space-y-1">
            <p className="flex flex-wrap items-baseline justify-between gap-x-2 text-caption text-ink-soft dark:text-slate-400">
                <span>{label}</span>
                <span className={`font-semibold tabular-nums ${full ? 'text-amber-700 dark:text-amber-300' : 'text-ink dark:text-white'}`}>{max === null ? `${used} · ${none}` : `${used} / ${max}`}</span>
            </p>
            {max !== null && (
                <div className="h-1 overflow-hidden rounded-full bg-ink/6 dark:bg-white/8" aria-hidden="true">
                    <div className={`h-full rounded-full transition-[width] duration-300 ${full ? 'bg-amber-500' : 'bg-emerald-500'}`} style={{ width: `${Math.min(100, (used / max) * 100)}%` }} />
                </div>
            )}
        </div>
    );
}

// ---------------------------------------------------------------------------
// Fields
// ---------------------------------------------------------------------------

const INPUT =
    'h-9 w-full min-w-0 rounded-xl border border-ink/10 bg-white/70 px-3 text-sm text-ink outline-none placeholder:text-ink-soft/70 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 dark:border-white/10 dark:bg-white/5 dark:text-white';

/** A labelled input in the app's form size. */
export function TextField({
    label,
    value,
    onChange,
    placeholder,
    type = 'text',
    hint,
    autoComplete = 'off',
}: {
    label: string;
    value: string;
    onChange: (v: string) => void;
    placeholder?: string;
    type?: 'text' | 'email' | 'password' | 'time';
    hint?: ReactNode;
    autoComplete?: string;
}) {
    return (
        <label className="block min-w-0 space-y-1">
            <span className="block text-caption font-semibold text-ink-soft dark:text-slate-400">{label}</span>
            <input
                type={type}
                value={value}
                onChange={(e) => onChange(e.target.value)}
                placeholder={placeholder}
                autoComplete={autoComplete}
                autoCapitalize="none"
                spellCheck={false}
                className={INPUT}
            />
            {hint && <span className="block text-caption text-pretty text-ink-soft dark:text-slate-400">{hint}</span>}
        </label>
    );
}

/** Quick-fill chips under a field ("try this value"). */
export function Suggestions({ label, items, onPick }: { label: string; items: { value: string; label?: string }[]; onPick: (v: string) => void }) {
    return (
        <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-caption text-ink-soft dark:text-slate-400">{label}</span>
            {items.map((i) => (
                <button
                    key={i.value}
                    type="button"
                    onClick={() => onPick(i.value)}
                    className={`max-w-full rounded-full bg-ink/4 px-2.5 py-1 text-caption font-semibold break-all text-ink-soft hover:bg-emerald-500/10 hover:text-emerald-800 dark:bg-white/6 dark:text-slate-300 dark:hover:text-emerald-200 ${FOCUS}`}
                >
                    {i.label ?? i.value}
                </button>
            ))}
        </div>
    );
}

/** A small round icon button (pencil, trash) — h-9 for touch. */
export function IconButton({ label, onClick, danger, children }: { label: string; onClick: () => void; danger?: boolean; children: ReactNode }) {
    return (
        <button
            type="button"
            onClick={onClick}
            aria-label={label}
            title={label}
            className={`grid size-9 shrink-0 place-items-center rounded-lg text-ink-soft transition-colors dark:text-slate-400 ${
                danger ? 'hover:bg-rose-500/10 hover:text-rose-600' : 'hover:bg-ink/5 hover:text-ink dark:hover:bg-white/8 dark:hover:text-white'
            } ${FOCUS}`}
        >
            {children}
        </button>
    );
}

/**
 * The kit's Action for labels that can run long (names, dates, the café's
 * name): same look, but it grows to two lines instead of spilling out at 320 px.
 */
export function WideAction({ children, onClick, quiet, icon: I }: { children: ReactNode; onClick: () => void; quiet?: boolean; icon?: typeof CheckIcon }) {
    return (
        <button
            type="button"
            onClick={onClick}
            className={`inline-flex min-h-9 max-w-full items-center gap-1.5 rounded-xl px-3 py-1.5 text-left text-meta leading-tight font-semibold transition-colors ${FOCUS} ${
                quiet
                    ? 'bg-emerald-500/10 text-emerald-800 hover:bg-emerald-500/15 dark:text-emerald-200'
                    : 'bg-emerald-600 text-white shadow-sm shadow-emerald-600/25 hover:bg-emerald-700'
            }`}
        >
            {I && <I weight="bold" aria-hidden="true" className="size-4 shrink-0" />}
            <span className="min-w-0">{children}</span>
        </button>
    );
}
