import { describe, expect, it } from 'vitest';
import { LANGUAGES as LANGS, type Language } from '@shared/i18n/translations';
import { UPDATES, updateAnchor } from './updatesContent';
import { unseenCount } from './updatesSeen';

const LANGUAGES: Language[] = LANGS.map((l) => l.code);

describe("what's new content", () => {
    it('has unique versions, newest first', () => {
        const versions = UPDATES.map((p) => p.version);
        expect(new Set(versions).size).toBe(versions.length);
        const dates = UPDATES.map((p) => p.date);
        expect([...dates].sort().reverse()).toEqual(dates);
        for (const d of dates) expect(d).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    });

    it('has a post for the current minor release', () => {
        const minor = (v: string) => v.split('.').slice(0, 2).join('.');
        expect(minor(UPDATES[0].version)).toBe(minor(__APP_VERSION__));
    });

    it('says the same thing in every language', () => {
        for (const p of UPDATES) {
            const kinds = (lang: Language) => p.text[lang].items.map((i) => i.kind).join();
            for (const lang of LANGUAGES) {
                const c = p.text[lang];
                expect(c.title.trim(), `${p.version} ${lang}`).not.toBe('');
                expect(c.summary.trim(), `${p.version} ${lang}`).not.toBe('');
                expect(kinds(lang), `${p.version} ${lang}`).toBe(kinds('en'));
                for (const i of c.items) expect(i.text.trim()).not.toBe('');
            }
        }
    });

    it('shows no prices (the native apps show this page too)', () => {
        const all = UPDATES.flatMap((p) => LANGUAGES.flatMap((l) => [p.text[l].title, p.text[l].summary, ...p.text[l].items.map((i) => i.text)]));
        for (const s of all) expect(s).not.toMatch(/\d\s*(Kč|CZK|€|EUR)|\$\s*\d/);
    });

    it('builds anchors from versions', () => {
        expect(updateAnchor('1.16.1')).toBe('v1-16-1');
    });
});

describe('unseenCount', () => {
    const posts = UPDATES;
    it('is 0 for a first visit and for the latest release', () => {
        expect(unseenCount(posts, null)).toBe(0);
        expect(unseenCount(posts, posts[0].version)).toBe(0);
    });
    it('counts the posts above the last seen one', () => {
        expect(unseenCount(posts, posts[2].version)).toBe(2);
    });
    it('counts everything when the seen version is gone', () => {
        expect(unseenCount(posts, '0.0.1')).toBe(posts.length);
    });
});
