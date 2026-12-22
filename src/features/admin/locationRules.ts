import type { TranslationKey } from '@shared/i18n/translations';

/**
 * --- LOCATION FORM RULES ---
 * Checks the location editor runs before it saves anything (pure, tested).
 *
 *   • Opening hours need both times or neither: with only one, the rota would
 *     silently treat the place as having no hours (openingHours() → null).
 *     The same time twice means open round the clock — allowed.
 *   • The short letter is what the rota grid shows for a full day there, so two
 *     live locations of one organization can't share it (case-insensitive);
 *     archived ones don't count — they no longer show in the rota.
 */
export function locationFormError(input: {
    openTime: string;
    closeTime: string;
    code: string;
    locationId?: string;
    siblings: { id: string; code?: string | null; archived_at?: string | null }[];
}): TranslationKey | null {
    if (!!input.openTime !== !!input.closeTime) return 'locset.bothTimes';
    const code = input.code.trim().toUpperCase();
    if (code && input.siblings.some((l) => l.id !== input.locationId && !l.archived_at && (l.code ?? '').trim().toUpperCase() === code)) {
        return 'admin.codeTaken';
    }
    return null;
}
