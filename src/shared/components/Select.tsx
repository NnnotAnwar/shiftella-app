import {
    Children,
    isValidElement,
    useCallback,
    useEffect,
    useLayoutEffect,
    useRef,
    useState,
    type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { CaretDownIcon, CheckIcon } from '@phosphor-icons/react';

/**
 * --- SELECT ---
 * A custom listbox dropdown that keeps the familiar native API — `value`, an
 * event-like `onChange`, and `<option>` children — so call sites don't change,
 * but renders a fully styled, theme-aware option list (hover, selected check,
 * keyboard nav) instead of the un-stylable native popup.
 *
 * The list is rendered in a portal with fixed positioning, so it's never
 * clipped by a scrolling modal/overflow container.
 */

interface Opt {
    value: string;
    label: ReactNode;
    disabled?: boolean;
}

// Read {value,label,disabled} out of the <option> children so existing markup
// (incl. dynamic lists) works unchanged.
function parseOptions(children: ReactNode): Opt[] {
    const out: Opt[] = [];
    Children.forEach(children, (child) => {
        if (!isValidElement(child) || child.type !== 'option') return;
        const props = child.props as { value?: string | number; children?: ReactNode; disabled?: boolean };
        out.push({
            value: String(props.value ?? ''),
            label: props.children ?? String(props.value ?? ''),
            disabled: props.disabled,
        });
    });
    return out;
}

interface Coords {
    top?: number;
    bottom?: number;
    left: number;
    width: number;
    maxHeight: number;
}

const LIST_MAX = 256; // the old max-h-64
const GAP = 4;
const EDGE = 8;

/**
 * Where the option list goes: under the trigger, capped to the space left on
 * screen; flipped above it when the trigger sits low and there's more room up
 * there — so the last options are never pushed off a phone screen.
 */
export function placeList(r: Pick<DOMRect, 'top' | 'bottom' | 'left' | 'width'>, viewportH: number): Coords {
    const below = viewportH - r.bottom - GAP - EDGE;
    const above = r.top - GAP - EDGE;
    if (below < Math.min(LIST_MAX, 160) && above > below) {
        return { bottom: viewportH - r.top + GAP, left: r.left, width: r.width, maxHeight: Math.min(LIST_MAX, above) };
    }
    return { top: r.bottom + GAP, left: r.left, width: r.width, maxHeight: Math.max(96, Math.min(LIST_MAX, below)) };
}

export interface SelectProps {
    value: string;
    /** Event-like for drop-in parity with the native select. */
    onChange?: (event: { target: { value: string } }) => void;
    children: ReactNode;
    size?: 'sm' | 'md';
    fullWidth?: boolean;
    disabled?: boolean;
    placeholder?: string;
    className?: string;
    'aria-label'?: string;
    /** Let the selected label wrap instead of truncating (long names on phones). */
    wrap?: boolean;
}

const TRIGGER_BASE =
    'inline-flex items-center justify-between gap-2 rounded-xl border bg-white/70 dark:bg-white/5 font-medium ' +
    'border-ink/10 dark:border-white/10 text-ink dark:text-white outline-none transition-all hover:bg-white dark:hover:bg-white/8 ' +
    'focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 disabled:opacity-60 disabled:cursor-not-allowed';

const SIZES = {
    sm: 'text-meta px-2.5 py-1.5',
    md: 'text-sm px-3 py-2',
};

export function Select({
    value,
    onChange,
    children,
    size = 'md',
    fullWidth = true,
    disabled,
    placeholder,
    className = '',
    'aria-label': ariaLabel,
    wrap = false,
}: SelectProps) {
    const options = parseOptions(children);
    const selected = options.find((o) => o.value === value);

    const [open, setOpen] = useState(false);
    const [active, setActive] = useState(0);
    const [coords, setCoords] = useState<Coords | null>(null);

    const triggerRef = useRef<HTMLButtonElement>(null);
    const listRef = useRef<HTMLDivElement>(null);

    const place = useCallback(() => {
        const el = triggerRef.current;
        if (!el) return;
        setCoords(placeList(el.getBoundingClientRect(), window.innerHeight));
    }, []);

    const openList = () => {
        if (disabled) return;
        place();
        setActive(Math.max(0, options.findIndex((o) => o.value === value)));
        setOpen(true);
    };

    const choose = (opt: Opt) => {
        if (opt.disabled) return;
        onChange?.({ target: { value: opt.value } });
        setOpen(false);
        triggerRef.current?.focus();
    };

    // Keep the portal aligned to the trigger while open (scroll/resize).
    useLayoutEffect(() => {
        if (!open) return;
        place();
        const onScroll = () => place();
        window.addEventListener('scroll', onScroll, true);
        window.addEventListener('resize', onScroll);
        return () => {
            window.removeEventListener('scroll', onScroll, true);
            window.removeEventListener('resize', onScroll);
        };
    }, [open, place]);

    // Keyboard navigation keeps the active option in view inside the scroller.
    useEffect(() => {
        if (!open) return;
        listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView?.({ block: 'nearest' });
    }, [open, active]);

    // Close on outside pointer / Escape.
    useEffect(() => {
        if (!open) return;
        const onDown = (e: MouseEvent) => {
            if (triggerRef.current?.contains(e.target as Node) || listRef.current?.contains(e.target as Node)) return;
            setOpen(false);
        };
        document.addEventListener('mousedown', onDown, true);
        return () => document.removeEventListener('mousedown', onDown, true);
    }, [open]);

    const step = (dir: 1 | -1) => {
        setActive((i) => {
            let n = i;
            for (let k = 0; k < options.length; k++) {
                n = (n + dir + options.length) % options.length;
                if (!options[n]?.disabled) break;
            }
            return n;
        });
    };

    const onKeyDown = (e: React.KeyboardEvent) => {
        if (!open) {
            if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                openList();
            }
            return;
        }
        if (e.key === 'Escape') {
            e.preventDefault();
            setOpen(false);
        } else if (e.key === 'ArrowDown') {
            e.preventDefault();
            step(1);
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            step(-1);
        } else if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            if (options[active]) choose(options[active]);
        } else if (e.key === 'Tab') {
            setOpen(false);
        }
    };

    return (
        <div className={fullWidth ? 'w-full' : 'inline-block'}>
            <button
                ref={triggerRef}
                type="button"
                disabled={disabled}
                aria-haspopup="listbox"
                aria-expanded={open}
                aria-label={ariaLabel}
                onClick={() => (open ? setOpen(false) : openList())}
                onKeyDown={onKeyDown}
                className={`${TRIGGER_BASE} ${SIZES[size]} ${fullWidth ? 'w-full' : ''} ${className}`}
            >
                <span className={`${wrap ? 'min-w-0 text-left break-words' : 'truncate'} ${selected ? '' : 'font-normal text-ink-soft/70 dark:text-slate-500'}`}>
                    {selected ? selected.label : (placeholder ?? '')}
                </span>
                <CaretDownIcon
                    weight="bold"
                    className={`shrink-0 text-ink-soft/70 transition-transform dark:text-slate-500 ${size === 'sm' ? 'w-3.5 h-3.5' : 'w-4 h-4'} ${open ? 'rotate-180' : ''}`}
                />
            </button>

            {open &&
                coords &&
                createPortal(
                    // The glass frame stays put and the inner list scrolls: the
                    // frame's ::before edge is absolutely positioned, so on a
                    // scrolling element it would scroll away with the options
                    // and leave them hanging outside the border.
                    <div
                        ref={listRef}
                        style={{
                            position: 'fixed',
                            top: coords.top,
                            bottom: coords.bottom,
                            left: coords.left,
                            minWidth: coords.width,
                        }}
                        className="glass glass-menu z-300 max-w-[calc(100vw-1rem)] overflow-hidden rounded-xl"
                    >
                    <ul
                        role="listbox"
                        style={{ maxHeight: coords.maxHeight }}
                        className="overflow-y-auto overscroll-contain p-1"
                    >
                        {options.map((opt, i) => {
                            const isSel = opt.value === value;
                            return (
                                <li
                                    key={`${opt.value}-${i}`}
                                    role="option"
                                    aria-selected={isSel}
                                    data-index={i}
                                    onMouseEnter={() => setActive(i)}
                                    onClick={() => choose(opt)}
                                    className={`flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-sm font-medium cursor-pointer ${
                                        opt.disabled ? 'opacity-40 cursor-not-allowed' : ''
                                    } ${i === active ? 'bg-emerald-500/10 dark:bg-emerald-400/10' : ''} ${
                                        isSel ? 'text-emerald-700 dark:text-emerald-300 font-semibold' : 'text-ink dark:text-slate-200'
                                    }`}
                                >
                                    {/* Options wrap: the whole name is always readable, even on a phone. */}
                                    <span className="min-w-0 flex-1 break-words">{opt.label}</span>
                                    {isSel && <CheckIcon weight="bold" className="size-3.5 shrink-0" />}
                                </li>
                            );
                        })}
                    </ul>
                    </div>,
                    document.body,
                )}
        </div>
    );
}
