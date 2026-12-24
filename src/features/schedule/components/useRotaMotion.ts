import { useEffect, useRef, useState, type RefObject } from 'react';
import type { ScheduledShift } from '@shared/types';

/** Longer than drawing a month and its first refetch. */
const SETTLE_MS = 700;
/** The last chip of the wave: 16 columns, a dozen rows, plus its own 420 ms. */
const WAVE_MS = 1400;
/** Published from the top of the page: how long the wave waits for the grid to be scrolled to. */
const WAIT_MS = 20_000;

const NONE: ReadonlySet<string> = new Set();

/**
 * When the grid may move. `live`: shifts put in from now on pop into their cell
 * (not the month that has just been drawn). `stamped`: the drafts that have just
 * been published, stamped left to right — once `grid` is really on screen.
 */
export function useRotaMotion(monthKey: string, shifts: ScheduledShift[], grid: RefObject<HTMLElement | null>) {
    const [liveFor, setLiveFor] = useState<string | null>(null);
    useEffect(() => {
        const id = setTimeout(() => setLiveFor(monthKey), SETTLE_MS);
        return () => clearTimeout(id);
    }, [monthKey]);

    const last = useRef<{ monthKey: string; drafts: ReadonlySet<string> }>({ monthKey, drafts: NONE });
    const [stamped, setStamped] = useState<ReadonlySet<string>>(NONE);
    const stop = useRef<() => void>(undefined);
    useEffect(() => {
        const was = last.current;
        last.current = { monthKey, drafts: new Set(shifts.filter((s) => !s.published).map((s) => s.id)) };
        if (was.monthKey !== monthKey) return stop.current?.();
        const out = shifts.filter((s) => s.published && was.drafts.has(s.id)).map((s) => s.id);
        const el = grid.current;
        if (out.length === 0 || !el || typeof IntersectionObserver === 'undefined') return;

        stop.current?.();
        let off: ReturnType<typeof setTimeout>;
        // On screen = it reaches the middle half of it.
        const seen = new IntersectionObserver(
            ([e]) => {
                if (!e.isIntersecting) return;
                seen.disconnect();
                clearTimeout(off);
                setStamped(new Set(out));
                off = setTimeout(() => setStamped(NONE), WAVE_MS);
            },
            { rootMargin: '-25% 0px -25% 0px' },
        );
        seen.observe(el);
        off = setTimeout(() => seen.disconnect(), WAIT_MS);
        stop.current = () => {
            seen.disconnect();
            clearTimeout(off);
            setStamped(NONE);
        };
    }, [monthKey, shifts, grid]);
    useEffect(() => () => stop.current?.(), []);

    return { live: liveFor === monthKey, stamped };
}
