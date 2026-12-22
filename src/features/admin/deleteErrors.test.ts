import { describe, expect, it } from 'vitest';
import { en, type TranslationKey } from '@shared/i18n/translations';
import { deleteErrorMessage } from './deleteErrors';

const t = (key: TranslationKey) => en[key];

describe('deleteErrorMessage', () => {
    it('translates the codes delete-account / delete-employee send', () => {
        expect(deleteErrorMessage({ code: 'LAST_OWNER' }, t)).toBe(en['admin.deleteErr.LAST_OWNER']);
        expect(deleteErrorMessage({ code: 'LAST_ADMIN' }, t)).toBe(en['admin.deleteErr.LAST_ADMIN']);
        expect(deleteErrorMessage({ code: 'NOT_ALLOWED', message: 'You are not allowed…' }, t)).toBe(en['admin.deleteErr.NOT_ALLOWED']);
    });

    it('never shows the server English: unknown or missing codes get the generic message', () => {
        expect(deleteErrorMessage({ code: 'UNEXPECTED', message: 'Unexpected error.' }, t)).toBe(en['admin.deleteErr.generic']);
        expect(deleteErrorMessage(new Error('Failed to fetch'), t)).toBe(en['admin.deleteErr.generic']);
        expect(deleteErrorMessage(null, t)).toBe(en['admin.deleteErr.generic']);
    });
});
