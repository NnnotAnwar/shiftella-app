import { INTL_LOCALE, type Language } from '@shared/i18n/translations';

/**
 * Numbers, koruna amounts and dates in the reader's language for the docs tools
 * (src/seo/law.ts formats Czech only, for the static Czech pages).
 */
export function docsFormat(language: Language) {
    const locale = INTL_LOCALE[language];
    const nf = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
    const czk = new Intl.NumberFormat(locale, { style: 'currency', currency: 'CZK', maximumFractionDigits: 0 });
    const czk2 = new Intl.NumberFormat(locale, { style: 'currency', currency: 'CZK', minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const day = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'numeric', year: 'numeric', timeZone: 'UTC' });
    const longDay = new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
    const weekday = new Intl.DateTimeFormat(locale, { weekday: 'long', timeZone: 'UTC' });
    const month = new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' });
    const utc = (iso: string) => new Date(`${iso}T00:00:00Z`);
    return {
        num: (n: number) => nf.format(n),
        hours: (n: number) => `${nf.format(n)} ${language === 'uk' ? 'год' : 'h'}`,
        czk: (n: number) => czk.format(Math.round(n)),
        /** Haléře kept: 134,40 Kč (the hourly minimum wage). */
        czkExact: (n: number) => czk2.format(n),
        date: (iso: string) => day.format(utc(iso)),
        longDate: (iso: string) => longDay.format(utc(iso)),
        weekday: (iso: string) => weekday.format(utc(iso)),
        /** 1–12 → "leden" / "January" / "січень" (standalone form). */
        month: (m: number) => month.format(new Date(Date.UTC(2026, m - 1, 1))),
    };
}

export type DocsFormat = ReturnType<typeof docsFormat>;
