import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DOCS_ITEMS } from './docsIndex';
import { docsSitemapBlock, replaceDocsSitemapBlock } from './sitemapBlock';

const xml = readFileSync(resolve(__dirname, '../../../public/sitemap.xml'), 'utf8');

describe('public/sitemap.xml — docs pages', () => {
    it('lists every /docs/<slug> page in all four languages (run node tools/seo/sitemap.mjs)', () => {
        expect(xml).toContain(docsSitemapBlock(DOCS_ITEMS.map((i) => i.slug)));
    });

    it('regenerating changes nothing else', () => {
        const block = docsSitemapBlock(DOCS_ITEMS.map((i) => i.slug));
        expect(replaceDocsSitemapBlock(xml, block)).toBe(xml);
    });

    it('a Czech article links its language versions (cs = x-default)', () => {
        const block = docsSitemapBlock(['clock-in']);
        expect(block).toContain('<loc>https://shiftella.app/docs/clock-in</loc>');
        expect(block).toContain('<loc>https://shiftella.app/docs/clock-in?lang=uk</loc>');
        expect(block).toContain('hreflang="x-default" href="https://shiftella.app/docs/clock-in"');
    });
});
