import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { canAnimate, CASCADE, EASE_OUT, EASE_SHEET, ENTER, MOVE, PAGE_IN, STAGGER } from './env';

/** True from the moment `value` changes on screen; never for the value it arrived with. */
export function useChanged(value: unknown): boolean {
    const [seen, setSeen] = useState(value);
    const [changed, setChanged] = useState(false);
    if (seen !== value) {
        setSeen(value);
        setChanged(true);
    }
    return changed;
}

/**
 * True for `ms` after `n` grows on screen (a new notification). `ready`: the
 * number is loaded — the first one it brings is not news.
 */
export function useJustGrew(n: number, ready = true, ms = 800): boolean {
    const last = useRef<number | null>(null);
    const [grew, setGrew] = useState(false);
    useEffect(() => {
        if (!ready) return;
        const up = last.current !== null && n > last.current;
        last.current = n;
        if (up) setGrew(true);
    }, [n, ready]);
    useEffect(() => {
        if (!grew) return;
        const off = setTimeout(() => setGrew(false), ms);
        return () => clearTimeout(off);
    }, [grew, ms]);
    return grew;
}

/** True for a moment after a shift starts here and now — not for one that was running when the app opened. */
export function useJustStarted(startedAt: string | undefined): boolean {
    const on = !!startedAt;
    const at = useRef(startedAt);
    useEffect(() => {
        at.current = startedAt;
    }, [startedAt]);
    const was = useRef(on);
    const [woke, setWoke] = useState(false);
    useEffect(() => {
        if (was.current === on) return;
        was.current = on;
        if (on && at.current && Math.abs(Date.now() - new Date(at.current).getTime()) < 20_000) setWoke(true);
    }, [on]);
    useEffect(() => {
        if (!woke) return;
        const off = setTimeout(() => setWoke(false), 1600);
        return () => clearTimeout(off);
    }, [woke]);
    return woke;
}

/**
 * A new page's blocks rise one after another as you navigate (not on the first
 * load). The blocks move, never the page as a whole: a transform around the page
 * would drag its fixed Start / End bar along. They start half visible — a blank
 * frame reads as a flash.
 */
export function usePageArrival(ref: RefObject<HTMLElement | null>, page: string) {
    const last = useRef(page);
    useLayoutEffect(() => {
        if (last.current === page) return;
        last.current = page;
        if (!ref.current || !canAnimate()) return;
        let root: Element = ref.current;
        for (let depth = 0; depth < 3 && root.childElementCount === 1; depth++) root = root.children[0];
        const blocks = [...root.children].filter(
            (el): el is HTMLElement => el instanceof HTMLElement && el.offsetParent !== null && !el.querySelector('[data-mobile-dock]') && !el.hasAttribute('data-mobile-dock'),
        );
        blocks.slice(0, CASCADE * 2).forEach((el, i) => {
            const a = el.animate([{ opacity: 0.4, transform: 'translateY(8px)' }, {}], {
                duration: ENTER,
                delay: Math.min(i, CASCADE) * STAGGER,
                easing: EASE_OUT,
                fill: 'backwards',
            });
            a.id = PAGE_IN;
        });
    }, [ref, page]);
}

/** Content that follows a period (a month, a week): the later one comes from the right, the earlier from the left. */
export function useSlideOnChange(ref: RefObject<HTMLElement | null>, period: string) {
    const last = useRef(period);
    useLayoutEffect(() => {
        if (last.current === period) return;
        const from = period > last.current ? 12 : -12;
        last.current = period;
        if (!ref.current || !canAnimate()) return;
        ref.current.animate([{ opacity: 0.35, transform: `translateX(${from}px)` }, {}], { duration: MOVE, easing: EASE_SHEET });
    }, [ref, period]);
}
