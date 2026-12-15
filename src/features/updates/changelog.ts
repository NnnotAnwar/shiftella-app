import { textFor, type AppUpdate, type UpdateKind } from './types';

const HEADINGS: Record<UpdateKind, string> = { new: 'New', improved: 'Improved', fixed: 'Fixed' };

/**
 * CHANGELOG.md in the repository root, rendered from the published posts in
 * English (Czech where a post has no English) — the same notes as
 * shiftella.app/updates. Regenerate at every release:
 *   npx jiti tools/update-changelog.ts
 */
export function renderChangelog(posts: readonly AppUpdate[]): string {
    const out = [
        '# Changelog',
        '',
        'What changed in Shiftella for its users, newest first. The same notes, in Czech, English, Slovak and Ukrainian, are at https://shiftella.app/updates and in the app under Announcements → What’s new.',
        '',
        '<!-- Generated from the published What’s new posts (npx jiti tools/update-changelog.ts) — do not edit by hand. -->',
    ];
    for (const post of posts) {
        if (!post.published) continue;
        const t = textFor(post, 'en')?.text;
        if (!t) continue;
        out.push('', `## ${post.version}${post.codename ? ` “${post.codename}”` : ''} — ${post.released_on}`, '', `**${t.title}.** ${t.summary}`.trimEnd());
        for (const kind of ['new', 'improved', 'fixed'] as const) {
            const items = t.items.filter((i) => i.kind === kind);
            if (items.length === 0) continue;
            out.push('', `### ${HEADINGS[kind]}`, '', ...items.map((i) => `- ${i.text}`));
        }
    }
    return `${out.join('\n')}\n`;
}
