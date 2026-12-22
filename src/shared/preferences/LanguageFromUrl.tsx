import { useEffect, useEffectEvent } from 'react';
import { useLocation } from 'react-router-dom';
import type { Language } from '@shared/i18n/translations';
import { usePreferences } from './PreferencesContext';
import { languageFromSearch } from './detectLanguage';

/**
 * Switches the UI language when an in-app navigation lands on "?lang=xx" (the first
 * load is handled by readLanguage). Acts only when the address's ?lang= changes,
 * never because the language changed: the CZ/EN toggle sets the language first and
 * the URL a render later (router updates run in a transition), and a Settings choice
 * must not be pulled back to a ?lang= the address still carries.
 */
export function LanguageFromUrl() {
    const { search } = useLocation();
    const { language, setLanguage } = usePreferences();
    const wanted = languageFromSearch(search);
    const apply = useEffectEvent((lang: Language) => {
        if (lang !== language) setLanguage(lang);
    });
    useEffect(() => {
        if (wanted) apply(wanted);
    }, [wanted]);
    return null;
}
