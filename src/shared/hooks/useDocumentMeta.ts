import { useEffect } from 'react';
import { usePreferences } from '@shared/preferences/PreferencesContext';
import type { Language } from '@shared/i18n/translations';

export const SITE_URL = 'https://shiftella.app';
const LANGS: readonly Language[] = ['cs', 'en', 'sk', 'uk'];

/** A public page's address in one language: Czech is the bare path, others add ?lang=. */
export function localizedUrl(path: string, lang: Language): string {
    return `${SITE_URL}${path}${lang === 'cs' ? '' : `?lang=${lang}`}`;
}

/**
 * Per-language <title> + meta description while a public page is on screen; restored on leave.
 * With `path` (e.g. "/", "/docs/clock-in") it also sets the canonical address of the
 * language on screen and the hreflang alternates (cs = x-default), so search engines
 * index each language at its own URL instead of whichever one their crawler's browser got.
 */
export function useDocumentMeta(title: string, description: string, path?: string) {
    const { language } = usePreferences();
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

    useEffect(() => {
        if (path === undefined) return;
        const links: HTMLLinkElement[] = [];
        const add = (rel: string, href: string, hreflang?: string) => {
            const link = document.createElement('link');
            link.rel = rel;
            link.href = href;
            if (hreflang) link.hreflang = hreflang;
            link.dataset.seo = '';
            document.head.appendChild(link);
            links.push(link);
        };
        add('canonical', localizedUrl(path, language));
        for (const lang of LANGS) add('alternate', localizedUrl(path, lang), lang);
        add('alternate', localizedUrl(path, 'cs'), 'x-default');
        return () => links.forEach((l) => l.remove());
    }, [path, language]);
}
