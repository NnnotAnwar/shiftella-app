import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { en, type TranslationKey } from '@shared/i18n/translations';
import { isTranslatedMessage, userError } from './userError';

// Echo the English string, filling {vars} — enough to tell which key was chosen.
const t = (key: TranslationKey, vars?: Record<string, string | number>) =>
    en[key].replace(/\{(\w+)\}/g, (_, v: string) => String(vars?.[v] ?? `{${v}}`));

describe('userError', () => {
    let log: ReturnType<typeof vi.spyOn>;
    beforeEach(() => {
        log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    });
    afterEach(() => log.mockRestore());

    it('maps our own codes', () => {
        expect(userError(new Error('SCHEDULE_OVERLAP'), t)).toBe(en['schedule.overlap']);
        expect(userError(new Error('ORG_HAS_MEMBERS'), t)).toBe(en['admin.orgHasMembers']);
    });

    it('maps plan limits (with their number), team claims and same password', () => {
        expect(userError(new Error('PLAN_LIMIT_LOCATIONS: Your plan includes up to 3 active locations. Upgrade to add more.'), t)).toBe(
            en['billing.err.PLAN_LIMIT_LOCATIONS'].replace('{max}', '3'),
        );
        expect(userError(new Error('PLAN_LIMIT_MEMBERS: Your plan allows up to 5 members. Upgrade to add more.'), t)).toBe(
            en['billing.err.PLAN_LIMIT_MEMBERS'].replace('{max}', '5'),
        );
        expect(userError({ code: '23514', message: 'PLAN_FEATURE:customRoles: Your plan does not include this feature. Upgrade to use it.' }, t)).toBe(
            en['billing.err.PLAN_FEATURE'],
        );
        expect(userError(new Error('This member already has a manager.'), t)).toBe(en['schedule.claimTaken']);
        expect(userError(new Error('This member is not on your team.'), t)).toBe(en['schedule.notYourTeam']);
        expect(userError({ code: 'same_password', message: 'New password should be different from the old password.' }, t)).toBe(
            en['auth.reset.samePassword'],
        );
    });

    it('maps Postgres / PostgREST codes on error-like objects', () => {
        expect(userError({ code: '42501', message: 'permission denied for table shifts' }, t)).toBe(en['error.permission']);
        expect(userError({ code: '23505', message: 'duplicate key value violates unique constraint "x"' }, t)).toBe(en['error.duplicate']);
        expect(userError({ code: '23P01', message: 'conflicting key value' }, t)).toBe(en['schedule.overlap']);
        expect(userError({ code: 'PGRST301', message: 'JWT expired' }, t)).toBe(en['error.session']);
    });

    it('maps raw messages by pattern and logs the original', () => {
        expect(userError(new TypeError('Failed to fetch'), t)).toBe(en['error.network']);
        expect(userError(new TypeError('Load failed'), t)).toBe(en['error.network']);
        expect(userError(new Error('new row violates row-level security policy for table "x"'), t)).toBe(en['error.permission']);
        expect(log).toHaveBeenCalled();
    });

    it('passes through a message that is already a translation, with or without {vars}', () => {
        expect(userError(new Error(en['admin.orgHasMembers']), t)).toBe(en['admin.orgHasMembers']);
        const filled = t('payroll.numberTaken', { number: '42' });
        expect(userError(new Error(filled), t)).toBe(filled);
        expect(log).not.toHaveBeenCalled();
    });

    it('falls back for anything unknown, never showing the raw text', () => {
        expect(userError(new Error('column "foo" does not exist'), t)).toBe(en['common.actionFailed']);
        expect(userError(new Error('Edge Function returned a non-2xx status code'), t, 'audit.loadError')).toBe(en['audit.loadError']);
        expect(userError(undefined, t)).toBe(en['common.actionFailed']);
        expect(userError('weird', t)).toBe(en['common.actionFailed']);
        expect(log).toHaveBeenCalledTimes(4);
    });
});

describe('isTranslatedMessage', () => {
    it('does not treat placeholder-only templates as a match for any text', () => {
        expect(isTranslatedMessage('relation "shifts" does not exist')).toBe(false);
    });
});
