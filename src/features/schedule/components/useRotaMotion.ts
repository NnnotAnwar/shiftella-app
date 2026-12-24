import { useEffect, useRef, useState } from 'react';
import type { ScheduledShift } from '@shared/types';

/** Longer than drawing a month and its first refetch. */
const SETTLE_MS = 700;
/** The last chip of the wave: 16 columns, a dozen rows, plus its own 420 ms. */
const WAVE_MS = 1400;

/**
 * When the grid may move. `live`: shifts put in from now on pop into their cell
 * (not the month that has just been drawn). `wave`: the drafts of this month
 * have just been published, so every shift is stamped, left to right.
 */
export function useRotaMotion(monthKey: string, shifts: ScheduledShift[]) {
    const [liveFor, setLiveFor] = useState<string | null>(null);
    useEffect(() => {
        const id = setTimeout(() => setLiveFor(monthKey), SETTLE_MS);
        return () => clearTimeout(id);
    }, [monthKey]);

    const drafts = shifts.reduce((n, s) => n + (s.published ? 0 : 1), 0);
    const total = shifts.length;
    const last = useRef({ monthKey, drafts, total });
    const [wave, setWave] = useState(false);
    const off = useRef<ReturnType<typeof setTimeout>>(undefined);
    useEffect(() => {
        const was = last.current;
        last.current = { monthKey, drafts, total };
        // Same shifts, no drafts left: published. Fewer shifts: the drafts were cleared.
        if (was.monthKey !== monthKey || was.drafts === 0 || drafts > 0 || total < was.total) return;
        clearTimeout(off.current);
        setTimeout(() => setWave(true), 0);
        off.current = setTimeout(() => setWave(false), WAVE_MS);
    }, [monthKey, drafts, total]);
    useEffect(() => () => clearTimeout(off.current), []);

    return { live: liveFor === monthKey, wave };
}
