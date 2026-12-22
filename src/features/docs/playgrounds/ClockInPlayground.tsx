import { useState } from 'react';
import { ArrowLeftIcon, ArrowsLeftRightIcon, ClockIcon, CoffeeIcon, MapPinIcon, PlayIcon, StopIcon } from '@phosphor-icons/react';
import type { Language } from '@shared/i18n/translations';
import { usePreferences } from '@shared/preferences/PreferencesContext';
import { formatWeekdayDate, monthShort, weekdayShort } from '@shared/utils/date';
import { fmtDuration, shiftBreakHours, shiftGrossHours, shiftHours } from '@features/shifts/shiftStats';
import { FOCUS, Outcome, Panel, type Tone } from './kit';
import { LOCATIONS, MIN, ORG, SIM, at, clock, fill, iso, locName, stepLabel, type LocId } from './attendanceKit';

/**
 * --- PLAYGROUND: clock in and out (article clock-in) ---
 * The Dashboard's shift card as the app draws it: the "Current location" field,
 * Start Shift / End Shift, moving a running shift to another location, the live
 * board, and what gets recorded. A simulated clock moves time forward.
 *
 * Same rules as the app:
 *   • Start with no location does nothing but say what's missing (CheckIn.tsx);
 *   • off shift, picking a location just picks it (the shift starts with
 *     Start); on shift, a different location asks first ("Move your shift
 *     to"); tapping the picked place again clears it, or says "You're already
 *     here" on shift (useLocationManagement.ts);
 *   • a move keeps ONE shift with the same start: location_id becomes the new
 *     place, previous_location_id the old one (useShiftMutations.changeLocation);
 *   • there is no break button: mandatory breaks come off automatically,
 *     computed with the app's own shiftStats (30 min after 6 h, 1 h after 12 h).
 */

const ME = 'Eva Dvořáková';
const DAY_START = at(2026, 12, 14, 7, 55); // Monday 14 December 2026, 07:55
/** Colleagues already on shift (they don't change here). */
const OTHERS: { name: string; loc: LocId; since: number }[] = [
    { name: 'Tomáš Král', loc: 'karlin', since: at(2026, 12, 14, 6, 0) },
    { name: 'Klára Horáková', loc: 'vinohrady', since: at(2026, 12, 14, 7, 30) },
];
const STEPS = [15, 60, 180];

interface Running {
    startedAt: number;
    loc: LocId;
    prev: LocId | null;
}
interface Recorded extends Running {
    id: number;
    endedAt: number;
}

interface Copy {
    pickHint: string;
    breakAsk: string;
    breakLine: string;
    breakNone: string;
    endHint: string;
    board: string;
    nobody: string;
    since: string;
    recorded: string;
    recordedEmpty: string;
    noLocWhy: string;
    picked: string;
    pickedWhy: string;
    deselected: string;
    deselectedWhy: string;
    cancelled: string;
    cancelledWhy: string;
    alreadyWhy: string;
    started: string;
    startedWhy: string;
    moved: string;
    movedWhy: string;
    ended: string;
    endedWhy: string;
    breakAdded: string;
    noBreak: string;
    breakTitle: string;
    breakWhy: string;
    tick: string;
    tickUnder: string;
    tickBreak: string;
    crossed: string;
    crossedWhy: string;
    tickIdle: string;
    tickIdleWhy: string;
}

const COPY: Record<Language, Copy> = {
    cs: {
        pickHint: 'Nejdřív vyberte, kde jste.',
        breakAsk: 'A pauza?',
        breakLine: 'Přestávka k odečtení',
        breakNone: 'zatím žádná (až po 6 h)',
        endHint: 'Na telefonu se směna ukončuje přejetím prstem, aby nešla ukončit omylem.',
        board: 'Kdo je teď na směně',
        nobody: 'Nikdo',
        since: 'od {time}',
        recorded: 'Co se zapsalo',
        recordedEmpty: 'Zatím nic. Ukončená směna se tu objeví tak, jak ji ukáže sekce {page}.',
        noLocWhy: 'Bez místa směna nezačne. Tlačítko je přesto aktivní a řekne, co chybí — vyberte místo nahoře.',
        picked: 'Vybráno: {loc}',
        pickedWhy: 'Výběr jen určí místo, směna začne až tlačítkem {start}. Výchozí místo z Nastavení je vybrané rovnou.',
        deselected: 'Výběr zrušen',
        deselectedWhy: 'Opětovné klepnutí na vybrané místo výběr zruší, dokud neběží směna.',
        cancelled: 'Nic se nezměnilo',
        cancelledWhy: 'Běžící směna se přesune až po potvrzení, aby se nepřepnula omylem.',
        alreadyWhy: 'Na tomto místě už vaše směna běží, není co měnit.',
        started: 'Směna začala v {time} · {loc}',
        startedWhy: 'Od teď běží čas a přehled vás ukazuje na místě {loc}. Posuňte simulovaný čas a sledujte, kdy se začne odečítat přestávka.',
        moved: 'Směna přesunuta: {loc}',
        movedWhy: 'Pořád je to jedna směna se stejným začátkem ({time}). Celá se teď počítá na místo {loc} s poznámkou „{note}“.',
        ended: 'Směna ukončena v {time}',
        endedWhy: 'Zapsáno {range}: hrubý čas {gross}, přestávka {brk}, čistý čas {net}.',
        breakAdded: 'Přestávku nikdo nezadával — odečetla se sama podle délky směny.',
        noBreak: 'Do 6 hodin se přestávka neodečítá.',
        breakTitle: 'Tlačítko na pauzu tu není',
        breakWhy: 'Povinná přestávka se odečte automaticky: 30 min po 6 h práce, 1 h po 12 h. Když kvůli pauze směnu ukončíte a začnete novou, vzniknou dvě samostatné směny.',
        tick: 'Je {time} · na směně {dur}',
        tickUnder: 'Ještě nejste přes 6 h, takže se nic neodečítá.',
        tickBreak: 'Z hrubého času se zatím odečte {brk}.',
        crossed: 'Přes {h} h práce: přestávka {brk}',
        crossedWhy: 'Po 6 h se odečte 30 min, po 12 h dalších 30 min — samo, bez tlačítka.',
        tickIdle: 'Je {time}',
        tickIdleWhy: 'Dokud směnu nezačnete, nic neběží.',
    },
    en: {
        pickHint: 'First pick where you are.',
        breakAsk: 'What about breaks?',
        breakLine: 'Break to deduct',
        breakNone: 'none yet (only after 6 h)',
        endHint: 'On a phone you swipe to end the shift, so it can’t end by accident.',
        board: 'Who is on shift now',
        nobody: 'Nobody',
        since: 'since {time}',
        recorded: 'What got recorded',
        recordedEmpty: 'Nothing yet. An ended shift shows here the way {page} shows it.',
        noLocWhy: 'A shift can’t start without a place. The button still works and says what’s missing — pick a location above.',
        picked: 'Picked: {loc}',
        pickedWhy: 'Picking only chooses the place; the shift starts with {start}. A default location from Settings is picked for you.',
        deselected: 'Selection cleared',
        deselectedWhy: 'Tapping the picked location again clears it while no shift is running.',
        cancelled: 'Nothing changed',
        cancelledWhy: 'A running shift moves only after you confirm, so it never switches by accident.',
        alreadyWhy: 'Your shift is already running here; there is nothing to change.',
        started: 'Shift started at {time} · {loc}',
        startedWhy: 'Time runs from now and the board shows you at {loc}. Move the simulated clock and watch when a break starts being deducted.',
        moved: 'Shift moved: {loc}',
        movedWhy: 'It is still one shift with the same start ({time}). All of it now counts at {loc}, with the note “{note}”.',
        ended: 'Shift ended at {time}',
        endedWhy: 'Recorded {range}: gross {gross}, break {brk}, net {net}.',
        breakAdded: 'Nobody entered the break — it came off by itself, from the shift length.',
        noBreak: 'Up to 6 hours no break is deducted.',
        breakTitle: 'There is no break button',
        breakWhy: 'The mandatory break comes off automatically: 30 min after 6 h of work, 1 h after 12 h. If you end the shift for a break and start a new one, you get two separate shifts.',
        tick: 'It’s {time} · on shift {dur}',
        tickUnder: 'Not past 6 h yet, so nothing is deducted.',
        tickBreak: 'So far {brk} comes off the gross time.',
        crossed: 'Past {h} h of work: break {brk}',
        crossedWhy: 'After 6 h, 30 min come off; after 12 h, another 30 min — on their own, no button.',
        tickIdle: 'It’s {time}',
        tickIdleWhy: 'Nothing runs until you start a shift.',
    },
    sk: {
        pickHint: 'Najprv vyberte, kde ste.',
        breakAsk: 'A prestávka?',
        breakLine: 'Prestávka na odpočítanie',
        breakNone: 'zatiaľ žiadna (až po 6 h)',
        endHint: 'Na telefóne sa zmena ukončuje potiahnutím prstom, aby sa nedala ukončiť omylom.',
        board: 'Kto je teraz na zmene',
        nobody: 'Nikto',
        since: 'od {time}',
        recorded: 'Čo sa zapísalo',
        recordedEmpty: 'Zatiaľ nič. Ukončená zmena sa tu objaví tak, ako ju ukáže sekcia {page}.',
        noLocWhy: 'Bez miesta zmena nezačne. Tlačidlo je aj tak aktívne a povie, čo chýba — vyberte miesto hore.',
        picked: 'Vybrané: {loc}',
        pickedWhy: 'Výber len určí miesto, zmena začne až tlačidlom {start}. Predvolené miesto z Nastavení je vybrané hneď.',
        deselected: 'Výber zrušený',
        deselectedWhy: 'Opätovné ťuknutie na vybrané miesto výber zruší, kým nebeží zmena.',
        cancelled: 'Nič sa nezmenilo',
        cancelledWhy: 'Bežiaca zmena sa presunie až po potvrdení, aby sa neprepla omylom.',
        alreadyWhy: 'Na tomto mieste už vaša zmena beží, nie je čo meniť.',
        started: 'Zmena začala o {time} · {loc}',
        startedWhy: 'Odteraz beží čas a prehľad vás ukazuje na mieste {loc}. Posuňte simulovaný čas a sledujte, kedy sa začne odpočítavať prestávka.',
        moved: 'Zmena presunutá: {loc}',
        movedWhy: 'Stále je to jedna zmena s rovnakým začiatkom ({time}). Celá sa teraz počíta na miesto {loc} s poznámkou „{note}“.',
        ended: 'Zmena ukončená o {time}',
        endedWhy: 'Zapísané {range}: hrubý čas {gross}, prestávka {brk}, čistý čas {net}.',
        breakAdded: 'Prestávku nikto nezadával — odpočítala sa sama podľa dĺžky zmeny.',
        noBreak: 'Do 6 hodín sa prestávka neodpočítava.',
        breakTitle: 'Tlačidlo na prestávku tu nie je',
        breakWhy: 'Povinná prestávka sa odpočíta automaticky: 30 min po 6 h práce, 1 h po 12 h. Keď kvôli prestávke zmenu ukončíte a začnete novú, vzniknú dve samostatné zmeny.',
        tick: 'Je {time} · na zmene {dur}',
        tickUnder: 'Ešte nie ste cez 6 h, takže sa nič neodpočítava.',
        tickBreak: 'Z hrubého času sa zatiaľ odpočíta {brk}.',
        crossed: 'Cez {h} h práce: prestávka {brk}',
        crossedWhy: 'Po 6 h sa odpočíta 30 min, po 12 h ďalších 30 min — samo, bez tlačidla.',
        tickIdle: 'Je {time}',
        tickIdleWhy: 'Kým zmenu nezačnete, nič nebeží.',
    },
    uk: {
        pickHint: 'Спершу виберіть, де ви.',
        breakAsk: 'А перерва?',
        breakLine: 'Перерва до відрахування',
        breakNone: 'поки жодної (лише після 6 год)',
        endHint: 'На телефоні зміну завершують проведенням пальця, щоб не завершити її випадково.',
        board: 'Хто зараз на зміні',
        nobody: 'Нікого',
        since: 'з {time}',
        recorded: 'Що записано',
        recordedEmpty: 'Поки нічого. Завершена зміна з’явиться тут так, як її покаже розділ {page}.',
        noLocWhy: 'Без локації зміна не почнеться. Кнопка все одно працює й підказує, чого бракує — виберіть локацію вгорі.',
        picked: 'Вибрано: {loc}',
        pickedWhy: 'Вибір лише визначає місце; зміна почнеться кнопкою {start}. Локація за замовчуванням із Налаштувань вибирається сама.',
        deselected: 'Вибір скасовано',
        deselectedWhy: 'Повторне натискання на вибрану локацію скасовує вибір, доки зміна не триває.',
        cancelled: 'Нічого не змінилося',
        cancelledWhy: 'Поточна зміна переїжджає лише після підтвердження, щоб не перемкнутися випадково.',
        alreadyWhy: 'Ваша зміна вже триває тут, змінювати нічого.',
        started: 'Зміну почато о {time} · {loc}',
        startedWhy: 'Відтепер іде час, а табло показує вас у локації {loc}. Переведіть годинник і стежте, коли почне відраховуватися перерва.',
        moved: 'Зміну перенесено: {loc}',
        movedWhy: 'Це й далі одна зміна з тим самим початком ({time}). Тепер вона вся рахується в локації {loc} з позначкою «{note}».',
        ended: 'Зміну завершено о {time}',
        endedWhy: 'Записано {range}: загальний час {gross}, перерва {brk}, чистий час {net}.',
        breakAdded: 'Перерву ніхто не вводив — вона відрахувалася сама за тривалістю зміни.',
        noBreak: 'До 6 годин перерва не віднімається.',
        breakTitle: 'Кнопки перерви немає',
        breakWhy: 'Обов’язкова перерва віднімається автоматично: 30 хв після 6 год роботи, 1 год після 12 год. Якщо через перерву завершите зміну й почнете нову, вийдуть дві окремі зміни.',
        tick: 'Зараз {time} · на зміні {dur}',
        tickUnder: 'Ще не минуло 6 год, тож нічого не віднімається.',
        tickBreak: 'Поки від загального часу віднімається {brk}.',
        crossed: 'Понад {h} год роботи: перерва {brk}',
        crossedWhy: 'Після 6 год віднімається 30 хв, після 12 год — ще 30 хв, автоматично, без кнопки.',
        tickIdle: 'Зараз {time}',
        tickIdleWhy: 'Доки ви не почнете зміну, нічого не рахується.',
    },
};

const span = (s: Running, end: number | null) => ({ started_at: iso(s.startedAt), ended_at: end === null ? null : iso(end) });
const minus = (h: number) => (h > 0 ? `−${fmtDuration(h)}` : '—');
const dayLabel = (ms: number) => {
    const d = new Date(ms);
    return `${weekdayShort(d)} ${d.getDate()} ${monthShort(d)}`;
};

export default function ClockInPlayground() {
    const { language, t } = usePreferences();
    const c = COPY[language];
    const [now, setNow] = useState(DAY_START);
    const [selected, setSelected] = useState<LocId | null>(null);
    const [pending, setPending] = useState<LocId | null>(null);
    const [active, setActive] = useState<Running | null>(null);
    const [done, setDone] = useState<Recorded[]>([]);
    const [result, setResult] = useState<{ tone: Tone; title: string; why: string } | null>(null);

    const duration = (h: number) => {
        const m = Math.floor(h * 60);
        return m >= 60 ? t('shifts.durationHM', { h: Math.floor(m / 60), m: m % 60 }) : t('shifts.durationM', { m });
    };

    // --- Location field (useLocationManagement) ---
    const pick = (id: LocId) => {
        if (id === selected) {
            setPending(null);
            if (active) return setResult({ tone: 'info', title: t('location.alreadyHere'), why: c.alreadyWhy });
            setSelected(null);
            return setResult({ tone: 'info', title: c.deselected, why: c.deselectedWhy });
        }
        if (!active) {
            setSelected(id);
            return setResult({ tone: 'ok', title: fill(c.picked, { loc: locName(id) }), why: fill(c.pickedWhy, { start: t('shifts.start') }) });
        }
        setPending(id);
    };
    const confirm = () => {
        if (!pending) return;
        if (active && selected && selected !== pending) {
            setActive({ ...active, loc: pending, prev: active.loc });
            setResult({
                tone: 'ok',
                title: fill(c.moved, { loc: locName(pending) }),
                why: fill(c.movedWhy, { time: clock(active.startedAt), loc: locName(pending), note: t('shifts.movedFrom', { location: locName(active.loc) }) }),
            });
        } else {
            setResult({ tone: 'ok', title: fill(c.picked, { loc: locName(pending) }), why: fill(c.pickedWhy, { start: t('shifts.start') }) });
        }
        setSelected(pending);
        setPending(null);
    };
    const cancel = () => {
        setPending(null);
        setResult({ tone: 'info', title: c.cancelled, why: c.cancelledWhy });
    };

    // --- Start / end (CheckIn, ActiveShift) ---
    const start = () => {
        if (active) return;
        if (!selected) return setResult({ tone: 'info', title: t('shifts.selectLocation'), why: c.noLocWhy });
        setPending(null);
        setActive({ startedAt: now, loc: selected, prev: null });
        setResult({ tone: 'ok', title: fill(c.started, { time: clock(now), loc: locName(selected) }), why: fill(c.startedWhy, { loc: locName(selected) }) });
    };
    const end = () => {
        if (!active) return;
        const s = span(active, now);
        const gross = shiftGrossHours(s, now);
        const brk = shiftBreakHours(s, now);
        setDone((list) => [{ ...active, id: list.length + 1, endedAt: now }, ...list]);
        setActive(null);
        setPending(null);
        setResult({
            tone: 'ok',
            title: fill(c.ended, { time: clock(now) }),
            why: `${fill(c.endedWhy, {
                range: `${clock(active.startedAt)} – ${clock(now)}`,
                gross: fmtDuration(gross),
                brk: minus(brk),
                net: fmtDuration(shiftHours(s, now)),
            })} ${brk > 0 ? c.breakAdded : c.noBreak}`,
        });
    };

    // --- Simulated clock ---
    const advance = (minutes: number) => {
        const next = now + minutes * MIN;
        setNow(next);
        if (!active) return setResult({ tone: 'info', title: fill(c.tickIdle, { time: clock(next) }), why: c.tickIdleWhy });
        const before = shiftBreakHours(span(active, null), now);
        const after = shiftBreakHours(span(active, null), next);
        const gross = shiftGrossHours(span(active, null), next);
        if (after > before) {
            return setResult({ tone: 'info', title: fill(c.crossed, { h: Math.round(after / 0.5) * 6, brk: minus(after) }), why: c.crossedWhy });
        }
        setResult({
            tone: 'info',
            title: fill(c.tick, { time: clock(next), dur: duration(gross) }),
            why: after > 0 ? fill(c.tickBreak, { brk: minus(after) }) : c.tickUnder,
        });
    };

    const live = active ? span(active, null) : null;
    const liveGross = live ? shiftGrossHours(live, now) : 0;
    const liveBreak = live ? shiftBreakHours(live, now) : 0;
    const onShift = (loc: LocId) => [
        ...OTHERS.filter((o) => o.loc === loc).map((o) => ({ name: o.name, since: o.since, me: false })),
        ...(active?.loc === loc ? [{ name: ME, since: active.startedAt, me: true }] : []),
    ];

    return (
        <div className="grid gap-3 @2xl:grid-cols-2">
            {/* THE APP: Dashboard → location field + shift card */}
            <Panel title={`${t('nav.dashboard')} · ${ME}`}>
                <div className="space-y-1.5">
                    <p className="text-meta font-semibold text-ink dark:text-white">{t('sidebar.currentLocation')}</p>
                    <div className="flex flex-wrap gap-1.5">
                        {LOCATIONS.map((l) => {
                            const on = l.id === selected;
                            return (
                                <button
                                    key={l.id}
                                    type="button"
                                    aria-pressed={on}
                                    onClick={() => pick(l.id)}
                                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-caption font-semibold transition-colors ${FOCUS} ${
                                        on
                                            ? 'bg-emerald-600 text-white shadow-sm shadow-emerald-600/25'
                                            : 'bg-white/70 text-ink ring-1 ring-ink/10 hover:bg-emerald-500/10 dark:bg-white/6 dark:text-white dark:ring-white/10'
                                    }`}
                                >
                                    <MapPinIcon weight="bold" aria-hidden="true" className="size-3.5" />
                                    {l.name}
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* The app's confirm popup, inline */}
                {pending && (
                    <div className="space-y-2 rounded-xl bg-white/70 p-2.5 ring-1 ring-ink/10 dark:bg-white/5 dark:ring-white/10">
                        <div className="flex items-center gap-2.5">
                            <span
                                className={`grid size-9 shrink-0 place-items-center rounded-xl ${
                                    active ? 'bg-amber-100 text-amber-600 dark:bg-amber-900/30 dark:text-amber-400' : 'bg-emerald-100 text-emerald-600 dark:bg-emerald-900/30 dark:text-emerald-400'
                                }`}
                            >
                                {active ? <ArrowsLeftRightIcon weight="bold" aria-hidden="true" className="size-4.5" /> : <MapPinIcon weight="bold" aria-hidden="true" className="size-4.5" />}
                            </span>
                            <div className="min-w-0">
                                <p className="text-caption text-ink-soft dark:text-slate-400">{t(active ? 'location.moveTo' : 'location.startAt')}</p>
                                <p className="text-body font-semibold break-words text-ink dark:text-white">{locName(pending)}</p>
                            </div>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                            <button
                                type="button"
                                onClick={cancel}
                                className={`h-9 rounded-xl bg-ink/5 text-meta font-semibold text-ink hover:bg-ink/10 dark:bg-white/8 dark:text-white ${FOCUS}`}
                            >
                                {t('common.cancel')}
                            </button>
                            <button type="button" onClick={confirm} className={`h-9 rounded-xl bg-emerald-600 text-meta font-semibold text-white hover:bg-emerald-700 ${FOCUS}`}>
                                {t('location.confirm')}
                            </button>
                        </div>
                    </div>
                )}

                {/* Shift card: idle or running */}
                <div className="flex flex-wrap items-center gap-3 rounded-xl bg-white/70 p-2.5 ring-1 ring-ink/5 dark:bg-white/5 dark:ring-white/6">
                    <div className="flex min-w-0 flex-1 basis-48 items-center gap-2.5">
                        <span
                            className={`grid size-10 shrink-0 place-items-center rounded-xl ${
                                active
                                    ? 'bg-linear-to-br from-emerald-300 to-emerald-500 text-white shadow-md shadow-emerald-500/30'
                                    : 'bg-ink/5 text-ink-soft ring-1 ring-ink/5 dark:bg-white/6 dark:text-slate-400 dark:ring-white/8'
                            }`}
                        >
                            <ClockIcon weight={active ? 'fill' : 'bold'} aria-hidden="true" className="size-5" />
                        </span>
                        <div className="min-w-0">
                            <p className={`text-eyebrow ${active ? 'text-emerald-600 dark:text-emerald-300' : 'text-ink-soft dark:text-slate-400'}`}>
                                {t(active ? 'shifts.active' : 'shifts.noActive')}
                            </p>
                            {active ? (
                                <>
                                    <p className="text-meta font-semibold break-words text-ink dark:text-white">{locName(active.loc)}</p>
                                    {active.prev && (
                                        <p className="flex items-center gap-1 text-caption font-semibold text-ink dark:text-white">
                                            <ArrowLeftIcon weight="bold" aria-hidden="true" className="size-3" />
                                            {t('shifts.movedFrom', { location: locName(active.prev) })}
                                        </p>
                                    )}
                                    <p className="text-caption text-ink-soft tabular-nums dark:text-slate-400">
                                        {t('shifts.startedAt', { time: clock(active.startedAt) })} ·{' '}
                                        <span className="font-semibold text-ink dark:text-white">{duration(liveGross)}</span>
                                    </p>
                                </>
                            ) : (
                                <>
                                    <p className="text-meta font-semibold break-words text-ink dark:text-white">{selected ? locName(selected) : t('location.select')}</p>
                                    {!selected && <p className="text-caption text-ink-soft dark:text-slate-400">{c.pickHint}</p>}
                                </>
                            )}
                        </div>
                    </div>
                    {active ? (
                        <button
                            type="button"
                            onClick={end}
                            className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-linear-to-b from-rose-500 to-rose-600 px-3.5 text-meta font-semibold text-white shadow-sm shadow-rose-600/25 hover:brightness-105 ${FOCUS}`}
                        >
                            <StopIcon weight="fill" aria-hidden="true" className="size-3.5" />
                            {t('shifts.end')}
                        </button>
                    ) : (
                        <button
                            type="button"
                            onClick={start}
                            className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-linear-to-b from-emerald-500 to-emerald-600 px-3.5 text-meta font-semibold text-white shadow-sm shadow-emerald-600/25 hover:brightness-105 ${FOCUS}`}
                        >
                            <PlayIcon weight="fill" aria-hidden="true" className="size-3.5" />
                            {t('shifts.start')}
                        </button>
                    )}
                </div>
                {active && (
                    <div className="space-y-1">
                        <p className="text-caption text-ink-soft dark:text-slate-400">
                            {c.breakLine}:{' '}
                            <span className={`font-semibold tabular-nums ${liveBreak > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-ink dark:text-white'}`}>
                                {liveBreak > 0 ? minus(liveBreak) : c.breakNone}
                            </span>
                        </p>
                        <p className="text-caption text-pretty text-ink-soft dark:text-slate-400">{c.endHint}</p>
                    </div>
                )}

                {/* The live board */}
                <div className="space-y-1.5 border-t border-ink/5 pt-2.5 dark:border-white/6">
                    <p className="text-meta font-semibold text-ink dark:text-white">{c.board}</p>
                    <ul className="grid gap-1.5 @md:grid-cols-2">
                        {LOCATIONS.map((l) => {
                            const people = onShift(l.id);
                            return (
                                <li key={l.id} className="min-w-0 rounded-lg bg-ink/4 px-2.5 py-2 dark:bg-white/5">
                                    <p className="flex flex-wrap items-baseline justify-between gap-x-2 text-caption font-semibold text-ink dark:text-white">
                                        <span>{l.name}</span>
                                        <span className="font-normal text-ink-soft dark:text-slate-400">{t('home.onShiftCount', { n: people.length })}</span>
                                    </p>
                                    {people.length === 0 ? (
                                        <p className="text-caption text-ink-soft dark:text-slate-400">{c.nobody}</p>
                                    ) : (
                                        <ul>
                                            {people.map((p) => (
                                                <li key={p.name} className="flex flex-wrap items-center gap-x-1.5 text-caption text-ink-soft dark:text-slate-400">
                                                    <span aria-hidden="true" className="size-1.5 rounded-full bg-emerald-500" />
                                                    <span className={p.me ? 'font-semibold text-emerald-700 dark:text-emerald-300' : 'text-ink dark:text-white'}>
                                                        {p.name}
                                                        {p.me && ` (${t('shifts.you')})`}
                                                    </span>
                                                    <span className="tabular-nums">{fill(c.since, { time: clock(p.since) })}</span>
                                                </li>
                                            ))}
                                        </ul>
                                    )}
                                </li>
                            );
                        })}
                    </ul>
                </div>
            </Panel>

            {/* THE TEST: time, feedback, the record */}
            <Panel title={ORG[language]}>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl bg-ink/4 px-3 py-2 dark:bg-white/5">
                    <div className="min-w-0 flex-1 basis-40">
                        <p className="text-eyebrow text-ink-soft dark:text-slate-400">{SIM[language].title}</p>
                        <p className="text-meta font-semibold text-ink first-letter:uppercase dark:text-white">
                            {formatWeekdayDate(new Date(now))} · <span className="tabular-nums">{clock(now)}</span>
                        </p>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                        {STEPS.map((s) => (
                            <button
                                key={s}
                                type="button"
                                onClick={() => advance(s)}
                                aria-label={fill(SIM[language].advance, { step: stepLabel(s) })}
                                className={`h-9 rounded-xl bg-white/70 px-2.5 text-caption font-semibold text-ink tabular-nums ring-1 ring-ink/10 hover:bg-emerald-500/10 dark:bg-white/6 dark:text-white dark:ring-white/10 ${FOCUS}`}
                            >
                                +{stepLabel(s)}
                            </button>
                        ))}
                        <button
                            type="button"
                            onClick={() => setResult({ tone: 'info', title: c.breakTitle, why: c.breakWhy })}
                            className={`inline-flex h-9 items-center gap-1.5 rounded-xl bg-emerald-500/10 px-2.5 text-caption font-semibold text-emerald-800 hover:bg-emerald-500/15 dark:text-emerald-200 ${FOCUS}`}
                        >
                            <CoffeeIcon weight="bold" aria-hidden="true" className="size-3.5" />
                            {c.breakAsk}
                        </button>
                    </div>
                </div>

                {result && <Outcome tone={result.tone} title={result.title} why={result.why} />}

                <div className="space-y-1.5">
                    <p className="text-meta font-semibold text-ink dark:text-white">{c.recorded}</p>
                    {done.length === 0 ? (
                        <p className="text-caption text-pretty text-ink-soft dark:text-slate-400">{fill(c.recordedEmpty, { page: t('nav.myHours') })}</p>
                    ) : (
                        <ul className="space-y-1.5">
                            {done.map((s) => {
                                const sp = span(s, s.endedAt);
                                return (
                                    <li key={s.id} className="flex items-start justify-between gap-2 rounded-lg bg-white/70 px-2.5 py-2 ring-1 ring-ink/5 dark:bg-white/5 dark:ring-white/6">
                                        <div className="min-w-0">
                                            <p className="text-caption font-semibold break-words text-ink dark:text-white">
                                                {dayLabel(s.startedAt)} · {locName(s.loc)}
                                            </p>
                                            {s.prev && <p className="text-caption text-ink-soft dark:text-slate-400">{t('shifts.movedFrom', { location: locName(s.prev) })}</p>}
                                            <p className="text-caption text-ink-soft tabular-nums dark:text-slate-400">
                                                {clock(s.startedAt)} – {clock(s.endedAt)} · {t('overview.colGross')} {fmtDuration(shiftGrossHours(sp))}
                                                {shiftBreakHours(sp) > 0 && <span className="text-amber-600 dark:text-amber-400"> · {minus(shiftBreakHours(sp))}</span>}
                                            </p>
                                        </div>
                                        <div className="shrink-0 text-right">
                                            <p className="text-caption text-ink-soft dark:text-slate-400">{t('overview.colNet')}</p>
                                            <p className="text-meta font-bold text-emerald-700 tabular-nums dark:text-emerald-300">{fmtDuration(shiftHours(sp))}</p>
                                        </div>
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                    <p className="text-caption text-ink-soft dark:text-slate-400">
                        {t('overview.netExplain')} {t('overview.netRule')}
                    </p>
                </div>
            </Panel>
        </div>
    );
}
