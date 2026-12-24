import type { ReactNode } from 'react';
import type { Icon } from '@phosphor-icons/react';

/**
 * --- EMPTY STATE ---
 * The one look for "nothing here yet" and "nothing matches" across the app:
 * an icon tile, a short title, one line on what to do next, and (when the
 * viewer can do something about it) the action itself. An empty screen is an
 * invitation to act — say what happens next and offer the button, never a
 * bare "No data". Pass only actions the viewer is allowed to take.
 *
 * `card`: its own glass card (page level). `inline`: no frame, for a slot
 * inside a card, sheet or modal that already has one.
 */
export function EmptyState({
    icon: StateIcon,
    title,
    hint,
    action,
    variant = 'card',
    className = '',
}: {
    icon: Icon;
    title: ReactNode;
    hint?: ReactNode;
    /** Button(s) / link(s); wrapped and centred under the text. */
    action?: ReactNode;
    variant?: 'card' | 'inline';
    className?: string;
}) {
    const card = variant === 'card';
    return (
        <div
            role="status"
            className={`arrive flex flex-col items-center text-center ${card ? 'glass rounded-2xl px-5 py-6' : 'px-3 py-4'} ${className}`}
        >
            <div
                className={`motion-pop mb-2.5 flex items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-300 ${card ? 'size-11' : 'size-9'}`}
            >
                <StateIcon weight="duotone" className={card ? 'size-6' : 'size-5'} aria-hidden />
            </div>
            <p className="text-body-strong text-pretty break-words text-ink dark:text-white">{title}</p>
            {hint && <p className="mt-1 max-w-xs text-caption text-pretty text-ink-soft dark:text-slate-400">{hint}</p>}
            {action && <div className="mt-3.5 flex flex-wrap items-center justify-center gap-2">{action}</div>}
        </div>
    );
}
