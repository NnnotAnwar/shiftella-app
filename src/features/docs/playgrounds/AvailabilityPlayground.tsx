import { useRef, useState } from 'react';
import { HeartIcon, PlusIcon, ProhibitIcon, WarningIcon, XIcon } from '@phosphor-icons/react';
import { INTL_LOCALE, type Language } from '@shared/i18n/translations';
import { usePreferences } from '@shared/preferences/PreferencesContext';
import { availabilityOn, availabilityWindow } from '@features/availability/availabilityLogic';
import type { Availability } from '@features/availability/types';
import { Action, FOCUS, Outcome, Panel, type Tone } from './kit';

/**
 * --- PLAYGROUND: my availability (article availability) ---
 * Left: the "My availability" card from Schedule → My shifts, as Klára sees it
 * (same form and labels as AvailabilityCard). Right: the manager's rota for the
 * week of 4–10 Jan 2027 and the day editor, both reading the entries with the
 * app's own availabilityOn() — a one-off date beats a weekly rule, "can't" beats
 * "would like to" — so the hatch, the green dot and the amber "planned anyway"
 * ring appear exactly as in the app. The one-day picker offers the week shown
 * (the app has a date picker). Availability is a wish: nothing is ever blocked.
 */

type PersonId = 'eva' | 'tomas' | 'klara';
const PEOPLE: { id: PersonId; name: string }[] = [
    { id: 'eva', name: 'Eva Dvořáková' },
    { id: 'tomas', name: 'Tomáš Král' },
    { id: 'klara', name: 'Klára Horáková' },
];
const ME: PersonId = 'klara';
const nameOf = (id: string) => PEOPLE.find((p) => p.id === id)?.name ?? id;

const pad = (n: number) => String(n).padStart(2, '0');
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
/** Day 0 = Monday 4 Jan 2027. */
const dateOf = (day: number) => new Date(2027, 0, 4 + day);
const DAYS = Array.from({ length: 7 }, (_, i) => ({ i, date: dateOf(i), key: ymd(dateOf(i)), dow: dateOf(i).getDay() }));

interface PShift {
    id: string;
    user: PersonId;
    day: number;
    start: string;
    end: string;
}
const SEED_SHIFTS: PShift[] = [
    { id: 'e0', user: 'eva', day: 0, start: '07:00', end: '15:00' },
    { id: 'e1', user: 'eva', day: 1, start: '07:00', end: '15:00' },
    { id: 'e3', user: 'eva', day: 3, start: '07:00', end: '15:00' },
    { id: 't5', user: 'tomas', day: 5, start: '10:00', end: '16:00' },
    { id: 't6', user: 'tomas', day: 6, start: '10:00', end: '16:00' },
    { id: 'k1', user: 'klara', day: 1, start: '14:00', end: '22:00' },
    { id: 'k4', user: 'klara', day: 4, start: '14:00', end: '22:00' },
];
const NEW_SHIFT = { start: '07:00', end: '15:00' };
/** Eva's sample note, shown in the reader's language. */
const SCHOOL = '__school';

const entry = (e: Partial<Availability> & Pick<Availability, 'id' | 'user_id' | 'kind'>): Availability => ({
    organization_id: 'demo',
    all_day: true,
    created_at: '2026-12-20T09:00:00Z',
    day_of_week: null,
    specific_date: null,
    start_time: null,
    end_time: null,
    note: null,
    ...e,
});

/** Diagonal hatch for "can't work" cells — the rota grid's own pattern. */
const HATCH =
    'bg-[repeating-linear-gradient(135deg,transparent_0_3px,rgb(27_26_46/0.1)_3px_5px)] dark:bg-[repeating-linear-gradient(135deg,transparent_0_3px,rgb(255_255_255/0.12)_3px_5px)]';

interface Copy {
    you: string;
    managerTitle: string;
    tapCell: string;
    dayEditor: string;
    nobody: string;
    plannedAt: string;
    savedWhy: string;
    precedence: string;
    conflictExisting: string;
    removedWhy: string;
    conflict: string;
    conflictWhy: string;
    prefer: string;
    preferWhy: string;
    planned: string;
    plannedWhy: string;
    unplanned: string;
    legend: { cant: string; prefers: string; conflict: string };
    school: string;
}

const COPY: Record<Language, Copy> = {
    cs: {
        you: 'Jste Klára Horáková. Co tady uložíte, uvidí vedoucí hned v rozpisu.',
        managerTitle: 'Co vidí vedoucí · Karlín',
        tapCell: 'Klepnutím na prázdnou buňku naplánujete směnu 07:00–15:00, klepnutím na směnu ji odeberete.',
        dayEditor: 'Editor dne · {date}',
        nobody: 'Nic neoznačeno — lze plánovat.',
        plannedAt: 'Naplánováno {time}',
        savedWhy: 'V rozpisu znamená šrafovaná buňka „{cant}“, zelená tečka „{pref}“. Vedoucí to vidí při plánování.',
        precedence: 'Ten den už pokrývá jiný záznam: konkrétní datum má přednost před týdenním pravidlem a „{cant}“ před „{pref}“.',
        conflictExisting: 'Na {date} už máte směnu. Vedoucí ji teď uvidí s oranžovým rámečkem — je to přání, takže směna zůstane, dokud ji nezmění.',
        removedWhy: 'Den je zase volný pro plánování.',
        conflict: '{name} má směnu v den, kdy nemůže',
        conflictWhy: 'Dostupnost je přání, ne schválené volno, takže se směna uloží a buňka zoranžoví. Domluvte se, nebo naplánujte někoho jiného.',
        prefer: 'Dobrá shoda',
        preferWhy: '{name} chce tento den pracovat (zelená tečka), takže směna odpovídá přání.',
        planned: 'Směna naplánována',
        plannedWhy: 'Na tento den nikdo nic neoznačil, takže není co zvažovat.',
        unplanned: 'Směna odebrána',
        legend: { cant: 'Šrafování: nemůže', prefers: 'Zelená tečka: chce pracovat', conflict: 'Oranžový rámeček: naplánováno i tak' },
        school: 'Škola',
    },
    en: {
        you: 'You are Klára Horáková. What you save here shows up in the manager’s rota straight away.',
        managerTitle: 'What the manager sees · Karlín',
        tapCell: 'Tap an empty cell to plan a 07:00–15:00 shift, or tap a shift to remove it.',
        dayEditor: 'Day editor · {date}',
        nobody: 'Nothing marked — free to plan.',
        plannedAt: 'Planned {time}',
        savedWhy: 'In the rota a hatched cell means “{cant}”, a green dot “{pref}”. The manager sees it while planning.',
        precedence: 'Another entry already covers that day: a one-off date beats a weekly rule, and “{cant}” beats “{pref}”.',
        conflictExisting: 'You’re already planned on {date}. The manager now sees that shift with an amber ring — it’s a wish, so the shift stays until they change it.',
        removedWhy: 'The day is open for planning again.',
        conflict: '{name} is planned on a day they can’t work',
        conflictWhy: 'Availability is a wish, not approved leave, so the shift is saved and the cell turns amber. Talk to them, or plan someone else.',
        prefer: 'A good match',
        preferWhy: '{name} would like to work this day (green dot), so the shift fits their wish.',
        planned: 'Shift planned',
        plannedWhy: 'Nobody marked anything for this day, so there is nothing to weigh.',
        unplanned: 'Shift removed',
        legend: { cant: 'Hatched: can’t work', prefers: 'Green dot: would like to work', conflict: 'Amber ring: planned anyway' },
        school: 'School',
    },
    sk: {
        you: 'Ste Klára Horáková. Čo tu uložíte, uvidí vedúci hneď v rozpise.',
        managerTitle: 'Čo vidí vedúci · Karlín',
        tapCell: 'Ťuknutím na prázdnu bunku naplánujete zmenu 07:00–15:00, ťuknutím na zmenu ju odoberiete.',
        dayEditor: 'Editor dňa · {date}',
        nobody: 'Nič neoznačené — možno plánovať.',
        plannedAt: 'Naplánované {time}',
        savedWhy: 'V rozpise znamená šrafovaná bunka „{cant}“, zelená bodka „{pref}“. Vedúci to vidí pri plánovaní.',
        precedence: 'Ten deň už pokrýva iný záznam: konkrétny dátum má prednosť pred týždenným pravidlom a „{cant}“ pred „{pref}“.',
        conflictExisting: 'Na {date} už máte zmenu. Vedúci ju teraz uvidí s oranžovým rámikom — je to želanie, takže zmena zostane, kým ju nezmení.',
        removedWhy: 'Deň je opäť voľný na plánovanie.',
        conflict: '{name} má zmenu v deň, keď nemôže',
        conflictWhy: 'Dostupnosť je želanie, nie schválené voľno, takže sa zmena uloží a bunka zoranžovie. Dohodnite sa alebo naplánujte niekoho iného.',
        prefer: 'Dobrá zhoda',
        preferWhy: '{name} chce v tento deň pracovať (zelená bodka), takže zmena zodpovedá želaniu.',
        planned: 'Zmena naplánovaná',
        plannedWhy: 'Na tento deň nikto nič neoznačil, takže nie je čo zvažovať.',
        unplanned: 'Zmena odobratá',
        legend: { cant: 'Šrafovanie: nemôže', prefers: 'Zelená bodka: chce pracovať', conflict: 'Oranžový rámik: naplánované aj tak' },
        school: 'Škola',
    },
    uk: {
        you: 'Ви — Klára Horáková. Те, що ви тут збережете, керівник одразу побачить у графіку.',
        managerTitle: 'Що бачить керівник · Karlín',
        tapCell: 'Натисніть порожню клітинку, щоб запланувати зміну 07:00–15:00, або натисніть зміну, щоб її прибрати.',
        dayEditor: 'Редактор дня · {date}',
        nobody: 'Нічого не позначено — можна планувати.',
        plannedAt: 'Заплановано {time}',
        savedWhy: 'У графіку заштрихована клітинка означає «{cant}», зелена крапка — «{pref}». Керівник бачить це під час планування.',
        precedence: 'Цей день уже покриває інший запис: конкретна дата має перевагу над щотижневим правилом, а «{cant}» — над «{pref}».',
        conflictExisting: 'На {date} у вас уже є зміна. Тепер керівник бачить її з помаранчевою рамкою — це побажання, тож зміна лишається, доки він її не змінить.',
        removedWhy: 'День знову вільний для планування.',
        conflict: '{name}: зміна в день, коли не може',
        conflictWhy: 'Доступність — це побажання, а не погоджений вихідний, тож зміну збережено, а клітинка стає помаранчевою. Домовтеся або заплануйте когось іншого.',
        prefer: 'Чудовий збіг',
        preferWhy: '{name} хоче працювати цього дня (зелена крапка), тож зміна відповідає побажанню.',
        planned: 'Зміну заплановано',
        plannedWhy: 'На цей день ніхто нічого не позначив, тож немає що зважувати.',
        unplanned: 'Зміну прибрано',
        legend: { cant: 'Штрихування: не може', prefers: 'Зелена крапка: хоче працювати', conflict: 'Помаранчева рамка: заплановано попри це' },
        school: 'Школа',
    },
};

const fill = (s: string, v: Record<string, string>) => s.replace(/\{(\w+)\}/g, (_, k: string) => v[k] ?? '');

interface Msg {
    tone: Tone;
    title: string;
    why?: string;
}

const INPUT =
    'h-9 w-full min-w-0 rounded-xl border border-ink/10 bg-white/70 px-3 text-sm text-ink outline-none placeholder:text-ink-soft/70 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 dark:border-white/10 dark:bg-white/5 dark:text-white dark:scheme-dark';

/** The app's small segmented switcher (AvailabilityCard's Seg). */
function Seg<T extends string>({ label, value, onChange, options }: { label: string; value: T; onChange: (v: T) => void; options: { value: T; label: string }[] }) {
    return (
        <div className="segmented" role="group" aria-label={label}>
            {options.map((o) => (
                <button
                    key={o.value}
                    type="button"
                    aria-pressed={value === o.value}
                    onClick={() => onChange(o.value)}
                    className={`rounded-[9px] px-2.5 py-1 text-meta font-semibold transition-colors ${FOCUS} ${
                        value === o.value ? 'segment-active text-ink dark:text-white' : 'text-ink-soft hover:text-ink dark:text-slate-400 dark:hover:text-white'
                    }`}
                >
                    {o.label}
                </button>
            ))}
        </div>
    );
}

export default function AvailabilityPlayground() {
    const { language, t } = usePreferences();
    const c = COPY[language];
    const locale = INTL_LOCALE[language];
    const nextId = useRef(1);

    const [entries, setEntries] = useState<Availability[]>(() => [
        entry({ id: 'a1', user_id: 'eva', kind: 'unavailable', day_of_week: 3, note: SCHOOL }),
        entry({ id: 'a2', user_id: 'tomas', kind: 'preferred', day_of_week: 6 }),
    ]);
    const [shifts, setShifts] = useState<PShift[]>(SEED_SHIFTS);
    const [day, setDay] = useState(4);

    // The card's form (same defaults as AvailabilityCard; the date defaults to the week shown).
    const [open, setOpen] = useState(false);
    const [kind, setKind] = useState<'unavailable' | 'preferred'>('unavailable');
    const [target, setTarget] = useState<'weekly' | 'date'>('weekly');
    const [weekday, setWeekday] = useState(1);
    const [date, setDate] = useState(DAYS[4].key);
    const [timed, setTimed] = useState(false);
    const [start, setStart] = useState('08:00');
    const [end, setEnd] = useState('12:00');
    const [note, setNote] = useState('');
    const [cardMsg, setCardMsg] = useState<Msg | null>(null);
    const [gridMsg, setGridMsg] = useState<Msg | null>(null);

    const wd = (d: Date) => d.toLocaleDateString(locale, { weekday: 'short' });
    const weekdayLong = (dow: number) => new Date(2024, 0, 7 + dow).toLocaleDateString(locale, { weekday: 'long' });
    const longDate = (d: Date) => d.toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
    const dateOfKey = (key: string) => DAYS.find((d) => d.key === key)?.date ?? new Date(`${key}T00:00`);
    const labels = { cant: t('avail.unavailable'), pref: t('avail.preferred') };

    const noteOf = (a: Availability) => (a.note === SCHOOL ? c.school : a.note);
    const availText = (a: Availability) => [a.kind === 'unavailable' ? t('avail.memberCant') : t('avail.memberPrefers'), availabilityWindow(a), noteOf(a)].filter(Boolean).join(' · ');
    const shiftOf = (user: PersonId, d: number) => shifts.find((s) => s.user === user && s.day === d);

    // --- the card ---
    const reset = () => {
        setOpen(false);
        setTimed(false);
        setNote('');
    };
    const save = () => {
        if (timed && end <= start) return setCardMsg({ tone: 'error', title: t('avail.badTime') });
        const added = entry({
            id: `n${nextId.current++}`,
            user_id: ME,
            kind,
            day_of_week: target === 'weekly' ? weekday : null,
            specific_date: target === 'date' ? date : null,
            all_day: !timed,
            start_time: timed ? start : null,
            end_time: timed ? end : null,
            note: note.trim() || null,
        });
        const next = [...entries, added];
        setEntries(next);
        reset();
        // What the manager now sees on the days this entry touches.
        const touched = DAYS.filter((d) => (added.specific_date ? added.specific_date === d.key : added.day_of_week === d.dow));
        const beaten = touched.some((d) => availabilityOn(next, ME, d.key)?.id !== added.id);
        const clash = added.kind === 'unavailable' ? touched.find((d) => shiftOf(ME, d.i) && availabilityOn(next, ME, d.key)?.kind === 'unavailable') : undefined;
        if (touched[0]) setDay(touched[0].i);
        const why = [fill(c.savedWhy, labels), beaten ? fill(c.precedence, labels) : ''].filter(Boolean).join(' ');
        setCardMsg(
            clash
                ? { tone: 'warn', title: t('avail.saved'), why: `${fill(c.conflictExisting, { date: longDate(clash.date) })} ${beaten ? fill(c.precedence, labels) : ''}`.trim() }
                : { tone: beaten ? 'info' : 'ok', title: t('avail.saved'), why },
        );
    };
    const removeEntry = (id: string) => {
        setEntries((list) => list.filter((e) => e.id !== id));
        setCardMsg({ tone: 'info', title: t('avail.removed'), why: c.removedWhy });
    };

    // Weekly rules first (Mon→Sun), then one-off dates — the card's order.
    const mine = entries
        .filter((e) => e.user_id === ME)
        .sort((a, b) => {
            if (!a.specific_date !== !b.specific_date) return a.specific_date ? 1 : -1;
            if (a.specific_date && b.specific_date) return a.specific_date.localeCompare(b.specific_date);
            return (((a.day_of_week ?? 0) + 6) % 7) - (((b.day_of_week ?? 0) + 6) % 7);
        });
    const whenLabel = (e: Availability) => (e.specific_date ? longDate(dateOfKey(e.specific_date)) : t('avail.weeklyOn', { day: weekdayLong(e.day_of_week ?? 0) }));

    // --- the manager's grid ---
    const toggle = (user: PersonId, d: number) => {
        setDay(d);
        const s = shiftOf(user, d);
        if (s) {
            setShifts((list) => list.filter((x) => x.id !== s.id));
            return setGridMsg({ tone: 'info', title: c.unplanned });
        }
        setShifts((list) => [...list, { id: `s${nextId.current++}`, user, day: d, ...NEW_SHIFT }]);
        const a = availabilityOn(entries, user, DAYS[d].key);
        const name = nameOf(user);
        if (a?.kind === 'unavailable') return setGridMsg({ tone: 'warn', title: fill(c.conflict, { name }), why: `${availText(a)}. ${c.conflictWhy}` });
        if (a?.kind === 'preferred') return setGridMsg({ tone: 'ok', title: c.prefer, why: fill(c.preferWhy, { name }) });
        setGridMsg({ tone: 'ok', title: c.planned, why: c.plannedWhy });
    };

    const dayLabels = Array.from({ length: 7 }, (_, i) => new Date(2024, 0, 1 + i).toLocaleDateString(locale, { weekday: 'short' })); // Mon-first

    return (
        // Stacked, not side by side: the manager's week needs the frame's full width.
        <div className="space-y-3">
            {/* THE EMPLOYEE'S CARD: Schedule → My shifts → My availability */}
            <Panel title={`${t('nav.schedule')} → ${t('schedule.tabMine')}`}>
                <p className="text-caption text-pretty text-ink-soft dark:text-slate-400">{c.you}</p>
                <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                        <p className="text-card-title text-ink dark:text-white">{t('avail.title')}</p>
                        <p className="mt-0.5 text-caption text-pretty text-ink-soft dark:text-slate-400">{t('avail.hint')}</p>
                    </div>
                    {!open && (
                        <Action
                            quiet
                            icon={PlusIcon}
                            onClick={() => {
                                setOpen(true);
                                setCardMsg(null);
                            }}
                        >
                            {t('avail.add')}
                        </Action>
                    )}
                </div>

                {open && (
                    <div className="space-y-2.5 rounded-xl bg-white/55 p-2.5 ring-1 ring-ink/5 dark:bg-white/4 dark:ring-white/6">
                        <div className="flex flex-wrap gap-2">
                            <Seg
                                label={t('avail.title')}
                                value={kind}
                                onChange={setKind}
                                options={[
                                    { value: 'unavailable', label: t('avail.unavailable') },
                                    { value: 'preferred', label: t('avail.preferred') },
                                ]}
                            />
                            <Seg
                                label={t('avail.weekday')}
                                value={target}
                                onChange={setTarget}
                                options={[
                                    { value: 'weekly', label: t('avail.weekly') },
                                    { value: 'date', label: t('avail.oneDay') },
                                ]}
                            />
                        </div>

                        {target === 'weekly' ? (
                            <div className="flex gap-1" role="radiogroup" aria-label={t('avail.weekday')}>
                                {dayLabels.map((label, i) => {
                                    const dow = (i + 1) % 7; // Mon-first labels → JS day number
                                    const on = weekday === dow;
                                    return (
                                        <button
                                            key={label}
                                            type="button"
                                            role="radio"
                                            aria-checked={on}
                                            aria-label={weekdayLong(dow)}
                                            onClick={() => setWeekday(dow)}
                                            className={`h-9 min-w-0 flex-1 rounded-lg text-caption font-semibold capitalize transition-colors ${FOCUS} ${
                                                on ? 'bg-emerald-600 text-white' : 'bg-ink/5 text-ink-soft hover:text-ink dark:bg-white/6 dark:text-slate-400 dark:hover:text-white'
                                            }`}
                                        >
                                            {label}
                                        </button>
                                    );
                                })}
                            </div>
                        ) : (
                            <div className="flex gap-1" role="radiogroup" aria-label={t('avail.oneDay')}>
                                {DAYS.map((d) => {
                                    const on = date === d.key;
                                    return (
                                        <button
                                            key={d.key}
                                            type="button"
                                            role="radio"
                                            aria-checked={on}
                                            aria-label={longDate(d.date)}
                                            onClick={() => setDate(d.key)}
                                            className={`flex h-10 min-w-0 flex-1 flex-col items-center justify-center rounded-lg leading-tight transition-colors ${FOCUS} ${
                                                on ? 'bg-emerald-600 text-white' : 'bg-ink/5 text-ink-soft hover:text-ink dark:bg-white/6 dark:text-slate-400 dark:hover:text-white'
                                            }`}
                                        >
                                            <span className="text-caption capitalize">{wd(d.date)}</span>
                                            <span className="text-caption font-bold tabular-nums">{d.date.toLocaleDateString(locale, { day: 'numeric', month: 'numeric' })}</span>
                                        </button>
                                    );
                                })}
                            </div>
                        )}

                        <Seg
                            label={t('schedule.setTime')}
                            value={timed ? 'time' : 'all'}
                            onChange={(v) => setTimed(v === 'time')}
                            options={[
                                { value: 'all', label: t('schedule.allDay') },
                                { value: 'time', label: t('schedule.setTime') },
                            ]}
                        />
                        {timed && (
                            <div className="grid grid-cols-2 gap-2">
                                <input type="time" value={start} onChange={(e) => e.target.value && setStart(e.target.value)} aria-label={t('shiftEditor.startTime')} className={`${INPUT} tabular-nums`} />
                                <input type="time" value={end} onChange={(e) => e.target.value && setEnd(e.target.value)} aria-label={t('shiftEditor.endTime')} className={`${INPUT} tabular-nums`} />
                            </div>
                        )}
                        <input value={note} onChange={(e) => setNote(e.target.value.slice(0, 120))} placeholder={t('avail.notePh')} aria-label={t('avail.notePh')} className={INPUT} />

                        <div className="flex justify-end gap-2">
                            <Action
                                quiet
                                onClick={() => {
                                    reset();
                                    setCardMsg(null);
                                }}
                            >
                                {t('common.cancel')}
                            </Action>
                            <Action onClick={save}>{t('common.save')}</Action>
                        </div>
                    </div>
                )}

                {mine.length === 0 ? (
                    !open && <p className="text-meta text-ink-soft dark:text-slate-400">{t('avail.empty')}</p>
                ) : (
                    <ul className="space-y-1">
                        {mine.map((e) => {
                            const cant = e.kind === 'unavailable';
                            const win = availabilityWindow(e);
                            return (
                                <li key={e.id} className="flex items-center gap-2.5 rounded-xl bg-white/55 p-1.5 pr-1 ring-1 ring-ink/5 dark:bg-white/4 dark:ring-white/6">
                                    <span
                                        className={`flex size-8 shrink-0 items-center justify-center rounded-lg ${
                                            cant ? 'bg-amber-500/12 text-amber-600 dark:text-amber-300' : 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-300'
                                        }`}
                                    >
                                        {cant ? <ProhibitIcon weight="bold" aria-hidden="true" className="size-4" /> : <HeartIcon weight="fill" aria-hidden="true" className="size-4" />}
                                    </span>
                                    <span className="min-w-0 flex-1">
                                        <span className="block text-meta font-semibold break-words text-ink first-letter:uppercase dark:text-white">{whenLabel(e)}</span>
                                        <span className="block text-caption break-words text-ink-soft dark:text-slate-400">
                                            {[cant ? t('avail.unavailable') : t('avail.preferred'), win || t('schedule.allDay'), noteOf(e)].filter(Boolean).join(' · ')}
                                        </span>
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => removeEntry(e.id)}
                                        aria-label={`${t('timeoff.withdraw')}: ${whenLabel(e)}`}
                                        title={t('timeoff.withdraw')}
                                        className={`grid size-9 shrink-0 place-items-center rounded-lg text-ink-soft transition-colors hover:bg-rose-500/10 hover:text-rose-600 dark:text-slate-400 ${FOCUS}`}
                                    >
                                        <XIcon weight="bold" className="size-4" />
                                    </button>
                                </li>
                            );
                        })}
                    </ul>
                )}
                {cardMsg && <Outcome tone={cardMsg.tone} title={cardMsg.title} why={cardMsg.why} />}
            </Panel>

            {/* THE MANAGER'S SIDE: the rota grid + the day editor */}
            <Panel title={c.managerTitle}>
                <p className="text-caption text-pretty text-ink-soft dark:text-slate-400">{c.tapCell}</p>
                <div className="emerald-scrollbar -mx-1 overflow-x-auto px-1 pb-1">
                    <table className="w-full min-w-88 table-fixed border-collapse text-center">
                        <caption className="sr-only">{`${t('schedule.roster')} · Karlín`}</caption>
                        <thead>
                            <tr>
                                <th scope="col" className="w-22 @md:w-28 sticky left-0 z-10 bg-white/90 backdrop-blur-sm dark:bg-slate-900/90" />
                                {DAYS.map((d) => (
                                    <th
                                        key={d.key}
                                        scope="col"
                                        className={`rounded-t-lg px-0 pt-1 pb-1.5 ${d.i === day ? 'bg-emerald-500/10' : d.dow === 0 || d.dow === 6 ? 'bg-amber-100/60 dark:bg-amber-900/15' : ''}`}
                                    >
                                        <span className="block text-micro text-ink-soft dark:text-slate-400">{wd(d.date)}</span>
                                        <span className="text-caption font-bold text-ink tabular-nums dark:text-slate-200">{d.date.getDate()}.</span>
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {PEOPLE.map((p) => (
                                <tr key={p.id}>
                                    <th scope="row" className="sticky left-0 z-10 bg-white/90 backdrop-blur-sm dark:bg-slate-900/90 border-t border-ink/5 py-1 pr-1 pl-1 text-left align-middle text-caption font-semibold break-words text-ink dark:border-white/6 dark:text-white">
                                        {p.name}
                                    </th>
                                    {DAYS.map((d) => {
                                        const s = shiftOf(p.id, d.i);
                                        const a = availabilityOn(entries, p.id, d.key);
                                        const conflict = !!s && a?.kind === 'unavailable';
                                        const label = [`${p.name}, ${longDate(d.date)}`, s ? `${s.start}–${s.end}` : t('schedule.add'), a ? availText(a) : ''].filter(Boolean).join(' · ');
                                        return (
                                            <td key={d.key} className="border-t border-ink/5 p-0.5 dark:border-white/6">
                                                <button
                                                    type="button"
                                                    aria-label={label}
                                                    title={label}
                                                    onClick={() => toggle(p.id, d.i)}
                                                    className={`grid h-11 w-full place-items-center rounded-lg transition-colors hover:bg-emerald-500/10 ${FOCUS}`}
                                                >
                                                    {s ? (
                                                        <span
                                                            className={`inline-block rounded-md bg-emerald-100 px-0.5 py-0.5 text-caption leading-tight font-bold text-emerald-800 tabular-nums dark:bg-emerald-900/40 dark:text-emerald-300 ${conflict ? 'ring-2 ring-amber-400' : ''}`}
                                                        >
                                                            {s.start}
                                                            <br />
                                                            {s.end}
                                                        </span>
                                                    ) : a?.kind === 'unavailable' ? (
                                                        <span aria-hidden="true" className={`inline-block size-6 rounded-lg ring-1 ring-ink/10 dark:ring-white/10 ${HATCH}`} />
                                                    ) : a?.kind === 'preferred' ? (
                                                        <span aria-hidden="true" className="inline-block size-1.5 rounded-full bg-emerald-400" />
                                                    ) : (
                                                        <PlusIcon aria-hidden="true" className="size-3.5 text-ink-soft/40 dark:text-slate-500" />
                                                    )}
                                                </button>
                                            </td>
                                        );
                                    })}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
                <ul className="flex flex-wrap gap-x-3 gap-y-1 text-caption text-ink-soft dark:text-slate-400">
                    <li className="flex items-center gap-1">
                        <span aria-hidden="true" className={`size-3 rounded ring-1 ring-ink/10 dark:ring-white/10 ${HATCH}`} />
                        {c.legend.cant}
                    </li>
                    <li className="flex items-center gap-1">
                        <span aria-hidden="true" className="size-1.5 rounded-full bg-emerald-400" />
                        {c.legend.prefers}
                    </li>
                    <li className="flex items-center gap-1">
                        <span aria-hidden="true" className="size-2.5 rounded-sm ring-2 ring-amber-400" />
                        {c.legend.conflict}
                    </li>
                </ul>
                {gridMsg && <Outcome tone={gridMsg.tone} title={gridMsg.title} why={gridMsg.why} />}

                {/* The day editor's member list for the last day touched */}
                <div className="space-y-1.5 border-t border-ink/5 pt-2.5 dark:border-white/6">
                    <p className="text-meta font-semibold text-ink first-letter:uppercase dark:text-white">{fill(c.dayEditor, { date: longDate(DAYS[day].date) })}</p>
                    <ul className="space-y-1">
                        {PEOPLE.map((p) => {
                            const s = shiftOf(p.id, day);
                            const a = availabilityOn(entries, p.id, DAYS[day].key);
                            const cant = a?.kind === 'unavailable';
                            return (
                                <li key={p.id} className="rounded-lg bg-white/60 px-2.5 py-1.5 ring-1 ring-ink/5 dark:bg-white/4 dark:ring-white/6">
                                    <p className="flex flex-wrap items-baseline justify-between gap-x-2 text-meta font-semibold text-ink dark:text-white">
                                        <span className="min-w-0 break-words">{p.name}</span>
                                        {s && <span className="text-caption text-emerald-700 tabular-nums dark:text-emerald-300">{fill(c.plannedAt, { time: `${s.start}–${s.end}` })}</span>}
                                    </p>
                                    {a ? (
                                        <p className={`flex items-start gap-1 text-caption ${cant ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                                            {cant ? <WarningIcon weight="fill" aria-hidden="true" className="mt-px size-3 shrink-0" /> : <HeartIcon weight="fill" aria-hidden="true" className="mt-px size-3 shrink-0" />}
                                            <span className="min-w-0 break-words">{availText(a)}</span>
                                        </p>
                                    ) : (
                                        <p className="text-caption text-ink-soft dark:text-slate-400">{c.nobody}</p>
                                    )}
                                </li>
                            );
                        })}
                    </ul>
                </div>
            </Panel>
        </div>
    );
}
