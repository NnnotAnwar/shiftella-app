import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { useLocation, useNavigate } from 'react-router-dom';
import { BuildingsIcon, MagnifyingGlassIcon, MapPinIcon, SunIcon, MoonIcon, SignOutIcon, ChatCircleTextIcon, type Icon } from '@phosphor-icons/react';

import { useNavItems } from './navigation';
import { useTranslation } from '@shared/preferences/PreferencesContext';
import { useRecentLocations } from '@features/locations/useRecentLocations';
import { useBackHandler } from '@shared/hooks/useBackHandler';
import { useTheme } from '@app/providers/ThemeContext';
import { useAuthContext } from '@features/auth/AuthContext';
import { openFeedback } from '@features/feedback/feedbackSignal';
import { useOrgLabel, useOrgList } from '@features/orgView/useOrgList';
import { useSwitchOrg } from '@features/orgView/useSwitchOrg';
import { fold } from '@features/help/helpLogic';

/**
 * --- COMMAND PALETTE (⌘K / Ctrl+K) ---
 * A single search surface to jump anywhere: pages (the shared nav config) and
 * locations (select / switch your post), and — for the Superadmin only —
 * organizations to work in. Keyboard-driven — ↑ ↓ to move, Enter to
 * run, Esc to close — and scales no matter how many destinations exist.
 */

interface LocationLike {
    id: string;
    name: string;
    archived_at?: string | null;
}

interface CmdItem {
    key: string;
    label: string;
    icon: Icon;
    run: () => void;
}

interface CommandPaletteProps {
    open: boolean;
    onClose: () => void;
    locations: LocationLike[];
    selectedLocationId: string | null;
    onSelectLocation: (id: string) => void;
}

export function CommandPalette({ open, onClose, locations, selectedLocationId, onSelectLocation }: CommandPaletteProps) {
    const t = useTranslation();
    const navigate = useNavigate();
    const { pathname } = useLocation();
    const navItems = useNavItems();
    const { resolvedTheme, setTheme } = useTheme();
    const { logout, user } = useAuthContext();
    // Empty for everyone but the Superadmin (and the server refuses the list too).
    const { orgs } = useOrgList();
    const orgLabel = useOrgLabel();
    const { switchTo } = useSwitchOrg();

    // Picking a location is only allowed on the dashboard.
    const locationsEnabled = pathname === '/';
    const { recentIds, recordPick } = useRecentLocations();

    const [query, setQuery] = useState('');
    const [active, setActive] = useState(0);
    const inputRef = useRef<HTMLInputElement>(null);
    const listRef = useRef<HTMLDivElement>(null);

    // Hardware back closes the palette before navigating.
    useBackHandler(open, onClose);

    // Diacritics-insensitive: "smeny" finds "Směny", "kavarna" finds "Kavárna".
    const q = fold(query);

    const pages: CmdItem[] = useMemo(
        () =>
            navItems
                .filter((i) => fold(i.label).includes(q))
                .map((i) => ({
                    key: `p:${i.id}`,
                    label: i.label,
                    icon: i.icon,
                    run: () => {
                        navigate(i.route);
                        onClose();
                    },
                })),
        [navItems, q, navigate, onClose],
    );

    const locationItems: CmdItem[] = useMemo(() => {
        if (!locationsEnabled) return [];
        const available = locations.filter((l) => !l.archived_at || l.id === selectedLocationId);
        const byId = new Map(available.map((l) => [l.id, l]));
        // Recent-first when not searching; plain filtered list while typing.
        const recent = q ? [] : recentIds.map((id) => byId.get(id)).filter((l): l is LocationLike => !!l);
        const recentSet = new Set(recent.map((l) => l.id));
        const rest = available.filter((l) => fold(l.name).includes(q) && !recentSet.has(l.id));
        return [...recent, ...rest].map((l) => ({
            key: `l:${l.id}`,
            label: l.name,
            icon: MapPinIcon,
            run: () => {
                recordPick(l.id);
                onSelectLocation(l.id);
                onClose();
            },
        }));
    }, [locationsEnabled, locations, selectedLocationId, recentIds, q, recordPick, onSelectLocation, onClose]);

    // Superadmin: jump into another organization from anywhere.
    const orgItems: CmdItem[] = useMemo(() => {
        const others = orgs.filter((o) => o.id !== user?.organization_id);
        const hits = q ? others.filter((o) => fold(`${o.name} ${o.contact ?? ''}`).includes(q)) : others;
        return hits.slice(0, q ? 10 : 5).map((o) => ({
            key: `o:${o.id}`,
            label: orgLabel(o),
            icon: BuildingsIcon,
            run: () => {
                onClose();
                void switchTo(o.id);
            },
        }));
    }, [orgs, user?.organization_id, q, orgLabel, onClose, switchTo]);

    // Global quick actions — available anywhere, filtered by the query.
    const actions: CmdItem[] = useMemo(() => {
        const all: CmdItem[] = [
            {
                key: 'a:theme',
                label: t('cmd.toggleTheme'),
                icon: resolvedTheme === 'dark' ? SunIcon : MoonIcon,
                run: () => {
                    setTheme(resolvedTheme === 'dark' ? 'light' : 'dark');
                    onClose();
                },
            },
            {
                key: 'a:feedback',
                label: t('feedback.open'),
                icon: ChatCircleTextIcon,
                run: () => {
                    onClose();
                    openFeedback();
                },
            },
            {
                key: 'a:logout',
                label: t('nav.logout'),
                icon: SignOutIcon,
                run: () => {
                    onClose();
                    logout();
                },
            },
        ];
        return all.filter((a) => fold(a.label).includes(q));
    }, [t, resolvedTheme, setTheme, logout, onClose, q]);

    const groups = useMemo(
        () =>
            [
                { label: t('cmd.pages'), items: pages },
                { label: t('cmd.locations'), items: locationItems },
                { label: t('cmd.organizations'), items: orgItems },
                { label: t('cmd.actions'), items: actions },
            ].filter((g) => g.items.length > 0),
        [pages, locationItems, orgItems, actions, t],
    );

    const flat = useMemo(() => groups.flatMap((g) => g.items), [groups]);

    // Reset query/selection when the palette opens — done during render via the
    // "adjust state on prop change" pattern, to avoid setState-in-effect.
    const [prevOpen, setPrevOpen] = useState(open);
    if (open !== prevOpen) {
        setPrevOpen(open);
        if (open) {
            setQuery('');
            setActive(0);
        }
    }

    // Focus the input on open (DOM-only side effect).
    useEffect(() => {
        if (!open) return;
        const id = window.setTimeout(() => inputRef.current?.focus(), 20);
        return () => window.clearTimeout(id);
    }, [open]);

    // Keyboard navigation while open.
    useEffect(() => {
        if (!open) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                e.preventDefault();
                onClose();
            } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActive((a) => Math.min(a + 1, flat.length - 1));
            } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActive((a) => Math.max(a - 1, 0));
            } else if (e.key === 'Enter') {
                e.preventDefault();
                flat[active]?.run();
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [open, flat, active, onClose]);

    // Keep the active row in view.
    useEffect(() => {
        if (!open) return;
        listRef.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' });
    }, [active, open]);

    let runningIndex = -1;

    // AnimatePresence inside the portal, so closing fades out instead of popping.
    return createPortal(
        <AnimatePresence>
            {open && (
                <div key="palette" className="fixed inset-0 z-120 flex items-start justify-center p-4 pt-[16vh]">
                    <motion.div
                        className="absolute inset-0 bg-black/40 backdrop-blur-sm"
                        onClick={onClose}
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.15 }}
                    />
                    <motion.div
                        initial={{ opacity: 0, y: -8, scale: 0.98 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: -4, scale: 0.98, transition: { duration: 0.12, ease: 'easeIn' } }}
                        transition={{ duration: 0.14, ease: 'easeOut' }}
                        role="dialog"
                        aria-modal="true"
                        className="glass glass-menu relative w-full max-w-lg max-h-[68vh] flex flex-col rounded-2xl overflow-hidden"
                    >
                        {/* Search */}
                        <div className="flex items-center gap-2.5 px-4 border-b border-gray-100 dark:border-white/10">
                            <MagnifyingGlassIcon weight="bold" className="w-4 h-4 text-gray-400 shrink-0" />
                            <input
                                ref={inputRef}
                                value={query}
                                onChange={(e) => {
                                    setQuery(e.target.value);
                                    setActive(0);
                                }}
                                placeholder={t('cmd.placeholder')}
                                className="flex-1 bg-transparent py-3.5 text-body text-gray-900 dark:text-white outline-none placeholder:text-gray-400"
                            />
                        </div>

                        {/* Results */}
                        <div ref={listRef} className="flex-1 min-h-0 overflow-y-auto emerald-scrollbar p-2">
                            {flat.length === 0 ? (
                                <div className="py-10 text-center text-small text-gray-400">{t('cmd.empty')}</div>
                            ) : (
                                groups.map((group) => (
                                    <div key={group.label} className="mb-1.5 last:mb-0">
                                        <div className="uppercase text-micro text-gray-400 dark:text-slate-500 px-2.5 py-1">
                                            {group.label}
                                        </div>
                                        {group.items.map((item) => {
                                            runningIndex += 1;
                                            const idx = runningIndex;
                                            const isActive = idx === active;
                                            return (
                                                <button
                                                    key={item.key}
                                                    data-active={isActive}
                                                    onMouseMove={() => setActive(idx)}
                                                    onClick={item.run}
                                                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-sm text-left transition-colors ${
                                                        isActive
                                                            ? 'bg-emerald-500 text-white'
                                                            : 'text-gray-700 dark:text-slate-200 hover:bg-gray-100 dark:hover:bg-white/5'
                                                    }`}
                                                >
                                                    <item.icon
                                                        weight={isActive ? 'fill' : 'regular'}
                                                        className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : 'text-emerald-600 dark:text-emerald-400'}`}
                                                    />
                                                    <span className="flex-1 truncate">{item.label}</span>
                                                </button>
                                            );
                                        })}
                                    </div>
                                ))
                            )}
                        </div>

                        {/* Keyboard hints — pointless on a touch screen, so hidden there. */}
                        <div className="flex items-center gap-3 px-4 py-2 border-t border-gray-100 dark:border-white/10 text-micro text-gray-400 normal-case tracking-normal pointer-coarse:hidden">
                            <span><kbd className="font-sans">↑↓</kbd> {t('cmd.hintMove')}</span>
                            <span><kbd className="font-sans">↵</kbd> {t('cmd.hintOpen')}</span>
                            <span><kbd className="font-sans">esc</kbd> {t('cmd.hintClose')}</span>
                        </div>
                    </motion.div>
                </div>
            )}
        </AnimatePresence>,
        document.body,
    );
}
