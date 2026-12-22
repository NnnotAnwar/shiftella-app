import { describe, it, expect, vi, beforeEach } from 'vitest';

const auth = vi.hoisted(() => ({ user: null as { id: string } | null }));
vi.mock('@features/auth/AuthContext', () => ({ useAuthContext: () => auth }));
vi.mock('@shared/api/supabaseClient', () => ({ supabase: { from: () => ({ upsert: async () => ({}) }) } }));
vi.mock('@app/providers/ThemeContext', () => ({ useTheme: () => ({ resolvedTheme: 'light', setTheme: () => {} }) }));

import { render, screen, act, fireEvent } from '@testing-library/react';
import { BrowserRouter, useLocation } from 'react-router-dom';
import { PreferencesProvider, usePreferences } from './PreferencesContext';
import { LanguageFromUrl } from './LanguageFromUrl';
import { LanguageToggle } from '@features/auth/AuthShell';

/** localStorage whose saved keys are enumerable (readLanguage looks for a session key). */
function stubStorage(initial: Record<string, string> = {}) {
    const store: Record<string, string> = { ...initial };
    const api = {};
    for (const [name, fn] of Object.entries({
        getItem: (k: string) => (k in store ? store[k] : null),
        setItem: (k: string, v: string) => void (store[k] = String(v)),
        removeItem: (k: string) => void delete store[k],
        clear: () => Object.keys(store).forEach((k) => delete store[k]),
    })) Object.defineProperty(api, name, { value: fn, enumerable: false, configurable: true });
    const proxy = new Proxy(api, {
        ownKeys: () => Reflect.ownKeys(store),
        getOwnPropertyDescriptor: (_t, k) => (typeof k === 'string' && k in store ? { value: store[k], enumerable: true, configurable: true } : undefined),
    });
    vi.stubGlobal('localStorage', proxy);
    return store;
}

function Show() {
    const { language, setLanguage } = usePreferences();
    const { search } = useLocation();
    return (
        <>
            <p data-testid="l">{`${language}|${search}`}</p>
            <button onClick={() => setLanguage('uk')}>settings-uk</button>
        </>
    );
}

function renderApp(url: string) {
    window.history.replaceState({}, '', url);
    return render(
        <BrowserRouter>
            <PreferencesProvider>
                <LanguageFromUrl />
                <LanguageToggle />
                <Show />
            </PreferencesProvider>
        </BrowserRouter>,
    );
}

const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 30)); });

describe('language and the ?lang= address', () => {
    beforeEach(() => {
        auth.user = null;
        vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en-US', 'en']);
    });

    it('CZ on /?lang=en switches to Czech and drops the parameter', async () => {
        const store = stubStorage();
        renderApp('/?lang=en');
        expect(screen.getByTestId('l').textContent).toBe('en|?lang=en');
        await act(async () => { fireEvent.click(screen.getByRole('button', { name: /čeština|czech/i })); });
        await settle();
        expect(screen.getByTestId('l').textContent).toBe('cs|');
        expect(store.language).toBe('cs');
    });

    it('a Settings choice is not pulled back to the ?lang= the address carries', async () => {
        stubStorage();
        renderApp('/?lang=en');
        await act(async () => { fireEvent.click(screen.getByText('settings-uk')); });
        await settle();
        expect(screen.getByTestId('l').textContent).toBe('uk|?lang=en');
    });

    it('signed-out visitor on the landing page: Czech, not saved', () => {
        const store = stubStorage();
        renderApp('/');
        expect(screen.getByTestId('l').textContent).toBe('cs|');
        expect(store.language).toBeUndefined();
    });

    it('signed-in user at "/" with no saved choice keeps the browser language', () => {
        stubStorage({ 'sb-abc-auth-token': '{}' });
        renderApp('/');
        expect(screen.getByTestId('l').textContent).toBe('en|');
    });

    it('saves the language in use once someone signs in', () => {
        const store = stubStorage();
        auth.user = { id: 'u1' };
        renderApp('/signup');
        expect(store.language).toBe('cs');
    });
});
