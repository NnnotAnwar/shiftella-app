/**
 * Which edge of its trigger a dropdown should align to, decided when it opens.
 * Default `right` (menu grows leftwards, the usual spot for header actions);
 * `left` when that would push the menu past the screen's left edge — e.g. a
 * picker that sits at the left of a phone's toolbar.
 */
export function dropdownSide(trigger: Element | null, menuWidth: number, margin = 8): 'left' | 'right' {
    if (!trigger) return 'right';
    const r = trigger.getBoundingClientRect();
    return r.right - menuWidth < margin ? 'left' : 'right';
}

/** Tailwind classes for {@link dropdownSide}'s answer. */
export const DROPDOWN_SIDE_CLASS = { left: 'left-0 origin-top-left', right: 'right-0 origin-top-right' } as const;
