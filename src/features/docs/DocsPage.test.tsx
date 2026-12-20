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

vi.mock('@shared/preferences/PreferencesContext', () => ({ usePreferences: vi.fn() }));
vi.mock('@features/billing/useBilling', () => ({ useFreeBeta: () => ({ freeBeta: true, isLoading: false }) }));
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => false } }));
vi.mock('@features/auth/AuthShell', () => ({ LanguageToggle: () => null, ThemeToggle: () => null }));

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

    it('a help article embeds the live demo on its screen, on request', async () => {
        setLanguage('cs');
        renderAt('/docs/rota-plan');
        const article = HELP_ARTICLES.find((a) => a.id === 'rota-plan')!;
        const url = `/demo/index.html#${article.route}`;
        expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(article.content.cs.title);
        // Nothing heavy loads until asked; full screen is always one click away.
        expect(document.querySelector('iframe')).toBeNull();
        expect(screen.getByRole('link', { name: /Celá obrazovka/ })).toHaveAttribute('href', url);
        await userEvent.click(screen.getByRole('button', { name: /Spustit demo tady/ }));
        const frame = screen.getByTitle('Živé demo Shiftelly');
        expect(frame).toHaveAttribute('src', url);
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
        fireEvent.change(screen.getByLabelText(DOCS.en.dpp.worked), { target: { value: '295' } });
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
