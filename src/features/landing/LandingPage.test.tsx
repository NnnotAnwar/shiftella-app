import { afterEach, describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { Capacitor } from '@capacitor/core';
import { translations, type Language, type TranslationKey } from '@shared/i18n/translations';
import { usePreferences } from '@shared/preferences/PreferencesContext';
import { GOOGLE_PLAY_URL } from '@shared/brand';
import { LANDING } from './landingContent';
import { LandingPage } from './LandingPage';

vi.mock('@shared/preferences/PreferencesContext', () => ({ usePreferences: vi.fn() }));
const beta = vi.hoisted(() => ({ on: false }));
vi.mock('@features/billing/useBilling', () => ({ useFreeBeta: () => ({ freeBeta: beta.on, isLoading: false }) }));
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: vi.fn(() => false) } }));
// The toggles need the theme provider; they're covered with the auth pages.
vi.mock('@features/auth/AuthShell', () => ({ LanguageToggle: () => null, ThemeToggle: () => null }));

function setLanguage(language: Language) {
    vi.mocked(usePreferences).mockReturnValue({
        language,
        t: (key: TranslationKey) => translations[language][key] ?? translations.en[key],
    } as never);
}

function renderLanding() {
    return render(
        <MemoryRouter initialEntries={['/']}>
            <Routes>
                <Route path="/" element={<LandingPage />} />
                <Route path="/login" element={<div>LOGIN</div>} />
            </Routes>
        </MemoryRouter>,
    );
}

beforeEach(() => {
    beta.on = false;
    vi.mocked(Capacitor.isNativePlatform).mockReturnValue(false);
    document.head.innerHTML = '<meta name="description" content="static">';
    document.title = 'static';
});

describe('LandingPage', () => {
    it('SEO: canonical of the language on screen + hreflang alternates (cs = x-default)', () => {
        setLanguage('en');
        const { unmount } = renderLanding();
        expect(document.querySelector('link[rel="canonical"]')).toHaveAttribute('href', 'https://shiftella.app/?lang=en');
        const alt = (l: string) => document.querySelector(`link[rel="alternate"][hreflang="${l}"]`)?.getAttribute('href');
        expect(alt('cs')).toBe('https://shiftella.app/');
        expect(alt('uk')).toBe('https://shiftella.app/?lang=uk');
        expect(alt('x-default')).toBe('https://shiftella.app/');
        unmount();
        expect(document.querySelector('link[rel="canonical"]')).toBeNull();
    });

    it('renders the hero with the sign-up and sign-in CTAs, and sets the Czech title + description', () => {
        setLanguage('cs');
        renderLanding();
        expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(LANDING.cs.hero.title);
        expect(screen.getAllByRole('link', { name: /Vyzkoušet 30 dní zdarma/ })[0]).toHaveAttribute('href', '/signup');
        expect(screen.getAllByRole('link', { name: 'Přihlásit se' })[0]).toHaveAttribute('href', '/login');
        expect(document.title).toBe(LANDING.cs.meta.title);
        expect(document.querySelector('meta[name="description"]')).toHaveAttribute('content', LANDING.cs.meta.description);
    });

    it('free beta: "Začít zdarma" instead of the 30-day trial everywhere', () => {
        beta.on = true;
        setLanguage('cs');
        renderLanding();
        expect(screen.queryByRole('link', { name: /Vyzkoušet 30 dní zdarma/ })).toBeNull();
        expect(screen.getAllByRole('link', { name: /Začít zdarma/ })[0]).toHaveAttribute('href', '/signup');
        expect(screen.getByText('Zdarma během bety')).toBeInTheDocument();
        expect(screen.getByText(LANDING.cs.beta.finalSub)).toBeInTheDocument();
    });

    it('uses the English title and restores the previous one on unmount', () => {
        setLanguage('en');
        const { unmount } = renderLanding();
        expect(document.title).toBe(LANDING.en.meta.title);
        unmount();
        expect(document.title).toBe('static');
    });

    it('has the labour-law block with the free tools, and the footer links account deletion', () => {
        setLanguage('cs');
        renderLanding();
        expect(screen.getByRole('heading', { name: LANDING.cs.law.title })).toBeInTheDocument();
        expect(screen.getAllByRole('link', { name: 'Kalkulačka DPP' })[0]).toHaveAttribute('href', '/docs/dpp-calculator');
        expect(screen.getAllByRole('link', { name: 'Zákoník práce' })[0]).toHaveAttribute('href', '#law');
        expect(screen.getByRole('link', { name: 'Smazání účtu' })).toHaveAttribute('href', '/delete-account');
        expect(screen.getByRole('link', { name: new RegExp(LANDING.cs.hero.demoBadge) })).toHaveAttribute('href', '/demo/index.html');
    });

    describe('the app link follows the device', () => {
        const as = (userAgent: string) => vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(userAgent);
        const play = () => screen.queryAllByRole('link', { name: 'Stáhnout na Google Play', hidden: true });
        const steps = () => screen.queryAllByRole('link', { name: 'Přidat Shiftellu na plochu', hidden: true });
        afterEach(() => vi.restoreAllMocks());

        it('Android: Google Play in the hero and the FAQ', () => {
            as('Mozilla/5.0 (Linux; Android 16; Pixel 9) Chrome/142.0 Mobile');
            setLanguage('cs');
            renderLanding();
            expect(play()).toHaveLength(2);
            for (const l of play()) expect(l).toHaveAttribute('href', GOOGLE_PLAY_URL);
            expect(steps()).toHaveLength(0);
        });

        it('iPhone: the Home Screen steps instead', () => {
            as('Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) Safari/604.1');
            setLanguage('cs');
            renderLanding();
            expect(play()).toHaveLength(0);
            expect(steps()).toHaveLength(2);
            for (const l of steps()) expect(l).toHaveAttribute('href', '/docs/install-app');
        });

        it('computer: only in the FAQ; the footer link is there on every device', () => {
            as('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/142.0');
            setLanguage('cs');
            renderLanding();
            expect(play()).toHaveLength(1);
            expect(steps()).toHaveLength(0);
            expect(screen.getByRole('link', { name: 'Google Play (Android)' })).toHaveAttribute('href', GOOGLE_PLAY_URL);
        });
    });

    it('never renders in the native apps', () => {
        vi.mocked(Capacitor.isNativePlatform).mockReturnValue(true);
        setLanguage('cs');
        renderLanding();
        expect(screen.getByText('LOGIN')).toBeInTheDocument();
        expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument();
    });
});
