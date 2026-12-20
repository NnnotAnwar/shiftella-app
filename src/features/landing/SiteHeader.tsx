import { Link } from 'react-router-dom';
import { Capacitor } from '@capacitor/core';
import { ArrowLeftIcon, SignInIcon } from '@phosphor-icons/react';
import { usePreferences } from '@shared/preferences/PreferencesContext';
import { buttonClass } from '@shared/components/buttonStyles';
import { APP_NAME } from '@shared/brand';
import { TRIAL_DAYS } from '@features/billing/plans';
import { LanguageToggle, ThemeToggle } from '@features/auth/AuthShell';
import { fill, type LandingCopy } from './landingContent';
import { Brand } from './Brand';

const FOCUS = 'rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500';
const NAV_LINK = `${FOCUS} px-2.5 py-1.5 text-meta text-ink-soft transition-colors hover:text-ink dark:text-slate-400 dark:hover:text-white`;
const CHIP =
    `${FOCUS} block rounded-full! bg-white/60 px-3 py-1.5 text-meta whitespace-nowrap text-ink-soft ring-1 ring-ink/5 transition-colors hover:text-ink ` +
    'dark:bg-white/5 dark:text-slate-300 dark:ring-white/10 dark:hover:text-white';

/**
 * --- SITE HEADER ---
 * The public website's top bar, shared by the landing page, What's new
 * (/updates) and the docs (/docs) so all have the same bar: same width, links
 * and buttons. Off the landing page the section links lead back to it, the
 * current page is marked, and `onBack` adds a back arrow.
 */
export function SiteHeader({ c, page, onBack }: { c: LandingCopy; page: 'landing' | 'updates' | 'docs'; onBack?: () => void }) {
    const { t } = usePreferences();
    const onLanding = page === 'landing';
    // The native apps reach What's new from the version line; no marketing links or trial button there.
    const marketing = !Capacitor.isNativePlatform();
    // Sections of the landing page, then other pages: the docs (tools, guides,
    // app help — /docs) and What's new.
    const sections = [
        { id: 'features', label: c.nav.features },
        { id: 'law', label: c.nav.law },
        { id: 'pricing', label: c.nav.pricing },
    ];
    const navItems = (chip: boolean) => {
        const cls = chip ? CHIP : NAV_LINK;
        return (
            <>
                {sections.map((l) => (
                    <li key={l.id}>
                        {onLanding ? (
                            <a href={`#${l.id}`} className={cls}>
                                {l.label}
                            </a>
                        ) : (
                            <Link to={{ pathname: '/', hash: `#${l.id}` }} className={cls}>
                                {l.label}
                            </Link>
                        )}
                    </li>
                ))}
                <li>
                    <Link to="/docs" aria-current={page === 'docs' ? 'page' : undefined} className={`${cls} aria-[current=page]:text-ink aria-[current=page]:dark:text-white`}>
                        {c.nav.tools}
                    </Link>
                </li>
                <li>
                    <Link
                        to="/updates"
                        aria-current={page === 'updates' ? 'page' : undefined}
                        className={`${cls} aria-[current=page]:text-ink aria-[current=page]:dark:text-white`}
                    >
                        {t('nav.updates')}
                    </Link>
                </li>
            </>
        );
    };
    return (
        <>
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
                    {/* From xl: below that the links + language switch + both CTAs overflow the
                        bar (uk/sk labels); narrower screens get the chip row under the bar. */}
                    {marketing && (
                        <nav aria-label={c.nav.menu} className="ml-4 hidden xl:block">
                            <ul className="flex items-center gap-1">{navItems(false)}</ul>
                        </nav>
                    )}
                    <div className="ml-auto flex items-center gap-1.5">
                        <LanguageToggle />
                        <ThemeToggle />
                        {/* Under 380 px (iPhone SE, small Androids) the label doesn't fit next to
                            CZ/EN/SK/UA + theme: an icon, the name stays for screen readers. */}
                        <Link to="/login" aria-label={c.nav.signIn} className={`${buttonClass({ variant: 'ghost', size: 'sm' })} ${FOCUS} px-2 max-[379px]:size-9 max-[379px]:px-0 sm:px-3`}>
                            <SignInIcon weight="bold" aria-hidden="true" className="size-4.5 min-[380px]:hidden" />
                            <span className="max-[379px]:hidden">{c.nav.signIn}</span>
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
        {/* Below xl: the same links as a row of chips that scrolls sideways. Not sticky,
            so the bar stays one line tall while reading. */}
        {marketing && (
            <nav aria-label={c.nav.menu} className="mx-auto mt-2 w-full max-w-6xl overflow-x-auto px-4 [scrollbar-width:none] sm:px-6 xl:hidden">
                <ul className="flex w-max items-center gap-1.5">{navItems(true)}</ul>
            </nav>
        )}
        </>
    );
}
