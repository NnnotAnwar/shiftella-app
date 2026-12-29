import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { LANGUAGES, translations, type Language, type TranslationKey } from '@shared/i18n/translations';
import { usePreferences } from '@shared/preferences/PreferencesContext';
import { HELP_ARTICLES } from '@features/help/articles';
import { DOCS } from './docsContent';
import { DOCS_ITEMS, findDocsItem, searchDocs } from './docsIndex';
import { DocsPage } from './DocsPage';
import { GUIDES } from './guides';

vi.mock('@shared/preferences/PreferencesContext', () => {
    const usePreferences = vi.fn();
    // Playgrounds reuse app components that read t via useTranslation / useLanguageStrings.
    return { usePreferences, useTranslation: () => usePreferences().t, useLanguageStrings: () => true };
});
vi.mock('@features/billing/useBilling', () => ({ useFreeBeta: () => ({ freeBeta: true, isLoading: false }) }));
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => false } }));
vi.mock('@features/auth/AuthShell', () => ({ LanguageToggle: () => null, ThemeToggle: () => null }));

// jsdom has no ResizeObserver; the analytics playground's charts observe their size.
globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
} as unknown as typeof ResizeObserver;

const tFor = (language: Language) => (key: TranslationKey) => translations[language][key] ?? translations.en[key];

function setLanguage(language: Language) {
    vi.mocked(usePreferences).mockReturnValue({ language, t: tFor(language) } as never);
}

function renderAt(path: string) {
    return render(
        <MemoryRouter initialEntries={[path]}>
            <Routes>
                <Route path="/docs" element={<DocsPage />} />
                <Route path="/docs/:slug" element={<DocsPage />} />
            </Routes>
        </MemoryRouter>,
    );
}

beforeEach(() => {
    window.scrollTo = vi.fn() as never;
    document.head.innerHTML = '<meta name="description" content="static">';
});

describe('docs content', () => {
    it('has one unique slug per entry: 3 tools, the guides and every help article', () => {
        const slugs = DOCS_ITEMS.map((i) => i.slug);
        expect(new Set(slugs).size).toBe(slugs.length);
        expect(slugs).toHaveLength(3 + GUIDES.length + HELP_ARTICLES.length);
    });

    it('guides have the same shape in every language, and their /docs links lead somewhere', () => {
        for (const g of GUIDES) {
            const cs = g.content.cs;
            for (const { code } of LANGUAGES) {
                const x = g.content[code];
                expect(x.blocks.map((b) => b.kind), `${g.id} ${code}`).toEqual(cs.blocks.map((b) => b.kind));
                expect(x.faq?.length ?? 0, `${g.id} ${code} faq`).toBe(cs.faq?.length ?? 0);
                expect(x.stats?.length ?? 0, `${g.id} ${code} stats`).toBe(cs.stats?.length ?? 0);
            }
        }
        const allText = JSON.stringify([GUIDES, DOCS]);
        for (const [, slug] of allText.matchAll(/\]\(\/docs\/([\w-]+)\)/g)) expect(findDocsItem(slug), slug).toBeDefined();
    });

    it('every language names all 13 holidays (Czech is the source)', () => {
        for (const code of ['en', 'sk', 'uk'] as const) expect(Object.keys(DOCS[code].holidays.names)).toHaveLength(13);
    });

    it('search is diacritics-blind and covers tools, guides and help', () => {
        const t = tFor('cs');
        expect(searchDocs('kalkulacka', DOCS.cs, 'cs', t)[0].slug).toBe('dpp-calculator');
        expect(searchDocs('prestavky', DOCS.cs, 'cs', t).map((i) => i.slug)).toContain('breaks-and-rest');
        expect(searchDocs('Відпустка', DOCS.uk, 'uk', tFor('uk')).some((i) => i.kind === 'article')).toBe(true);
        expect(searchDocs('zzzz-nothing', DOCS.cs, 'cs', t)).toEqual([]);
    });
});

describe('DocsPage', () => {
    it.each(LANGUAGES.map((l) => l.code))('overview renders in %s with tools, guides and help topics', (code) => {
        setLanguage(code);
        renderAt('/docs');
        const c = DOCS[code];
        expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(c.title);
        expect(screen.getByRole('heading', { name: c.sections.tools.title })).toBeInTheDocument();
        expect(screen.getByRole('heading', { name: c.sections.guides.title })).toBeInTheDocument();
        expect(screen.getAllByRole('link', { name: new RegExp(c.dpp.title) })[0]).toHaveAttribute('href', '/docs/dpp-calculator');
        expect(document.title).toContain(c.metaTitle);
    });

    it('a help article links to the full demo on its screen', () => {
        setLanguage('cs');
        renderAt('/docs/rota-plan');
        const article = HELP_ARTICLES.find((a) => a.id === 'rota-plan')!;
        expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(article.content.cs.title);
        expect(screen.getByRole('link', { name: /Vyzkoušet v demu/ })).toHaveAttribute('href', `/demo/index.html#${article.route}`);
        // Core feature: on every plan.
        expect(screen.getByText('Ve všech tarifech, i v bezplatném.')).toBeInTheDocument();
    });

    it('says which plan a gated feature needs, from the plan catalog', () => {
        setLanguage('en');
        renderAt('/docs/venue-network');
        expect(screen.getByText('From the Team plan.')).toBeInTheDocument();
        renderAt('/docs/analytics-activity');
        expect(screen.getByText('From the Business plan.')).toBeInTheDocument();
    });

    it('the venue-network playground follows the app rule', async () => {
        setLanguage('en');
        renderAt('/docs/venue-network');
        const pg = await screen.findByRole('region', { name: 'Try it' });
        const user = userEvent.setup();
        const q = within(pg);
        // Save the café network, switch the check on, then clock in from mobile data.
        await user.click(await q.findByRole('button', { name: /Use the network I'm connected to now/ }));
        await user.click(q.getByRole('switch'));
        await user.click(q.getByRole('radio', { name: 'Mobile data' }));
        await user.click(q.getByRole('button', { name: 'Clock in' }));
        expect(q.getByRole('status')).toHaveTextContent('Clock-in refused');
        // Another phone on the same IPv6 network gets through once the IPv6 network is saved.
        await user.click(q.getByRole('radio', { name: 'Café Wi-Fi over IPv6' }));
        await user.click(q.getByRole('button', { name: /Use the network I'm connected to now/ }));
        await user.click(q.getByRole('radio', { name: 'Café Wi-Fi, another phone (IPv6)' }));
        await user.click(q.getByRole('button', { name: 'Clock in' }));
        expect(q.getByRole('status')).toHaveTextContent('2001:db8:1:2::/64');
    });

    // ~42 pages per language: one test per language, with room for slow CI runners.
    it.each(LANGUAGES.map((l) => l.code))('every entry opens in %s without crashing', (code) => {
        setLanguage(code);
        for (const item of DOCS_ITEMS) {
            const { unmount } = renderAt(`/docs/${item.slug}`);
            expect(screen.getByRole('heading', { level: 1 }), `${code} ${item.slug}`).toBeInTheDocument();
            unmount();
        }
    }, 30_000);

    it('the DPP calculator reacts to input', () => {
        setLanguage('en');
        renderAt('/docs/dpp-calculator');
        // 299 h: over the limit on any day of the year, 31 December included (the plan runs to the year's end).
        fireEvent.change(screen.getByLabelText(DOCS.en.dpp.worked), { target: { value: '299' } });
        fireEvent.change(screen.getByLabelText(DOCS.en.dpp.perWeek), { target: { value: '10' } });
        expect(screen.getByText(/goes .* over the 300-hour limit/)).toBeInTheDocument();
    });

    it('the template offers the file in the reader language and the others', () => {
        setLanguage('uk');
        renderAt('/docs/rota-template');
        expect(screen.getByRole('link', { name: DOCS.uk.template.download })).toHaveAttribute('href', '/nastroje/rozpis-smen-sablona-uk.xlsx');
        const others = screen.getByText(DOCS.uk.template.otherLanguages).closest('p')!;
        expect(within(others).getAllByRole('link')).toHaveLength(3);
    });

    it('an unknown slug goes back to the overview', () => {
        setLanguage('cs');
        renderAt('/docs/nope');
        expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(DOCS.cs.title);
    });
});
