import { Fragment, type ReactNode } from 'react';
import { Link } from 'react-router-dom';

const LINK = 'font-semibold text-emerald-700 underline decoration-emerald-500/30 underline-offset-2 hover:decoration-emerald-500 dark:text-emerald-300';

/** `**bold**` and `[text](/path)` — the only inline markup in docs copy and guides. */
const TOKEN = /\*\*(.+?)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g;

/**
 * Docs prose with its inline markup rendered. Links inside the SPA (/docs/…, /signup)
 * stay client-side; anything else is a plain link.
 */
export function DocsText({ text }: { text: string }) {
    const parts: ReactNode[] = [];
    let last = 0;
    for (const m of text.matchAll(TOKEN)) {
        if (m.index > last) parts.push(text.slice(last, m.index));
        if (m[1] !== undefined) {
            parts.push(
                <strong key={m.index} className="font-semibold text-ink dark:text-white">
                    {m[1]}
                </strong>,
            );
        } else {
            const href = m[3];
            const internal = href.startsWith('/') && !href.includes('.');
            parts.push(
                internal ? (
                    <Link key={m.index} to={href} className={LINK}>
                        {m[2]}
                    </Link>
                ) : (
                    <a key={m.index} href={href} className={LINK}>
                        {m[2]}
                    </a>
                ),
            );
        }
        last = m.index + m[0].length;
    }
    if (last < text.length) parts.push(text.slice(last));
    return <>{parts.map((p, i) => (typeof p === 'string' ? <Fragment key={`t${i}`}>{p}</Fragment> : p))}</>;
}
