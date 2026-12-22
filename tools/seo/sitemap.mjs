/**
 * Adds every /docs/<slug> page (help articles, guides, tools — DOCS_ITEMS) to
 * public/sitemap.xml, in all four languages like the /docs hub itself: Czech at
 * the bare path, the others with ?lang=, each with its hreflang alternates
 * (cs = x-default) — the same addresses useDocumentMeta sets as canonical.
 * The block sits between two marker comments right after the /docs entries and
 * is replaced on every run; the rest of the sitemap is left as is.
 *
 * Run after adding / removing a docs article, guide or tool:
 *   node tools/seo/sitemap.mjs
 * (src/features/docs/sitemap.test.ts fails while the sitemap is out of date.)
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import createJiti from 'jiti';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const src = (p) => resolve(root, 'src', p);
const jiti = createJiti(import.meta.url, {
    alias: { '@app': src('app'), '@features': src('features'), '@shared': src('shared'), '@': src('') },
    interopDefault: true,
});
const { DOCS_ITEMS } = jiti(src('features/docs/docsIndex.ts'));
const { docsSitemapBlock, replaceDocsSitemapBlock } = jiti(src('features/docs/sitemapBlock.ts'));

const file = resolve(root, 'public/sitemap.xml');
const before = readFileSync(file, 'utf8');
const after = replaceDocsSitemapBlock(before, docsSitemapBlock(DOCS_ITEMS.map((i) => i.slug)));
if (after === before) {
    console.log('sitemap.xml is up to date');
} else {
    writeFileSync(file, after);
    console.log(`sitemap.xml: ${DOCS_ITEMS.length} docs pages × 4 languages`);
}
