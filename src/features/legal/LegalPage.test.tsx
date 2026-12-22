import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { translations, type TranslationKey } from '@shared/i18n/translations';
import { LegalPage } from './LegalPage';

vi.mock('@shared/preferences/PreferencesContext', () => ({
    usePreferences: () => ({ language: 'cs', t: (key: TranslationKey) => translations.cs[key] }),
}));

// The real switch needs the theme provider; it's covered with the auth pages.
vi.mock('@features/auth/AuthShell', () => ({ LanguageToggle: () => <div role="group" aria-label="Language" /> }));

function LeaveButton() {
    const navigate = useNavigate();
    return <button onClick={() => navigate('/')}>leave</button>;
}

afterEach(() => vi.restoreAllMocks());

describe('LegalPage', () => {
    // Regression: newer browsers return a Promise from window.scrollTo. The page's effect used to
    // return it, React called it as a clean-up on leaving the page and the app showed its error screen.
    it('can be left when window.scrollTo returns a Promise', async () => {
        vi.spyOn(window, 'scrollTo').mockImplementation((() => Promise.resolve()) as never);
        render(
            <MemoryRouter initialEntries={['/privacy']}>
                <LeaveButton />
                <Routes>
                    <Route path="/privacy" element={<LegalPage doc="privacy" />} />
                    <Route path="/" element={<div>HOME</div>} />
                </Routes>
            </MemoryRouter>,
        );
        expect(window.scrollTo).toHaveBeenCalledWith(0, 0);
        screen.getByText('leave').click();
        expect(await screen.findByText('HOME')).toBeTruthy();
    });

    it('sets the document title and the canonical + hreflang of its address', () => {
        render(
            <MemoryRouter initialEntries={['/terms']}>
                <Routes>
                    <Route path="/terms" element={<LegalPage doc="terms" />} />
                </Routes>
            </MemoryRouter>,
        );
        expect(document.title).toBe('Podmínky použití · Shiftella');
        expect(document.querySelector('link[rel="canonical"]')).toHaveAttribute('href', 'https://shiftella.app/terms');
        expect(document.querySelector('link[rel="alternate"][hreflang="en"]')).toHaveAttribute('href', 'https://shiftella.app/terms?lang=en');
        expect(screen.getByRole('group')).toBeTruthy(); // the CZ/EN/SK/UA switch (web)
    });
});
