import { DownloadSimpleIcon } from '@phosphor-icons/react';
import { buttonClass } from '@shared/components/buttonStyles';
import { LANGUAGES, type Language } from '@shared/i18n/translations';
import { usePreferences } from '@shared/preferences/PreferencesContext';
import { fill } from '@features/landing/landingContent';
import { DOCS } from '../docsContent';
import { DocsText } from '../DocsText';
import { Bullets, ProseSection } from './toolUi';

/** The rota template in each language (built by tools/seo/make-template.mjs). */
const TEMPLATE_FILES: Record<Language, { href: string; size: string }> = {
    cs: { href: '/nastroje/rozpis-smen-sablona.xlsx', size: '15 kB' },
    en: { href: '/nastroje/rozpis-smen-sablona-en.xlsx', size: '15 kB' },
    sk: { href: '/nastroje/rozpis-smen-sablona-sk.xlsx', size: '15 kB' },
    uk: { href: '/nastroje/rozpis-smen-sablona-uk.xlsx', size: '16 kB' },
};

const PREVIEW: [string, string, (number | null)[]][] = [
    ['Petra N.', 'HPP', [8, null, null, 8]],
    ['Tomáš K.', 'HPP', [null, 8, 8, 8]],
    ['Eva D.', 'DPP', [null, 6, null, null]],
];

/** --- ROTA TEMPLATE (/docs/rota-template): what it does, a preview, the download in the reader's language. --- */
export function TemplateTool() {
    const { language } = usePreferences();
    const c = DOCS[language].template;
    const file = TEMPLATE_FILES[language];
    const perDay = [0, 1, 2, 3].map((d) => PREVIEW.filter(([, , h]) => h[d] !== null).length);

    return (
        <div>
            <div className="glass flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl p-4">
                <a href={file.href} download className={`${buttonClass({ variant: 'primary', size: 'md' })} max-sm:w-full`}>
                    <DownloadSimpleIcon weight="bold" aria-hidden="true" className="size-4" />
                    {c.download}
                </a>
                <div className="min-w-0 flex-1 basis-56">
                    <p className="text-caption text-ink-soft dark:text-slate-400">{fill(c.fileNote, { size: file.size })}</p>
                    <p className="mt-0.5 text-caption text-ink-soft dark:text-slate-400">
                        {c.otherLanguages}{' '}
                        {LANGUAGES.filter((l) => l.code !== language).map((l, i) => (
                            <span key={l.code}>
                                {i > 0 && ' · '}
                                <a href={TEMPLATE_FILES[l.code].href} download lang={l.code} className="font-semibold text-emerald-700 hover:underline dark:text-emerald-300">
                                    {l.label}
                                </a>
                            </span>
                        ))}
                    </p>
                </div>
            </div>

            <figure className="mt-4">
                <div className="glass overflow-x-auto rounded-2xl">
                    <table className="w-full min-w-[20rem] text-meta tabular-nums">
                        <thead className="border-b border-ink/5 text-caption text-ink-soft dark:border-white/6 dark:text-slate-400">
                            <tr>
                                <th scope="col" className="px-3 py-2 text-left font-semibold">{c.preview.name}</th>
                                <th scope="col" className="px-2 py-2 text-left font-semibold">{c.preview.contract}</th>
                                {[1, 2, 3, 4].map((d) => (
                                    <th key={d} scope="col" className="w-9 px-1 py-2 text-center font-semibold">{d}.</th>
                                ))}
                                <th scope="col" className="px-3 py-2 text-right font-semibold">{c.preview.hours}</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-ink/5 text-ink dark:divide-white/6 dark:text-slate-100">
                            {PREVIEW.map(([name, contract, hours]) => (
                                <tr key={name}>
                                    <th scope="row" className="px-3 py-1.5 text-left font-medium whitespace-nowrap">{name}</th>
                                    <td className="px-2 py-1.5 text-ink-soft dark:text-slate-400">{contract}</td>
                                    {hours.map((h, d) => (
                                        <td key={d} className="px-1 py-1.5 text-center">
                                            {h !== null && <span className="inline-block min-w-7 rounded-md bg-emerald-500/12 px-1 text-emerald-800 dark:text-emerald-200">{h}</span>}
                                        </td>
                                    ))}
                                    <td className="px-3 py-1.5 text-right font-semibold">{hours.reduce<number>((s, h) => s + (h ?? 0), 0)}</td>
                                </tr>
                            ))}
                            <tr className="text-ink-soft dark:text-slate-400">
                                <th scope="row" colSpan={2} className="px-3 py-1.5 text-left font-medium">{c.preview.onShift}</th>
                                {perDay.map((n, d) => (
                                    <td key={d} className="px-1 py-1.5 text-center">{n}</td>
                                ))}
                                <td />
                            </tr>
                        </tbody>
                    </table>
                </div>
                <figcaption className="mt-1.5 text-caption text-ink-soft dark:text-slate-400">{c.previewCaption}</figcaption>
            </figure>

            <ProseSection title={c.featuresTitle}>
                <Bullets items={c.features} />
            </ProseSection>
            <ProseSection title={c.stepsTitle}>
                <ol className="space-y-1.5">
                    {c.steps.map((s, i) => (
                        <li key={s} className="flex gap-2">
                            <span aria-hidden="true" className="mt-px flex size-5 shrink-0 items-center justify-center rounded-full bg-emerald-500/12 text-caption font-semibold text-emerald-700 tabular-nums dark:text-emerald-300">
                                {i + 1}
                            </span>
                            <span className="min-w-0">{s}</span>
                        </li>
                    ))}
                </ol>
            </ProseSection>
            <ProseSection title={c.watchTitle}>
                <Bullets items={c.watch.map((w) => <DocsText key={w} text={w} />)} />
            </ProseSection>
        </div>
    );
}
