/** Should script-driven motion (element.animate) run at all? CSS and framer have their own reduced-motion rules. */
export function canAnimate(): boolean {
    return (
        typeof Element !== 'undefined' &&
        typeof Element.prototype.animate === 'function' &&
        !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    );
}

/** The tokens of motion.css, for the Web Animations API. */
export const EASE_OUT = 'cubic-bezier(0.2, 0.8, 0.2, 1)';
export const EASE_SHEET = 'cubic-bezier(0.32, 0.72, 0, 1)';
export const ENTER = 240;
export const MOVE = 320;
export const EXIT = 140;
export const STAGGER = 28;
/** Items past these arrive with the last of them: a long list is never slower. */
export const CASCADE = 8;
/** Marks the animations of a page arriving, so lists inside don't fade a second time. */
export const PAGE_IN = 'page-in';
