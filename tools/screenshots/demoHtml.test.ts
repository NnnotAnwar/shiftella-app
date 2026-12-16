import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { stripLandingSeo } from './demoHtml';

describe('demo page head', () => {
    const html = stripLandingSeo(readFileSync('index.html', 'utf8'));

    it('drops the Czech landing SEO so browsers do not offer to translate the demo', () => {
        expect(html).toContain('<title>Shiftella</title>');
        expect(html).not.toMatch(/name="description"|property="og:|name="twitter:|rel="canonical"|application\/ld\+json/);
        expect(html).not.toMatch(/rozpis směn/i);
    });

    it('keeps the app shell', () => {
        expect(html).toContain('id="root"');
        expect(html).toMatch(/<script type="module"/);
    });
});
