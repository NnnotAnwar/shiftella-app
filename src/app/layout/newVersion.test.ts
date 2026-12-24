import { describe, expect, it } from 'vitest';
import { entryOf } from './newVersion';

describe('entryOf', () => {
    it('finds the hashed main script among the other tags', () => {
        const html = '<script type="application/ld+json">{}</script><script type="module" crossorigin src="/demo/assets/index-Ab12.js"></script><link rel="modulepreload" href="/assets/react-1.js">';
        expect(entryOf(html)).toBe('/demo/assets/index-Ab12.js');
    });

    it('is null for a page that is not the app (a sign-in wall, an error page)', () => {
        expect(entryOf('<h1>502 Bad Gateway</h1>')).toBeNull();
    });
});
