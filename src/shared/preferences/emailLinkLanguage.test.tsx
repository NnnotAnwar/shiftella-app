import { describe, it, expect, vi, beforeEach } from 'vitest';

const auth = vi.hoisted(() => ({ user: null as { id: string } | null }));
vi.mock('@features/auth/AuthContext', () => ({ useAuthContext: () => auth }));
vi.mock('@shared/api/supabaseClient', () => ({ supabase: { from: () => ({ upsert: async () => ({}) }) } }));

import { render, screen, act } from '@testing-library/react';
import { PreferencesProvider, useEmailLinkLanguage, usePreferences } from './PreferencesContext';

function Page({ meta }: { meta: Record<string, unknown> }) {
    const { language } = usePreferences();
    const adopt = useEmailLinkLanguage();
    return (
        <>
            <p data-testid="l">{language}</p>
            <button onClick={() => adopt({ user_metadata: meta })}>signed-in</button>
        </>
    );
}

function open(meta: Record<string, unknown>) {
    window.history.replaceState({}, '', '/accept-invite');
    render(
        <PreferencesProvider>
            <Page meta={meta} />
        </PreferencesProvider>,
    );
}

function stubStorage(initial: Record<string, string> = {}) {
    const store: Record<string, string> = { ...initial };
    vi.stubGlobal('localStorage', {
        getItem: (k: string) => (k in store ? store[k] : null),
        setItem: (k: string, v: string) => void (store[k] = String(v)),
        removeItem: (k: string) => void delete store[k],
    });
    return store;
}

describe('pages opened from an email link follow the email language', () => {
    beforeEach(() => {
        vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en-US', 'en']);
    });

    it('nothing saved on this device → the email language (cs)', async () => {
        const store = stubStorage();
        open({ language: 'cs' });
        expect(screen.getByTestId('l').textContent).toBe('en');
        await act(async () => screen.getByText('signed-in').click());
        expect(screen.getByTestId('l').textContent).toBe('cs');
        expect(store.language).toBe('cs');
    });

    it('a language chosen on this device stays', async () => {
        stubStorage({ language: 'en' });
        open({ language: 'cs' });
        await act(async () => screen.getByText('signed-in').click());
        expect(screen.getByTestId('l').textContent).toBe('en');
    });

    it('no or unknown metadata language → unchanged', async () => {
        stubStorage();
        open({ language: 'de' });
        await act(async () => screen.getByText('signed-in').click());
        expect(screen.getByTestId('l').textContent).toBe('en');
    });
});
