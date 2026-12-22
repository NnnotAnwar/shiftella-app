import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { translate, type TranslationKey } from '@shared/i18n/translations';
import type { ScheduledShift } from '@shared/types';

vi.mock('@shared/preferences/PreferencesContext', () => {
    const t = (k: TranslationKey, vars?: Record<string, string | number>) => {
        let s = translate('en', k);
        for (const [n, v] of Object.entries(vars ?? {})) s = s.replaceAll(`{${n}}`, String(v));
        return s;
    };
    return { useTranslation: () => t, usePreferences: () => ({ t, language: 'en' }) };
});

import { MonthPlanCard } from './MonthPlanCard';

const shift = (id: string, start: string, end: string) =>
    ({ id, user_id: 'u', organization_id: 'o', location_id: null, starts_at: start, ends_at: end, all_day: false, note: null, published: true }) as unknown as ScheduledShift;

const planned = [
    shift('a', '2026-12-10T06:00:00Z', '2026-12-10T14:00:00Z'),
    shift('b', '2026-12-12T06:00:00Z', '2026-12-12T14:00:00Z'),
    shift('c', '2026-12-14T06:00:00Z', '2026-12-14T14:00:00Z'),
];
const now = new Date('2026-12-10T09:00:00Z').getTime();
const left = (n: number) => translate('en', 'overview.planLeft').replace('{n}', String(n));

describe('MonthPlanCard', () => {
    it('the shift being worked counts as worked, not also as left', () => {
        render(<MonthPlanCard planned={planned} worked={1} now={now} clockedInAt="2026-12-10T05:58:00Z" />);
        expect(screen.getByText(new RegExp(left(2)))).toBeTruthy();
    });

    it('a planned shift that started without a clock-in is still ahead', () => {
        render(<MonthPlanCard planned={planned} worked={0} now={now} />);
        expect(screen.getByText(new RegExp(left(3)))).toBeTruthy();
    });
});
