import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { Capacitor } from '@capacitor/core';
import { translate, type TranslationKey } from '@shared/i18n/translations';
import { LANDING } from './landingContent';
import { SiteHeader } from './SiteHeader';

vi.mock('@shared/preferences/PreferencesContext', () => ({ usePreferences: () => ({ language: 'cs', t: (k: TranslationKey) => translate('cs', k) }) }));
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: vi.fn(() => false) } }));
vi.mock('@features/auth/AuthShell', () => ({ LanguageToggle: () => null, ThemeToggle: () => null }));

const renderHeader = (page: 'landing' | 'docs') =>
    render(
        <MemoryRouter>
            <SiteHeader c={LANDING.cs} page={page} />
        </MemoryRouter>,
    );
const button = () => screen.getByRole('button', { name: 'Menu' });
const menu = () => document.getElementById('site-menu');

beforeEach(() => vi.mocked(Capacitor.isNativePlatform).mockReturnValue(false));

describe('SiteHeader phone menu', () => {
    it('opens every link in one list and closes after a choice', () => {
        renderHeader('landing');
        expect(menu()).toBeNull();
        expect(button()).toHaveAttribute('aria-expanded', 'false');
        fireEvent.click(button());
        expect(button()).toHaveAttribute('aria-expanded', 'true');
        const links = within(menu()!).getAllByRole('link');
        expect(links.map((l) => l.getAttribute('href'))).toEqual(['#features', '#law', '#pricing', '/docs', '/updates', '/demo/index.html', '/signup']);
        fireEvent.click(links[2]);
        expect(menu()).toBeNull();
    });

    it('closes on Escape (focus back on the button) and on a tap outside', () => {
        renderHeader('landing');
        fireEvent.click(button());
        fireEvent.keyDown(within(menu()!).getAllByRole('link')[0], { key: 'Escape' });
        expect(menu()).toBeNull();
        expect(button()).toHaveFocus();
        fireEvent.click(button());
        fireEvent.click(screen.getByTestId('site-menu-backdrop'));
        expect(menu()).toBeNull();
    });

    it('off the landing page the sections lead back to it and the current page is marked', () => {
        renderHeader('docs');
        fireEvent.click(button());
        const q = within(menu()!);
        expect(q.getByRole('link', { name: LANDING.cs.nav.pricing })).toHaveAttribute('href', '/#pricing');
        expect(q.getByRole('link', { name: LANDING.cs.nav.tools })).toHaveAttribute('aria-current', 'page');
    });

    it('has no menu in the native apps', () => {
        vi.mocked(Capacitor.isNativePlatform).mockReturnValue(true);
        renderHeader('docs');
        expect(screen.queryByRole('button', { name: 'Menu' })).toBeNull();
    });
});
