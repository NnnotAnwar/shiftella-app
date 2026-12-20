import { useState } from 'react';
import { CheckIcon, MapPinIcon, PencilSimpleIcon, PlusIcon, TrashIcon, XIcon } from '@phosphor-icons/react';
import type { Language } from '@shared/i18n/translations';
import { usePreferences } from '@shared/preferences/PreferencesContext';
import { formatTime } from '@shared/utils/date';
import { fullDayShift, isHoursShift, isOutsideHours, openingHours } from '@features/locations/settings/openingHours';
import { Action, Choice, FOCUS, Outcome, Panel, type Tone } from './kit';
import { Pill } from './scheduleKit';
import { IconButton, LimitMeter, PEOPLE, TextField, canAddOne, fill, fullName, limitOf, planLabel, type PersonId, type PlanPick } from './setupKit';

/**
 * --- PLAYGROUND: locations and opening hours (article locations) ---
 * Team → Locations of the sample café with the app's rules:
 *   • adding asks the plan first (AdminPage: entitlements canAdd('locations') →
 *     the limit message; Free 1, Team 3 active locations — plans.ts LIMITS).
 *     Archived locations don't count (enforce_location_limit, 20261125140000);
 *     being above the limit keeps everything working but blocks adding;
 *   • the form (LocationForm.tsx): a name is required, the rota letter is up to
 *     two capitals, opening hours appear only when editing an existing location;
 *   • "delete" archives (adminService.deleteLocation): hidden from the list,
 *     clock-in and the rota, history kept;
 *   • opening hours drive the rota through openingHours.ts — a full day is
 *     those hours (shown as the letter), shifts outside them get flagged;
 *   • who belongs where = each location's rota list in Schedule (location_roster);
 *     clocking in is open at any active location.
 * Nothing is saved.
 */

type LocId = string;
interface Loc {
    id: LocId;
    name: string;
    code: string;
    open: string;
    close: string;
    archived: boolean;
}
const START: Loc[] = [
    { id: 'karlin', name: 'Karlín', code: 'K', open: '07:00', close: '19:00', archived: false },
    { id: 'vinohrady', name: 'Vinohrady', code: 'V', open: '08:00', close: '20:00', archived: false },
];
const STAFF: PersonId[] = ['eva', 'tomas', 'klara', 'jakub', 'jana'];
const ROSTER_START: Record<LocId, PersonId[]> = { karlin: ['eva', 'tomas', 'jakub'], vinohrady: ['klara', 'jakub'] };

/** Sample shifts on one fixed day to show what the opening hours do. */
const DAY = '2027-01-05';
const SAMPLES: [string, string][] = [
    ['06:30', '14:30'],
    ['11:00', '19:00'],
    ['18:00', '23:00'],
];

type Form = { mode: 'new' } | { mode: 'edit'; id: LocId };

interface Copy {
    plan: string;
    active: string;
    noLimit: string;
    noHours: string;
    nudgeWhy: string;
    created: string;
    createdWhy: string;
    saved: string;
    renamedWhy: string;
    codeWhy: string;
    noCodeWhy: string;
    hoursWhy: string;
    overnight: string;
    hoursHalf: string;
    hoursNone: string;
    unchanged: string;
    archived: string;
    archivedWhy: string;
    archivedLimit: string;
    check: string;
    fullDay: string;
    inside: string;
    noHoursNote: string;
    rota: string;
    removed: string;
    removedWhy: string;
    added: string;
    addedWhy: string;
}

const COPY: Record<Language, Copy> = {
    cs: {
        plan: 'Tarif organizace',
        active: 'Aktivní místa',
        noLimit: 'bez limitu',
        noHours: 'Bez otevírací doby',
        nudgeWhy: 'Vlastník má v té zprávě tlačítko „{seePlans}“. Místo uvolníte i archivací jiného místa.',
        created: 'Místo {name} přidáno',
        createdWhy: 'Je hned v nabídce pro příchod i v rozpisu. Otevírací dobu nastavíte tužkou — formulář ji ukazuje jen u existujícího místa. Lidi do jeho rozpisu přidáte níže.',
        saved: 'Uloženo: {name}',
        renamedWhy: ' Staré směny, docházka i rozpis ukážou nový název — odkazují na místo, ne na jeho jméno.',
        codeWhy: ' Celý den ukazuje rozpis jako „{code}“.',
        noCodeWhy: ' Bez písmene ukazuje rozpis celý den fajfkou.',
        hoursWhy: ' Celý den tu znamená {hours} a směny mimo se označí.',
        overnight: ' Zavírá se po půlnoci, s tím aplikace počítá.',
        hoursHalf: ' Otevírací doba platí jen s oběma časy — takhle žádná není.',
        hoursNone: ' Bez otevírací doby je celý den celodenní značka a nic se neoznačí.',
        unchanged: 'Beze změny',
        archived: '{name} archivováno',
        archivedWhy: 'Zmizí ze seznamu, z nabídky pro příchod i z rozpisu. Staré směny a docházka zůstávají.',
        archivedLimit: ' Do limitu tarifu se už nepočítá ({n} z {max}).',
        check: 'Co otevírací doba dělá · {name}, {day}',
        fullDay: 'Celý den — v rozpisu „{mark}“',
        inside: 'V otevírací době',
        noHoursNote: 'Bez otevírací doby je celý den celodenní značka a nic se neoznačí.',
        rota: 'Rozpis → kdo kam patří',
        removed: '{name} už není v rozpisu {loc}',
        removedWhy: 'V aplikaci se po potvrzení smažou i naplánované směny toho člověka tam v daném měsíci. Příchod na {loc} ale funguje dál — seznam slouží jen k plánování.',
        added: 'Přidáno do rozpisu {loc}: {name}',
        addedWhy: 'Dostane řádek v tabulce rozpisu {loc}. Jeden člověk může být na víc místech — Jakub třeba na obou.',
    },
    en: {
        plan: 'Organization’s plan',
        active: 'Active locations',
        noLimit: 'no limit',
        noHours: 'No opening hours',
        nudgeWhy: 'For the owner this message has a “{seePlans}” button. Archiving another location frees a place too.',
        created: '{name} added',
        createdWhy: 'It is in the clock-in picker and the rota right away. Set the opening hours with the pencil — the form shows them only for an existing location. Add people to its rota below.',
        saved: 'Saved: {name}',
        renamedWhy: ' Past shifts, timesheets and the rota show the new name — they point to the location, not to its name.',
        codeWhy: ' The rota shows a full day as “{code}”.',
        noCodeWhy: ' With no letter, the rota shows a full day as a tick.',
        hoursWhy: ' A full day here means {hours}, and shifts outside get flagged.',
        overnight: ' It closes after midnight — the app handles that.',
        hoursHalf: ' Opening hours need both times — like this there are none.',
        hoursNone: ' With no opening hours a full day is an all-day mark and nothing gets flagged.',
        unchanged: 'No changes',
        archived: '{name} archived',
        archivedWhy: 'It leaves the list, the clock-in picker and the rota. Past shifts and timesheets stay.',
        archivedLimit: ' It no longer counts toward the plan ({n} of {max}).',
        check: 'What the hours do · {name}, {day}',
        fullDay: 'Full day — “{mark}” in the rota',
        inside: 'Within opening hours',
        noHoursNote: 'With no opening hours a full day is an all-day mark and nothing gets flagged.',
        rota: 'Schedule → who belongs where',
        removed: '{name} is off the {loc} rota',
        removedWhy: 'In the app, after you confirm, their planned shifts there this month go too. Clocking in at {loc} still works — the list is only for planning.',
        added: '{name} added to the {loc} rota',
        addedWhy: 'They get a row in {loc}’s rota grid. One person can be on several locations — Jakub is on both.',
    },
    sk: {
        plan: 'Tarif organizácie',
        active: 'Aktívne miesta',
        noLimit: 'bez limitu',
        noHours: 'Bez otváracích hodín',
        nudgeWhy: 'Vlastník má v tej správe tlačidlo „{seePlans}“. Miesto uvoľníte aj archiváciou iného miesta.',
        created: 'Miesto {name} pridané',
        createdWhy: 'Je hneď v ponuke pre príchod aj v rozpise. Otváracie hodiny nastavíte ceruzkou — formulár ich ukazuje len pri existujúcom mieste. Ľudí do jeho rozpisu pridáte nižšie.',
        saved: 'Uložené: {name}',
        renamedWhy: ' Staré zmeny, dochádzka aj rozpis ukážu nový názov — odkazujú na miesto, nie na jeho meno.',
        codeWhy: ' Celý deň ukazuje rozpis ako „{code}“.',
        noCodeWhy: ' Bez písmena ukazuje rozpis celý deň fajkou.',
        hoursWhy: ' Celý deň tu znamená {hours} a zmeny mimo sa označia.',
        overnight: ' Zatvára sa po polnoci, s tým aplikácia počíta.',
        hoursHalf: ' Otváracie hodiny platia len s oboma časmi — takto žiadne nie sú.',
        hoursNone: ' Bez otváracích hodín je celý deň celodenná značka a nič sa neoznačí.',
        unchanged: 'Bez zmeny',
        archived: '{name} archivované',
        archivedWhy: 'Zmizne zo zoznamu, z ponuky pre príchod aj z rozpisu. Staré zmeny a dochádzka zostávajú.',
        archivedLimit: ' Do limitu tarifu sa už nepočíta ({n} z {max}).',
        check: 'Čo robia otváracie hodiny · {name}, {day}',
        fullDay: 'Celý deň — v rozpise „{mark}“',
        inside: 'V otváracích hodinách',
        noHoursNote: 'Bez otváracích hodín je celý deň celodenná značka a nič sa neoznačí.',
        rota: 'Rozpis → kto kam patrí',
        removed: '{name} už nie je v rozpise {loc}',
        removedWhy: 'V aplikácii sa po potvrdení zmažú aj naplánované zmeny toho človeka tam v danom mesiaci. Príchod na {loc} však funguje ďalej — zoznam slúži len na plánovanie.',
        added: 'Pridané do rozpisu {loc}: {name}',
        addedWhy: 'Dostane riadok v tabuľke rozpisu {loc}. Jeden človek môže byť na viacerých miestach — Jakub napríklad na oboch.',
    },
    uk: {
        plan: 'Тариф організації',
        active: 'Активні локації',
        noLimit: 'без ліміту',
        noHours: 'Без годин роботи',
        nudgeWhy: 'Для власника в цьому повідомленні є кнопка «{seePlans}». Місце також звільнить архівування іншої локації.',
        created: 'Локацію {name} додано',
        createdWhy: 'Вона одразу є у виборі для приходу та в графіку. Години роботи задасте олівцем — форма показує їх лише для наявної локації. Людей до її графіка додасте нижче.',
        saved: 'Збережено: {name}',
        renamedWhy: ' Старі зміни, табель і графік покажуть нову назву — вони посилаються на локацію, а не на її назву.',
        codeWhy: ' Повний день у графіку показано як «{code}».',
        noCodeWhy: ' Без літери повний день у графіку — галочка.',
        hoursWhy: ' Повний день тут означає {hours}, а зміни поза ними позначаються.',
        overnight: ' Заклад зачиняється після опівночі — застосунок це враховує.',
        hoursHalf: ' Години роботи діють лише з обома часами — так їх немає.',
        hoursNone: ' Без годин роботи повний день — позначка на весь день, і нічого не позначається.',
        unchanged: 'Без змін',
        archived: '{name} в архіві',
        archivedWhy: 'Вона зникає зі списку, з вибору для приходу та з графіка. Старі зміни й табель лишаються.',
        archivedLimit: ' До ліміту тарифу вона більше не рахується ({n} з {max}).',
        check: 'Що роблять години роботи · {name}, {day}',
        fullDay: 'Повний день — у графіку «{mark}»',
        inside: 'У межах годин роботи',
        noHoursNote: 'Без годин роботи повний день — позначка на весь день, і нічого не позначається.',
        rota: 'Графік → хто де працює',
        removed: '{name} більше не в графіку {loc}',
        removedWhy: 'У застосунку після підтвердження зникнуть і заплановані зміни людини там у цьому місяці. Але відмітити прихід у {loc} можна й далі — список потрібен лише для планування.',
        added: '{name}: додано до графіка {loc}',
        addedWhy: 'Людина отримує рядок у таблиці графіка {loc}. Одна людина може бути в кількох локаціях — Jakub, наприклад, в обох.',
    },
};

const DAY_LABEL: Record<Language, string> = { cs: 'út 5. 1.', en: 'Tue 5 Jan', sk: 'ut 5. 1.', uk: 'вт 5 січ.' };

interface Result {
    at: 'list' | 'form' | 'rota';
    tone: Tone;
    title: string;
    why?: string;
}

const hoursOf = (l: Pick<Loc, 'open' | 'close'>) => openingHours(l.open, l.close);
const hoursText = (l: Pick<Loc, 'open' | 'close'>) => {
    const h = hoursOf(l);
    return h ? `${h.open}–${h.close}` : null;
};

export default function LocationsPlayground() {
    const { language, t } = usePreferences();
    const c = COPY[language];
    const [plan, setPlan] = useState<PlanPick>('team');
    const [locs, setLocs] = useState<Loc[]>(START);
    const [roster, setRoster] = useState<Record<LocId, PersonId[]>>(ROSTER_START);
    const [form, setForm] = useState<Form | null>(null);
    const [name, setName] = useState('');
    const [code, setCode] = useState('');
    const [open, setOpen] = useState('');
    const [close, setClose] = useState('');
    const [confirming, setConfirming] = useState<LocId | null>(null);
    const [focus, setFocus] = useState<LocId>('karlin');
    const [result, setResult] = useState<Result | null>(null);

    const active = locs.filter((l) => !l.archived);
    const max = limitOf(plan, 'locations');
    const over = max !== null && active.length > max;
    const say = (r: Result) => setResult(r);
    const personName = (id: PersonId) => fullName(PEOPLE[id]);

    const startNew = () => {
        setConfirming(null);
        if (!canAddOne(plan, 'locations', active.length)) {
            setForm(null);
            return say({ at: 'list', tone: 'warn', title: t('billing.limitReached.locations'), why: fill(c.nudgeWhy, { seePlans: t('billing.seePlans') }) });
        }
        setForm({ mode: 'new' });
        setName('');
        setCode('');
        setResult(null);
    };
    const startEdit = (l: Loc) => {
        setConfirming(null);
        setForm({ mode: 'edit', id: l.id });
        setFocus(l.id);
        setName(l.name);
        setCode(l.code);
        setOpen(l.open);
        setClose(l.close);
        setResult(null);
    };

    const save = () => {
        const n = name.trim();
        if (!n) return say({ at: 'form', tone: 'error', title: t('admin.locationNameRequired') });
        const letter = code.trim();
        if (form?.mode === 'new') {
            // The database checks the limit again (enforce_location_limit).
            if (!canAddOne(plan, 'locations', active.length)) return say({ at: 'form', tone: 'warn', title: t('billing.limitReached.locations') });
            const id = `loc${locs.length + 1}`;
            setLocs((l) => [...l, { id, name: n, code: letter, open: '', close: '', archived: false }]);
            setRoster((r) => ({ ...r, [id]: [] }));
            setForm(null);
            setFocus(id);
            return say({ at: 'list', tone: 'ok', title: fill(c.created, { name: n }), why: c.createdWhy });
        }
        if (form?.mode !== 'edit') return;
        const before = locs.find((l) => l.id === form.id)!;
        const next = { ...before, name: n, code: letter, open, close };
        setLocs((l) => l.map((x) => (x.id === form.id ? next : x)));
        setForm(null);
        let why = '';
        if (before.name !== n) why += c.renamedWhy;
        if (before.code !== letter) why += letter ? fill(c.codeWhy, { code: letter }) : c.noCodeWhy;
        if (before.open !== open || before.close !== close) {
            const h = hoursOf(next);
            why += h ? fill(c.hoursWhy, { hours: `${h.open}–${h.close}` }) + (h.close <= h.open ? c.overnight : '') : open || close ? c.hoursHalf : c.hoursNone;
        }
        say(why ? { at: 'list', tone: 'ok', title: fill(c.saved, { name: n }), why: why.trim() } : { at: 'list', tone: 'info', title: c.unchanged });
    };

    const archive = (l: Loc) => {
        setLocs((all) => all.map((x) => (x.id === l.id ? { ...x, archived: true } : x)));
        setConfirming(null);
        if (form?.mode === 'edit' && form.id === l.id) setForm(null);
        const rest = active.filter((x) => x.id !== l.id);
        if (focus === l.id && rest[0]) setFocus(rest[0].id);
        say({ at: 'list', tone: 'info', title: fill(c.archived, { name: l.name }), why: c.archivedWhy + (max !== null ? fill(c.archivedLimit, { n: rest.length, max }) : '') });
    };

    const removeFrom = (loc: Loc, id: PersonId) => {
        setRoster((r) => ({ ...r, [loc.id]: (r[loc.id] ?? []).filter((p) => p !== id) }));
        say({ at: 'rota', tone: 'info', title: fill(c.removed, { name: personName(id), loc: loc.name }), why: fill(c.removedWhy, { loc: loc.name }) });
    };
    const addTo = (loc: Loc, id: PersonId) => {
        setRoster((r) => ({ ...r, [loc.id]: [...(r[loc.id] ?? []), id] }));
        say({ at: 'rota', tone: 'ok', title: fill(c.added, { name: personName(id), loc: loc.name }), why: fill(c.addedWhy, { loc: loc.name }) });
    };

    const outcomeAt = (at: Result['at']) => (result?.at === at ? <Outcome tone={result.tone} title={result.title} why={result.why} /> : null);
    const shown = active.find((l) => l.id === focus) ?? active[0];
    const editing = form?.mode === 'edit' ? locs.find((l) => l.id === form.id) : undefined;

    return (
        <div className="space-y-3">
            <Choice
                label={c.plan}
                value={plan}
                onChange={(p) => {
                    setPlan(p);
                    setResult(null);
                }}
                options={(['beta', 'free', 'team'] as PlanPick[]).map((p) => ({ value: p, label: planLabel(p, language, t) }))}
            />
            {plan === 'beta' && <p className="rounded-lg bg-emerald-500/8 px-2.5 py-2 text-caption text-pretty text-emerald-800 dark:text-emerald-200">{t('billing.betaHint')}</p>}
            {over && <p className="rounded-lg bg-amber-500/10 px-2.5 py-2 text-caption text-pretty text-amber-800 dark:text-amber-200">{t('billing.overLimitHint')}</p>}

            <div className="grid gap-3 @3xl:grid-cols-2">
                {/* THE APP'S LIST: Team → Locations */}
                <Panel title={`${t('nav.team')} → ${t('admin.tabLocations')}`}>
                    <LimitMeter used={active.length} max={max} label={c.active} none={c.noLimit} />
                    <Action icon={PlusIcon} onClick={startNew}>
                        {t('admin.addLocation')}
                    </Action>
                    <ul className="space-y-1.5">
                        {active.map((l) => (
                            <li key={l.id} className="space-y-2 rounded-xl bg-white/70 p-2 ring-1 ring-ink/5 dark:bg-white/5 dark:ring-white/6">
                                <div className="flex items-center gap-2">
                                    <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-emerald-500/12 text-meta font-bold text-emerald-800 dark:text-emerald-200">
                                        {l.code || <CheckIcon weight="bold" aria-hidden="true" className="size-4" />}
                                    </span>
                                    <div className="min-w-0 flex-1">
                                        <p className="text-meta font-semibold break-words text-ink dark:text-white">{l.name}</p>
                                        <p className="text-caption text-ink-soft tabular-nums dark:text-slate-400">{hoursText(l) ?? c.noHours}</p>
                                    </div>
                                    <IconButton label={t('common.edit')} onClick={() => startEdit(l)}>
                                        <PencilSimpleIcon weight="bold" className="size-4" />
                                    </IconButton>
                                    <IconButton danger label={t('common.delete')} onClick={() => setConfirming(confirming === l.id ? null : l.id)}>
                                        <TrashIcon weight="bold" className="size-4" />
                                    </IconButton>
                                </div>
                                {confirming === l.id && (
                                    // The app's ConfirmDialog, inline.
                                    <div className="space-y-2 rounded-lg bg-rose-500/8 p-2.5 ring-1 ring-rose-500/20">
                                        <p className="text-meta font-semibold text-ink dark:text-white">{t('admin.confirmDeletionTitle')}</p>
                                        <p className="text-caption text-pretty text-ink-soft dark:text-slate-300">{t('admin.confirmDeletionMessage', { label: l.name })}</p>
                                        <div className="flex flex-wrap gap-2">
                                            <button
                                                type="button"
                                                onClick={() => archive(l)}
                                                className={`inline-flex h-9 items-center gap-1.5 rounded-xl bg-rose-600 px-3 text-meta font-semibold text-white hover:bg-rose-700 ${FOCUS}`}
                                            >
                                                <TrashIcon weight="bold" aria-hidden="true" className="size-4" />
                                                {t('common.delete')}
                                            </button>
                                            <Action quiet onClick={() => setConfirming(null)}>
                                                {t('common.cancel')}
                                            </Action>
                                        </div>
                                    </div>
                                )}
                            </li>
                        ))}
                    </ul>
                    {outcomeAt('list')}
                </Panel>

                {/* THE APP'S FORM: New / Edit Location */}
                {form && (
                    <Panel title={`${form.mode === 'new' ? t('admin.locationNewTitle') : t('admin.locationEditTitle')} · ${t('admin.workplace')}`}>
                        <TextField label={t('admin.fieldName')} value={name} onChange={setName} placeholder="Smíchov" />
                        <TextField label={t('admin.fieldCode')} value={code} onChange={(v) => setCode(v.toUpperCase().slice(0, 2))} placeholder="S" hint={t('admin.codeHint')} />
                        {editing && (
                            <div className="space-y-2 rounded-xl bg-white/55 p-2.5 ring-1 ring-ink/5 dark:bg-white/4 dark:ring-white/6">
                                <p className="text-eyebrow text-ink-soft dark:text-slate-400">{t('locset.hours')}</p>
                                <div className="grid grid-cols-[repeat(auto-fit,minmax(9rem,1fr))] gap-2">
                                    <TextField type="time" label={t('locset.open')} value={open} onChange={setOpen} />
                                    <TextField type="time" label={t('locset.close')} value={close} onChange={setClose} />
                                </div>
                                <p className="text-caption text-pretty text-ink-soft dark:text-slate-400">{t('locset.hint')}</p>
                            </div>
                        )}
                        <div className="flex flex-wrap gap-2">
                            <Action onClick={save}>{form.mode === 'new' ? t('common.create') : t('common.save')}</Action>
                            <Action
                                quiet
                                onClick={() => {
                                    setForm(null);
                                    setResult(null);
                                }}
                            >
                                {t('common.cancel')}
                            </Action>
                        </div>
                        {outcomeAt('form')}
                    </Panel>
                )}

                {/* WHAT THE HOURS DO: the rota's full day and "outside opening hours" */}
                {shown && <HoursCheck loc={editing && editing.id === shown.id ? { ...shown, code, open, close } : shown} c={c} language={language} />}

                {/* WHO BELONGS WHERE: Schedule → each location's rota list */}
                <Panel title={c.rota}>
                    <ul className="space-y-2">
                        {active.map((l) => {
                            const on = roster[l.id] ?? [];
                            const free = STAFF.filter((p) => !on.includes(p));
                            return (
                                <li key={l.id} className="space-y-1.5 rounded-xl bg-white/70 p-2 ring-1 ring-ink/5 dark:bg-white/5 dark:ring-white/6">
                                    <p className="flex items-center gap-1.5 text-meta font-semibold break-words text-ink dark:text-white">
                                        <MapPinIcon weight="bold" aria-hidden="true" className="size-4 shrink-0 text-emerald-600 dark:text-emerald-300" />
                                        {l.name}
                                    </p>
                                    {on.length === 0 ? (
                                        <p className="text-caption text-ink-soft dark:text-slate-400">{t('schedule.rosterEmpty')}</p>
                                    ) : (
                                        <div className="flex flex-wrap gap-1.5">
                                            {on.map((p) => (
                                                <span key={p} className="inline-flex max-w-full items-center gap-0.5 rounded-full bg-emerald-500/10 py-0.5 pr-0.5 pl-2.5 text-caption font-semibold text-emerald-800 dark:text-emerald-200">
                                                    <span className="min-w-0 break-words">{personName(p)}</span>
                                                    <button
                                                        type="button"
                                                        onClick={() => removeFrom(l, p)}
                                                        aria-label={`${t('common.delete')}: ${personName(p)}`}
                                                        className={`grid size-7 shrink-0 place-items-center rounded-full hover:bg-rose-500/15 hover:text-rose-600 ${FOCUS}`}
                                                    >
                                                        <XIcon weight="bold" aria-hidden="true" className="size-3" />
                                                    </button>
                                                </span>
                                            ))}
                                        </div>
                                    )}
                                    {free.length > 0 && (
                                        <select
                                            value=""
                                            aria-label={`${t('schedule.addToLocation')} ${l.name}`}
                                            onChange={(e) => e.target.value && addTo(l, e.target.value as PersonId)}
                                            className={`h-9 w-full min-w-0 rounded-xl border border-ink/10 bg-white/70 px-2.5 text-sm text-ink dark:border-white/10 dark:bg-white/5 dark:text-white ${FOCUS}`}
                                        >
                                            <option value="">{t('schedule.addToLocation')}</option>
                                            {free.map((p) => (
                                                <option key={p} value={p}>
                                                    {personName(p)}
                                                </option>
                                            ))}
                                        </select>
                                    )}
                                </li>
                            );
                        })}
                    </ul>
                    {outcomeAt('rota')}
                </Panel>
            </div>
        </div>
    );
}

function HoursCheck({ loc, c, language }: { loc: Loc; c: Copy; language: Language }) {
    const { t } = usePreferences();
    const hours = hoursOf(loc);
    const full = fullDayShift(DAY, hours);
    const mark = loc.code || '✓';
    const rows = [
        { key: 'full', starts_at: full.starts_at, ends_at: full.ends_at, all_day: full.all_day },
        ...SAMPLES.map(([s, e]) => ({ key: s, starts_at: `${DAY}T${s}:00`, ends_at: `${DAY}T${e}:00`, all_day: false })),
    ];
    return (
        <Panel title={fill(c.check, { name: loc.name, day: DAY_LABEL[language] })}>
            {!hours && <p className="text-caption text-pretty text-ink-soft dark:text-slate-400">{c.noHoursNote}</p>}
            <ul className="space-y-1.5">
                {rows.map((r) => {
                    const letter = r.all_day || isHoursShift(r.starts_at, r.ends_at, r.all_day, hours);
                    const outside = isOutsideHours(r.starts_at, r.ends_at, hours, r.all_day);
                    return (
                        <li key={r.key} className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 rounded-lg bg-white/70 px-2.5 py-1.5 ring-1 ring-ink/5 dark:bg-white/5 dark:ring-white/6">
                            <span className="text-meta font-semibold text-ink tabular-nums dark:text-white">{r.all_day ? t('schedule.allDay') : `${formatTime(r.starts_at)}–${formatTime(r.ends_at)}`}</span>
                            {letter ? (
                                <Pill tone="emerald">{fill(c.fullDay, { mark })}</Pill>
                            ) : outside ? (
                                <Pill tone="amber">{t('locset.outsideShort')}</Pill>
                            ) : (
                                <Pill tone="ink">{c.inside}</Pill>
                            )}
                        </li>
                    );
                })}
            </ul>
        </Panel>
    );
}
