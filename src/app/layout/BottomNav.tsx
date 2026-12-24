import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { motion, AnimatePresence, useReducedMotion, type Variants } from 'framer-motion';
import {
    DotsThreeOutlineIcon,
    XIcon,
    SignOutIcon,
    CaretRightIcon,
} from '@phosphor-icons/react';
import { useAuthContext } from '@features/auth/AuthContext';
import { openFeedback } from '@features/feedback/feedbackSignal';
import { useTheme } from '@app/providers/ThemeContext';
import { usePreferences } from '@shared/preferences/PreferencesContext';
import { getFullInitials } from '@shared/utils/getInitials';
import { AvatarPhoto } from '@shared/avatars/AvatarPhoto';
import { useBackHandler } from '@shared/hooks/useBackHandler';
import { useNavItems, NAV_SECTIONS, SECTION_LABEL_KEYS } from '../navigation';
import { LanguagePicker } from '@shared/components/LanguagePicker';
import { NAV_PILL_CLASS, NAV_PILL_DOT } from '@features/billing/navPill';
import { APP_NAME } from '@shared/brand';

/**
 * --- BOTTOM NAVIGATION (mobile) ---
 * Persistent native-style tab bar (hidden on md+). Primary destinations live in
 * the bar; secondary ones (Settings, and Requests for admins) are tucked into a
 * "More" sheet that slides in above — but never covers — the bar. Both sets come
 * from the shared `useNavItems` config, so they can't drift from the sidebar.
 */

// The sheet slides in from the right as one opaque layer. `transform`, not `x`:
// framer hands the whole string to the browser, which moves the sheet on its own.
// With `x`, a fade and five staggered blocks, an iPhone stopped half-way for seconds.
const sheetVariants: Variants = {
    closed: { transform: 'translateX(100%)', transition: { duration: 0.2, ease: [0.4, 0, 0.6, 1] } },
    open: { transform: 'translateX(0%)', transition: { duration: 0.32, ease: [0.32, 0.72, 0, 1] }, transitionEnd: { transform: 'none' } },
};
const STILL: Variants = { closed: { opacity: 0, transition: { duration: 0 } }, open: { opacity: 1, transition: { duration: 0 } } };

/** Compact iOS-style segmented control for the More sheet's quick preferences. */
function MiniSegmented<T extends string>({
    value,
    onChange,
    options,
}: {
    value: T;
    onChange: (value: T) => void;
    options: { value: T; label: string }[];
}) {
    return (
        <div className="segmented flex w-full">
            {options.map((o) => {
                const active = o.value === value;
                return (
                    <button
                        key={o.value}
                        onClick={() => onChange(o.value)}
                        aria-pressed={active}
                        className={`flex-1 px-2 py-1.5 rounded-[9px] text-small-strong transition-colors ${
                            active
                                ? 'segment-active text-ink dark:text-white'
                                : 'text-gray-500 dark:text-gray-400'
                        }`}
                    >
                        {o.label}
                    </button>
                );
            })}
        </div>
    );
}

export function BottomNav() {
    const { user, logout } = useAuthContext();
    const { theme, setTheme } = useTheme();
    const { pathname } = useLocation();
    const [menuOpen, setMenuOpen] = useState(false);
    const still = useReducedMotion();

    const fullName =
        user && (user.first_name || user.last_name)
            ? `${user.first_name ?? ''} ${user.last_name ?? ''}`.trim()
            : user?.username ?? '';

    const { t } = usePreferences();
    const navItems = useNavItems();

    // Primary bar destinations vs. those tucked into the "More" sheet — both
    // derived from the shared nav config (single source of truth with Sidebar).
    const items = navItems.filter((i) => i.mobileSlot !== null).sort((a, b) => a.mobileSlot! - b.mobileSlot!);
    const moreItems = navItems.filter((i) => i.mobileSlot === null);

    // When the sheet is open only "More" is lit; otherwise it's lit on its routes.
    const moreActive = menuOpen || moreItems.some((i) => i.route === pathname);
    const moreBadge = moreItems.reduce((sum, i) => sum + i.badgeCount, 0);
    // A sheet item that needs attention (e.g. a failed payment) dots the More tab.
    const urgentPill = moreItems.find((i) => i.pill?.urgent)?.pill ?? null;
    const moreDot = urgentPill ? NAV_PILL_DOT[urgentPill.tone] : null;

    // Hardware back / Esc closes the sheet instead of navigating.
    useBackHandler(menuOpen, () => setMenuOpen(false));

    // Lock body scroll while the sheet is open.
    useEffect(() => {
        document.body.style.overflow = menuOpen ? 'hidden' : 'unset';
        return () => {
            document.body.style.overflow = 'unset';
        };
    }, [menuOpen]);

    return (
        <>
            {/* FULL-SCREEN "MORE" SHEET — slides in above the bar (never over it). It has the page's own
                canvas, not frost: nothing may show through it, blur or no blur. */}
            <AnimatePresence>
                {menuOpen && (
                    <motion.div
                        variants={still ? STILL : sheetVariants}
                        initial="closed"
                        animate="open"
                        exit="closed"
                        className="md:hidden fixed inset-x-0 top-0 z-60 bottom-[calc(3.5rem+env(safe-area-inset-bottom,0px))] flex flex-col bg-linear-to-br from-(--grad-from) via-(--grad-via) to-(--grad-to) pt-[env(safe-area-inset-top,0px)]"
                    >
                        {/* Header — just "Menu", no logo */}
                        <div className="flex justify-between items-center px-5 h-14 shrink-0 border-b border-gray-200/70 dark:border-white/5">
                            <h2 className="text-title text-gray-900 dark:text-white">{t('nav.menu')}</h2>
                            <button
                                onClick={() => setMenuOpen(false)}
                                aria-label={t('nav.closeMenu')}
                                className="-mr-2 p-2 rounded-xl text-gray-500 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-white/5 active:scale-90 transition-all"
                            >
                                <XIcon weight="bold" className="w-6 h-6" />
                            </button>
                        </div>

                        <div className="flex-1 overflow-y-auto p-4 space-y-4">
                            {/* Profile */}
                            {user && (
                                <div>
                                    <Link
                                        to="/profile"
                                        onClick={() => setMenuOpen(false)}
                                        className="flex items-center gap-3 p-4 rounded-2xl bg-white/70 dark:bg-white/5 border-2 border-gray-200 dark:border-white/20 hover:bg-gray-100 dark:hover:bg-white/10 transition-colors"
                                    >
                                        <div className="w-14 h-14 rounded-full bg-emerald-100 dark:bg-emerald-900/40 border-2 border-white dark:border-white/10 ring-1 ring-white/60 dark:ring-white/20 shadow-md flex items-center justify-center text-emerald-700 dark:text-emerald-400 text-title shrink-0 overflow-hidden">
                                            <AvatarPhoto userId={user.id}>{getFullInitials(user.first_name, user.last_name)}</AvatarPhoto>
                                        </div>
                                        <div className="min-w-0">
                                            <p className="text-body-strong text-gray-900 dark:text-white truncate">{fullName}</p>
                                            <p className="text-caption text-gray-500 dark:text-gray-400 truncate">{user.email}</p>
                                            <p className="text-micro text-emerald-600 dark:text-emerald-400 truncate normal-case">@{user.username}</p>
                                        </div>
                                    </Link>
                                </div>
                            )}

                            {/* NAVIGATION — grouped into Manage / System (matches the sidebar) */}
                            {NAV_SECTIONS.map((section) => {
                                const sectionItems = moreItems.filter((i) => i.section === section);
                                if (sectionItems.length === 0) return null;
                                return (
                                    <div key={section} className="space-y-1.5">
                                        <p className="px-1 text-micro text-gray-400 dark:text-gray-500">{t(SECTION_LABEL_KEYS[section])}</p>
                                        <div className="rounded-2xl bg-white/70 dark:bg-white/5 border border-gray-100 dark:border-white/5 overflow-hidden">
                                            {sectionItems.map((item, i) => (
                                                <Link
                                                    key={item.route}
                                                    to={item.route}
                                                    onClick={() => setMenuOpen(false)}
                                                    className={`flex items-center gap-3 p-4 hover:bg-gray-100 dark:hover:bg-white/5 transition-colors ${i > 0 ? 'border-t border-gray-100 dark:border-white/5' : ''}`}
                                                >
                                                    <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                                                        <item.icon weight="bold" className="w-4 h-4" />
                                                    </div>
                                                    <span className="flex-1 text-body-strong text-gray-900 dark:text-white">{item.label}</span>
                                                    {item.pill && (
                                                        <span className={`shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-caption font-semibold ${NAV_PILL_CLASS[item.pill.tone]}`}>
                                                            {item.pill.text}
                                                        </span>
                                                    )}
                                                    {item.badgeCount > 0 && (
                                                        <span className="min-w-5 h-5 px-1.5 rounded-full bg-emerald-600 text-white text-micro flex items-center justify-center">{item.badgeCount}</span>
                                                    )}
                                                    <CaretRightIcon weight="bold" className="w-4 h-4 text-gray-400" />
                                                </Link>
                                            ))}
                                        </div>
                                    </div>
                                );
                            })}

                            {/* APPEARANCE — quick theme + language (full options live in Settings) */}
                            <div className="space-y-1.5">
                                <p className="px-1 text-micro text-gray-400 dark:text-gray-500">{t('settings.appearance')}</p>
                                <div className="rounded-2xl bg-white/70 dark:bg-white/5 border border-gray-100 dark:border-white/5 p-4 space-y-3">
                                    <div>
                                        <p className="text-small-strong text-gray-600 dark:text-gray-300 mb-1.5">{t('settings.theme')}</p>
                                        <MiniSegmented
                                            value={theme}
                                            onChange={setTheme}
                                            options={[
                                                { value: 'system', label: t('settings.theme.system') },
                                                { value: 'light', label: t('settings.theme.light') },
                                                { value: 'dark', label: t('settings.theme.dark') },
                                            ]}
                                        />
                                    </div>
                                    <div>
                                        <p className="text-small-strong text-gray-600 dark:text-gray-300 mb-1.5">{t('settings.language')}</p>
                                        <LanguagePicker />
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Pinned logout */}
                        <div className="shrink-0 p-4 border-t border-gray-200/70 dark:border-white/5">
                            <button
                                onClick={logout}
                                className="flex w-full items-center justify-center gap-2 py-3.5 rounded-2xl text-body-strong text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-900/10 border border-red-100 dark:border-red-900/20 hover:bg-red-100 dark:hover:bg-red-900/20 active:scale-[0.99] transition-all"
                            >
                                <SignOutIcon weight="bold" className="w-5 h-5" />
                                {t('nav.logout')}
                            </button>
                            <p className="mt-2 text-center text-micro normal-case tracking-normal text-gray-400 dark:text-gray-500">
                                <Link
                                    to="/announcements?tab=updates"
                                    onClick={() => setMenuOpen(false)}
                                    className="underline-offset-2 hover:text-ink-soft hover:underline dark:hover:text-slate-300"
                                >
                                    {APP_NAME} v{__APP_VERSION__}
                                </Link>{' '}
                                ·{' '}
                                <button
                                    type="button"
                                    onClick={() => {
                                        setMenuOpen(false);
                                        openFeedback();
                                    }}
                                    className="font-semibold text-emerald-700 underline-offset-2 hover:underline dark:text-emerald-300"
                                >
                                    {t('feedback.open')}
                                </button>
                            </p>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* BOTTOM BAR */}
            <nav
                aria-label={t('nav.primary')}
                data-frosted-bar
                className="md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-white/70 bg-white/75 backdrop-blur-xl dark:border-white/5 dark:bg-slate-950/75 pb-[env(safe-area-inset-bottom)]"
            >
                {/* On narrow phones a tab is as wide as its label needs, so no word breaks. */}
                <div className="glide flex items-stretch justify-around h-14 [--chip:color-mix(in_srgb,var(--color-emerald-500)_15%,transparent)] [--chip-radius:999px] [--chip-shadow:none]">
                    {items.map((item) => {
                        // While the sheet is open, the bar shows nothing as active
                        // (only "More" is lit) — fixes the double-highlight.
                        const active = !menuOpen && item.route === pathname;
                        return (
                            <Link
                                key={item.route}
                                to={item.route}
                                onClick={() => setMenuOpen(false)}
                                aria-current={active ? 'page' : undefined}
                                className={`flex flex-col items-center justify-center gap-0.5 flex-auto min-[400px]:flex-1 active:scale-95 transition-transform ${
                                    active ? 'text-emerald-600 dark:text-emerald-300' : 'text-ink-soft dark:text-slate-500'
                                }`}
                            >
                                {/* Active capsule echoes the desktop sidebar's selected row. */}
                                <span className={`flex h-7 w-12 items-center justify-center rounded-full transition-colors ${active ? 'glide-active bg-emerald-500/15' : ''}`}>
                                    <item.icon weight={active ? 'fill' : 'regular'} className="size-5" />
                                </span>
                                <span className={`px-0.5 text-caption leading-tight whitespace-nowrap ${active ? 'font-semibold' : ''}`}>{item.shortLabel}</span>
                            </Link>
                        );
                    })}

                    {/* MORE — toggles the sheet. */}
                    <button
                        onClick={() => setMenuOpen((v) => !v)}
                        aria-expanded={menuOpen}
                        aria-label={t('nav.more')}
                        className={`relative flex flex-col items-center justify-center gap-0.5 flex-auto min-[400px]:flex-1 active:scale-95 transition-transform ${
                            moreActive ? 'text-emerald-600 dark:text-emerald-300' : 'text-ink-soft dark:text-slate-500'
                        }`}
                    >
                        {/* Icon + badge share a relative wrapper, so the badge pins to
                            the icon's corner instead of a fragile 50%-based offset. */}
                        <span className={`relative flex h-7 w-12 items-center justify-center rounded-full transition-colors ${moreActive ? 'glide-active bg-emerald-500/15' : ''}`}>
                            <DotsThreeOutlineIcon weight={moreActive ? 'fill' : 'regular'} className="size-5" />
                            {!menuOpen && moreBadge > 0 && (
                                // Starts just right of the icon's centre and sits above it, so it
                                // never hides the last of the three dots.
                                <span className="absolute -top-1.5 left-[calc(50%+4px)] min-w-4 h-4 px-1 rounded-full bg-emerald-600 text-white text-[10px] font-bold flex items-center justify-center ring-2 ring-white dark:ring-slate-950">
                                    {moreBadge}
                                </span>
                            )}
                            {!menuOpen && moreBadge === 0 && moreDot && (
                                <span className={`absolute top-0.5 right-3 size-2 rounded-full ring-2 ring-white dark:ring-slate-950 ${moreDot}`} />
                            )}
                        </span>
                        <span className={`text-caption ${moreActive ? 'font-semibold' : ''}`}>{t('nav.more')}</span>
                    </button>
                </div>
            </nav>
        </>
    );
}
