import { useEffect } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { APP_NAME } from '@shared/brand';
import { PageLoader } from '@shared/components/PageLoader';
import { usePreferences } from '@shared/preferences/PreferencesContext';
import { useAuthContext } from '@features/auth/AuthContext';
import { useFreeBeta } from '@features/billing/useBilling';
import { LANDING, withFreeBeta } from '@features/landing/landingContent';
import { SiteHeader } from '@features/landing/SiteHeader';
import { UpdatesFeed } from './UpdatesFeed';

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
    const { t, language } = usePreferences();
    const { freeBeta } = useFreeBeta();
    const c = withFreeBeta(LANDING[language], freeBeta);
    useDocumentMeta(`${t('nav.updates')} · ${APP_NAME}`, t('updates.description'));

    if (isAuthChecking) return <PageLoader />;
    if (user) return <Navigate to={`/announcements?tab=updates${hash}`} replace />;

    // Back where the visitor came from; opened directly (no history in this tab) → the landing page.
    const goBack = () => (key !== 'default' ? navigate(-1) : navigate('/'));

    return (
        <div className="relative min-h-dvh overflow-x-clip">
            <div aria-hidden="true" className="pointer-events-none absolute -top-32 -left-24 size-96 rounded-full bg-emerald-500/15 blur-3xl" />

            <SiteHeader c={c} page="updates" onBack={goBack} />

            <main className="relative mx-auto w-full max-w-3xl px-4 pt-8 pb-[calc(2.5rem+env(safe-area-inset-bottom,0px))] sm:px-6">
                <p className="text-eyebrow text-emerald-600 dark:text-emerald-300">{t('updates.eyebrow')}</p>
                <h1 className="mt-1.5 text-greeting text-pretty text-ink dark:text-white">{t('nav.updates')}</h1>
                <p className="mt-1 mb-5 text-meta text-ink-soft dark:text-slate-400">{t('updates.description')}</p>
                <UpdatesFeed />
            </main>
        </div>
    );
}
