import { useEffect } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeftIcon } from '@phosphor-icons/react';
import { APP_NAME } from '@shared/brand';
import { buttonClass } from '@shared/components/buttonStyles';
import { PageLoader } from '@shared/components/PageLoader';
import { usePreferences } from '@shared/preferences/PreferencesContext';
import { useAuthContext } from '@features/auth/AuthContext';
import { LanguageToggle, ThemeToggle } from '@features/auth/AuthShell';
import { Brand } from '@features/landing/Brand';
import { UpdatesFeed } from './UpdatesFeed';

const FOCUS = 'rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500';

/** Per-language <title> + meta description while the page is on screen. */
function useDocumentMeta(title: string, description: string) {
    useEffect(() => {
        const meta = document.querySelector<HTMLMetaElement>('meta[name="description"]');
        const prev = { title: document.title, description: meta?.content };
        document.title = title;
        if (meta) meta.content = description;
        return () => {
            document.title = prev.title;
            if (meta && prev.description !== undefined) meta.content = prev.description;
        };
    }, [title, description]);
}

/**
 * --- WHAT'S NEW (/updates, public) ---
 * The changelog for visitors and anyone curious, linked from the landing page
 * header and footer. Signed-in users are sent to the same posts inside the app
 * (Announcements › What's new), keeping a #v1-16-1 anchor.
 */
export function UpdatesPage() {
    const { user, isAuthChecking } = useAuthContext();
    const { hash, key } = useLocation();
    const navigate = useNavigate();
    const { t } = usePreferences();
    useDocumentMeta(`${t('nav.updates')} · ${APP_NAME}`, t('updates.description'));

    if (isAuthChecking) return <PageLoader />;
    if (user) return <Navigate to={`/announcements?tab=updates${hash}`} replace />;

    // Back where the visitor came from; opened directly (no history in this tab) → the landing page.
    const goBack = () => (key !== 'default' ? navigate(-1) : navigate('/'));

    return (
        <div className="relative min-h-dvh overflow-x-clip">
            <div aria-hidden="true" className="pointer-events-none absolute -top-32 -left-24 size-96 rounded-full bg-emerald-500/15 blur-3xl" />

            <header className="sticky top-0 z-30 pt-[calc(0.5rem+env(safe-area-inset-top,0px))] sm:pt-3">
                <div className="mx-auto w-full max-w-3xl px-4 sm:px-6">
                    <div className="glass flex h-13 items-center gap-1 rounded-2xl pr-2 pl-1.5 [--glass-bg:rgb(255_255_255/0.72)]">
                        <button
                            type="button"
                            onClick={goBack}
                            aria-label={t('common.back')}
                            className={`${FOCUS} grid size-9 place-items-center text-ink-soft transition-colors hover:bg-ink/5 hover:text-ink active:scale-95 dark:text-slate-300 dark:hover:bg-white/5 dark:hover:text-white`}
                        >
                            <ArrowLeftIcon weight="bold" className="size-5" />
                        </button>
                        <Link to="/" className={FOCUS} aria-label={APP_NAME}>
                            <Brand />
                        </Link>
                        <div className="ml-auto flex items-center gap-1.5">
                            <LanguageToggle />
                            <ThemeToggle />
                            <Link to="/login" className={`${buttonClass({ variant: 'ghost', size: 'sm' })} ${FOCUS} px-2 sm:px-3`}>
                                {t('auth.signIn')}
                            </Link>
                        </div>
                    </div>
                </div>
            </header>

            <main className="relative mx-auto w-full max-w-3xl px-4 pt-8 pb-[calc(2.5rem+env(safe-area-inset-bottom,0px))] sm:px-6">
                <p className="text-eyebrow text-emerald-600 dark:text-emerald-300">{t('updates.eyebrow')}</p>
                <h1 className="mt-1.5 text-greeting text-pretty text-ink dark:text-white">{t('nav.updates')}</h1>
                <p className="mt-1 mb-5 text-meta text-ink-soft dark:text-slate-400">{t('updates.description')}</p>
                <UpdatesFeed />
            </main>
        </div>
    );
}
