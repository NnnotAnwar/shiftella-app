import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { PRICES } from '@features/billing/plans';
import { GOOGLE_PLAY_URL } from '@shared/brand';

/** Static SEO files must stay in step with the app (index.html can't import plans.ts). */
const root = resolve(__dirname, '../../..');
const read = (p: string) => readFileSync(resolve(root, p), 'utf-8');

describe('SEO files', () => {
    it('index.html JSON-LD offers match billing/plans.ts', () => {
        const html = read('index.html');
        const json = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)?.[1];
        expect(json).toBeTruthy();
        const data = JSON.parse(json!);
        expect(data['@type']).toBe('SoftwareApplication');
        const price = (name: string) => Number(data.offers.find((o: { name: string }) => o.name === name).price);
        expect(price('Free')).toBe(0);
        expect(price('Team')).toBe(PRICES.team.month.czk);
        expect(price('Business')).toBe(PRICES.business.month.czk);
    });

    it('static files link the same Google Play page as the app', () => {
        for (const f of ['index.html', 'src/seo/partials/cta.html', 'src/seo/partials/footer.html']) expect(read(f)).toContain(`"${GOOGLE_PLAY_URL}"`);
    });

    it('index.html has Open Graph + Twitter tags pointing at the OG image', () => {
        const html = read('index.html');
        expect(html).toMatch(/property="og:image" content="https:\/\/shiftella\.app\/og-image\.png(\?v=\d+)?"/);
        expect(html).toContain('name="twitter:card" content="summary_large_image"');
    });

    it('index.html has no static canonical (served for every route; useDocumentMeta sets it per page)', () => {
        expect(read('index.html')).not.toMatch(/<link rel="canonical"/);
    });

    it('sitemap lists every language of "/" and "/docs" with hreflang alternates', () => {
        const sitemap = read('public/sitemap.xml');
        for (const path of ['/', '/docs']) {
            for (const q of ['', '?lang=en', '?lang=sk', '?lang=uk']) expect(sitemap).toContain(`<loc>https://shiftella.app${path}${q}</loc>`);
            expect(sitemap).toContain(`hreflang="x-default" href="https://shiftella.app${path}"`);
        }
    });

    it('robots.txt keeps the app out and points at the sitemap', () => {
        const robots = read('public/robots.txt');
        for (const p of ['/overview', '/schedule', '/admin', '/settings', '/billing']) expect(robots).toContain(`Disallow: ${p}`);
        expect(robots).toContain('Sitemap: https://shiftella.app/sitemap.xml');
        const sitemap = read('public/sitemap.xml');
        for (const p of ['/', '/login', '/signup', '/privacy', '/terms', '/dpa']) expect(sitemap).toContain(`<loc>https://shiftella.app${p}</loc>`);
    });
});

describe('static tools & guides (src/seo/)', () => {
    it('every page exists, is in the sitemap, and carries canonical, description and JSON-LD', async () => {
        const { SEO_PAGES, SITE } = await import('../../seo/pages');
        const sitemap = read('public/sitemap.xml');
        for (const p of SEO_PAGES) {
            expect(sitemap).toContain(`<loc>${SITE}${p.path}</loc>`);
            const html = read(p.file);
            expect(html).toContain(`<link rel="canonical" href="${SITE}${p.path}" />`);
            expect(html).toMatch(/<meta name="description" content="[^"]{60,}"/);
            expect(html).toContain('application/ld+json');
            expect(html).toContain('<!-- seo:header -->');
            expect(html).toContain('<!-- seo:footer -->');
            // CSP: no inline scripts besides JSON-LD.
            expect(html.match(/<script(?![^>]*(type="module" src=|type="application\/ld\+json"))/g)).toBeNull();
        }
    });
});
