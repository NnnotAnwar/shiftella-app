import { describe, it, expect } from 'vitest';
import { detectLanguage } from './detectLanguage';

describe('detectLanguage (first-visit default)', () => {
    it('Czech, Slovak and Ukrainian browsers get their language', () => {
        expect(detectLanguage(['cs-CZ', 'en'])).toBe('cs');
        expect(detectLanguage(['cs'])).toBe('cs');
        expect(detectLanguage(['sk-SK'])).toBe('sk');
        expect(detectLanguage(['SK'])).toBe('sk');
        expect(detectLanguage(['uk-UA', 'en'])).toBe('uk');
    });

    it('everyone else gets English', () => {
        expect(detectLanguage(['en-US'])).toBe('en');
        expect(detectLanguage(['de-DE', 'cs'])).toBe('en'); // the first preference wins
        expect(detectLanguage(['pl-PL'])).toBe('en');
    });

    it('falls back to English without any language', () => {
        expect(detectLanguage([])).toBe('en');
        expect(detectLanguage(undefined)).toBe('en');
        expect(detectLanguage(null)).toBe('en');
    });
});

describe('public pages (SEO)', () => {
    it('default to Czech for English and other browsers, so crawlers (en-US) index Czech', async () => {
        const { detectPublicLanguage } = await import('./detectLanguage');
        expect(detectPublicLanguage(['en-US'])).toBe('cs');
        expect(detectPublicLanguage(['de-DE'])).toBe('cs');
        expect(detectPublicLanguage([])).toBe('cs');
        expect(detectPublicLanguage(['sk-SK'])).toBe('sk');
        expect(detectPublicLanguage(['uk-UA', 'en'])).toBe('uk');
    });

    it('read ?lang= only for the four languages', async () => {
        const { languageFromSearch } = await import('./detectLanguage');
        expect(languageFromSearch('?lang=en')).toBe('en');
        expect(languageFromSearch('?x=1&lang=uk')).toBe('uk');
        expect(languageFromSearch('?lang=de')).toBeNull();
        expect(languageFromSearch('')).toBeNull();
    });

    it('know which pages are public', async () => {
        const { isPublicPath } = await import('./detectLanguage');
        for (const p of ['/', '/docs', '/docs/clock-in', '/login', '/signup', '/updates', '/privacy']) expect(isPublicPath(p)).toBe(true);
        for (const p of ['/schedule', '/accept-invite', '/kiosk', '/tg', '/docsx']) expect(isPublicPath(p)).toBe(false);
    });
});
