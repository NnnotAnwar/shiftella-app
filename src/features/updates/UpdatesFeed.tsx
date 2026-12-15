import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { usePreferences } from '@shared/preferences/PreferencesContext';
import { Skeleton } from '@shared/components/Skeleton';
import { INTL_LOCALE, type TranslationKey } from '@shared/i18n/translations';
import { UPDATE_LIST, updateAnchor, type UpdateMeta } from './updatesMeta';
import type { UpdateKind, UpdateText } from './posts/types';
import { useUpdateTexts } from './useUpdateTexts';

const KINDS: readonly { kind: UpdateKind; labelKey: TranslationKey; dot: string }[] = [
    { kind: 'new', labelKey: 'updates.new', dot: 'bg-emerald-500' },
    { kind: 'improved', labelKey: 'updates.improved', dot: 'bg-sky-500' },
    { kind: 'fixed', labelKey: 'updates.fixed', dot: 'bg-amber-500' },
];

/** Posts shown before "Show older updates". */
const FIRST = 10;

/**
 * --- WHAT'S NEW: FEED ---
 * The release posts, newest first — shared by the public /updates page and the
 * What's new tab of Announcements. Each post is a card with its version, town
 * name and date, then its items grouped New / Improved / Fixed. The first ten
 * show at once, the rest behind one button. A `#v1-16-1` hash in the URL opens
 * and scrolls to that post.
 */
export function UpdatesFeed() {
    const { language, t } = usePreferences();
    const texts = useUpdateTexts(language);
    const { hash } = useLocation();
    const hashIndex = UPDATE_LIST.findIndex((p) => `#${updateAnchor(p.version)}` === hash);
    const [all, setAll] = useState(false);
    const showAll = all || hashIndex >= FIRST;

    useEffect(() => {
        if (!hash || !texts) return;
        const raf = requestAnimationFrame(() => document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'start' }));
        return () => cancelAnimationFrame(raf);
    }, [hash, texts]);

    if (!texts) {
        return (
            <div className="space-y-3" aria-busy="true">
                {[0, 1].map((k) => (
                    <Skeleton key={k} className="h-48 w-full rounded-2xl" />
                ))}
            </div>
        );
    }

    const shown = showAll ? UPDATE_LIST : UPDATE_LIST.slice(0, FIRST);
    const older = UPDATE_LIST.length - shown.length;

    return (
        <div className="space-y-3">
            <ol className="space-y-3">
                {shown.map((p) => {
                    const text = texts[p.version];
                    return text ? (
                        <li key={p.version}>
                            <Post meta={p} text={text} />
                        </li>
                    ) : null;
                })}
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

function Post({ meta, text }: { meta: UpdateMeta; text: UpdateText }) {
    const { language, t } = usePreferences();
    const anchor = updateAnchor(meta.version);
    const date = new Date(`${meta.date}T12:00:00`).toLocaleDateString(INTL_LOCALE[language], { day: 'numeric', month: 'long', year: 'numeric' });

    return (
        <article id={anchor} aria-labelledby={`${anchor}-title`} className="glass scroll-mt-20 rounded-2xl px-4 py-3.5">
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-caption text-ink-soft dark:text-slate-400">
                <a
                    href={`#${anchor}`}
                    className="rounded-full bg-emerald-500/10 px-2 py-px font-semibold tabular-nums text-emerald-700 hover:bg-emerald-500/15 dark:text-emerald-300"
                    aria-label={t('updates.version', { version: meta.version })}
                >
                    {meta.version}
                </a>
                {meta.codename && <span className="font-semibold text-ink dark:text-slate-200">{meta.codename}</span>}
                <time dateTime={meta.date}>{date}</time>
            </p>
            <h2 id={`${anchor}-title`} className="mt-1.5 text-title text-pretty text-ink dark:text-white">
                {text.title}
            </h2>
            <p className="mt-0.5 text-meta text-ink-soft dark:text-slate-400">{text.summary}</p>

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
        </article>
    );
}
