import type { CSSProperties } from 'react';

/** Digits, and the runs of anything else between them. */
const PARTS = /\d|\D+/g;

/**
 * A key figure whose digits roll to their new value, like a counter — only when
 * the value changes on screen, never on load. The text is in the page once, for
 * screen readers, search and copying; what is drawn comes from CSS (`roll-*` in
 * motion.css). Use with `tabular-nums`, for a few key figures only.
 */
export function Rolling({ value }: { value: string }) {
    const parts = value.match(PARTS) ?? [];
    return (
        // nowrap: Safari counts the drawn digits too narrow and broke "7h 1 m" in two.
        <span className="relative whitespace-nowrap">
            <span className="sr-only">{value}</span>
            <span aria-hidden>
                {parts.map((part, i) => {
                    // Counted from the end: 98 h → 102 h keeps its units and tens.
                    const place = parts.length - 1 - i;
                    return /\d/.test(part) ? (
                        <span key={place} className="roll-digit" style={{ '--d': part, '--i': Math.min(place, 6) } as CSSProperties} />
                    ) : (
                        <span key={place} className="roll-text" data-text={part} />
                    );
                })}
            </span>
        </span>
    );
}
