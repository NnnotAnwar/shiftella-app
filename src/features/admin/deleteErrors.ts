import type { TranslationKey } from '@shared/i18n/translations';

type T = (key: TranslationKey, vars?: Record<string, string | number>) => string;

/**
 * Codes the delete-account and delete-employee Edge Functions return with each
 * error (supabase/functions/delete-account, delete-employee). Anything else —
 * ORG_CHECK_FAILED, DELETE_FAILED, UNEXPECTED, a network error — gets the
 * translated generic message, never the server's English text.
 */
const CODES = [
    'SESSION_EXPIRED',
    'PROFILE_NOT_FOUND',
    'SUPERADMIN_SELF_DELETE',
    'LAST_OWNER',
    'LAST_ADMIN',
    'SUBSCRIPTION_CANCEL_FAILED',
    'CANNOT_DELETE_SELF',
    'TARGET_NOT_FOUND',
    'NOT_ALLOWED',
] as const;

/** A delete-account / delete-employee error in the UI language, by its `code`. */
export function deleteErrorMessage(err: unknown, t: T): string {
    const code = err && typeof err === 'object' ? (err as { code?: unknown }).code : undefined;
    if (typeof code === 'string' && (CODES as readonly string[]).includes(code)) {
        return t(`admin.deleteErr.${code}` as TranslationKey);
    }
    return t('admin.deleteErr.generic');
}
