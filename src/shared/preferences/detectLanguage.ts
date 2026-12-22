import type { Language } from '@shared/i18n/translations';

/**
 * First-visit UI language from the browser: Czech, Slovak and Ukrainian
 * speakers get their language, everyone else English. Only used when no
 * language was saved yet.
 */
export function detectLanguage(languages: readonly string[] | undefined | null): Language {
    for (const tag of languages ?? []) {
        const base = tag.toLowerCase().split(/[-_]/)[0];
        if (base === 'cs' || base === 'sk' || base === 'uk') return base;
        if (base) return 'en';
    }
    return 'en';
}

/** The browser's preferred languages (empty outside a browser). */
export function browserLanguages(): string[] {
    if (typeof navigator === 'undefined') return [];
    if (navigator.languages?.length) return [...navigator.languages];
    return navigator.language ? [navigator.language] : [];
}

/**
 * First-visit language on the public pages (landing, docs, sign-in, legal):
 * Czech unless the browser asks for Slovak or Ukrainian. Never English by
 * default: search engines render pages as an en-US browser, and they must see
 * the Czech page at "/". The English page is "/?lang=en" (see publicSeo.ts).
 */
export function detectPublicLanguage(languages: readonly string[] | undefined | null): Language {
    const lang = detectLanguage(languages);
    return lang === 'en' ? 'cs' : lang;
}

/** The language a URL asks for with `?lang=cs|en|sk|uk`, if any. */
export function languageFromSearch(search: string): Language | null {
    const value = new URLSearchParams(search).get('lang');
    return value === 'cs' || value === 'en' || value === 'sk' || value === 'uk' ? value : null;
}

/** The public, indexable SPA pages (the signed-out "/" is the landing page). */
export function isPublicPath(pathname: string): boolean {
    return (
        pathname === '/' ||
        pathname === '/docs' ||
        pathname.startsWith('/docs/') ||
        ['/updates', '/login', '/signup', '/forgot-password', '/privacy', '/terms', '/dpa', '/delete-account'].includes(pathname)
    );
}
