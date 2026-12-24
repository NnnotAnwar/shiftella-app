import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { PencilSimpleIcon, PlusIcon } from '@phosphor-icons/react';
import { usePreferences } from '@shared/preferences/PreferencesContext';
import { Skeleton } from '@shared/components/Skeleton';
import { Button } from '@shared/components/Button';
import { toast } from '@shared/toast/toastStore';
import { INTL_LOCALE } from '@shared/i18n/translations';
import { textFor, updateAnchor, type AppUpdate, type UpdateText } from './types';
import { KINDS } from './kinds';
import { useUpdatePosts, useInvalidateUpdates, UPDATES_QUERY_KEY } from './useUpdates';
import { updatesService } from './updatesService';
import { UpdateEditor } from './UpdateEditor';

/** Posts shown before "Show older updates". */
const FIRST = 10;

/**
 * --- WHAT'S NEW: FEED ---
 * The release posts, newest first — shared by the public /updates page and the
 * What's new tab of Announcements. Each post is a card with its version, town
 * name and date, then its items grouped New / Improved / Fixed. The first ten
 * show at once, the rest behind one button. A `#v1-16-1` hash in the URL opens
 * and scrolls to that post.
 *
 * `editable` (the Superadmin, in the app): drafts show too, with "New post" on
 * top and a pencil on each card that turns it into the editor in place.
 */
export function UpdatesFeed({ editable = false }: { editable?: boolean }) {
    const { t } = usePreferences();
    const posts = useUpdatePosts();
    const { hash } = useLocation();
    const [all, setAll] = useState(false);
    const [editing, setEditing] = useState<string | 'new' | null>(null);
    const qc = useQueryClient();
    const invalidate = useInvalidateUpdates();

    const list = (posts.data ?? []).filter((p) => editable || p.published);
    const hashIndex = list.findIndex((p) => `#${updateAnchor(p.version)}` === hash);
    const showAll = all || hashIndex >= FIRST;

    useEffect(() => {
        if (!hash || !posts.data) return;
        const raf = requestAnimationFrame(() => document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'start' }));
        return () => cancelAnimationFrame(raf);
    }, [hash, posts.data]);

    // One tap deletes; the row goes only when the Undo toast expires.
    const remove = (post: AppUpdate) => {
        setEditing(null);
        qc.setQueryData<AppUpdate[]>([...UPDATES_QUERY_KEY, 'posts'], (old) => old?.filter((p) => p.id !== post.id));
        toast(t('updates.deleted'), 'info', {
            action: { label: t('common.undo'), onClick: () => void invalidate() },
            onExpire: () => {
                updatesService
                    .remove(post.id)
                    .catch((e: Error) => toast(e.message))
                    .finally(() => void invalidate());
            },
        });
    };

    if (posts.isPending) {
        return (
            <div className="space-y-3" aria-busy="true">
                {[0, 1].map((k) => (
                    <Skeleton key={k} className="h-48 w-full rounded-2xl" />
                ))}
            </div>
        );
    }

    if (posts.isError) {
        return (
            <div className="glass flex flex-wrap items-center justify-between gap-2 rounded-2xl px-4 py-3 text-meta text-ink-soft dark:text-slate-400">
                {t('updates.loadError')}
                <Button size="sm" variant="secondary" onClick={() => void posts.refetch()}>
                    {t('common.retry')}
                </Button>
            </div>
        );
    }

    const shown = showAll || editing ? list : list.slice(0, FIRST);
    const older = list.length - shown.length;

    return (
        <div className="space-y-3">
            {editable &&
                (editing === 'new' ? (
                    <UpdateEditor onDone={() => setEditing(null)} />
                ) : (
                    <Button size="sm" variant="secondary" icon={PlusIcon} onClick={() => setEditing('new')}>
                        {t('updates.newPost')}
                    </Button>
                ))}
            {list.length === 0 && <p className="glass rounded-2xl px-4 py-3 text-meta text-ink-soft dark:text-slate-400">{t('updates.empty')}</p>}
            <ol className="motion-list space-y-3">
                {shown.map((p) => (
                    <li key={p.id}>
                        {editing === p.id ? (
                            <UpdateEditor post={p} onDone={() => setEditing(null)} onDelete={() => remove(p)} />
                        ) : (
                            <Post post={p} onEdit={editable ? () => setEditing(p.id) : undefined} />
                        )}
                    </li>
                ))}
            </ol>
            {older > 0 && (
                <button
                    type="button"
                    onClick={() => setAll(true)}
                    className="glass w-full rounded-2xl px-4 py-2.5 text-meta font-semibold text-ink-soft transition-colors hover:text-ink dark:text-slate-300 dark:hover:text-white"
                >
                    {t('updates.older', { count: older })}
                </button>
            )}
        </div>
    );
}

function Post({ post, onEdit }: { post: AppUpdate; onEdit?: () => void }) {
    const { language, t } = usePreferences();
    const shown = textFor(post, language);
    const anchor = updateAnchor(post.version);
    const date = new Date(`${post.released_on}T12:00:00`).toLocaleDateString(INTL_LOCALE[language], { day: 'numeric', month: 'long', year: 'numeric' });
    if (!shown && !onEdit) return null;

    return (
        <article id={anchor} aria-labelledby={`${anchor}-title`} className="glass scroll-mt-20 rounded-2xl px-4 py-3.5">
            <div className="flex items-start gap-2">
                <p className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 text-caption text-ink-soft dark:text-slate-400">
                    <a
                        href={`#${anchor}`}
                        className="rounded-full bg-emerald-500/10 px-2 py-px font-semibold tabular-nums text-emerald-700 hover:bg-emerald-500/15 dark:text-emerald-300"
                        aria-label={t('updates.version', { version: post.version })}
                    >
                        {post.version}
                    </a>
                    {post.codename && <span className="font-semibold text-ink dark:text-slate-200">{post.codename}</span>}
                    <time dateTime={post.released_on}>{date}</time>
                    {!post.published && <span className="rounded-full bg-amber-500/15 px-2 py-px font-semibold text-amber-700 dark:text-amber-300">{t('updates.draft')}</span>}
                    {shown?.fallback && <span className="rounded-full bg-ink/5 px-2 py-px dark:bg-white/10">{t('updates.inCzech')}</span>}
                </p>
                {onEdit && (
                    <button
                        type="button"
                        onClick={onEdit}
                        aria-label={t('updates.editPost')}
                        title={t('updates.editPost')}
                        className="-my-1 -mr-1.5 grid size-7 shrink-0 place-items-center rounded-lg text-ink-soft hover:bg-ink/5 hover:text-ink dark:text-slate-400 dark:hover:bg-white/5 dark:hover:text-white"
                    >
                        <PencilSimpleIcon className="size-4" />
                    </button>
                )}
            </div>
            {shown && <PostBody anchor={anchor} text={shown.text} />}
        </article>
    );
}

function PostBody({ anchor, text }: { anchor: string; text: UpdateText }) {
    const { t } = usePreferences();
    return (
        <>
            <h2 id={`${anchor}-title`} className="mt-1.5 text-title text-pretty text-ink dark:text-white">
                {text.title}
            </h2>
            {text.summary && <p className="mt-0.5 text-meta text-ink-soft dark:text-slate-400">{text.summary}</p>}

            <div className="mt-3 space-y-2.5">
                {KINDS.map(({ kind, labelKey, dot }) => {
                    const items = text.items.filter((item) => item.kind === kind);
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
        </>
    );
}
