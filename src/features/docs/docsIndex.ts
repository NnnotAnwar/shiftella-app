import type { Language, TranslationKey } from '@shared/i18n/translations';
import { HELP_ARTICLES } from '@features/help/articles';
import { arrange, fold, resolveLabels } from '@features/help/helpLogic';
import type { HelpArticle, HelpTopic } from '@features/help/types';
import type { DocsCopy } from './docsContent';
import { GUIDES, type Guide } from './guides';

/**
 * --- DOCS: WHAT'S IN IT ---
 * One list of everything on /docs, in reading order: the app's features (the
 * help articles, by topic), the labour-law guides, then the free tools. Each entry has a
 * slug that is its URL (/docs/<slug>); help articles keep their help-centre id,
 * so /docs/rota-plan and the in-app /help?a=rota-plan are the same article.
 */

export const TOOL_SLUGS = ['dpp-calculator', 'holidays', 'rota-template'] as const;
export type ToolSlug = (typeof TOOL_SLUGS)[number];

/** Which block of DocsCopy holds each tool's text. */
export const TOOL_COPY = { 'dpp-calculator': 'dpp', holidays: 'holidays', 'rota-template': 'template' } as const satisfies Record<ToolSlug, keyof DocsCopy>;

/** The Czech static page of each tool (kept for search engines). */
export const TOOL_CZECH_PAGE: Record<ToolSlug, string> = {
    'dpp-calculator': '/nastroje/kalkulacka-dpp.html',
    holidays: '/nastroje/svatky-a-fond-pracovni-doby.html',
    'rota-template': '/nastroje/sablona-rozpis-smen.html',
};

export type DocsItem =
    | { kind: 'tool'; slug: ToolSlug }
    | { kind: 'guide'; slug: Guide['id']; guide: Guide }
    | { kind: 'article'; slug: HelpArticle['id']; article: HelpArticle; topic: HelpTopic };

export interface DocsTopic {
    topic: HelpTopic;
    labelKey: TranslationKey;
    items: Extract<DocsItem, { kind: 'article' }>[];
}

/** The app's help articles by topic, in the help centre's order. */
export const DOCS_TOPICS: DocsTopic[] = arrange(HELP_ARTICLES, () => true).map((g) => ({
    topic: g.topic,
    labelKey: g.labelKey,
    items: g.articles.map(({ article }) => ({ kind: 'article' as const, slug: article.id, article, topic: article.topic })),
}));

export const DOCS_ITEMS: DocsItem[] = [
    ...DOCS_TOPICS.flatMap((g) => g.items),
    ...GUIDES.map((guide) => ({ kind: 'guide' as const, slug: guide.id, guide })),
    ...TOOL_SLUGS.map((slug) => ({ kind: 'tool' as const, slug })),
];

export const findDocsItem = (slug: string | undefined): DocsItem | undefined => DOCS_ITEMS.find((i) => i.slug === slug);

export const docsPath = (item: DocsItem) => `/docs/${item.slug}`;

type T = (key: TranslationKey) => string;

export function itemTitle(item: DocsItem, c: DocsCopy, language: Language): string {
    if (item.kind === 'tool') return c[TOOL_COPY[item.slug]].title;
    if (item.kind === 'guide') return item.guide.content[language].title;
    return item.article.content[language].title;
}

export function itemSummary(item: DocsItem, c: DocsCopy, language: Language, t: T): string {
    if (item.kind === 'tool') return c[TOOL_COPY[item.slug]].summary;
    if (item.kind === 'guide') return item.guide.content[language].summary;
    return resolveLabels(item.article.content[language].summary, t);
}

/** All the words a reader might search an entry by, in their language. */
function haystack(item: DocsItem, c: DocsCopy, language: Language, t: T): string {
    if (item.kind === 'tool') {
        const tool = c[TOOL_COPY[item.slug]];
        return [tool.title, tool.eyebrow, tool.summary, tool.lead].join(' ');
    }
    if (item.kind === 'guide') {
        const g = item.guide.content[language];
        const blocks = g.blocks.map((b) => (b.kind === 'list' ? b.items.join(' ') : b.kind === 'table' ? b.rows.flat().join(' ') : b.text));
        return [g.title, g.headline, g.eyebrow, g.lead, ...blocks, ...(g.faq ?? []).map((f) => `${f.q} ${f.a}`)].join(' ');
    }
    const a = item.article.content[language];
    return resolveLabels([a.title, a.summary, ...a.steps, a.tip ?? '', a.keywords ?? ''].join(' '), t);
}

/**
 * Entries matching every word of the query (diacritics-blind, any order). Titles
 * that match rank first; within that, reading order stays.
 */
export function searchDocs(query: string, c: DocsCopy, language: Language, t: T): DocsItem[] {
    const words = fold(query).split(/\s+/).filter(Boolean);
    if (words.length === 0) return [];
    const scored = DOCS_ITEMS.map((item, index) => {
        const text = fold(haystack(item, c, language, t));
        if (!words.every((w) => text.includes(w))) return null;
        const title = fold(itemTitle(item, c, language));
        return { item, index, inTitle: words.every((w) => title.includes(w)) };
    }).filter((x) => x !== null);
    scored.sort((a, b) => Number(b.inTitle) - Number(a.inTitle) || a.index - b.index);
    return scored.map((s) => s.item);
}
