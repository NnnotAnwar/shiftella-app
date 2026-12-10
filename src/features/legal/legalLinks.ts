/**
 * --- LEGAL LINKS ---
 * The legal texts are plain strings. They mention the other legal pages by
 * path ("/dpa", "/privacy") and the support address; the page turns those into
 * links. Pure, so it is unit-tested without rendering.
 */

export type LegalSegment =
    | { kind: 'text'; text: string }
    | { kind: 'page'; text: string; to: string }
    | { kind: 'email'; text: string; href: string };

// A legal path not glued to a word or URL ("shiftella.app/dpa" stays text), or an email address.
const TOKEN = /(?<![\w./-])(\/(?:privacy|terms|dpa|delete-account))(?![\w/-])|([\w.+-]+@[\w-]+(?:\.[\w-]+)+)/g;

export function splitLegalLinks(text: string): LegalSegment[] {
    const out: LegalSegment[] = [];
    let last = 0;
    for (const m of text.matchAll(TOKEN)) {
        const at = m.index ?? 0;
        if (at > last) out.push({ kind: 'text', text: text.slice(last, at) });
        if (m[1]) out.push({ kind: 'page', text: m[1], to: m[1] });
        else out.push({ kind: 'email', text: m[2], href: `mailto:${m[2]}` });
        last = at + m[0].length;
    }
    if (last < text.length) out.push({ kind: 'text', text: text.slice(last) });
    return out;
}
