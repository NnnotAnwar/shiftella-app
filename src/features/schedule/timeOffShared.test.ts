import { describe, expect, it } from 'vitest';
import { translations } from '@shared/i18n/translations';
import { setLocalePreference } from '@shared/utils/date';
import { DEFAULT_ENABLED_KINDS, KIND_KEYS, LEAVE_KINDS, clearsRota, fmtLeaveHours, isPartDay, leaveErr } from './timeOffShared';

const t = (k: string) => k;

describe('absence types', () => {
    it('every kind has a name and a grid letter in both languages', () => {
        for (const k of LEAVE_KINDS) {
            for (const lang of ['cs', 'en'] as const) {
                const dict = translations[lang] as Record<string, string>;
                expect(dict[KIND_KEYS[k]], `${lang} ${k}`).toBeTruthy();
                expect(dict[`timeoff.short_${k}`], `${lang} short ${k}`).toBeTruthy();
            }
        }
    });

    it('the default set is a subset of all kinds and includes náhradní volno', () => {
        expect(DEFAULT_ENABLED_KINDS.every((k) => LEAVE_KINDS.includes(k))).toBe(true);
        expect(DEFAULT_ENABLED_KINDS).toContain('comp_time');
        expect(translations.cs['timeoff.comp_time']).toBe('Náhradní volno');
    });

    it('formats hours with at most one decimal', () => {
        expect(fmtLeaveHours(8)).toBe('8\u00a0h');
        expect(fmtLeaveHours(7.5)).toBe('7.5\u00a0h');
        expect(fmtLeaveHours(-6)).toBe('-6\u00a0h');
        expect(fmtLeaveHours(null)).toBe('0\u00a0h');
        setLocalePreference('cs');
        expect(fmtLeaveHours(7.5)).toBe('7,5\u00a0h');
        setLocalePreference('en');
    });

    it('maps the database errors to sentences', () => {
        expect(leaveErr(new Error('TIMEOFF_OVERLAP'), t)).toBe('timeoff.overlap');
        expect(leaveErr(new Error('TIMEOFF_KIND_DISABLED'), t)).toBe('timeoff.kindDisabled');
        expect(leaveErr(new Error('new row … TIMEOFF_HOURS'), t)).toBe('timeoff.badHours');
        expect(leaveErr(new Error('TIMEOFF_ALREADY_DECIDED'), t)).toBe('timeoff.alreadyDecided');
        expect(leaveErr(new Error(''), t)).toBe('common.actionFailed');
    });

    it('approval clears the rota only for whole days away (mirrors clear_shifts_for_time_off)', () => {
        expect(clearsRota('vacation', false)).toBe(true);
        expect(clearsRota('sick', false)).toBe(true);
        expect(clearsRota('doctor', true)).toBe(false);
        expect(clearsRota('home_office', false)).toBe(false);
        expect(clearsRota('business_trip', false)).toBe(false);
    });

    it('part of a day = one day with its own hours', () => {
        expect(isPartDay({ hours_auto: false, starts_on: '2026-12-01', ends_on: '2026-12-01' })).toBe(true);
        expect(isPartDay({ hours_auto: true, starts_on: '2026-12-01', ends_on: '2026-12-01' })).toBe(false);
        expect(isPartDay({ hours_auto: false, starts_on: '2026-12-01', ends_on: '2026-12-03' })).toBe(false);
        expect(isPartDay({ starts_on: '2026-12-01', ends_on: '2026-12-01' })).toBe(false);
    });
});
