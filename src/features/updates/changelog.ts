import type { UpdateMeta } from './updatesMeta';
import type { UpdateKind, UpdateTexts } from './posts/types';

const HEADINGS: Record<UpdateKind, string> = { new: 'New', improved: 'Improved', fixed: 'Fixed' };

/**
 * CHANGELOG.md in the repository root, rendered from the English posts — the
 * same user-facing changelog as shiftella.app/updates. A test keeps the file in
 * step (see updates.test.ts for how to regenerate it).
 */
export function renderChangelog(list: readonly UpdateMeta[], texts: UpdateTexts): string {
    const out = [
        '# Changelog',
        '',
        'What changed in Shiftella for its users, newest first. The same notes, in Czech, English, Slovak and Ukrainian, are at https://shiftella.app/updates and in the app under Announcements → What’s new.',
        '',
        '<!-- Generated from src/features/updates/posts/en.ts — do not edit by hand. -->',
    ];
    for (const meta of list) {
        const t = texts[meta.version];
        if (!t) continue;
        out.push('', `## ${meta.version}${meta.codename ? ` “${meta.codename}”` : ''} — ${meta.date}`, '', `**${t.title}.** ${t.summary}`);
        for (const kind of ['new', 'improved', 'fixed'] as const) {
            const items = t.items.filter((i) => i.kind === kind);
            if (items.length === 0) continue;
            out.push('', `### ${HEADINGS[kind]}`, '', ...items.map((i) => `- ${i.text}`));
        }
    }
    return `${out.join('\n')}\n`;
}
