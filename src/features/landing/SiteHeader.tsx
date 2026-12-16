import { Link } from 'react-router-dom';
import { Capacitor } from '@capacitor/core';
import { ArrowLeftIcon } from '@phosphor-icons/react';
import { usePreferences } from '@shared/preferences/PreferencesContext';
import { buttonClass } from '@shared/components/buttonStyles';
import { APP_NAME } from '@shared/brand';
import { TRIAL_DAYS } from '@features/billing/plans';
import { LanguageToggle, ThemeToggle } from '@features/auth/AuthShell';
import { fill, type LandingCopy } from './landingContent';
import { Brand } from './Brand';

const FOCUS = 'rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500';
const NAV_LINK = `${FOCUS} px-2.5 py-1.5 text-meta text-ink-soft transition-colors hover:text-ink dark:text-slate-400 dark:hover:text-white`;

/**
 * --- SITE HEADER ---
 * The public website's top bar, shared by the landing page and What's new
 * (/updates) so both pages have the same bar: same width, links and buttons.
 * `page="updates"` points the section links back to the landing page, marks
 * What's new as the current page and adds a back arrow.
 */
export function SiteHeader({ c, page, onBack }: { c: LandingCopy; page: 'landing' | 'updates'; onBack?: () => void }) {
    const { t } = usePreferences();
    const onLanding = page === 'landing';
    // The native apps reach What's new from the version line; no marketing links or trial button there.
    const marketing = !Capacitor.isNativePlatform();
    const links = [
        { id: 'features', label: c.nav.features },
        { id: 'pricing', label: c.nav.pricing },
        { id: 'faq', label: c.nav.faq },
    ];
    return (
        <header className="sticky top-0 z-30 pt-[calc(0.5rem+env(safe-area-inset-top,0px))] sm:pt-3">
            <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
                <div className={`glass flex h-13 items-center rounded-2xl pr-2 [--glass-bg:rgb(255_255_255/0.72)] ${onBack ? 'gap-1 pl-1.5 sm:gap-2' : 'gap-2 pl-3'}`}>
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
                    {onLanding ? (
                        <a href="#top" className={FOCUS} aria-label={APP_NAME}>
                            <Brand />
                        </a>
                    ) : (
                        // On narrow phones (≤ 400 px) the back arrow + logo + CZ/EN/SK/UA + theme +
                        // "Přihlásit se" don't fit, so the logo gives way; the arrow already leads back.
                        <Link to="/" className={`${FOCUS} ${onBack ? 'max-[400px]:hidden' : ''}`} aria-label={APP_NAME}>
                            <Brand wide={!!onBack} />
                        </Link>
                    )}
                    {/* From lg: at tablet width the section links + language switch + both CTAs
                        overflowed the bar (uk/sk labels pushed "Try free" off-screen). */}
                    {marketing && (
                        <nav aria-label={c.nav.menu} className="ml-4 hidden lg:block">
                            <ul className="flex items-center gap-1">
                                {links.map((l) => (
                                    <li key={l.id}>
                                        {onLanding ? (
                                            <a href={`#${l.id}`} className={NAV_LINK}>
                                                {l.label}
                                            </a>
                                        ) : (
                                            <Link to={{ pathname: '/', hash: `#${l.id}` }} className={NAV_LINK}>
                                                {l.label}
                                            </Link>
                                        )}
                                    </li>
                                ))}
                                <li>
                                    <Link
                                        to="/updates"
                                        aria-current={onLanding ? undefined : 'page'}
                                        className={`${NAV_LINK} aria-[current=page]:text-ink aria-[current=page]:dark:text-white`}
                                    >
                                        {t('nav.updates')}
                                    </Link>
                                </li>
                            </ul>
                        </nav>
                    )}
                    <div className="ml-auto flex items-center gap-1.5">
                        <LanguageToggle />
                        <ThemeToggle />
                        <Link to="/login" className={`${buttonClass({ variant: 'ghost', size: 'sm' })} ${FOCUS} px-2 sm:px-3`}>
                            {c.nav.signIn}
                        </Link>
                        {/* Wrapper carries the breakpoint: the link's own inline-flex would beat `hidden`. */}
                        {marketing && (
                            <div className="hidden sm:block">
                                <Link to="/signup" className={`${buttonClass({ variant: 'primary', size: 'sm' })} ${FOCUS}`}>
                                    {fill(c.hero.cta, { days: TRIAL_DAYS })}
                                </Link>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </header>
    );
}
