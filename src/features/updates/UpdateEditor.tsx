import { useState, type ReactNode } from 'react';
import { CopyIcon, PlusIcon, TrashIcon, XIcon } from '@phosphor-icons/react';
import { usePreferences } from '@shared/preferences/PreferencesContext';
import { Button } from '@shared/components/Button';
import { Input, Textarea } from '@shared/components/Input';
import { Select } from '@shared/components/Select';
import { DatePicker } from '@shared/components/DatePicker';
import { toast } from '@shared/toast/toastStore';
import type { Language } from '@shared/i18n/translations';
import { VERSION_RE, type AppUpdate, type AppUpdateInput, type UpdateKind, type UpdateText } from './types';
import { KINDS } from './kinds';
import { updatesService } from './updatesService';
import { useInvalidateUpdates } from './useUpdates';

/** Editor tabs: Czech first — it is required, the rest fall back to it. */
const LANGS: readonly { code: Language; short: string }[] = [
    { code: 'cs', short: 'CZ' },
    { code: 'en', short: 'EN' },
    { code: 'sk', short: 'SK' },
    { code: 'uk', short: 'UA' },
];

const EMPTY: UpdateText = { title: '', summary: '', items: [] };

/** Today in Prague, YYYY-MM-DD (release days are Prague days). */
const todayPrague = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Prague' }).format(new Date());

const filled = (t?: UpdateText) => !!t && (t.title.trim() !== '' || t.items.some((i) => i.text.trim() !== ''));

/** Trimmed texts without empty items or empty languages. */
function clean(texts: AppUpdate['texts']): AppUpdate['texts'] {
    const out: AppUpdate['texts'] = {};
    for (const { code } of LANGS) {
        const t = texts[code];
        if (!filled(t)) continue;
        out[code] = {
            title: t!.title.trim(),
            summary: t!.summary.trim(),
            items: t!.items.map((i) => ({ kind: i.kind, text: i.text.trim() })).filter((i) => i.text !== ''),
        };
    }
    return out;
}

/**
 * --- WHAT'S NEW: EDITOR (Superadmin) ---
 * Opens in place of a post card (or on top, for a new post). Version, date and
 * town name are shared; title, summary and items are per language, Czech
 * first. Only Czech is required to publish — a reader whose language is
 * missing sees Czech. "Published" off keeps it a draft only the Superadmin sees.
 */
export function UpdateEditor({ post, onDone, onDelete }: { post?: AppUpdate; onDone: () => void; onDelete?: () => void }) {
    const { t } = usePreferences();
    const invalidate = useInvalidateUpdates();
    const [version, setVersion] = useState(post?.version ?? '');
    const [date, setDate] = useState(post?.released_on ?? todayPrague());
    const [codename, setCodename] = useState(post?.codename ?? '');
    const [published, setPublished] = useState(post?.published ?? false);
    const [texts, setTexts] = useState<AppUpdate['texts']>(post?.texts ?? {});
    const [lang, setLang] = useState<Language>('cs');
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    // The item just added gets the cursor.
    const [focusItem, setFocusItem] = useState<number | null>(null);

    const text = texts[lang] ?? EMPTY;
    const setText = (patch: Partial<UpdateText>) => {
        setError(null);
        setTexts((prev) => ({ ...prev, [lang]: { ...(prev[lang] ?? EMPTY), ...patch } }));
    };
    const setItem = (idx: number, patch: Partial<{ kind: UpdateKind; text: string }>) =>
        setText({ items: text.items.map((it, k) => (k === idx ? { ...it, ...patch } : it)) });
    const addItem = () => {
        setFocusItem(text.items.length);
        setText({ items: [...text.items, { kind: text.items.at(-1)?.kind ?? 'new', text: '' }] });
    };
    const removeItem = (idx: number) => setText({ items: text.items.filter((_, k) => k !== idx) });
    // A translation starts from the Czech post: same items, Czech text to overwrite.
    const copyFromCzech = () => texts.cs && setText({ ...texts.cs, items: texts.cs.items.map((i) => ({ ...i })) });

    const save = async () => {
        const v = version.trim();
        if (!VERSION_RE.test(v)) return setError(t('updates.errorVersion'));
        const cleaned = clean(texts);
        if (published && !cleaned.cs?.title) {
            setLang('cs');
            return setError(t('updates.errorCzech'));
        }
        setError(null);
        setSaving(true);
        const input: AppUpdateInput = { id: post?.id, version: v, released_on: date, codename: codename.trim() || null, published, texts: cleaned };
        try {
            await updatesService.save(input);
            await invalidate();
            toast(t('updates.saved'), 'success');
            onDone();
        } catch (e) {
            const err = e as { code?: string; message?: string };
            setError(err.code === '23505' ? t('updates.errorTaken') : (err.message ?? String(e)));
        } finally {
            setSaving(false);
        }
    };

    return (
        <form
            className="glass space-y-3 rounded-2xl px-4 py-3.5"
            aria-label={post ? t('updates.editPost') : t('updates.newPost')}
            onSubmit={(e) => {
                e.preventDefault();
                void save();
            }}
        >
            <div className="flex items-center justify-between gap-2">
                <h2 className="text-title text-ink dark:text-white">{post ? t('updates.editPost') : t('updates.newPost')}</h2>
                <button
                    type="button"
                    onClick={onDone}
                    aria-label={t('common.cancel')}
                    className="-mr-1.5 grid size-8 place-items-center rounded-lg text-ink-soft hover:bg-ink/5 hover:text-ink dark:text-slate-400 dark:hover:bg-white/5 dark:hover:text-white"
                >
                    <XIcon className="size-4" />
                </button>
            </div>

            <div className="grid grid-cols-[6.5rem_1fr] gap-2 sm:grid-cols-[6.5rem_11rem_1fr]">
                <Field label={t('updates.fieldVersion')}>
                    <Input value={version} onChange={(e) => {
                            setError(null);
                            setVersion(e.target.value);
                        }} placeholder="1.17.0" aria-label={t('updates.fieldVersion')} inputMode="decimal" className="px-3 py-2 tabular-nums" invalid={!!error && !VERSION_RE.test(version.trim())} />
                </Field>
                <Field label={t('updates.fieldDate')}>
                    <DatePicker value={date} onChange={setDate} aria-label={t('updates.fieldDate')} />
                </Field>
                <Field label={t('updates.fieldCodename')} className="col-span-2 sm:col-span-1">
                    <Input value={codename} onChange={(e) => setCodename(e.target.value)} placeholder="Chomutov" aria-label={t('updates.fieldCodename')} maxLength={40} className="px-3 py-2" />
                </Field>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
                <div role="tablist" className="segmented">
                    {LANGS.map(({ code, short }) => (
                        <button
                            key={code}
                            type="button"
                            role="tab"
                            aria-selected={lang === code}
                            onClick={() => setLang(code)}
                            className={`inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-meta font-semibold ${lang === code ? 'segment-active text-ink dark:text-white' : 'text-ink-soft dark:text-slate-400'}`}
                        >
                            {short}
                            <span aria-hidden className={`size-1.5 rounded-full ${filled(texts[code]) ? 'bg-emerald-500' : 'bg-ink/15 dark:bg-white/20'}`} />
                        </button>
                    ))}
                </div>
                {lang !== 'cs' && !filled(texts[lang]) && filled(texts.cs) && (
                    <Button type="button" size="sm" variant="ghost" icon={CopyIcon} onClick={copyFromCzech}>
                        {t('updates.copyFromCzech')}
                    </Button>
                )}
            </div>

            <div className="space-y-2" lang={lang}>
                <Input value={text.title} onChange={(e) => setText({ title: e.target.value })} placeholder={t('updates.fieldTitle')} aria-label={t('updates.fieldTitle')} className="px-3 py-2 font-semibold" />
                <Input value={text.summary} onChange={(e) => setText({ summary: e.target.value })} placeholder={t('updates.fieldSummary')} aria-label={t('updates.fieldSummary')} className="px-3 py-2" />

                <ol className="motion-list space-y-2">
                    {text.items.map((item, idx) => (
                        <li key={idx} className="flex items-start gap-1.5">
                            <Select size="sm" value={item.kind} onChange={(e) => setItem(idx, { kind: e.target.value as UpdateKind })} aria-label={t(KINDS.find((k) => k.kind === item.kind)!.labelKey)} className="w-28 shrink-0">
                                {KINDS.map((k) => (
                                    <option key={k.kind} value={k.kind}>
                                        {t(k.labelKey)}
                                    </option>
                                ))}
                            </Select>
                            <Textarea value={item.text} autoFocus={idx === focusItem} onChange={(e) => setItem(idx, { text: e.target.value })} placeholder={t('updates.itemPlaceholder')} aria-label={t('updates.itemPlaceholder')} rows={2} className="min-h-9 px-3 py-1.5 text-meta" />
                            <button
                                type="button"
                                onClick={() => removeItem(idx)}
                                aria-label={t('updates.removeItem')}
                                title={t('updates.removeItem')}
                                className="grid size-8 shrink-0 place-items-center rounded-lg text-ink-soft hover:bg-rose-500/10 hover:text-rose-600 dark:text-slate-400"
                            >
                                <XIcon className="size-4" />
                            </button>
                        </li>
                    ))}
                </ol>
                <Button type="button" size="sm" variant="ghost" icon={PlusIcon} onClick={addItem}>
                    {t('updates.addItem')}
                </Button>
            </div>

            {error && (
                <p role="alert" className="text-meta font-medium text-rose-600 dark:text-rose-400">
                    {error}
                </p>
            )}

            <div className="flex flex-wrap items-center gap-2 border-t border-ink/5 pt-3 dark:border-white/10">
                <button
                    type="button"
                    role="switch"
                    aria-checked={published}
                    onClick={() => setPublished((p) => !p)}
                    className="mr-auto inline-flex items-center gap-2 rounded-lg py-1 text-meta font-semibold text-ink dark:text-white"
                >
                    <span aria-hidden className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${published ? 'bg-emerald-500' : 'bg-gray-300 dark:bg-gray-600'}`}>
                        <span className={`absolute top-0.5 left-0.5 size-4 rounded-full bg-white shadow-sm transition-transform duration-300 ease-(--ease-spring) ${published ? 'translate-x-4' : ''}`} />
                    </span>
                    {t('updates.published')}
                </button>
                {onDelete && (
                    <button
                        type="button"
                        onClick={onDelete}
                        aria-label={t('common.delete')}
                        title={t('common.delete')}
                        className="grid size-9 place-items-center rounded-lg text-ink-soft hover:bg-rose-500/10 hover:text-rose-600 md:size-8 dark:text-slate-400"
                    >
                        <TrashIcon className="size-4" />
                    </button>
                )}
                <Button type="submit" size="sm" loading={saving}>
                    {t('common.save')}
                </Button>
            </div>
        </form>
    );
}

function Field({ label, className = '', children }: { label: string; className?: string; children: ReactNode }) {
    return (
        <div className={`min-w-0 space-y-1 ${className}`}>
            <span className="block text-caption font-semibold text-ink-soft dark:text-slate-400">{label}</span>
            {children}
        </div>
    );
}
