import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { usePreferences } from '@shared/preferences/PreferencesContext';
import { INTL_LOCALE, type TranslationKey } from '@shared/i18n/translations';
import { UPDATES, updateAnchor, type UpdateKind, type UpdatePost } from './updatesContent';

const KINDS: readonly { kind: UpdateKind; labelKey: TranslationKey; dot: string }[] = [
    { kind: 'new', labelKey: 'updates.new', dot: 'bg-emerald-500' },
    { kind: 'improved', labelKey: 'updates.improved', dot: 'bg-sky-500' },
    { kind: 'fixed', labelKey: 'updates.fixed', dot: 'bg-amber-500' },
];

/**
 * --- WHAT'S NEW: FEED ---
 * The release posts, newest first — shared by the public /updates page and the
 * in-app /whats-new page. Each post is a card with its version, town name and
 * date, then its items grouped New / Improved / Fixed. A `#v1-16-1` hash in the
 * URL scrolls to that post.
 */
export function UpdatesFeed({ posts = UPDATES }: { posts?: readonly UpdatePost[] }) {
    const { hash } = useLocation();

    useEffect(() => {
        if (!hash) return;
        const raf = requestAnimationFrame(() => document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'start' }));
        return () => cancelAnimationFrame(raf);
    }, [hash]);

    return (
        <ol className="space-y-3">
            {posts.map((p) => (
                <li key={p.version}>
                    <Post post={p} />
                </li>
            ))}
        </ol>
    );
}

function Post({ post }: { post: UpdatePost }) {
    const { language, t } = usePreferences();
    const c = post.text[language];
    const anchor = updateAnchor(post.version);
    const date = new Date(`${post.date}T12:00:00`).toLocaleDateString(INTL_LOCALE[language], { day: 'numeric', month: 'long', year: 'numeric' });

    return (
        <article id={anchor} aria-labelledby={`${anchor}-title`} className="glass scroll-mt-20 rounded-2xl px-4 py-3.5">
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-caption text-ink-soft dark:text-slate-400">
                <a
                    href={`#${anchor}`}
                    className="rounded-full bg-emerald-500/10 px-2 py-px font-semibold tabular-nums text-emerald-700 hover:bg-emerald-500/15 dark:text-emerald-300"
                    aria-label={t('updates.version', { version: post.version })}
                >
                    {post.version}
                </a>
                {post.codename && <span className="font-semibold text-ink dark:text-slate-200">{post.codename}</span>}
                <time dateTime={post.date}>{date}</time>
            </p>
            <h2 id={`${anchor}-title`} className="mt-1.5 text-title text-pretty text-ink dark:text-white">
                {c.title}
            </h2>
            <p className="mt-0.5 text-meta text-ink-soft dark:text-slate-400">{c.summary}</p>

            <div className="mt-3 space-y-2.5">
                {KINDS.map(({ kind, labelKey, dot }) => {
                    const items = c.items.filter((i) => i.kind === kind);
                    if (items.length === 0) return null;
                    return (
                        <section key={kind} aria-label={t(labelKey)}>
                            <h3 className="flex items-center gap-1.5 text-eyebrow text-ink-soft dark:text-slate-400">
                                <span aria-hidden className={`size-1.5 rounded-full ${dot}`} />
                                {t(labelKey)}
                            </h3>
                            <ul className="mt-1 space-y-1 pl-3">
                                {items.map((item, idx) => (
                                    <li key={idx} className="relative pl-3 text-meta text-pretty text-ink dark:text-slate-200">
                                        <span aria-hidden className="absolute top-[0.6em] left-0 size-1 rounded-full bg-ink/25 dark:bg-white/30" />
                                        {item.text}
                                    </li>
                                ))}
                            </ul>
                        </section>
                    );
                })}
            </div>
        </article>
    );
}
