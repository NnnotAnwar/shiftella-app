import { useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeftIcon } from '@phosphor-icons/react';
import { Capacitor } from '@capacitor/core';
import { usePreferences } from '@shared/preferences/PreferencesContext';
import { useDocumentMeta } from '@shared/hooks/useDocumentMeta';
import { APP_NAME } from '@shared/brand';
import { LanguageToggle } from '@features/auth/AuthShell';
import { legalContent, type LegalDoc } from './legalContent';
import { splitLegalLinks } from './legalLinks';

/** Each document's public address (also its canonical; other languages add ?lang=). */
const PATH: Record<LegalDoc, string> = { privacy: '/privacy', terms: '/terms', dpa: '/dpa', deleteAccount: '/delete-account' };

/** The intro's first sentence, cut to a search-snippet length. */
function snippet(intro: string): string {
    const first = intro.split(/(?<=\.)\s/)[0];
    return first.length > 160 ? `${first.slice(0, 157).trimEnd()}…` : first;
}

const text = 'text-body text-gray-600 dark:text-gray-300 leading-relaxed';
const linkClass = 'font-semibold text-emerald-700 hover:underline dark:text-emerald-300';

/** Plain legal text with its legal-page paths and email addresses as links. */
function Linked({ children }: { children: string }) {
    return (
        <>
            {splitLegalLinks(children).map((s, i) =>
                s.kind === 'page' ? (
                    <Link key={i} to={s.to} className={linkClass}>{s.text}</Link>
                ) : s.kind === 'email' ? (
                    <a key={i} href={s.href} className={linkClass}>{s.text}</a>
                ) : (
                    s.text
                ),
            )}
        </>
    );
}

/**
 * --- LEGAL PAGE ---
 * Standalone, public page rendering a legal document (privacy, terms, DPA,
 * account deletion) in the user's language (or its base language when there is
 * no translation). Reached from Settings, the landing footer and sign-up (and
 * linkable for app stores).
 */
export function LegalPage({ doc }: { doc: LegalDoc }) {
    const navigate = useNavigate();
    const { language, t } = usePreferences();
    const content = legalContent(doc, language);
    useDocumentMeta(`${content.title} · ${APP_NAME}`, snippet(content.intro), PATH[doc]);

    // Moving between legal pages via their links keeps this component mounted: start at the top.
    // Block body: newer browsers return a Promise from scrollTo, and an effect may only return a
    // clean-up function — returning that Promise crashed the page on leaving it.
    useEffect(() => {
        window.scrollTo(0, 0);
    }, [doc]);

    const goBack = () => {
        // Back if we have history, otherwise fall back to Settings.
        if (window.history.length > 1) navigate(-1);
        else navigate('/settings');
    };

    return (
        <div className="relative min-h-dvh">
            {/* Sticky header with back */}
            <header className="sticky top-0 z-10 flex items-center gap-3 px-4 h-14 bg-white/80 dark:bg-gray-900/80 backdrop-blur-xl border-b border-gray-100 dark:border-white/5 pt-[env(safe-area-inset-top,0px)]">
                <button
                    onClick={goBack}
                    aria-label={t('common.back')}
                    className="-ml-2 p-2 rounded-xl text-gray-500 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-white/5 active:scale-90 transition-all"
                >
                    <ArrowLeftIcon weight="bold" className="w-5 h-5" />
                </button>
                <h1 className="text-title text-gray-900 dark:text-white truncate">{content.title}</h1>
            </header>

            <div className="mx-auto max-w-2xl px-5 py-6 pb-[calc(2rem+env(safe-area-inset-bottom))]">
                {/* Web: read it in another language (also the address, ?lang=). The apps use Settings. */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-micro text-gray-400">{content.updated}</p>
                    {!Capacitor.isNativePlatform() && <LanguageToggle />}
                </div>
                <p className={`mt-3 ${text}`}><Linked>{content.intro}</Linked></p>

                <div className="mt-6 space-y-6">
                    {content.sections.map((s, i) => (
                        <section key={i} className="space-y-1.5">
                            <h2 className="text-body-strong text-gray-900 dark:text-white">
                                <span className="tabular-nums text-gray-400">{i + 1}.</span> {s.h}
                            </h2>
                            <p className={text}><Linked>{s.p}</Linked></p>
                            {s.items && (
                                <ul className="list-disc space-y-1 pl-5 marker:text-gray-300 dark:marker:text-gray-600">
                                    {s.items.map((item, j) => (
                                        <li key={j} className={text}><Linked>{item}</Linked></li>
                                    ))}
                                </ul>
                            )}
                            {s.note && <p className={text}><Linked>{s.note}</Linked></p>}
                        </section>
                    ))}
                </div>
            </div>
        </div>
    );
}
