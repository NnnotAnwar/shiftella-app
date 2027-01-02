import { useState, type ReactNode } from 'react';
import { CalendarPlusIcon, CheckIcon, MapPinIcon, MegaphoneSimpleIcon, PaperPlaneTiltIcon, XIcon, type Icon } from '@phosphor-icons/react';
import type { Language } from '@shared/i18n/translations';
import { usePreferences } from '@shared/preferences/PreferencesContext';
import { formatTime } from '@shared/utils/date';
import { openingHours, type OpeningHours } from '@features/locations/settings/openingHours';
import { Action, Choice, Outcome, Panel, type Tone } from './kit';
import { ORG } from './attendanceKit';
import { PEOPLE, TextField, WideAction, fill, fullName, type PersonId } from './setupKit';

/**
 * --- PLAYGROUND: set up your organization (article owner-setup) ---
 * The Dashboard's "Set up your organization" steps (GettingStarted.tsx, same
 * labels and the same four rules; the app shows one step at a time, with its
 * form in the card) above four small blocks that do each step:
 *   • location — at least one location;
 *   • invite   — more than one person in the organization (the owner is the
 *                first; an invited person counts from the moment the invite goes
 *                out, because the profile is made then);
 *   • plan     — at least one shift, a draft is enough;
 *   • publish  — at least one published shift.
 * The first open step is highlighted, done steps are struck through, the card
 * disappears once all four are done; × hides it until the app is closed, or for
 * good on this device with "Don't show again". Nothing is saved or sent.
 */

type StepKey = 'location' | 'invite' | 'plan' | 'publish';
const OWNER: PersonId = 'eva';
const CANDIDATES: PersonId[] = ['tomas', 'klara', 'jakub', 'jana'];

interface Loc {
    name: string;
    code: string;
    hours: OpeningHours | null;
}
interface Shift {
    who: PersonId;
    published: boolean;
}

const SHIFT_START = '2027-01-04T07:00:00';
const SHIFT_END = '2027-01-04T15:00:00';

interface Copy {
    you: string;
    owner: string;
    namePh: string;
    hoursTitle: string;
    added: string;
    addedWhy: string;
    hoursSaved: string;
    hoursWhy: string;
    overnight: string;
    hoursHalf: string;
    hoursHalfWhy: string;
    hoursNone: string;
    hoursNoneWhy: string;
    invite: string;
    invited: string;
    invitedFirstWhy: string;
    invitedMoreWhy: string;
    allInvited: string;
    planFor: string;
    planBtn: string;
    day: string;
    planned: string;
    plannedFirstWhy: string;
    plannedMoreWhy: string;
    noLocNote: string;
    nothingPlanned: string;
    nothingPlannedWhy: string;
    allPublished: string;
    allPublishedWhy: string;
    publishedWhy: string;
    allDone: string;
    allDoneWhy: string;
    gone: string;
    hiddenSession: string;
    hiddenSessionWhy: string;
    hiddenForever: string;
    hiddenForeverWhy: string;
    reopen: string;
    back: string;
    backWhy: string;
    still: string;
    stillWhy: string;
    whoSees: string;
}

const COPY: Record<Language, Copy> = {
    cs: {
        you: 'vy',
        owner: 'Jste vlastník: {name}',
        namePh: 'Karlín',
        hoursTitle: 'Otevírací doba (tužka u místa)',
        added: 'Místo {name} přidáno',
        addedWhy: 'Krok 1 je odškrtnutý. Na začátek stačí název; otevírací dobu nastavíte později tužkou u místa.',
        hoursSaved: 'Otevírací doba: {hours}',
        hoursWhy: 'Celý den na tomto místě teď znamená tyto hodiny a směny mimo ně se v rozpisu označí. Do průvodce se nepočítá — je nepovinná.',
        overnight: ' Zavírá se po půlnoci, s tím aplikace počítá.',
        hoursHalf: 'Chybí druhý čas',
        hoursHalfWhy: 'Otevírací doba platí, jen když jsou vyplněné oba časy. Takhle místo žádnou nemá a nic se neoznačí.',
        hoursNone: 'Bez otevírací doby',
        hoursNoneWhy: 'Celý den je pak celodenní značka a žádná směna se neoznačí jako mimo provoz.',
        invite: 'Pozvat: {name}',
        invited: 'Pozvánka odešla na {email}',
        invitedFirstWhy: 'Krok 2 je hned odškrtnutý: {name} patří do týmu od chvíle, kdy pozvánka odejde, a vy už tu nejste sami. Připojení dokončí z e-mailu.',
        invitedMoreWhy: '{name} je teď v seznamu týmu a připojení dokončí z e-mailu.',
        allInvited: 'Všichni z ukázky jsou pozvaní.',
        planFor: 'Směna pro',
        planBtn: 'Naplánovat {day}, {time}',
        day: 'po 4. 1.',
        planned: 'Směna naplánována jako koncept',
        plannedFirstWhy: 'Krok 3 se odškrtne první směnou, i když je to zatím koncept. Koncepty ale nikdo z týmu nevidí — to je další krok.',
        plannedMoreWhy: 'Další koncept. Tým ho uvidí až po zveřejnění.',
        noLocNote: ' Místo zatím nemáte, takže směna je ve skupině „{noLoc}“.',
        nothingPlanned: 'Zatím není co zveřejnit',
        nothingPlannedWhy: 'Nejdřív naplánujte směnu — zveřejnění rozešle koncepty.',
        allPublished: 'Vše už je zveřejněné',
        allPublishedWhy: 'Další koncepty se tu objeví, až naplánujete víc směn.',
        publishedWhy: 'Krok 4 je odškrtnutý. {names} teď směnu vidí a dostali upozornění.',
        allDone: 'Všechny čtyři kroky hotové',
        allDoneWhy: 'Karta z Nástěnky zmizí — organizace je připravená.',
        gone: 'Karta průvodce už na Nástěnce není.',
        hiddenSession: 'Skryto do zavření aplikace',
        hiddenSessionWhy: 'Křížek kartu schová jen teď. Příště, až aplikaci otevřete, se vrátí, dokud nejsou kroky hotové.',
        hiddenForever: 'Skryto na tomto zařízení',
        hiddenForeverWhy: 'Se zaškrtnutým „{dont}“ zůstane karta na tomto zařízení schovaná. Kroky se dál odškrtávají samy.',
        reopen: 'Zavřít a znovu otevřít aplikaci',
        back: 'Karta je zpátky',
        backWhy: 'Skrytí křížkem platí jen do zavření aplikace.',
        still: 'Karta zůstává skrytá',
        stillWhy: '„{dont}“ ji na tomto zařízení drží schovanou. Tady ji vrátí „Začít znovu“.',
        whoSees: 'Kartu vidí jen ten, kdo smí měnit místa — obvykle vlastník.',
    },
    en: {
        you: 'you',
        owner: 'You are the owner: {name}',
        namePh: 'Karlín',
        hoursTitle: 'Opening hours (pencil on the location)',
        added: '{name} added',
        addedWhy: 'Step 1 is ticked off. A name is enough to start; set the opening hours later with the pencil on the location.',
        hoursSaved: 'Opening hours: {hours}',
        hoursWhy: 'A full day here now means these hours, and shifts outside them get flagged in the rota. They are optional, so the checklist doesn’t wait for them.',
        overnight: ' It closes after midnight — the app handles that.',
        hoursHalf: 'The second time is missing',
        hoursHalfWhy: 'Opening hours count only with both times. Like this the location has none, so nothing gets flagged.',
        hoursNone: 'No opening hours',
        hoursNoneWhy: 'A full day is then an all-day mark, and no shift is flagged as outside the hours.',
        invite: 'Invite {name}',
        invited: 'Invitation sent to {email}',
        invitedFirstWhy: 'Step 2 ticks off right away: {name} is in the team from the moment the invitation goes out, so you are no longer alone. They finish joining from the email.',
        invitedMoreWhy: '{name} is on the team list now and finishes joining from the email.',
        allInvited: 'Everyone in the sample is invited.',
        planFor: 'Shift for',
        planBtn: 'Plan {day}, {time}',
        day: 'Mon 4 Jan',
        planned: 'Shift planned as a draft',
        plannedFirstWhy: 'Step 3 ticks off with the first shift, even as a draft. Nobody on the team sees drafts yet — that’s the next step.',
        plannedMoreWhy: 'Another draft. The team sees it only after publishing.',
        noLocNote: ' There is no location yet, so it goes under “{noLoc}”.',
        nothingPlanned: 'Nothing to publish yet',
        nothingPlannedWhy: 'Plan a shift first — publishing sends out the drafts.',
        allPublished: 'Everything is already published',
        allPublishedWhy: 'New drafts show up here as you plan more shifts.',
        publishedWhy: 'Step 4 is ticked off. {names} can now see the shift and got a notification.',
        allDone: 'All four steps done',
        allDoneWhy: 'The card disappears from the Dashboard — your organization is ready.',
        gone: 'The setup card is no longer on the Dashboard.',
        hiddenSession: 'Hidden until you close the app',
        hiddenSessionWhy: '× hides the card for now. It comes back the next time you open the app, until the steps are done.',
        hiddenForever: 'Hidden on this device',
        hiddenForeverWhy: 'With “{dont}” ticked, the card stays hidden on this device. The steps still tick off on their own.',
        reopen: 'Close and reopen the app',
        back: 'The card is back',
        backWhy: 'Hiding with × lasts only until the app is closed.',
        still: 'The card stays hidden',
        stillWhy: '“{dont}” keeps it hidden on this device. Here, “Start over” brings it back.',
        whoSees: 'Only people who may change locations see this card — usually the owner.',
    },
    sk: {
        you: 'vy',
        owner: 'Ste vlastník: {name}',
        namePh: 'Karlín',
        hoursTitle: 'Otváracie hodiny (ceruzka pri mieste)',
        added: 'Miesto {name} pridané',
        addedWhy: 'Krok 1 je odškrtnutý. Na začiatok stačí názov; otváracie hodiny nastavíte neskôr ceruzkou pri mieste.',
        hoursSaved: 'Otváracie hodiny: {hours}',
        hoursWhy: 'Celý deň na tomto mieste teraz znamená tieto hodiny a zmeny mimo nich sa v rozpise označia. Do sprievodcu sa nepočítajú — sú nepovinné.',
        overnight: ' Zatvára sa po polnoci, s tým aplikácia počíta.',
        hoursHalf: 'Chýba druhý čas',
        hoursHalfWhy: 'Otváracie hodiny platia, len keď sú vyplnené oba časy. Takto miesto žiadne nemá a nič sa neoznačí.',
        hoursNone: 'Bez otváracích hodín',
        hoursNoneWhy: 'Celý deň je potom celodenná značka a žiadna zmena sa neoznačí ako mimo prevádzky.',
        invite: 'Pozvať: {name}',
        invited: 'Pozvánka odišla na {email}',
        invitedFirstWhy: 'Krok 2 je hneď odškrtnutý: {name} patrí do tímu od chvíle, keď pozvánka odíde, a vy tu už nie ste sami. Pripojenie dokončí z e-mailu.',
        invitedMoreWhy: '{name} je teraz v zozname tímu a pripojenie dokončí z e-mailu.',
        allInvited: 'Všetci z ukážky sú pozvaní.',
        planFor: 'Zmena pre',
        planBtn: 'Naplánovať {day}, {time}',
        day: 'po 4. 1.',
        planned: 'Zmena naplánovaná ako koncept',
        plannedFirstWhy: 'Krok 3 sa odškrtne prvou zmenou, aj keď je to zatiaľ koncept. Koncepty však nikto z tímu nevidí — to je ďalší krok.',
        plannedMoreWhy: 'Ďalší koncept. Tím ho uvidí až po zverejnení.',
        noLocNote: ' Miesto zatiaľ nemáte, takže zmena je v skupine „{noLoc}“.',
        nothingPlanned: 'Zatiaľ nie je čo zverejniť',
        nothingPlannedWhy: 'Najprv naplánujte zmenu — zverejnenie rozošle koncepty.',
        allPublished: 'Všetko je už zverejnené',
        allPublishedWhy: 'Ďalšie koncepty sa tu objavia, keď naplánujete viac zmien.',
        publishedWhy: 'Krok 4 je odškrtnutý. {names} teraz zmenu vidia a dostali upozornenie.',
        allDone: 'Všetky štyri kroky hotové',
        allDoneWhy: 'Karta z Nástenky zmizne — organizácia je pripravená.',
        gone: 'Karta sprievodcu už na Nástenke nie je.',
        hiddenSession: 'Skryté do zatvorenia aplikácie',
        hiddenSessionWhy: 'Krížik kartu schová len teraz. Keď aplikáciu nabudúce otvoríte, vráti sa, kým nie sú kroky hotové.',
        hiddenForever: 'Skryté na tomto zariadení',
        hiddenForeverWhy: 'So zaškrtnutým „{dont}“ zostane karta na tomto zariadení schovaná. Kroky sa ďalej odškrtávajú samy.',
        reopen: 'Zatvoriť a znova otvoriť aplikáciu',
        back: 'Karta je späť',
        backWhy: 'Skrytie krížikom platí len do zatvorenia aplikácie.',
        still: 'Karta zostáva skrytá',
        stillWhy: '„{dont}“ ju na tomto zariadení drží schovanú. Tu ju vráti „Začať znova“.',
        whoSees: 'Kartu vidí len ten, kto smie meniť miesta — zvyčajne vlastník.',
    },
    uk: {
        you: 'ви',
        owner: 'Ви власник: {name}',
        namePh: 'Karlín',
        hoursTitle: 'Години роботи (олівець біля локації)',
        added: 'Локацію {name} додано',
        addedWhy: 'Крок 1 позначено. Для початку достатньо назви; години роботи задасте пізніше олівцем біля локації.',
        hoursSaved: 'Години роботи: {hours}',
        hoursWhy: 'Повний день у цій локації тепер означає ці години, а зміни поза ними позначаються в графіку. Вони необов’язкові, тож чекліст на них не чекає.',
        overnight: ' Заклад зачиняється після опівночі — застосунок це враховує.',
        hoursHalf: 'Бракує другого часу',
        hoursHalfWhy: 'Години роботи діють, лише коли заповнено обидва часи. Так у локації їх немає, і нічого не позначається.',
        hoursNone: 'Без годин роботи',
        hoursNoneWhy: 'Тоді повний день — це позначка на весь день, і жодна зміна не позначається як поза годинами.',
        invite: 'Запросити: {name}',
        invited: 'Запрошення надіслано на {email}',
        invitedFirstWhy: 'Крок 2 позначено одразу: {name} — у команді з моменту, коли запрошення пішло, тож ви вже не самі. Приєднання людина завершить із листа.',
        invitedMoreWhy: '{name} тепер у списку команди й завершить приєднання з листа.',
        allInvited: 'Усіх зі зразка запрошено.',
        planFor: 'Зміна для',
        planBtn: 'Запланувати {day}, {time}',
        day: 'пн 4 січ.',
        planned: 'Зміну заплановано як чернетку',
        plannedFirstWhy: 'Крок 3 позначається першою зміною, навіть чернеткою. Але чернеток ніхто з команди не бачить — це наступний крок.',
        plannedMoreWhy: 'Ще одна чернетка. Команда побачить її лише після публікації.',
        noLocNote: ' Локації ще немає, тож зміна потрапляє в групу «{noLoc}».',
        nothingPlanned: 'Поки нічого публікувати',
        nothingPlannedWhy: 'Спершу заплануйте зміну — публікація розсилає чернетки.',
        allPublished: 'Усе вже опубліковано',
        allPublishedWhy: 'Нові чернетки з’являться тут, коли запланувати більше змін.',
        publishedWhy: 'Крок 4 позначено. {names} тепер бачать зміну й отримали сповіщення.',
        allDone: 'Усі чотири кроки виконано',
        allDoneWhy: 'Картка зникає з Панелі — організація готова.',
        gone: 'Картки налаштування на Панелі вже немає.',
        hiddenSession: 'Приховано до закриття застосунку',
        hiddenSessionWhy: '× ховає картку лише зараз. Наступного разу, коли відкриєте застосунок, вона повернеться, доки кроки не виконано.',
        hiddenForever: 'Приховано на цьому пристрої',
        hiddenForeverWhy: 'Якщо позначено «{dont}», картка лишається прихованою на цьому пристрої. Кроки й далі позначаються самі.',
        reopen: 'Закрити й знову відкрити застосунок',
        back: 'Картка повернулася',
        backWhy: 'Приховування хрестиком діє лише до закриття застосунку.',
        still: 'Картка лишається прихованою',
        stillWhy: '«{dont}» тримає її прихованою на цьому пристрої. Тут її поверне «Почати знову».',
        whoSees: 'Картку бачать лише ті, хто може змінювати локації, — зазвичай власник.',
    },
};

interface Result {
    at: StepKey | 'card';
    tone: Tone;
    title: string;
    why: string;
}

export default function OwnerSetupPlayground() {
    const { language, t } = usePreferences();
    const c = COPY[language];
    const [locs, setLocs] = useState<Loc[]>([]);
    const [name, setName] = useState('');
    const [code, setCode] = useState('');
    const [open, setOpen] = useState('');
    const [close, setClose] = useState('');
    const [invited, setInvited] = useState<PersonId[]>([]);
    const [who, setWho] = useState<PersonId>(OWNER);
    const [shifts, setShifts] = useState<Shift[]>([]);
    const [hidden, setHidden] = useState<null | 'session' | 'forever'>(null);
    const [forever, setForever] = useState(false);
    const [result, setResult] = useState<Result | null>(null);

    const say = (at: Result['at'], tone: Tone, title: string, why = '') => setResult({ at, tone, title, why });
    const nameOf = (id: PersonId) => fullName(PEOPLE[id]);

    // GettingStarted.tsx — the same four rules.
    const people = 1 + invited.length;
    const steps: { key: StepKey; done: boolean; icon: Icon; label: string; hint: string }[] = [
        { key: 'location', done: locs.length > 0, icon: MapPinIcon, label: t('start.location'), hint: t('start.locationHint') },
        { key: 'invite', done: people > 1, icon: PaperPlaneTiltIcon, label: t('start.invite'), hint: t('start.inviteHint') },
        { key: 'plan', done: shifts.length > 0, icon: CalendarPlusIcon, label: t('start.plan'), hint: t('start.planHint') },
        { key: 'publish', done: shifts.some((s) => s.published), icon: MegaphoneSimpleIcon, label: t('start.publish'), hint: t('start.publishHint') },
    ];
    const allDone = steps.every((s) => s.done);
    const doneCount = steps.filter((s) => s.done).length;
    const nextIndex = steps.findIndex((s) => !s.done);
    const isDone = (k: StepKey) => steps.find((s) => s.key === k)!.done;

    const addLocation = () => {
        const n = name.trim();
        if (!n) return say('location', 'error', t('admin.locationNameRequired'));
        const first = locs.length === 0;
        setLocs((l) => [...l, { name: n, code: code.trim(), hours: null }]);
        setName('');
        setCode('');
        say('location', 'ok', fill(c.added, { name: n }), first ? c.addedWhy : '');
    };

    const saveHours = () => {
        const hours = openingHours(open, close);
        setLocs((l) => l.map((x, i) => (i === 0 ? { ...x, hours } : x)));
        if (!hours) return open || close ? say('location', 'warn', c.hoursHalf, c.hoursHalfWhy) : say('location', 'info', c.hoursNone, c.hoursNoneWhy);
        const overnight = hours.close <= hours.open;
        say('location', 'ok', fill(c.hoursSaved, { hours: `${hours.open}–${hours.close}` }), `${c.hoursWhy}${overnight ? c.overnight : ''}`);
    };

    const invite = (id: PersonId) => {
        const first = invited.length === 0;
        setInvited((l) => [...l, id]);
        say('invite', 'ok', fill(c.invited, { email: PEOPLE[id].email }), fill(first ? c.invitedFirstWhy : c.invitedMoreWhy, { name: nameOf(id) }));
    };

    const plan = () => {
        const first = shifts.length === 0;
        setShifts((l) => [...l, { who, published: false }]);
        const why = (first ? c.plannedFirstWhy : c.plannedMoreWhy) + (locs.length === 0 ? fill(c.noLocNote, { noLoc: t('schedule.noLocation') }) : '');
        say('plan', 'ok', c.planned, why);
    };

    const drafts = shifts.filter((s) => !s.published);
    const publish = () => {
        if (shifts.length === 0) return say('publish', 'info', c.nothingPlanned, c.nothingPlannedWhy);
        if (drafts.length === 0) return say('publish', 'info', c.allPublished, c.allPublishedWhy);
        const names = [...new Set(drafts.map((s) => (s.who === OWNER ? `${nameOf(OWNER)} (${c.you})` : nameOf(s.who))))].join(', ');
        setShifts((l) => l.map((s) => ({ ...s, published: true })));
        say('publish', 'ok', t('schedule.publishedToast'), fill(c.publishedWhy, { names }));
    };

    const dont = t('start.dontShowAgain');
    const hide = () => {
        setHidden(forever ? 'forever' : 'session');
        say('card', 'info', forever ? c.hiddenForever : c.hiddenSession, forever ? fill(c.hiddenForeverWhy, { dont }) : c.hiddenSessionWhy);
    };
    const reopen = () => {
        if (hidden === 'session') {
            setHidden(null);
            return say('card', 'ok', c.back, c.backWhy);
        }
        say('card', 'info', c.still, fill(c.stillWhy, { dont }));
    };

    const outcomeAt = (at: Result['at']) => (result?.at === at ? <Outcome tone={result.tone} title={result.title} why={result.why || undefined} /> : null);
    const time = `${formatTime(SHIFT_START)}–${formatTime(SHIFT_END)}`;
    const team: PersonId[] = [OWNER, ...invited];
    const notInvited = CANDIDATES.filter((p) => !invited.includes(p));

    return (
        <div className="space-y-3">
            <p className="text-caption text-ink-soft dark:text-slate-400">
                {ORG[language]} · {fill(c.owner, { name: nameOf(OWNER) })}
            </p>

            {/* THE APP'S CARD: Dashboard → Set up your organization */}
            {allDone || hidden ? (
                <div className="rounded-2xl border border-dashed border-ink/10 px-3 py-4 text-center dark:border-white/10">
                    <p className="text-caption text-ink-soft dark:text-slate-400">{allDone ? c.gone : hidden === 'forever' ? c.hiddenForever : c.hiddenSession}</p>
                    {hidden && !allDone && (
                        <div className="mt-2">
                            <WideAction quiet onClick={reopen}>
                                {c.reopen}
                            </WideAction>
                        </div>
                    )}
                </div>
            ) : (
                <section className="rounded-2xl bg-white/55 p-3 ring-1 ring-ink/5 dark:bg-white/4 dark:ring-white/6">
                    <header className="mb-2 flex items-start justify-between gap-2 px-1">
                        <div className="min-w-0">
                            <h3 className="text-card-title text-ink dark:text-white">{t('start.title')}</h3>
                            <p className="text-caption text-ink-soft dark:text-slate-400">{t('start.sub', { done: doneCount, total: steps.length })}</p>
                        </div>
                        <button
                            type="button"
                            onClick={hide}
                            aria-label={t('start.hide')}
                            title={t('start.hide')}
                            className="-mr-1 grid size-9 shrink-0 place-items-center rounded-lg text-ink-soft transition-colors hover:bg-ink/5 hover:text-ink dark:text-slate-400 dark:hover:bg-white/8"
                        >
                            <XIcon weight="bold" className="size-4" />
                        </button>
                    </header>
                    <div
                        className="mx-1 mb-2.5 h-1 overflow-hidden rounded-full bg-ink/6 dark:bg-white/8"
                        role="progressbar"
                        aria-valuemin={0}
                        aria-valuemax={steps.length}
                        aria-valuenow={doneCount}
                        aria-label={t('start.title')}
                    >
                        <div className="h-full rounded-full bg-emerald-500 transition-[width] duration-500" style={{ width: `${(doneCount / steps.length) * 100}%` }} />
                    </div>
                    <ol className="grid gap-1.5 @lg:grid-cols-2 @4xl:grid-cols-4">
                        {steps.map(({ key, done, icon: StepIcon, label, hint }, i) => {
                            const isNext = i === nextIndex;
                            return (
                                <li
                                    key={key}
                                    aria-current={isNext ? 'step' : undefined}
                                    className={`flex h-full min-h-11 items-start gap-2.5 rounded-xl px-2.5 py-2 ring-1 transition-colors ${
                                        done
                                            ? 'bg-emerald-500/8 ring-emerald-500/20'
                                            : isNext
                                              ? 'bg-white/80 ring-emerald-500/40 dark:bg-white/8 dark:ring-emerald-400/40'
                                              : 'bg-white/55 ring-ink/5 dark:bg-white/4 dark:ring-white/6'
                                    }`}
                                >
                                    <span
                                        className={`mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg ${
                                            done ? 'bg-emerald-600 text-white' : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                                        }`}
                                    >
                                        {done ? <CheckIcon weight="bold" className="size-3.5" /> : <StepIcon weight="bold" className="size-3.5" />}
                                    </span>
                                    <span className="min-w-0">
                                        <span
                                            className={`block text-meta font-semibold ${
                                                done ? 'text-emerald-700 line-through decoration-emerald-600/40 dark:text-emerald-300' : 'text-ink dark:text-white'
                                            }`}
                                        >
                                            {label}
                                        </span>
                                        {!done && <span className="block text-caption text-pretty text-ink-soft dark:text-slate-400">{hint}</span>}
                                    </span>
                                </li>
                            );
                        })}
                    </ol>
                    <label className="mt-2 inline-flex min-h-9 cursor-pointer items-center gap-1.5 px-1 text-caption text-ink-soft select-none dark:text-slate-400">
                        <input type="checkbox" checked={forever} onChange={(e) => setForever(e.target.checked)} className="size-3.5 rounded accent-emerald-600" />
                        {dont}
                    </label>
                    <p className="px-1 text-caption text-pretty text-ink-soft dark:text-slate-400">{c.whoSees}</p>
                </section>
            )}
            {outcomeAt('card')}
            {allDone && <Outcome tone="ok" title={c.allDone} why={c.allDoneWhy} />}

            {/* THE STEPS, done the way the app does them */}
            <div className="grid gap-3 @xl:grid-cols-2">
                <StepPanel n={1} title={t('start.location')} done={isDone('location')}>
                    <div className="grid gap-2 @sm:grid-cols-[1fr_6rem]">
                        <TextField label={t('admin.fieldName')} value={name} onChange={setName} placeholder={c.namePh} />
                        <TextField label={t('admin.fieldCode')} value={code} onChange={(v) => setCode(v.toUpperCase().slice(0, 2))} placeholder="K" />
                    </div>
                    <Action icon={MapPinIcon} onClick={addLocation}>
                        {t('admin.addLocation')}
                    </Action>
                    {locs.length > 0 && (
                        <div className="space-y-2 border-t border-ink/5 pt-2.5 dark:border-white/6">
                            <p className="text-meta font-semibold break-words text-ink dark:text-white">
                                {c.hoursTitle} · {locs[0].name}
                            </p>
                            <div className="grid grid-cols-[repeat(auto-fit,minmax(9rem,1fr))] gap-2">
                                <TextField type="time" label={t('locset.open')} value={open} onChange={setOpen} />
                                <TextField type="time" label={t('locset.close')} value={close} onChange={setClose} />
                            </div>
                            <Action quiet onClick={saveHours}>
                                {t('common.save')}
                            </Action>
                        </div>
                    )}
                    {outcomeAt('location')}
                </StepPanel>

                <StepPanel n={2} title={t('start.invite')} done={isDone('invite')}>
                    {notInvited.length > 0 ? (
                        <div className="flex flex-wrap gap-2">
                            {notInvited.map((id) => (
                                <WideAction key={id} quiet icon={PaperPlaneTiltIcon} onClick={() => invite(id)}>
                                    {fill(c.invite, { name: nameOf(id) })}
                                </WideAction>
                            ))}
                        </div>
                    ) : (
                        <p className="text-caption text-ink-soft dark:text-slate-400">{c.allInvited}</p>
                    )}
                    {outcomeAt('invite')}
                </StepPanel>

                <StepPanel n={3} title={t('start.plan')} done={isDone('plan')}>
                    <Choice
                        label={c.planFor}
                        value={who}
                        onChange={setWho}
                        options={team.map((id) => ({ value: id, label: id === OWNER ? `${nameOf(id)} (${c.you})` : nameOf(id) }))}
                    />
                    <WideAction icon={CalendarPlusIcon} onClick={plan}>
                        {fill(c.planBtn, { day: c.day, time })}
                    </WideAction>
                    {outcomeAt('plan')}
                </StepPanel>

                <StepPanel n={4} title={t('start.publish')} done={isDone('publish')}>
                    <Action icon={MegaphoneSimpleIcon} onClick={publish}>
                        {t('schedule.publish', { count: drafts.length })}
                    </Action>
                    {outcomeAt('publish')}
                </StepPanel>
            </div>
        </div>
    );
}

function StepPanel({ n, title, done, children }: { n: number; title: string; done: boolean; children: ReactNode }) {
    return (
        <Panel
            title={
                <span className="flex items-center gap-1.5">
                    <span
                        className={`grid size-5 shrink-0 place-items-center rounded-full text-micro ${done ? 'bg-emerald-600 text-white' : 'bg-ink/6 text-ink-soft dark:bg-white/8 dark:text-slate-300'}`}
                    >
                        {done ? <CheckIcon weight="bold" aria-hidden="true" className="size-3" /> : n}
                    </span>
                    <span className="min-w-0">{title}</span>
                </span>
            }
        >
            {children}
        </Panel>
    );
}
