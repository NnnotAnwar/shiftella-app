import { flushSync } from 'react-dom';
import { canAnimate, EASE_SHEET } from './env';

/** Where the last tap was: the new theme opens from there. */
let tap: { x: number; y: number } | null = null;
let lastInput = -Infinity;
/** The reveal on screen: a second one skips it, and only the last one cleans up. */
let running: ViewTransition | null = null;
if (typeof document !== 'undefined') {
    document.addEventListener('pointerdown', (e) => {
        tap = { x: e.clientX, y: e.clientY };
        lastInput = performance.now();
    }, { capture: true, passive: true });
    // A keyboard choice has no place on screen: start from the middle.
    document.addEventListener('keydown', () => {
        tap = null;
        lastInput = performance.now();
    }, { capture: true, passive: true });
}

/**
 * Change the look of the whole app (light / dark, colour scheme) with the new
 * one opening as a circle from the tap. `apply` must change it synchronously
 * inside flushSync. Without the View Transitions API, or with reduced motion,
 * it just switches.
 */
export function revealTheme(apply: () => void) {
    if (!canAnimate() || typeof document.startViewTransition !== 'function' || document.hidden) return apply();
    // Nobody chose it (Telegram handing over its theme at launch): no show.
    if (performance.now() - lastInput > 1000) return apply();
    const { x, y } = tap ?? { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    const far = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
    // Browsers drop backdrop blur while they show the two pictures, so the frosted bars go solid meanwhile.
    const root = document.documentElement;
    root.dataset.themeReveal = '';
    const transition = document.startViewTransition(() => flushSync(apply));
    const mine = (running = transition);
    transition.finished.catch(() => {}).finally(() => {
        if (running === mine) delete root.dataset.themeReveal;
    });
    transition.ready
        .then(() =>
            root.animate(
                { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${far}px at ${x}px ${y}px)`] },
                { duration: 460, easing: EASE_SHEET, pseudoElement: '::view-transition-new(root)' },
            ),
        )
        .catch(() => {}); // Skipped (a second tap, a hidden tab): the theme has changed anyway.
}
