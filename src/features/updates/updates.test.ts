import { describe, expect, it } from 'vitest';
import { renderChangelog } from './changelog';
import { AppUpdateSchema, compareVersionsDesc, textFor, unseenCount, updateAnchor, type AppUpdate } from './types';

const post = (version: string, texts: AppUpdate['texts'], extra: Partial<AppUpdate> = {}): AppUpdate => ({
    id: version,
    version,
    released_on: '2026-12-15',
    codename: null,
    published: true,
    texts,
    ...extra,
});
const cz = { title: 'Kiosk', summary: 'Shrnutí', items: [{ kind: 'new' as const, text: 'Nový odkaz' }] };
const en = { title: 'Kiosk polish', summary: 'Summary', items: [{ kind: 'fixed' as const, text: 'A fix' }, { kind: 'new' as const, text: 'A link' }] };

describe("what's new: versions", () => {
    it('sorts newest first, by number not by text', () => {
        expect(['1.9.0', '1.16.1', '1.16.0', '1.10.2', '2.0.0'].sort(compareVersionsDesc)).toEqual(['2.0.0', '1.16.1', '1.16.0', '1.10.2', '1.9.0']);
    });
    it('builds anchors from versions', () => {
        expect(updateAnchor('1.16.1')).toBe('v1-16-1');
    });
});

describe("what's new: language fallback", () => {
    it('shows the reader’s language when the post has it', () => {
        expect(textFor(post('1.0.0', { cs: cz, en }), 'en')).toEqual({ text: en, fallback: false });
    });
    it('shows Czech to Slovak, Ukrainian and English readers when their language is missing', () => {
        for (const lang of ['sk', 'uk', 'en'] as const) expect(textFor(post('1.0.0', { cs: cz }), lang)).toEqual({ text: cz, fallback: true });
    });
    it('treats an empty title as missing', () => {
        expect(textFor(post('1.0.0', { cs: cz, uk: { title: ' ', summary: '', items: [] } }), 'uk')?.text).toBe(cz);
    });
    it('has nothing to show for an empty draft', () => {
        expect(textFor(post('1.0.0', {}), 'cs')).toBeNull();
    });
});

describe("what's new: rows from the database", () => {
    it('keeps good languages and drops broken ones', () => {
        const row = AppUpdateSchema.parse({ ...post('1.0.0', {}), texts: { cs: cz, xx: { title: 'x' }, en: { title: 'Only a title' } } });
        expect(Object.keys(row.texts).sort()).toEqual(['cs', 'en']);
        expect(row.texts.en).toEqual({ title: 'Only a title', summary: '', items: [] });
    });
});

describe('CHANGELOG.md', () => {
    it('renders published posts in English, Czech where English is missing, items grouped by kind', () => {
        const md = renderChangelog([post('1.16.1', { cs: cz, en }), post('1.16.0', { cs: cz }, { codename: 'Hradec' }), post('1.15.0', { cs: cz }, { published: false })]);
        expect(md).toContain('## 1.16.1 — 2026-12-15\n\n**Kiosk polish.** Summary\n\n### New\n\n- A link\n\n### Fixed\n\n- A fix');
        expect(md).toContain('## 1.16.0 “Hradec” — 2026-12-15\n\n**Kiosk.** Shrnutí');
        expect(md).not.toContain('1.15.0');
    });
});

describe('unseenCount', () => {
    const versions = ['1.16.1', '1.16.0', '1.15.9'];
    it('is 0 for a first visit and for the latest release', () => {
        expect(unseenCount(versions, null)).toBe(0);
        expect(unseenCount(versions, '1.16.1')).toBe(0);
    });
    it('counts the releases above the last seen one', () => {
        expect(unseenCount(versions, '1.15.9')).toBe(2);
    });
    it('counts only newer versions when the seen version is gone', () => {
        expect(unseenCount(versions, '0.0.1')).toBe(3);
        expect(unseenCount(['1.16.1', '1.15.9'], '1.16.0')).toBe(1);
        expect(unseenCount(['1.16.1', '1.15.9'], '1.17.0')).toBe(0);
    });
});
