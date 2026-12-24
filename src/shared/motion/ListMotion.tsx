import { useEffect } from 'react';
import { planList, type Spot } from './listPlan';
import { canAnimate, CASCADE, EASE_OUT, EASE_SHEET, ENTER, EXIT, MOVE, PAGE_IN, STAGGER } from './env';

/**
 * --- LIST MOTION ---
 * Motion for every list marked `motion-list` (one row per child, stable keys):
 * rows arrive one after another when the list appears, a new row fades in while
 * the others make room, a removed one fades where it was and the rest close up,
 * re-ordered rows slide to their places. A block marked `arrive` fades up.
 *
 * One observer for the whole app, mounted in App.tsx, instead of a wrapper per
 * row. It runs after React's changes and before the browser paints them.
 * `data-leave="right" | "left"` on a row sends it that way as it goes.
 */

const LIST = '.motion-list';
const BLOCK = '.arrive';
/** Measuring every row costs a layout; very long lists just appear. */
const MAX_ROWS = 80;

export function ListMotion() {
    useEffect(() => {
        if (typeof MutationObserver === 'undefined' || typeof ResizeObserver === 'undefined') return;
        const spots = new Map<HTMLElement, Map<HTMLElement, Spot>>();

        // Offsets, not rects: they ignore scrolling and a row's own running transform.
        const measure = (list: HTMLElement) => {
            const now = new Map<HTMLElement, Spot>();
            if (list.childElementCount > MAX_ROWS) return now;
            for (const row of list.children) {
                // Fixed bars (the Start / End dock) are not rows.
                if (row instanceof HTMLElement && row.offsetHeight > 0 && !row.hasAttribute('data-mobile-dock')) now.set(row, { top: row.offsetTop, left: row.offsetLeft, width: row.offsetWidth });
            }
            return now;
        };
        // Rows also move when the window changes size: remember that quietly.
        const sizes = new ResizeObserver((entries) => {
            for (const { target } of entries) if (target instanceof HTMLElement && spots.has(target)) spots.set(target, measure(target));
        });
        const track = (list: HTMLElement) => {
            const now = measure(list);
            spots.set(list, now);
            sizes.observe(list);
            return now;
        };
        const arrive = (el: HTMLElement, from: number, delay = 0) =>
            el.animate([{ opacity: from, transform: 'translateY(8px)' }, {}], { duration: ENTER, delay, easing: EASE_OUT, fill: 'backwards' });

        const change = (list: HTMLElement) => {
            const before = spots.get(list)!;
            const now = track(list);
            if (!canAnimate() || list.offsetParent === null) return;
            const plan = planList(before, now);
            plan.enters.forEach((row, i) => arrive(row, 0, i * STAGGER));
            for (const { row, dx, dy } of plan.moves) {
                // Interrupted on its way: carry on from where it is on screen.
                const held = new DOMMatrixReadOnly(getComputedStyle(row).transform);
                row.animate([{ transform: `translate(${dx + held.m41}px, ${dy + held.m42}px)` }, {}], { duration: MOVE, easing: EASE_SHEET });
            }
            for (const row of plan.leaves) fadeGhost(list, row, before.get(row)!);
        };

        const observer = new MutationObserver((records) => {
            const changed = new Set<HTMLElement>();
            const fresh = new Set<HTMLElement>();
            for (const { target, addedNodes } of records) {
                if (target instanceof HTMLElement && spots.has(target)) changed.add(target);
                for (const node of addedNodes) {
                    if (!(node instanceof HTMLElement) || !node.isConnected) continue;
                    if (node.matches(`${LIST}, ${BLOCK}`) && !spots.has(node)) fresh.add(node);
                    for (const el of node.querySelectorAll<HTMLElement>(`${LIST}, ${BLOCK}`)) if (!spots.has(el)) fresh.add(el);
                }
            }
            for (const list of spots.keys()) {
                if (list.isConnected) continue;
                spots.delete(list);
                sizes.unobserve(list);
            }
            for (const list of changed) if (list.isConnected) change(list);
            for (const el of fresh) {
                const rows = el.matches(LIST) ? [...track(el).keys()] : [];
                if (!canAnimate() || el.offsetParent === null) continue;
                // A list inside an arriving one comes with its row.
                const around = el.parentElement?.closest<HTMLElement>(`${LIST}, ${BLOCK}`);
                if (around && (fresh.has(around) || changed.has(around))) continue;
                // While the page itself fades in, its rows only slide: never two fades at once.
                const faint = pageArriving(el) ? 1 : 0.35;
                if (el.matches(LIST)) rows.slice(0, CASCADE * 3).forEach((row, i) => arrive(row, faint, Math.min(i, CASCADE) * STAGGER));
                else if (faint < 1) arrive(el, faint);
            }
        });

        document.querySelectorAll<HTMLElement>(LIST).forEach(track);
        observer.observe(document.body, { childList: true, subtree: true });
        return () => {
            observer.disconnect();
            sizes.disconnect();
        };
    }, []);

    return null;
}

function pageArriving(el: HTMLElement): boolean {
    for (let at: HTMLElement | null = el; at && at.tagName !== 'MAIN'; at = at.parentElement) {
        if (at.getAnimations().some((a) => a.id === PAGE_IN)) return true;
    }
    return false;
}

/**
 * React has already taken the row out, so a copy of it fades where it stood:
 * outside React's tree, invisible to assistive tech, taking no taps.
 */
function fadeGhost(list: HTMLElement, row: HTMLElement, spot: Spot) {
    // In a dialog the copy would sit behind it, and a table row can't stand alone: the others just close up.
    if (list.closest('[role=dialog]') || row instanceof HTMLTableRowElement) return;
    const anchor = list.offsetParent instanceof HTMLElement && getComputedStyle(list).position === 'static' ? list.offsetParent : list;
    const box = anchor.getBoundingClientRect();
    const top = box.top + anchor.clientTop + spot.top - anchor.scrollTop;
    if (top < 0 || top > window.innerHeight) return;
    const ghost = row.cloneNode(true) as HTMLElement;
    ghost.removeAttribute('id');
    ghost.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'));
    ghost.setAttribute('aria-hidden', 'true');
    ghost.inert = true;
    Object.assign(ghost.style, {
        position: 'fixed',
        zIndex: '20',
        margin: '0',
        top: `${top}px`,
        left: `${box.left + anchor.clientLeft + spot.left - anchor.scrollLeft}px`,
        width: `${spot.width ?? list.clientWidth}px`,
        listStyle: 'none',
        pointerEvents: 'none',
        color: getComputedStyle(list).color,
    });
    document.body.append(ghost);
    const side = row.dataset.leave === 'right' ? 'translateX(12px)' : row.dataset.leave === 'left' ? 'translateX(-12px)' : 'scale(0.97)';
    const remove = () => ghost.remove();
    ghost.animate([{}, { opacity: 0, transform: side }], { duration: EXIT, easing: EASE_OUT, fill: 'forwards' }).finished.then(remove, remove);
}
