import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { useState, type CSSProperties, type ReactNode } from 'react';
import { useChanged } from './hooks';

/**
 * A tick that draws itself. `just`: it was given a moment ago, on screen — draw
 * it; otherwise (a tick that was there when the page opened) it just sits there.
 */
export function DrawnCheck({ just = true, className = 'size-4' }: { just?: boolean; className?: string }) {
    return (
        <svg viewBox="0 0 16 16" aria-hidden data-just={just || undefined} className={`drawn-check shrink-0 ${className}`}>
            <path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
    );
}

/** Text that rolls in when it changes (a count, a badge). `value` is what counts as a change. */
export function Swap({ value, children, className = '' }: { value: string | number; children?: ReactNode; className?: string }) {
    const changed = useChanged(value);
    return (
        <span key={value} className={`${changed ? 'motion-swap' : ''} ${className}`}>
            {children ?? value}
        </span>
    );
}

/** The filled part of a progress bar (0–100). The parent is the track: rounded, `overflow-hidden`. */
export function MeterFill({ percent, className = 'bg-emerald-500' }: { percent: number; className?: string }) {
    return <span className={`meter-fill ${className}`} style={{ '--fill': `${Math.min(100, Math.max(0, percent))}%` } as CSSProperties} />;
}

/** A panel that unfolds and folds back. Clipped only while it moves, so focus rings and menus inside stay whole. */
export function Collapse({ open, children, className, ...data }: { open: boolean; children: ReactNode; className?: string; [data: `data-${string}`]: boolean | string }) {
    const still = useReducedMotion();
    const [moving, setMoving] = useState(false);
    return (
        <AnimatePresence initial={false}>
            {open && (
                <motion.div
                    {...data}
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1, transition: { duration: still ? 0 : 0.3, ease: [0.32, 0.72, 0, 1] } }}
                    exit={{ height: 0, opacity: 0, transition: { duration: still ? 0 : 0.18, ease: [0.4, 0, 0.6, 1] } }}
                    onAnimationStart={() => setMoving(true)}
                    onAnimationComplete={() => setMoving(false)}
                    style={{ overflow: moving ? 'clip' : 'visible' }}
                    className={className}
                >
                    {children}
                </motion.div>
            )}
        </AnimatePresence>
    );
}
