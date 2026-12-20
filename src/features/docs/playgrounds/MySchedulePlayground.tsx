import { useState } from 'react';
import { ArrowsLeftRightIcon, CalendarBlankIcon, CheckCircleIcon, CheckIcon, LockSimpleIcon, MegaphoneIcon } from '@phosphor-icons/react';
import type { Language } from '@shared/i18n/translations';
import { usePreferences } from '@shared/preferences/PreferencesContext';
import { formatDateLong } from '@shared/utils/date';
import { Action, FOCUS, Outcome, Panel, type Tone } from './kit';
import { DateChip, LOCATION, NAMES, Pill, RowButton, ShiftLine, at, fill, isAfterNow, timeRange, type PersonId } from './scheduleKit';

/**
 * --- PLAYGROUND: my shifts and "I saw it" (article my-schedule) ---
 * Eva's side (Home's next-shift card + Schedule → My shifts → Upcoming shifts)
 * next to what the manager sees, with the app's rules (UpcomingShifts.tsx,
 * NextShiftCard.tsx, shift_confirmations RLS):
 *   • only published shifts that haven't ended are listed; drafts stay hidden;
 *   • tick rows (or Select all) and Confirm sends them in one go;
 *   • a confirmation is final for the member (only a manager may delete one),
 *     so confirmed rows lock;
 *   • the manager sees "{done}/{total} confirmed" per location for upcoming
 *     published shifts, and a tick on each confirmed shift in the rota.
 */

interface Shift {
    id: string;
    user_id: PersonId;
    starts_at: string;
    ends_at: string;
    january?: boolean; // a draft until the manager publishes January
}

const SHIFTS: Shift[] = [
    { id: 'e22', user_id: 'eva', starts_at: at('2026-12-22', '07:00'), ends_at: at('2026-12-22', '15:00') },
    { id: 'e24', user_id: 'eva', starts_at: at('2026-12-24', '07:00'), ends_at: at('2026-12-24', '13:00') },
    { id: 'e27', user_id: 'eva', starts_at: at('2026-12-27', '14:00'), ends_at: at('2026-12-27', '22:00') },
    { id: 'e29', user_id: 'eva', starts_at: at('2026-12-29', '07:00'), ends_at: at('2026-12-29', '15:00') },
    { id: 'j02', user_id: 'eva', starts_at: at('2027-01-02', '08:00'), ends_at: at('2027-01-02', '16:00'), january: true },
    { id: 'j04', user_id: 'eva', starts_at: at('2027-01-04', '07:00'), ends_at: at('2027-01-04', '15:00'), january: true },
    { id: 't21', user_id: 'tomas', starts_at: at('2026-12-21', '14:00'), ends_at: at('2026-12-21', '23:00') },
    { id: 't28', user_id: 'tomas', starts_at: at('2026-12-28', '14:00'), ends_at: at('2026-12-28', '22:00') },
    { id: 'k22', user_id: 'klara', starts_at: at('2026-12-22', '09:00'), ends_at: at('2026-12-22', '17:00') },
    { id: 'k26', user_id: 'klara', starts_at: at('2026-12-26', '09:00'), ends_at: at('2026-12-26', '17:00') },
    { id: 'j03', user_id: 'tomas', starts_at: at('2027-01-03', '10:00'), ends_at: at('2027-01-03', '18:00'), january: true },
];
const CONFIRMED_AT_START = ['t21', 't28', 'k22'];

interface Copy {
    managerSees: string;
    confirmedWhy: string;
    allDoneExtra: string;
    lockedWhy: string;
    swapWhy: string;
    publishedTitle: string;
    publishedWhy: string;
    draftsNote: string;
}

const COPY: Record<Language, Copy> = {
    cs: {
        managerSees: 'Co vidí vedoucí',
        confirmedWhy: 'Vedoucí to hned vidí: u místa {loc} teď svítí „{progress}“ a směna má v rozpisu fajfku. Potvrzené řádky se zamknou — zrušit je může jen vedoucí.',
        allDoneExtra: 'Vše je potvrzené, dokud se nezveřejní nové směny.',
        lockedWhy: 'Tuhle směnu už jste potvrdili. Kdyby se to mělo vrátit, požádejte vedoucího.',
        swapWhy: 'To je výměna směny — vyzkoušejte ji v návodu „Výměna směny s kolegou“.',
        publishedTitle: 'Leden je zveřejněný',
        publishedWhy: 'V části „{upcoming}“ přibyly nové směny ({n}) a čekají na potvrzení; vedoucímu se zvětšilo počítadlo. Koncepty tým nevidí, dokud nejsou zveřejněné.',
        draftsNote: 'Leden je zatím koncept — Eva ho ještě nevidí.',
    },
    en: {
        managerSees: 'What the manager sees',
        confirmedWhy: 'Your manager sees it at once: {loc} now shows “{progress}” and the shift gets a tick in the rota. Confirmed rows lock — only a manager can reset one.',
        allDoneExtra: 'Everything is confirmed until new shifts are published.',
        lockedWhy: 'You already confirmed this shift. If it needs undoing, ask your manager.',
        swapWhy: 'That’s a shift swap — try it in “Swap a shift with a colleague”.',
        publishedTitle: 'January is published',
        publishedWhy: '{n} new shifts showed up under “{upcoming}”, waiting for your tick, and the manager’s counter grew. The team doesn’t see drafts until they’re published.',
        draftsNote: 'January is still a draft — Eva doesn’t see it yet.',
    },
    sk: {
        managerSees: 'Čo vidí vedúci',
        confirmedWhy: 'Vedúci to hneď vidí: pri mieste {loc} teraz svieti „{progress}“ a zmena má v rozpise fajku. Potvrdené riadky sa zamknú — zrušiť ich môže len vedúci.',
        allDoneExtra: 'Všetko je potvrdené, kým sa nezverejnia nové zmeny.',
        lockedWhy: 'Túto zmenu ste už potvrdili. Ak by sa to malo vrátiť, požiadajte vedúceho.',
        swapWhy: 'To je výmena zmeny — vyskúšajte ju v návode „Výmena zmeny s kolegom“.',
        publishedTitle: 'Január je zverejnený',
        publishedWhy: 'V časti „{upcoming}“ pribudli nové zmeny ({n}) a čakajú na potvrdenie; vedúcemu sa zväčšilo počítadlo. Koncepty tím nevidí, kým nie sú zverejnené.',
        draftsNote: 'Január je zatiaľ koncept — Eva ho ešte nevidí.',
    },
    uk: {
        managerSees: 'Що бачить керівник',
        confirmedWhy: 'Керівник бачить це одразу: біля локації {loc} тепер «{progress}», а зміна має позначку в графіку. Підтверджені рядки блокуються — скинути їх може лише керівник.',
        allDoneExtra: 'Усе підтверджено, доки не опублікують нові зміни.',
        lockedWhy: 'Ви вже підтвердили цю зміну. Якщо це треба скасувати, зверніться до керівника.',
        swapWhy: 'Це обмін зміною — спробуйте його в інструкції «Обмін зміною з колегою».',
        publishedTitle: 'Січень опубліковано',
        publishedWhy: 'У блоці «{upcoming}» з’явилися нові зміни ({n}): вони чекають на підтвердження, а лічильник у керівника зріс. Чернетки команда не бачить, доки їх не опубліковано.',
        draftsNote: 'Січень поки чернетка — Ева його ще не бачить.',
    },
};

const CHECKBOX = 'flex size-4.5 shrink-0 items-center justify-center rounded-md border transition-colors';

export default function MySchedulePlayground() {
    const { language, t } = usePreferences();
    const c = COPY[language];
    const [confirmed, setConfirmed] = useState<Set<string>>(() => new Set(CONFIRMED_AT_START));
    const [selected, setSelected] = useState<Set<string>>(() => new Set());
    const [januaryPublished, setJanuaryPublished] = useState(false);
    const [result, setResult] = useState<{ tone: Tone; title: string; why: string } | null>(null);

    // Published + not ended, oldest first (UpcomingShifts' filter).
    const due = SHIFTS.filter((s) => (!s.january || januaryPublished) && isAfterNow(s.ends_at)).sort((a, b) => a.starts_at.localeCompare(b.starts_at));
    const mine = due.filter((s) => s.user_id === 'eva');
    const pendingIds = mine.filter((s) => !confirmed.has(s.id)).map((s) => s.id);
    const chosen = pendingIds.filter((id) => selected.has(id));
    const allChosen = pendingIds.length > 0 && chosen.length === pendingIds.length;
    const drafts = SHIFTS.filter((s) => s.january && !januaryPublished).length;
    const next = mine[0];

    const progress = (set: Set<string>) => t('confirm.progress', { done: due.filter((s) => set.has(s.id)).length, total: due.length });

    const toggle = (id: string) =>
        setSelected((prev) => {
            const n = new Set(prev);
            if (n.has(id)) n.delete(id);
            else n.add(id);
            return n;
        });

    const confirm = (ids: string[]) => {
        if (ids.length === 0) return;
        const after = new Set(confirmed);
        ids.forEach((id) => after.add(id));
        setConfirmed(after);
        setSelected(new Set());
        const left = mine.filter((s) => !after.has(s.id)).length;
        const why = fill(c.confirmedWhy, { loc: LOCATION, progress: progress(after) });
        setResult({
            tone: 'ok',
            title: ids.length === 1 ? t('confirm.toastDone') : t('confirm.allDone', { n: ids.length }),
            why: left === 0 ? `${why} ${c.allDoneExtra}` : why,
        });
    };

    const publish = () => {
        setJanuaryPublished(true);
        const n = SHIFTS.filter((s) => s.january && s.user_id === 'eva').length;
        setResult({ tone: 'info', title: c.publishedTitle, why: fill(c.publishedWhy, { n, upcoming: t('confirm.upcoming') }) });
    };

    return (
        <div className="grid gap-3 @2xl:grid-cols-2">
            <div className="min-w-0 space-y-3">
                {/* Home: the next-shift card */}
                <Panel title={`${t('nav.home')} · ${NAMES.eva}`}>
                    {next ? (
                        <div className="flex flex-wrap items-center gap-2.5 rounded-xl bg-white/55 px-3 py-2 ring-1 ring-ink/5 dark:bg-white/4 dark:ring-white/6">
                            <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-emerald-500/12 text-emerald-600 dark:text-emerald-300">
                                <CalendarBlankIcon weight="duotone" aria-hidden="true" className="size-4" />
                            </span>
                            <span className="min-w-0 flex-1 basis-40">
                                <span className="block text-eyebrow text-ink-soft dark:text-slate-400">{t('schedule.nextShift')}</span>
                                <span className="mt-0.5 block text-meta font-semibold break-words text-ink dark:text-white">
                                    {formatDateLong(next.starts_at)} · {timeRange(next)} · {LOCATION}
                                </span>
                            </span>
                            {confirmed.has(next.id) ? (
                                <span className="flex shrink-0 items-center gap-1 text-meta font-semibold text-emerald-600 dark:text-emerald-300">
                                    <CheckCircleIcon weight="fill" aria-hidden="true" className="size-4" />
                                    {t('confirm.done')}
                                </span>
                            ) : (
                                <RowButton onClick={() => confirm([next.id])}>{t('confirm.action')}</RowButton>
                            )}
                        </div>
                    ) : (
                        <p className="text-meta text-ink-soft dark:text-slate-400">{t('confirm.none')}</p>
                    )}
                </Panel>

                {/* Schedule → My shifts → Upcoming shifts */}
                <Panel title={t('schedule.tabMine')}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="flex flex-wrap items-center gap-1.5 text-card-title text-ink dark:text-white">
                            {t('confirm.upcoming')}
                            {pendingIds.length > 0 && <Pill tone="amber">{t('confirm.toConfirm', { n: pendingIds.length })}</Pill>}
                        </p>
                        {pendingIds.length > 1 && (
                            <RowButton tone="ghost" onClick={() => setSelected(allChosen ? new Set() : new Set(pendingIds))}>
                                {allChosen ? t('confirm.clearSelection') : t('confirm.selectAll')}
                            </RowButton>
                        )}
                    </div>
                    {mine.length === 0 ? (
                        <p className="text-meta text-ink-soft dark:text-slate-400">{t('confirm.none')}</p>
                    ) : (
                        <ul className="space-y-1">
                            {mine.map((s) => {
                                const done = confirmed.has(s.id);
                                const on = selected.has(s.id);
                                const rowClass = `flex w-full items-center gap-2.5 rounded-xl p-1.5 pr-2.5 text-left ring-1 transition-colors ${FOCUS} ${
                                    on ? 'bg-emerald-500/8 ring-emerald-500/25 dark:bg-emerald-400/10' : 'bg-white/55 ring-ink/5 dark:bg-white/4 dark:ring-white/6'
                                }`;
                                const body = (
                                    <>
                                        {done ? (
                                            <span className="flex size-4.5 shrink-0 items-center justify-center text-emerald-600 dark:text-emerald-300">
                                                <LockSimpleIcon weight="fill" aria-hidden="true" className="size-3.5" />
                                            </span>
                                        ) : (
                                            <span aria-hidden="true" className={`${CHECKBOX} ${on ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-ink/25 dark:border-white/25'}`}>
                                                {on && <CheckIcon weight="bold" className="size-3" />}
                                            </span>
                                        )}
                                        <DateChip iso={s.starts_at} />
                                        <span className="min-w-0 flex-1">
                                            <span className="block text-meta font-semibold break-words text-ink dark:text-white">{LOCATION}</span>
                                            <span className="block text-caption text-ink-soft tabular-nums dark:text-slate-400">{timeRange(s)}</span>
                                        </span>
                                        {done && <span className="shrink-0 text-meta font-semibold text-emerald-600 dark:text-emerald-300">{t('confirm.done')}</span>}
                                    </>
                                );
                                return (
                                    <li key={s.id} className="flex items-center gap-1">
                                        <div className="min-w-0 flex-1">
                                            {done ? (
                                                <button type="button" onClick={() => setResult({ tone: 'info', title: t('confirm.finalHint'), why: c.lockedWhy })} className={rowClass}>
                                                    {body}
                                                </button>
                                            ) : (
                                                <button type="button" role="checkbox" aria-checked={on} onClick={() => toggle(s.id)} className={`${rowClass} hover:bg-white/80 dark:hover:bg-white/8`}>
                                                    {body}
                                                </button>
                                            )}
                                        </div>
                                        <RowButton
                                            tone="ghost"
                                            label={t('swap.offer')}
                                            onClick={() => setResult({ tone: 'info', title: t('swap.offer'), why: c.swapWhy })}
                                            icon={<ArrowsLeftRightIcon weight="bold" aria-hidden="true" className="size-4" />}
                                        />
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                    {pendingIds.length > 0 && (
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="min-w-0 flex-1 basis-40 text-caption text-ink-soft dark:text-slate-400">{t('confirm.finalHint')}</p>
                            <Action icon={CheckIcon} disabled={chosen.length === 0} onClick={() => confirm(chosen)}>
                                {chosen.length > 0 ? t('confirm.selected', { n: chosen.length }) : t('confirm.action')}
                            </Action>
                        </div>
                    )}
                </Panel>

                {result && <Outcome tone={result.tone} title={result.title} why={result.why} />}
            </div>

            {/* The manager's rota for the location: the counter and a tick per confirmed shift. */}
            <Panel title={c.managerSees} className="self-start">
                <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-body-strong text-ink dark:text-white">{LOCATION}</span>
                    {due.length > 0 && <Pill tone={due.every((s) => confirmed.has(s.id)) ? 'emerald' : 'amber'}>{progress(confirmed)}</Pill>}
                </div>
                <ul className="space-y-1">
                    {due.map((s) => (
                        <ShiftLine key={s.id} iso={s.starts_at} title={NAMES[s.user_id]} sub={timeRange(s)} highlight={s.user_id === 'eva'}>
                            {confirmed.has(s.id) ? (
                                <span className="flex items-center gap-1 text-caption font-semibold text-emerald-600 dark:text-emerald-300">
                                    <CheckIcon weight="bold" aria-hidden="true" className="size-3.5" />
                                    {t('confirm.done')}
                                </span>
                            ) : (
                                <Pill tone="amber">{t('confirm.needs')}</Pill>
                            )}
                        </ShiftLine>
                    ))}
                </ul>
                {drafts > 0 && (
                    <div className="space-y-2 border-t border-ink/5 pt-2.5 dark:border-white/6">
                        <p className="text-caption text-pretty text-ink-soft dark:text-slate-400">{c.draftsNote}</p>
                        <Action quiet icon={MegaphoneIcon} onClick={publish}>
                            {t('schedule.publish', { count: drafts })}
                        </Action>
                    </div>
                )}
            </Panel>
        </div>
    );
}
