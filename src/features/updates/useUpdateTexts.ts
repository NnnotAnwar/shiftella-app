import { useEffect, useState } from 'react';
import type { Language } from '@shared/i18n/translations';
import type { UpdateTexts } from './posts/types';

/**
 * The post texts of one language, loaded on demand: each language is its own
 * small chunk, fetched only when the What's new page is opened in it.
 */
const loaders = import.meta.glob<{ POSTS: UpdateTexts }>(['./posts/en.ts', './posts/cs.ts', './posts/sk.ts', './posts/uk.ts']);
const cache = new Map<Language, UpdateTexts>();

export function loadUpdateTexts(language: Language): Promise<UpdateTexts> {
    const hit = cache.get(language);
    if (hit) return Promise.resolve(hit);
    return loaders[`./posts/${language}.ts`]().then((m) => {
        cache.set(language, m.POSTS);
        return m.POSTS;
    });
}

/** The texts for `language`, or null while they load. */
export function useUpdateTexts(language: Language): UpdateTexts | null {
    const [loaded, setLoaded] = useState<{ language: Language; texts: UpdateTexts } | null>(() => {
        const hit = cache.get(language);
        return hit ? { language, texts: hit } : null;
    });

    useEffect(() => {
        let alive = true;
        void loadUpdateTexts(language).then((texts) => {
            if (alive) setLoaded({ language, texts });
        });
        return () => {
            alive = false;
        };
    }, [language]);

    return loaded?.language === language ? loaded.texts : null;
}
