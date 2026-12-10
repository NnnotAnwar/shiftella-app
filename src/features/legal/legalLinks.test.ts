import { describe, it, expect } from 'vitest';
import { splitLegalLinks } from './legalLinks';

describe('splitLegalLinks', () => {
    it('turns legal paths and email addresses into links', () => {
        expect(splitLegalLinks('See /dpa or write to support@shiftella.app.')).toEqual([
            { kind: 'text', text: 'See ' },
            { kind: 'page', text: '/dpa', to: '/dpa' },
            { kind: 'text', text: ' or write to ' },
            { kind: 'email', text: 'support@shiftella.app', href: 'mailto:support@shiftella.app' },
            { kind: 'text', text: '.' },
        ]);
    });

    it('links a path in parentheses and leaves URLs, other paths and commands as text', () => {
        expect(splitLegalLinks('(/terms)')).toEqual([
            { kind: 'text', text: '(' },
            { kind: 'page', text: '/terms', to: '/terms' },
            { kind: 'text', text: ')' },
        ]);
        for (const plain of ['shiftella.app/terms', 'https://shiftella.app', '/stop', '/termsx', '/privacy/x']) {
            expect(splitLegalLinks(plain), plain).toEqual([{ kind: 'text', text: plain }]);
        }
    });

    it('returns plain text unchanged', () => {
        expect(splitLegalLinks('Nothing here.')).toEqual([{ kind: 'text', text: 'Nothing here.' }]);
    });
});
