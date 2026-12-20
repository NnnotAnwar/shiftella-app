import { useState } from 'react';
import { BellIcon, CheckIcon, ClockIcon, EyeSlashIcon, PaperPlaneTiltIcon } from '@phosphor-icons/react';
import type { Language } from '@shared/i18n/translations';
import { usePreferences } from '@shared/preferences/PreferencesContext';
import { Action, Choice, FOCUS, Outcome, Panel, type Tone } from './kit';
import {
    HOURS_TEXT,
    LOCATION,
    NAMES,
    RotaGrid,
    RotaLegend,
    TEAM,
    TimeField,
    UndoBar,
    dayName,
    fill,
    fullDay,
    isLetter,
    newId,
    timed,
    when,
    type PersonId,
    type Shift,
} from './rotaKit';

/**
 * --- PLAYGROUND: publish the rota (article rota-publish) ---
 * The planner's grid next to what one team member sees, following the
 * database rules (publish_schedule + the schedule_notifications and
 * v110_rls_hardening triggers, mirrored here):
 *   - everything planned starts as a draft, invisible to members;
 *   - Publish (n) flips every draft live and sends ONE "schedule published"
 *     notification per person who got new shifts;
 *   - changing a published shift keeps it published, notifies the person
 *     ("schedule changed") and clears their confirmation;
 *   - removing a published shift notifies them ("shifts removed"); a draft
 *     change or removal tells nobody;
 *   - Undo re-creates the removed shift, and a new row starts as a draft.
 * The planner sees "x/y confirmed" for the published shifts under the location.
 */

const SEED: Shift[] = [
    { id: 'p-eva1', user: 'eva', date: '2027-01-04', ...fullDay('2027-01-04'), published: false },
    { id: 'p-eva2', user: 'eva', date: '2027-01-05', ...fullDay('2027-01-05'), published: false },
    { id: 'p-tom1', user: 'tomas', date: '2027-01-06', ...timed('2027-01-06', '12:00', '19:00'), published: false },
    { id: 'p-tom2', user: 'tomas', date: '2027-01-07', ...timed('2027-01-07', '12:00', '19:00'), published: false },
    { id: 'p-jak1', user: 'jakub', date: '2027-01-08', ...timed('2027-01-08', '07:00', '15:00'), published: false },
    { id: 'p-kla1', user: 'klara', date: '2027-01-09', ...fullDay('2027-01-09'), published: false },
    { id: 'p-kla2', user: 'klara', date: '2027-01-10', ...fullDay('2027-01-10'), published: false },
];

type Mode = 'remove' | 'edit';
type NotifKind = 'published' | 'updated' | 'removed';
interface Notif {
    id: string;
    user: PersonId;
    kind: NotifKind;
    detail: string;
}

interface Copy {
    viewAs: string;
    tapDoes: string;
    modeRemove: string;
    modeEdit: string;
    publishedWhy: string;
    addedDraft: string;
    addedDraftWhy: string;
    removedDraftWhy: string;
    removedPublishedWhy: string;
    undoneDraft: string;
    undoneDraftWhy: string;
    undone: string;
    changed: string;
    changedDraftWhy: string;
    changedPublishedWhy: string;
    confirmAgain: string;
    nothingChanged: string;
    hidden: string;
    confirmWhy: string;
    shiftsN: string;
    noNotifs: string;
    pick: string;
}

const COPY: Record<Language, Copy> = {
    cs: {
        viewAs: 'Rozpis očima',
        tapDoes: 'Klepnutí na naplánovanou směnu',
        modeRemove: 'Ji odebere',
        modeEdit: 'Otevře její časy',
        publishedWhy: 'Všechny koncepty měsíce jsou teď vidět. Každý, kdo má nové směny, dostane jedno upozornění: {people}.',
        addedDraft: 'Nový koncept: {name}, {day}',
        addedDraftWhy: 'Vidí ho jen plánující. Tlačítko Zveřejnit ho teď započítá; {name} ho uvidí až po zveřejnění.',
        removedDraftWhy: 'Byl to koncept, takže se nikdo nic nedozví.',
        removedPublishedWhy: 'Směna byla zveřejněná, proto {name} dostane „{notif}“. Potvrzení zmizí spolu s ní.',
        undoneDraft: 'Zpět, ale jako koncept',
        undoneDraftWhy: 'Zpět směnu vytvoří znovu a nové směny začínají jako koncept. Upozornění o odebrání už odešlo; zveřejněte znovu, ať je pro {name} zase vidět.',
        undone: 'Směna je zpět',
        changed: 'Změněno: {name}, {day} → {time}',
        changedDraftWhy: 'Pořád je to koncept, takže se nikdo nic nedozví.',
        changedPublishedWhy: 'Směna zůstává zveřejněná s novými časy a {name} dostane „{notif}“.',
        confirmAgain: 'Dřívější potvrzení se smaže: nové časy je potřeba potvrdit znovu.',
        nothingChanged: 'Nic se nezměnilo',
        hidden: 'Zatím skryté koncepty pro {name}: {n}',
        confirmWhy: 'Plánující vidí počet potvrzení u místa.',
        shiftsN: 'Směny: {n}',
        noNotifs: 'Zatím žádná oznámení.',
        pick: 'Klepněte v tabulce na naplánovanou směnu.',
    },
    en: {
        viewAs: 'See the rota as',
        tapDoes: 'A tap on a planned shift',
        modeRemove: 'Removes it',
        modeEdit: 'Opens its times',
        publishedWhy: 'Every draft this month is now live. Each person with new shifts gets one notification: {people}.',
        addedDraft: 'New draft: {name}, {day}',
        addedDraftWhy: 'Only planners see it. The publish button now counts it; {name} sees it after you publish.',
        removedDraftWhy: 'It was a draft, so nobody is told.',
        removedPublishedWhy: 'The shift was published, so {name} gets “{notif}”. Its confirmation goes with it.',
        undoneDraft: 'Back, but as a draft',
        undoneDraftWhy: 'Undo creates the shift again, and new shifts start as drafts. The removal notice has already gone out; publish again so {name} sees it.',
        undone: 'The shift is back',
        changed: 'Changed: {name}, {day} → {time}',
        changedDraftWhy: 'Still a draft, so nobody is told.',
        changedPublishedWhy: 'The shift stays published with the new times, and {name} gets “{notif}”.',
        confirmAgain: 'The earlier confirmation is cleared: the new times need confirming again.',
        nothingChanged: 'Nothing changed',
        hidden: 'Drafts {name} can’t see yet: {n}',
        confirmWhy: 'The planner sees the count under the location.',
        shiftsN: 'Shifts: {n}',
        noNotifs: 'No notifications yet.',
        pick: 'Tap a planned shift in the grid.',
    },
    sk: {
        viewAs: 'Rozpis očami',
        tapDoes: 'Ťuknutie na naplánovanú zmenu',
        modeRemove: 'Ju odoberie',
        modeEdit: 'Otvorí jej časy',
        publishedWhy: 'Všetky koncepty mesiaca sú teraz viditeľné. Každý, kto má nové zmeny, dostane jedno upozornenie: {people}.',
        addedDraft: 'Nový koncept: {name}, {day}',
        addedDraftWhy: 'Vidia ho len plánujúci. Tlačidlo Zverejniť ho teraz započíta; {name} ho uvidí až po zverejnení.',
        removedDraftWhy: 'Bol to koncept, takže sa nikto nič nedozvie.',
        removedPublishedWhy: 'Zmena bola zverejnená, preto {name} dostane „{notif}“. Potvrdenie zmizne spolu s ňou.',
        undoneDraft: 'Späť, ale ako koncept',
        undoneDraftWhy: 'Späť zmenu vytvorí znova a nové zmeny začínajú ako koncept. Upozornenie o odobratí už odišlo; zverejnite znova, aby bola pre {name} opäť viditeľná.',
        undone: 'Zmena je späť',
        changed: 'Zmenené: {name}, {day} → {time}',
        changedDraftWhy: 'Stále je to koncept, takže sa nikto nič nedozvie.',
        changedPublishedWhy: 'Zmena zostáva zverejnená s novými časmi a {name} dostane „{notif}“.',
        confirmAgain: 'Skoršie potvrdenie sa zmaže: nové časy treba potvrdiť znova.',
        nothingChanged: 'Nič sa nezmenilo',
        hidden: 'Zatiaľ skryté koncepty pre {name}: {n}',
        confirmWhy: 'Plánujúci vidia počet potvrdení pri mieste.',
        shiftsN: 'Zmeny: {n}',
        noNotifs: 'Zatiaľ žiadne upozornenia.',
        pick: 'Ťuknite v tabuľke na naplánovanú zmenu.',
    },
    uk: {
        viewAs: 'Графік очима',
        tapDoes: 'Натискання запланованої зміни',
        modeRemove: 'Прибирає її',
        modeEdit: 'Відкриває її час',
        publishedWhy: 'Усі чернетки місяця тепер видно. Кожен, хто має нові зміни, отримує одне сповіщення: {people}.',
        addedDraft: 'Нова чернетка: {name}, {day}',
        addedDraftWhy: 'Її бачать лише ті, хто планує. Кнопка публікації тепер її рахує; {name} побачить її після публікації.',
        removedDraftWhy: 'Це була чернетка, тож ніхто нічого не дізнається.',
        removedPublishedWhy: 'Зміну було опубліковано, тож {name} отримує «{notif}». Підтвердження зникає разом із нею.',
        undoneDraft: 'Повернуто, але як чернетку',
        undoneDraftWhy: '«Скасувати» створює зміну заново, а нові зміни починаються як чернетки. Сповіщення про видалення вже надіслано; опублікуйте знову, і {name} знову її побачить.',
        undone: 'Зміну повернуто',
        changed: 'Змінено: {name}, {day} → {time}',
        changedDraftWhy: 'Це досі чернетка, тож ніхто нічого не дізнається.',
        changedPublishedWhy: 'Зміна лишається опублікованою з новим часом, а {name} отримує «{notif}».',
        confirmAgain: 'Попереднє підтвердження скасовано: новий час треба підтвердити знову.',
        nothingChanged: 'Нічого не змінилося',
        hidden: 'Поки приховані чернетки для {name}: {n}',
        confirmWhy: 'Той, хто планує, бачить кількість підтверджень біля локації.',
        shiftsN: 'Змін: {n}',
        noNotifs: 'Сповіщень поки немає.',
        pick: 'Натисніть заплановану зміну в таблиці.',
    },
};

const NOTIF_KEY = { published: 'notif.schedulePublished', updated: 'notif.scheduleUpdated', removed: 'notif.scheduleRemoved' } as const;

export default function RotaPublishPlayground() {
    const { language, t } = usePreferences();
    const c = COPY[language];
    const [shifts, setShifts] = useState<Shift[]>(SEED);
    const [viewer, setViewer] = useState<PersonId>('eva');
    const [notifs, setNotifs] = useState<Notif[]>([]);
    const [confirmed, setConfirmed] = useState<string[]>([]);
    const [mode, setMode] = useState<Mode>('remove');
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [draft, setDraft] = useState({ withTime: false, start: '08:00', end: '16:00' });
    const [undo, setUndo] = useState<Shift[] | null>(null);
    const [result, setResult] = useState<{ tone: Tone; title: string; why?: string } | null>(null);

    const drafts = shifts.filter((s) => !s.published);
    const due = shifts.filter((s) => s.published);
    const done = due.filter((s) => confirmed.includes(s.id)).length;
    const selected = shifts.find((s) => s.id === selectedId) ?? null;
    const label = (s: Shift) => `${dayName(s.date, language)} · ${isLetter(s) ? HOURS_TEXT : when(s)}`;
    const notify = (user: PersonId, kind: NotifKind, detail: string) => setNotifs((list) => [{ id: newId(), user, kind, detail }, ...list]);

    const publish = () => {
        if (drafts.length === 0) return;
        const byUser = new Map<PersonId, number>();
        for (const s of drafts) byUser.set(s.user, (byUser.get(s.user) ?? 0) + 1);
        setShifts((list) => list.map((s) => ({ ...s, published: true })));
        for (const [user, n] of byUser) notify(user, 'published', fill(c.shiftsN, { n }));
        setUndo(null);
        setSelectedId(null);
        setResult({ tone: 'ok', title: t('schedule.publishedToast'), why: fill(c.publishedWhy, { people: [...byUser.keys()].map((u) => NAMES[u]).join(', ') }) });
    };

    const cellTap = (user: PersonId, d: string) => {
        const name = NAMES[user];
        const here = shifts.filter((s) => s.user === user && s.date === d);
        if (here.length && mode === 'edit') {
            const s = here[0];
            setSelectedId(s.id);
            setDraft(isLetter(s) ? { withTime: false, start: '08:00', end: '16:00' } : { withTime: true, start: s.starts_at.slice(11, 16), end: s.ends_at.slice(11, 16) });
            return setResult(null);
        }
        setSelectedId(null);
        if (here.length) {
            setShifts((list) => list.filter((s) => !here.includes(s)));
            setConfirmed((list) => list.filter((id) => !here.some((s) => s.id === id)));
            setUndo(here);
            const live = here.filter((s) => s.published);
            if (live.length) notify(user, 'removed', live.map(label).join(', '));
            return setResult({
                tone: live.length ? 'warn' : 'info',
                title: t('schedule.shiftRemoved'),
                why: live.length ? fill(c.removedPublishedWhy, { name, notif: t('notif.scheduleRemoved') }) : c.removedDraftWhy,
            });
        }
        setUndo(null);
        setShifts((list) => [...list, { id: newId(), user, date: d, ...fullDay(d), published: false }]);
        setResult({ tone: 'info', title: fill(c.addedDraft, { name, day: dayName(d, language) }), why: fill(c.addedDraftWhy, { name }) });
    };

    const undoRemove = () => {
        if (!undo) return;
        // The app re-creates the rows (createMany); new rows start as drafts.
        setShifts((list) => [...list, ...undo.map((s) => ({ ...s, id: newId(), published: false }))]);
        const wasLive = undo.some((s) => s.published);
        setResult(wasLive ? { tone: 'warn', title: c.undoneDraft, why: fill(c.undoneDraftWhy, { name: NAMES[undo[0].user] }) } : { tone: 'ok', title: c.undone });
        setUndo(null);
    };

    const saveEdit = () => {
        if (!selected) return;
        const next = draft.withTime ? timed(selected.date, draft.start, draft.end) : fullDay(selected.date);
        setSelectedId(null);
        if (next.starts_at === selected.starts_at && next.ends_at === selected.ends_at && next.all_day === selected.all_day) {
            return setResult({ tone: 'info', title: c.nothingChanged });
        }
        const updated = { ...selected, ...next }; // the update leaves `published` alone
        setShifts((list) => list.map((s) => (s.id === selected.id ? updated : s)));
        const name = NAMES[selected.user];
        const title = fill(c.changed, { name, day: dayName(selected.date, language), time: isLetter(updated) ? HOURS_TEXT : when(updated) });
        if (!selected.published) return setResult({ tone: 'info', title, why: c.changedDraftWhy });
        notify(selected.user, 'updated', label(updated));
        const wasConfirmed = confirmed.includes(selected.id);
        if (wasConfirmed) setConfirmed((list) => list.filter((id) => id !== selected.id));
        setResult({
            tone: 'warn',
            title,
            why: [fill(c.changedPublishedWhy, { name, notif: t('notif.scheduleUpdated') }), wasConfirmed ? c.confirmAgain : ''].filter(Boolean).join(' '),
        });
    };

    const confirm = (id: string) => {
        setConfirmed((list) => [...list, id]);
        setResult({ tone: 'ok', title: t('confirm.toastDone'), why: `${c.confirmWhy} ${t('confirm.progress', { done: done + 1, total: due.length })}` });
    };

    const mine = due.filter((s) => s.user === viewer).sort((a, b) => a.date.localeCompare(b.date));
    const hidden = drafts.filter((s) => s.user === viewer).length;
    const myNotifs = notifs.filter((n) => n.user === viewer);

    return (
        <div className="space-y-3">
            <div className="grid gap-3 @2xl:grid-cols-[3fr_2fr]">
                {/* THE PLANNER: Team shifts → Karlín */}
                <Panel title={`${t('schedule.tabTeam')} · ${LOCATION}`}>
                    <div className="flex flex-wrap items-center gap-2">
                        <Action icon={PaperPlaneTiltIcon} disabled={drafts.length === 0} onClick={publish}>
                            {t('schedule.publish', { count: drafts.length })}
                        </Action>
                        {due.length > 0 && (
                            <span
                                className={`rounded-full px-2 py-0.5 text-caption font-semibold ${
                                    done === due.length ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300' : 'bg-amber-500/12 text-amber-700 dark:text-amber-300'
                                }`}
                            >
                                {t('confirm.progress', { done, total: due.length })}
                            </span>
                        )}
                    </div>
                    <Choice
                        label={c.tapDoes}
                        value={mode}
                        onChange={(m) => {
                            setMode(m);
                            setSelectedId(null);
                        }}
                        options={[
                            { value: 'remove', label: c.modeRemove },
                            { value: 'edit', label: c.modeEdit },
                        ]}
                    />
                    <RotaGrid label={`${t('schedule.viewGrid')} · ${LOCATION}`} rows={TEAM} shifts={shifts} onCell={cellTap} selectedId={selectedId} />
                    {undo && <UndoBar message={t('schedule.shiftRemoved')} undo={t('common.undo')} onUndo={undoRemove} />}
                    {mode === 'edit' && !selected && <p className="text-caption text-ink-soft dark:text-slate-400">{c.pick}</p>}
                    {mode === 'edit' && selected && (
                        <div className="space-y-2 rounded-xl bg-white/70 p-2.5 ring-1 ring-emerald-500/20 dark:bg-white/5">
                            <p className="text-meta font-semibold text-ink dark:text-white">
                                {t('schedule.editTitle')} · {NAMES[selected.user]}, {dayName(selected.date, language)}
                            </p>
                            <button
                                type="button"
                                onClick={() => setDraft((d) => ({ ...d, withTime: !d.withTime }))}
                                aria-pressed={draft.withTime}
                                aria-label={t('schedule.setTime')}
                                className={`inline-flex h-8 items-center gap-1 rounded-lg px-2 text-caption font-bold tabular-nums ${FOCUS} ${
                                    draft.withTime ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300' : 'bg-ink/5 text-ink-soft dark:bg-white/8 dark:text-slate-300'
                                }`}
                            >
                                <ClockIcon weight="bold" aria-hidden="true" className="size-3" />
                                {draft.withTime ? `${draft.start}–${draft.end}` : HOURS_TEXT}
                            </button>
                            {draft.withTime && (
                                <div className="grid grid-cols-2 gap-2">
                                    <TimeField value={draft.start} onChange={(v) => setDraft((d) => ({ ...d, start: v }))} label={t('shiftEditor.startTime')} />
                                    <TimeField value={draft.end} onChange={(v) => setDraft((d) => ({ ...d, end: v }))} label={t('shiftEditor.endTime')} />
                                </div>
                            )}
                            <div className="flex flex-wrap gap-2">
                                <Action quiet onClick={() => setSelectedId(null)}>
                                    {t('common.cancel')}
                                </Action>
                                <Action icon={CheckIcon} onClick={saveEdit}>
                                    {t('shiftEditor.saveChanges')}
                                </Action>
                            </div>
                        </div>
                    )}
                    <RotaLegend />
                </Panel>

                {/* THE TEAM MEMBER: My shifts + notifications */}
                <Panel title={`${t('schedule.tabMine')} · ${NAMES[viewer]}`}>
                    <Choice label={c.viewAs} value={viewer} onChange={setViewer} options={TEAM.map((p) => ({ value: p, label: NAMES[p] }))} />
                    {mine.length === 0 ? (
                        <p className="rounded-lg bg-ink/4 px-2.5 py-2 text-caption text-ink-soft dark:bg-white/5 dark:text-slate-400">{t('confirm.none')}</p>
                    ) : (
                        <ul className="space-y-1.5">
                            {mine.map((s) => {
                                const ok = confirmed.includes(s.id);
                                return (
                                    <li key={s.id} className="flex flex-wrap items-center gap-2 rounded-lg bg-white/70 py-1.5 pr-1.5 pl-2.5 ring-1 ring-ink/5 dark:bg-white/5 dark:ring-white/6">
                                        <span className="min-w-0 flex-1 basis-32">
                                            <span className="block text-meta font-semibold text-ink dark:text-white">{dayName(s.date, language)}</span>
                                            <span className="block text-caption text-ink-soft tabular-nums dark:text-slate-400">
                                                {LOCATION} · {when(s)}
                                            </span>
                                        </span>
                                        {ok ? (
                                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 px-2 py-0.5 text-caption font-semibold text-emerald-700 dark:text-emerald-300">
                                                <CheckIcon weight="bold" aria-hidden="true" className="size-3" />
                                                {t('confirm.done')}
                                            </span>
                                        ) : (
                                            <button
                                                type="button"
                                                onClick={() => confirm(s.id)}
                                                className={`inline-flex h-8 items-center rounded-lg bg-emerald-500/10 px-2.5 text-caption font-semibold text-emerald-800 hover:bg-emerald-500/15 dark:text-emerald-200 ${FOCUS}`}
                                            >
                                                {t('confirm.action')}
                                            </button>
                                        )}
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                    {hidden > 0 && (
                        <p className="flex items-start gap-1.5 text-caption text-ink-soft dark:text-slate-400">
                            <EyeSlashIcon weight="bold" aria-hidden="true" className="mt-px size-3.5 shrink-0" />
                            {fill(c.hidden, { name: NAMES[viewer], n: hidden })}
                        </p>
                    )}
                    <div className="space-y-1.5 border-t border-ink/5 pt-2.5 dark:border-white/6">
                        <p className="text-meta font-semibold text-ink dark:text-white">{t('notif.title')}</p>
                        {myNotifs.length === 0 ? (
                            <p className="text-caption text-ink-soft dark:text-slate-400">{c.noNotifs}</p>
                        ) : (
                            <ul className="space-y-1.5">
                                {myNotifs.map((n) => (
                                    <li key={n.id} className="flex items-start gap-2 rounded-lg bg-white/70 px-2.5 py-1.5 ring-1 ring-ink/5 dark:bg-white/5 dark:ring-white/6">
                                        <BellIcon
                                            weight="fill"
                                            aria-hidden="true"
                                            className={`mt-0.5 size-3.5 shrink-0 ${n.kind === 'published' ? 'text-emerald-600 dark:text-emerald-300' : 'text-amber-600 dark:text-amber-300'}`}
                                        />
                                        <span className="min-w-0">
                                            <span className="block text-meta font-semibold text-pretty text-ink dark:text-white">{t(NOTIF_KEY[n.kind])}</span>
                                            <span className="block text-caption break-words text-ink-soft dark:text-slate-400">{n.detail}</span>
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>
                </Panel>
            </div>
            {result && <Outcome tone={result.tone} title={result.title} why={result.why} />}
        </div>
    );
}
