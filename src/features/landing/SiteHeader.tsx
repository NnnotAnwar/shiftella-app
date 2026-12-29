import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Capacitor } from '@capacitor/core';
import {
    ArrowLeftIcon,
    BookOpenTextIcon,
    GridFourIcon,
    ListIcon,
    PlayCircleIcon,
    ScalesIcon,
    SparkleIcon,
    TagIcon,
    XIcon,
    type Icon,
} from '@phosphor-icons/react';
import { usePreferences } from '@shared/preferences/PreferencesContext';
import { buttonClass } from '@shared/components/buttonStyles';
import { useBackHandler } from '@shared/hooks/useBackHandler';
import { DEMO_PATH } from '@shared/demoBuild';
import { APP_NAME } from '@shared/brand';
import { TRIAL_DAYS } from '@features/billing/plans';
import { LanguageToggle, ThemeToggle } from '@features/auth/AuthShell';
import { fill, type LandingCopy } from './landingContent';
import { Brand } from './Brand';

const FOCUS = 'rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500';
// inline-block: a long Ukrainian label breaks into two centred lines, still inside the bar.
const NAV_LINK = `${FOCUS} inline-block px-2.5 py-1 text-center text-meta leading-tight text-ink-soft transition-colors hover:text-ink aria-[current=page]:text-ink dark:text-slate-400 dark:hover:text-white dark:aria-[current=page]:text-white`;
const MENU_LINK =
    `${FOCUS} flex min-h-11 items-center gap-3 rounded-xl! px-3 text-sm font-semibold text-ink transition-colors hover:bg-ink/4 active:bg-ink/6 ` +
    'aria-[current=page]:bg-emerald-500/10 aria-[current=page]:text-emerald-800 dark:text-white dark:hover:bg-white/5 dark:active:bg-white/8 dark:aria-[current=page]:text-emerald-200';

type Page = 'landing' | 'updates' | 'docs';
interface NavItem {
    label: string;
    icon: Icon;
    /** A section of the landing page. */
    section?: string;
    /** Another page of the site. */
    to?: string;
    page?: Page;
}

/** One link of the bar or the menu; off the landing page a section link leads back to it. */
function SiteLink({ item, page, className, onClick, withIcon }: { item: NavItem; page: Page; className: string; onClick?: () => void; withIcon?: boolean }) {
    const Glyph = item.icon;
    const body = (
        <>
            {withIcon && <Glyph weight="duotone" aria-hidden="true" className="size-5 shrink-0 text-emerald-600 dark:text-emerald-400" />}
            {item.label}
        </>
    );
    if (item.section && page === 'landing') {
        return (
            <a href={`#${item.section}`} onClick={onClick} className={className}>
                {body}
            </a>
        );
    }
    return (
        <Link
            to={item.section ? { pathname: '/', hash: `#${item.section}` } : item.to!}
            aria-current={item.page === page ? 'page' : undefined}
            onClick={onClick}
            className={className}
        >
            {body}
        </Link>
    );
}

/**
 * --- SITE HEADER ---
 * The public website's top bar, shared by the landing page, What's new
 * (/updates) and the docs (/docs) so all have the same bar: same width, links
 * and buttons. From xl the links sit in the bar; below that one menu button
 * opens them all as a list, with the language and theme switches (in the bar
 * from lg), so nothing scrolls sideways or hides past the edge. `onBack` adds a
 * back arrow.
 */
export function SiteHeader({ c, page, onBack }: { c: LandingCopy; page: Page; onBack?: () => void }) {
    const { t } = usePreferences();
    const [open, setOpen] = useState(false);
    const menuButton = useRef<HTMLButtonElement>(null);
    // The native apps reach What's new from the version line; no marketing links or trial button there.
    const marketing = !Capacitor.isNativePlatform();
    const close = () => setOpen(false);
    useBackHandler(open, close);

    // Sections of the landing page, then other pages: the docs (tools, guides,
    // app help — /docs) and What's new.
    const items: NavItem[] = [
        { section: 'features', label: c.nav.features, icon: GridFourIcon },
        { section: 'law', label: c.nav.law, icon: ScalesIcon },
        { section: 'pricing', label: c.nav.pricing, icon: TagIcon },
        { to: '/docs', page: 'docs', label: c.nav.tools, icon: BookOpenTextIcon },
        { to: '/updates', page: 'updates', label: t('nav.updates'), icon: SparkleIcon },
    ];
    const cta = fill(c.hero.cta, { days: TRIAL_DAYS });
    // In the native apps there is no menu, so the switches stay in the bar.
    const switches = marketing ? 'hidden items-center gap-1.5 lg:flex' : 'flex items-center gap-1.5';

    return (
        <>
            {open && (
                // A tap anywhere outside closes the menu. Keyboard users have Escape and the button.
                <div aria-hidden="true" data-testid="site-menu-backdrop" onClick={close} className="fixed inset-0 z-20 touch-none bg-ink/25 transition-opacity duration-200 xl:hidden dark:bg-black/50 starting:opacity-0" />
            )}
            <header
                className="site-header sticky top-0 z-30 pt-[calc(0.5rem+env(safe-area-inset-top,0px))] sm:pt-3"
                onKeyDown={(e) => {
                    if (e.key !== 'Escape' || !open) return;
                    close();
                    menuButton.current?.focus();
                }}
            >
                <div className="relative mx-auto w-full max-w-6xl px-4 sm:px-6">
                    <div className={`glass glass-menu flex h-13 items-center rounded-2xl pr-2 [--glass-shadow:var(--shadow-glass)]! ${onBack ? 'gap-1 pl-1.5 sm:gap-2' : 'gap-2 pl-3'}`}>
                        {onBack && (
                            <button
                                type="button"
                                onClick={onBack}
                                aria-label={t('common.back')}
                                className={`${FOCUS} text-ink-soft hover:bg-ink/5 hover:text-ink grid size-9 shrink-0 place-items-center transition-colors active:scale-95 dark:text-slate-300 dark:hover:bg-white/5 dark:hover:text-white`}
                            >
                                <ArrowLeftIcon weight="bold" className="size-5" />
                            </button>
                        )}
                        {page === 'landing' ? (
                            <a href="#top" onClick={close} className={FOCUS} aria-label={APP_NAME}>
                                <Brand />
                            </a>
                        ) : (
                            <Link to="/" className={FOCUS} aria-label={APP_NAME}>
                                <Brand wide={!!onBack} />
                            </Link>
                        )}
                        {marketing && (
                            <nav aria-label={c.nav.menu} className="ml-4 hidden xl:block">
                                <ul className="flex items-center gap-1">
                                    {items.map((item) => (
                                        <li key={item.label}>
                                            <SiteLink item={item} page={page} className={NAV_LINK} />
                                        </li>
                                    ))}
                                </ul>
                            </nav>
                        )}
                        <div className="ml-auto flex items-center gap-1.5">
                            <div className={switches}>
                                <LanguageToggle />
                                <ThemeToggle />
                            </div>
                            <Link to="/login" className={`${buttonClass({ variant: 'ghost', size: 'sm' })} ${FOCUS} px-2 sm:px-3`}>
                                {c.nav.signIn}
                            </Link>
                            {/* Wrapper carries the breakpoint: the link's own inline-flex would beat `hidden`. */}
                            {marketing && (
                                <div className="hidden sm:block">
                                    <Link to="/signup" className={`${buttonClass({ variant: 'primary', size: 'sm' })} ${FOCUS}`}>
                                        {cta}
                                    </Link>
                                </div>
                            )}
                            {marketing && (
                                <button
                                    ref={menuButton}
                                    type="button"
                                    aria-expanded={open}
                                    aria-controls="site-menu"
                                    aria-label={t('nav.menu')}
                                    onClick={() => setOpen((o) => !o)}
                                    className={`${FOCUS} grid size-10 shrink-0 place-items-center rounded-xl! bg-ink/5 text-ink transition-colors hover:bg-ink/8 active:scale-95 xl:hidden dark:bg-white/8 dark:text-white dark:hover:bg-white/12`}
                                >
                                    {open ? <XIcon weight="bold" aria-hidden="true" className="size-5" /> : <ListIcon weight="bold" aria-hidden="true" className="size-5" />}
                                </button>
                            )}
                        </div>
                    </div>

                    {marketing && open && (
                        <div
                            id="site-menu"
                            className="glass glass-menu absolute! top-full right-4 left-4 mt-2 max-h-[calc(100dvh-5.5rem-env(safe-area-inset-top,0px))] origin-top-right overflow-y-auto overscroll-contain rounded-2xl p-2 transition duration-200 sm:right-6 sm:left-auto sm:w-80 xl:hidden starting:-translate-y-2 starting:opacity-0"
                        >
                            <nav aria-label={c.nav.menu}>
                                <ul>
                                    {items.map((item) => (
                                        <li key={item.label}>
                                            <SiteLink item={item} page={page} className={MENU_LINK} onClick={close} withIcon />
                                        </li>
                                    ))}
                                    <li>
                                        <a href={DEMO_PATH} className={MENU_LINK}>
                                            <PlayCircleIcon weight="duotone" aria-hidden="true" className="size-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                                            {c.hero.demo}
                                        </a>
                                    </li>
                                </ul>
                            </nav>
                            <div className="mt-2 flex items-center justify-between gap-2 border-t border-ink/8 px-1 pt-3 pb-1 lg:hidden dark:border-white/8">
                                <LanguageToggle />
                                <ThemeToggle />
                            </div>
                            <Link to="/signup" onClick={close} className={`${buttonClass({ variant: 'primary', size: 'md', fullWidth: true })} ${FOCUS} mt-2 sm:hidden`}>
                                {cta}
                            </Link>
                        </div>
                    )}
                </div>
            </header>
        </>
    );
}
