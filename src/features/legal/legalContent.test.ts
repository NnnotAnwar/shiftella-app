import { describe, it, expect } from 'vitest';
import { LEGAL, legalContent } from './legalContent';

const LANGS = ['cs', 'en', 'sk', 'uk'] as const;

describe('legal content', () => {
    it('has the privacy policy in every UI language', () => {
        for (const lang of LANGS) expect(LEGAL.privacy[lang]).toBeDefined();
        expect(legalContent('privacy', 'sk').title).toBe('Zásady ochrany osobných údajov');
        expect(legalContent('privacy', 'uk').title).toBe('Політика конфіденційності');
    });

    it('has the terms in every UI language, in step with the Czech main version', () => {
        const cs = LEGAL.terms.cs!;
        for (const lang of LANGS) {
            const doc = LEGAL.terms[lang]!;
            expect(doc, lang).toBeDefined();
            expect(legalContent('terms', lang), lang).toBe(doc);
            expect(doc.sections, lang).toHaveLength(cs.sections.length);
            doc.sections.forEach((s, i) => {
                expect(s.items?.length ?? 0, `${lang} §${i + 1}`).toBe(cs.sections[i].items?.length ?? 0);
                expect(!!s.note, `${lang} §${i + 1} note`).toBe(!!cs.sections[i].note);
            });
            const text = JSON.stringify(doc);
            expect(text, lang).toContain('support@shiftella.app');
            expect(text, lang).toContain('/dpa');
            expect(text, lang).toContain('Stripe');
        }
    });

    it('covers the paid service in the terms: trial, cancellation, refunds, withdrawal, price changes, VAT', () => {
        const must: Record<(typeof LANGS)[number], RegExp[]> = {
            cs: [/30 dní/, /Zrušení předplatného/, /Vrácení peněz/, /14 dnů/, /nejméně 30 dní předem/, /není plátcem DPH/, /nejméně 10 členů/],
            en: [/30 days/, /Cancelling/, /Refunds/, /14 days/, /at least 30 days in advance/, /not registered for VAT/, /At least 10 members/],
            sk: [/30 dní/, /Zrušenie predplatného/, /Vrátenie peňazí/, /14 dní/, /najmenej 30 dní vopred/, /nie je platiteľom DPH/, /najmenej 10 členov/],
            uk: [/30 днів/, /Скасування підписки/, /Повернення коштів/, /14 днів/, /щонайменше за 30 днів/, /не є платником ПДВ/, /щонайменше 10 учасників/],
        };
        for (const lang of LANGS) {
            const text = JSON.stringify(LEGAL.terms[lang]);
            for (const re of must[lang]) expect(text, `${lang}: ${re}`).toMatch(re);
        }
    });

    it('has the DPA in every UI language, with the processors, the 48-hour breach notice and the contact', () => {
        const cs = LEGAL.dpa.cs!;
        for (const lang of LANGS) {
            const doc = LEGAL.dpa[lang]!;
            expect(doc, lang).toBeDefined();
            expect(doc.sections, lang).toHaveLength(cs.sections.length);
            doc.sections.forEach((s, i) => {
                expect(s.items?.length ?? 0, `${lang} §${i + 1}`).toBe(cs.sections[i].items?.length ?? 0);
                expect(!!s.note, `${lang} §${i + 1} note`).toBe(!!cs.sections[i].note);
            });
            const text = JSON.stringify(doc);
            expect(text, lang).toContain('support@shiftella.app');
            expect(text, lang).toContain('48');
            expect(text, lang).toContain('/terms');
            for (const name of ['Supabase', 'Hetzner', 'Resend', 'Firebase Cloud Messaging', 'Cloudflare', 'Telegram', 'Stripe']) {
                expect(text, `${lang}: ${name}`).toContain(name);
            }
        }
    });

    it('lists the same processors and data in the DPA as in the privacy policy', () => {
        for (const lang of LANGS) {
            const items = (doc: 'privacy' | 'dpa') => LEGAL[doc][lang]!.sections.flatMap((s) => s.items ?? []);
            const privacy = items('privacy');
            for (const item of items('dpa').filter((i) => i.includes('Supabase') || i.includes('Hetzner'))) {
                expect(privacy, lang).toContain(item);
            }
        }
    });

    it('points the privacy policy to the DPA in every language', () => {
        for (const lang of LANGS) expect(JSON.stringify(LEGAL.privacy[lang]), lang).toContain('/dpa');
    });

    it('keeps the privacy translations in step with the Czech main version', () => {
        const cs = LEGAL.privacy.cs!;
        for (const lang of LANGS) {
            const doc = LEGAL.privacy[lang]!;
            expect(doc.sections, lang).toHaveLength(cs.sections.length);
            doc.sections.forEach((s, i) => {
                expect(s.items?.length ?? 0, `${lang} §${i + 1}`).toBe(cs.sections[i].items?.length ?? 0);
                expect(!!s.note, `${lang} §${i + 1} note`).toBe(!!cs.sections[i].note);
            });
        }
    });

    it('names the privacy contact, the Czech DPA and the processors in every language', () => {
        for (const lang of LANGS) {
            const text = JSON.stringify(LEGAL.privacy[lang]);
            expect(text, lang).toContain('support@shiftella.app');
            expect(text, lang).toContain('www.uoou.cz');
            for (const name of ['Supabase', 'Hetzner', 'Resend', 'Firebase Cloud Messaging', 'Cloudflare', 'Telegram', 'Stripe']) {
                expect(text, `${lang}: ${name}`).toContain(name);
            }
            // Fonts are self-hosted (src/fonts.css): no font CDN is a recipient any more.
            expect(text, lang).not.toMatch(/Google Fonts|Fontshare/);
        }
    });

    it('has the account deletion page in every UI language, with the email route and the settings path', () => {
        for (const lang of LANGS) {
            const doc = LEGAL.deleteAccount[lang]!;
            expect(doc, lang).toBeDefined();
            expect(doc.sections, lang).toHaveLength(LEGAL.deleteAccount.cs!.sections.length);
            expect(JSON.stringify(doc), lang).toContain('support@shiftella.app');
            expect(JSON.stringify(doc), lang).toContain('30');
        }
    });
});
