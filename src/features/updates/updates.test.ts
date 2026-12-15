import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LANGUAGES as LANGS, type Language } from '@shared/i18n/translations';
import { UPDATE_LIST, updateAnchor } from './updatesMeta';
import { unseenCount } from './updatesSeen';
import { loadUpdateTexts } from './useUpdateTexts';
import { renderChangelog } from './changelog';
import type { UpdateTexts } from './posts/types';

const LANGUAGES: Language[] = LANGS.map((l) => l.code);
const load = async () => Object.fromEntries(await Promise.all(LANGUAGES.map(async (l) => [l, await loadUpdateTexts(l)] as const))) as Record<Language, UpdateTexts>;

describe("what's new: release list", () => {
    it('has unique versions, newest first', () => {
        const versions = UPDATE_LIST.map((p) => p.version);
        expect(new Set(versions).size).toBe(versions.length);
        const key = (v: string) => v.split('.').map((x) => x.padStart(4, '0')).join('.');
        expect([...versions].sort((a, b) => key(b).localeCompare(key(a)))).toEqual(versions);
        const dates = UPDATE_LIST.map((p) => p.date);
        for (const d of dates) expect(d).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect([...dates].sort().reverse()).toEqual(dates);
    });

    it('has a post for the current minor release', () => {
        const minor = (v: string) => v.split('.').slice(0, 2).join('.');
        expect(minor(UPDATE_LIST[0].version)).toBe(minor(__APP_VERSION__));
    });

    it('gives town names to minor releases only', () => {
        for (const p of UPDATE_LIST) if (p.codename) expect(p.version, p.version).toMatch(/^\d+\.\d+\.0$/);
    });

    it('builds anchors from versions', () => {
        expect(updateAnchor('1.16.1')).toBe('v1-16-1');
    });
});

describe("what's new: texts", () => {
    it('has every release, and only those, in every language', async () => {
        const texts = await load();
        const versions = UPDATE_LIST.map((p) => p.version).sort();
        for (const lang of LANGUAGES) expect(Object.keys(texts[lang]).sort(), lang).toEqual(versions);
    });

    it('says the same thing in every language (same items, same order)', async () => {
        const texts = await load();
        for (const { version } of UPDATE_LIST) {
            const kinds = (lang: Language) => texts[lang][version].items.map((i) => i.kind).join();
            for (const lang of LANGUAGES) {
                const c = texts[lang][version];
                expect(c.title.trim(), `${version} ${lang}`).not.toBe('');
                expect(c.summary.trim(), `${version} ${lang}`).not.toBe('');
                expect(c.items.length, `${version} ${lang}`).toBeGreaterThan(0);
                expect(kinds(lang), `${version} ${lang}`).toBe(kinds('en'));
                for (const i of c.items) expect(i.text.trim(), `${version} ${lang}`).not.toBe('');
            }
        }
    });

    it('shows no prices (the native apps show this page too)', async () => {
        const texts = await load();
        for (const lang of LANGUAGES)
            for (const [version, c] of Object.entries(texts[lang]))
                for (const s of [c.title, c.summary, ...c.items.map((i) => i.text)]) expect(s, `${version} ${lang}`).not.toMatch(/\d\s*(Kč|CZK|€|EUR)|\$\s*\d/);
    });
});

describe('CHANGELOG.md', () => {
    // Regenerate after adding a post: UPDATE_CHANGELOG=1 npx vitest run src/features/updates
    it('matches the English posts', async () => {
        const file = resolve(process.cwd(), 'CHANGELOG.md');
        const md = renderChangelog(UPDATE_LIST, await loadUpdateTexts('en'));
        if (process.env.UPDATE_CHANGELOG) writeFileSync(file, md);
        expect(existsSync(file) ? readFileSync(file, 'utf8') : '').toBe(md);
    });
});

describe('unseenCount', () => {
    it('is 0 for a first visit and for the latest release', () => {
        expect(unseenCount(UPDATE_LIST, null)).toBe(0);
        expect(unseenCount(UPDATE_LIST, UPDATE_LIST[0].version)).toBe(0);
    });
    it('counts the posts above the last seen one', () => {
        expect(unseenCount(UPDATE_LIST, UPDATE_LIST[2].version)).toBe(2);
    });
    it('counts everything when the seen version is gone', () => {
        expect(unseenCount(UPDATE_LIST, '0.0.1')).toBe(UPDATE_LIST.length);
    });
});
