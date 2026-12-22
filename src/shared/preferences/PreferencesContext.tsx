/* eslint-disable react-refresh/only-export-components */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useState } from 'react';
import { useAuthContext } from '@features/auth/AuthContext';
import { Capacitor } from '@capacitor/core';
import { supabase } from '@shared/api/supabaseClient';
import { INTL_LOCALE, isLanguage, isLanguageLoaded, loadLanguage, translate, type Language, type TranslationKey } from '@shared/i18n/translations';
import { setTimeFormatPreference, setLocalePreference, type TimeFormat } from '@shared/utils/date';
import { demoContentLanguage, IS_DEMO_BUILD } from '@shared/demoBuild';
import { browserLanguages, detectLanguage, detectPublicLanguage, isPublicPath, languageFromSearch } from './detectLanguage';

/**
 * --- PREFERENCES CONTEXT ---
 * User preferences that aren't visual theme: UI language, time format and the
 * default clock-in location. Language and time format are device-level; the
 * default location is per-user (keyed by user id). All persisted in localStorage;
 * also exposes `t()` for translations.
 */

interface PreferencesContextType {
    language: Language;
    setLanguage: (lang: Language) => void;
    timeFormat: TimeFormat;
    setTimeFormat: (format: TimeFormat) => void;
    defaultLocationId: string | null;
    setDefaultLocationId: (id: string | null) => void;
    /** Translate a key, with optional `{placeholder}` interpolation. */
    t: (key: TranslationKey, vars?: Record<string, string | number>) => string;
}

const STORAGE = { language: 'language', timeFormat: 'time-format' } as const;
const defaultLocationKey = (userId: string) => `default-location-id:${userId}`;

/** A signed-in session is kept in localStorage under supabase-js's "sb-<ref>-auth-token". */
function hasStoredSession(): boolean {
    try {
        return Object.keys(localStorage).some((k) => k.startsWith('sb-') && k.endsWith('-auth-token'));
    } catch {
        return false;
    }
}

function readLanguage(): Language {
    // A link that names its language (/?lang=en, the hreflang alternates) wins and is kept.
    const fromUrl = languageFromSearch(window.location.search);
    if (fromUrl) {
        localStorage.setItem(STORAGE.language, fromUrl);
        return fromUrl;
    }
    const v = localStorage.getItem(STORAGE.language);
    if (isLanguage(v)) return v;
    // No saved choice yet. A signed-out visitor on a public web page: Czech (sk / uk
    // browsers get theirs), so search engines, which render as en-US, index the Czech
    // page. Not saved — a guess is not a choice; the provider saves the language once
    // someone signs in, so the app that follows sign-up speaks the language just read.
    // Everyone else ("/" is also the signed-in home, invite links, kiosk, the native
    // apps) → follow the browser (cs / sk / uk, else English).
    if (!Capacitor.isNativePlatform() && isPublicPath(window.location.pathname) && !hasStoredSession()) {
        return detectPublicLanguage(browserLanguages());
    }
    return detectLanguage(browserLanguages());
}
/**
 * Set <html lang> from the saved (or browser) language before the first render. The
 * static page says cs-CZ for Czech SEO; left as is until React mounts, Chrome offers
 * to translate an English screen "from Czech". The effect below keeps it in step later.
 */
export function applyInitialHtmlLang(): void {
    document.documentElement.lang = INTL_LOCALE[readLanguage()];
}
/**
 * Fetch the starting language's strings before the first render, so a Slovak or
 * Ukrainian visitor never sees a flash of Czech / English. Never rejects: offline,
 * the app simply starts in the base language and retries on the next change.
 */
export function preloadInitialLanguage(): Promise<void> {
    return loadLanguage(readLanguage()).catch(() => undefined);
}

/**
 * Loads `language`'s strings when they are not in yet and re-renders once they
 * arrive. Returns whether they are in; until then `translate` uses the base language.
 */
export function useLanguageStrings(language: Language): boolean {
    const [, arrived] = useReducer((n: number) => n + 1, 0);
    const ready = isLanguageLoaded(language);
    useEffect(() => {
        if (ready) return;
        let live = true;
        loadLanguage(language).then(
            () => live && arrived(),
            () => undefined,
        );
        return () => {
            live = false;
        };
    }, [language, ready]);
    return ready;
}
function readTimeFormat(): TimeFormat {
    return localStorage.getItem(STORAGE.timeFormat) === '12h' ? '12h' : '24h';
}

const PreferencesContext = createContext<PreferencesContextType | undefined>(undefined);

export function PreferencesProvider({ children }: { children: React.ReactNode }) {
    const { user } = useAuthContext();
    const userId = user?.id ?? null;

    const [language, setLanguageState] = useState<Language>(readLanguage);
    const [timeFormat, setTimeFormatState] = useState<TimeFormat>(readTimeFormat);
    // Default location is per-user: read straight from localStorage (keyed by the
    // current user) on render and force a refresh on write — no effect needed, and
    // it naturally re-keys when the signed-in user changes.
    const [, refreshDefaultLocation] = useReducer((n: number) => n + 1, 0);
    const defaultLocationId = userId ? localStorage.getItem(defaultLocationKey(userId)) : null;

    // Sync the date-util module preferences synchronously during render, so child
    // components (which re-render when language/format changes) read the current
    // values in the same pass — no stale-by-one-frame dates.
    setTimeFormatPreference(timeFormat);
    setLocalePreference(language);

    const setLanguage = useCallback((lang: Language) => {
        const saved = localStorage.getItem(STORAGE.language);
        const before = isLanguage(saved) ? saved : lang;
        localStorage.setItem(STORAGE.language, lang);
        setLanguageState(lang);
        // The demo picks its sample texts once, at load: reload so they follow the new language.
        if (IS_DEMO_BUILD && demoContentLanguage(before) !== demoContentLanguage(lang)) window.location.reload();
    }, []);

    // Mirror the UI language onto the user's notification_preferences row so the
    // send-push Edge Function can localize push bodies (it has no other view of
    // the language). Runs on sign-in (backfills existing users) and on change;
    // only the language column is written, so category toggles are untouched.
    useEffect(() => {
        if (!userId) return;
        // Signed in without a saved choice (e.g. right after sign-up on the Czech landing
        // page): keep the language in use, so a reload doesn't switch it.
        if (!isLanguage(localStorage.getItem(STORAGE.language))) localStorage.setItem(STORAGE.language, language);
        void supabase
            .from('notification_preferences')
            .upsert({ user_id: userId, language, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
    }, [userId, language]);

    // Keep <html lang> in step with the UI language (screen readers, hyphenation, SEO) — full BCP 47 tag, e.g. cs-CZ / uk-UA.
    useEffect(() => {
        document.documentElement.lang = INTL_LOCALE[language];
    }, [language]);

    const setTimeFormat = useCallback((format: TimeFormat) => {
        localStorage.setItem(STORAGE.timeFormat, format);
        setTimeFormatState(format);
    }, []);

    const setDefaultLocationId = useCallback(
        (id: string | null) => {
            if (!userId) return;
            const key = defaultLocationKey(userId);
            if (id) localStorage.setItem(key, id);
            else localStorage.removeItem(key);
            refreshDefaultLocation();
        },
        [userId],
    );

    const stringsReady = useLanguageStrings(language);
    const t = useCallback<PreferencesContextType['t']>(
        (key, vars) => {
            let str = translate(language, key);
            if (vars) {
                for (const [k, v] of Object.entries(vars)) str = str.replaceAll(`{${k}}`, String(v));
            }
            return str;
        },
        // stringsReady: a new t once a lazy language's strings arrive, so screens re-render with them.
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [language, stringsReady],
    );

    const value = useMemo(
        () => ({ language, setLanguage, timeFormat, setTimeFormat, defaultLocationId, setDefaultLocationId, t }),
        [language, setLanguage, timeFormat, setTimeFormat, defaultLocationId, setDefaultLocationId, t],
    );

    return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>;
}

export function usePreferences() {
    const ctx = useContext(PreferencesContext);
    if (ctx === undefined) throw new Error('usePreferences must be used within a PreferencesProvider');
    return ctx;
}

/** Convenience hook for components that only need translation. */
export function useTranslation() {
    return usePreferences().t;
}

/**
 * Pages opened from an email link (invitation, password reset). With no language
 * saved on this device yet, the page follows the email's language — the account's
 * `language` metadata, which the email template is written in — instead of the
 * browser's. A language already chosen here (or a ?lang= link) stays.
 * Returns a function to call with the user the link signed in.
 */
export function useEmailLinkLanguage(): (user: { user_metadata?: Record<string, unknown> } | null | undefined) => void {
    const { setLanguage } = usePreferences();
    // Read once, before the link's session appears: the provider saves the current
    // language as soon as someone is signed in.
    const [hadChoice] = useState(() => {
        try {
            return isLanguage(localStorage.getItem(STORAGE.language));
        } catch {
            return true;
        }
    });
    return useCallback(
        (user) => {
            if (hadChoice) return;
            const lang = user?.user_metadata?.language;
            if (isLanguage(lang)) setLanguage(lang);
        },
        [hadChoice, setLanguage],
    );
}
