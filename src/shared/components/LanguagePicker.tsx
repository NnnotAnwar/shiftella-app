import { INTL_LOCALE, LANGUAGES } from '@shared/i18n/translations';
import { usePreferences } from '@shared/preferences/PreferencesContext';

/**
 * The signed-in language choice (Settings and the phone's More sheet): one tile per
 * language, its code beside its own name, one tap to switch. Two per row in a narrow
 * card, four in a wide one (the card's width counts, not the screen's: the sidebar
 * takes its share). The signed-out pages use the shorter LanguageToggle.
 */
export function LanguagePicker() {
    const { language, setLanguage, t } = usePreferences();
    return (
        <div className="@container">
            <div role="group" aria-label={t('settings.language')} className="grid grid-cols-2 gap-1.5 @lg:grid-cols-4">
                {LANGUAGES.map((l) => {
                    const active = l.code === language;
                    return (
                        <button
                            key={l.code}
                            type="button"
                            lang={INTL_LOCALE[l.code]}
                            onClick={() => setLanguage(l.code)}
                            aria-pressed={active}
                            className={`flex h-10 min-w-0 items-center gap-2 rounded-xl px-2 text-left text-meta font-semibold ring-inset transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500 ${
                                active
                                    ? 'bg-emerald-500/10 text-ink ring-2 ring-emerald-500 dark:bg-emerald-500/15 dark:text-white'
                                    : 'bg-white/60 text-ink-soft ring-1 ring-ink/8 hover:bg-white hover:text-ink dark:bg-white/4 dark:text-slate-300 dark:ring-white/8 dark:hover:bg-white/8 dark:hover:text-white'
                            }`}
                        >
                            <span
                                aria-hidden="true"
                                className={`grid h-6 w-7 shrink-0 place-items-center rounded-md text-caption font-bold transition-colors ${
                                    active ? 'bg-emerald-600 text-white' : 'bg-ink/6 text-ink-soft dark:bg-white/8 dark:text-slate-300'
                                }`}
                            >
                                {l.short}
                            </span>
                            <span className="whitespace-nowrap">{l.label}</span>
                        </button>
                    );
                })}
            </div>
        </div>
    );
}
