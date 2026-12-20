import { useMemo, useState } from 'react';
import { CalendarStarIcon, PaperPlaneTiltIcon, PlusIcon, TrashIcon, WarningIcon } from '@phosphor-icons/react';
import { INTL_LOCALE, type Language } from '@shared/i18n/translations';
import { usePreferences } from '@shared/preferences/PreferencesContext';
import type { ContractType } from '@shared/labourLaw';
import { restIssues, restIssuesFor, type RestIssue } from '@features/schedule/restRules';
import {
    isSerious,
    labourIssues,
    labourIssuesFor,
    lateDrafts,
    noticeShortfall,
    type LabourContext,
    type LabourIssue,
    type LabourShift,
    type WorkedWeek,
} from '@features/schedule/labourRules';
import { formatPlannedHours, monthWeeks, plannedShiftHours } from '@features/schedule/rotaCost';
import { isOutsideHours, type OpeningHours } from '@features/locations/settings/openingHours';
import { czechHolidays } from '@/seo/law';
import { DOCS, holidayName } from '../docsContent';
import { Action, Choice, FOCUS, Outcome, Panel, Switch, type Tone } from './kit';

/**
 * --- PLAYGROUND: rota warnings (article rota-warnings) ---
 * One week of the café in Karlín (Mon 21 – Sun 27 Dec 2026, with Christmas in
 * it) for three people on different contracts: Eva (HPP, 40 h a week), Tomáš
 * (DPP) and Klára (DPČ). Tap a cell to plan or change a shift; the grid, the
 * day editor's preview and the week's list are computed by the app's own pure
 * rules — restRules.ts (11 h rest, days in a row), labourRules.ts (12 h shift,
 * DPP 300 h, DPČ 20 h average, overtime, rota notice), openingHours.ts — with
 * the same context the rota builds in useLabourRules (visible month December,
 * hours already clocked this year, a fixed "now"). Minimum staffing mirrors the
 * grid's headcount check (distinct people per day vs the weekday's minimum).
 * Everything only warns: nothing is ever blocked. One shift per cell here.
 */

type PersonId = 'eva' | 'tomas' | 'klara';
const PEOPLE: { id: PersonId; name: string; contract: ContractType }[] = [
    { id: 'eva', name: 'Eva Dvořáková', contract: 'hpp' },
    { id: 'tomas', name: 'Tomáš Král', contract: 'dpp' },
    { id: 'klara', name: 'Klára Horáková', contract: 'dpc' },
];
const nameOf = (id: string) => PEOPLE.find((p) => p.id === id)?.name ?? id;
const contractOf = (id: string): ContractType => PEOPLE.find((p) => p.id === id)?.contract ?? 'hpp';

const pad = (n: number) => String(n).padStart(2, '0');
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
/** Day 0 = Monday 21 Dec 2026 (local time, like the rota). */
const dateOf = (day: number) => new Date(2026, 11, 21 + day);
const DAYS = Array.from({ length: 7 }, (_, i) => ({ i, date: dateOf(i), key: ymd(dateOf(i)), dow: dateOf(i).getDay() }));

/** "Today" in this example: Friday 18 Dec 2026, 10:00. */
const NOW = new Date(2026, 11, 18, 10, 0).getTime();
const OPENING: OpeningHours = { open: '07:00', close: '22:00' };
const OPENING_TEXT = '07:00–22:00';
/** Minimum staffing by JS weekday (0 = Sunday): two people Fri–Sun. */
const NEED = [2, 1, 1, 1, 1, 2, 2];
const HOLIDAYS = new Map(czechHolidays(2026).map((h) => [h.date, h.name]));

/** Hours clocked this year (what the RPC member_hours_ytd returns), by ISO week. */
const WORKED: WorkedWeek[] = [
    // Eva: 46 weeks of 43 h → 138 h of overtime so far.
    ...Array.from({ length: 46 }, (_, k) => ({ user_id: 'eva', week_start: ymd(new Date(2026, 0, 5 + 7 * k)), hours: 43 })),
    // Tomáš: 47 weeks of 6 h → 282 h of his 300.
    ...Array.from({ length: 47 }, (_, k) => ({ user_id: 'tomas', week_start: ymd(new Date(2026, 0, 5 + 7 * k)), hours: 6 })),
    // Klára: started on 7 Dec.
    { user_id: 'klara', week_start: '2026-12-07', hours: 20 },
    { user_id: 'klara', week_start: '2026-12-14', hours: 22 },
];

/** The context useLabourRules builds for the month on screen (December 2026). */
const CTX: LabourContext = {
    now: NOW,
    year: 2026,
    periodEnd: new Date(2027, 0, 1).getTime(),
    weeks: monthWeeks('2026-12'),
    contractOf,
    weeklyOf: () => 40,
    worked: WORKED,
};

interface PShift {
    id: string;
    user: PersonId;
    day: number;
    start: string;
    end: string;
    /** The times as published ("HH:MM-HH:MM"), or null for a draft. */
    published: string | null;
}

/** ISO times like buildShiftDates: an end at or before the start is the next day. */
const timesOf = (day: number, start: string, end: string) => {
    const [sh, sm] = start.split(':').map(Number);
    const [eh, em] = end.split(':').map(Number);
    const s = new Date(2026, 11, 21 + day, sh, sm);
    let e = new Date(2026, 11, 21 + day, eh, em);
    if (e <= s) e = new Date(2026, 11, 22 + day, eh, em);
    return { starts_at: s.toISOString(), ends_at: e.toISOString(), all_day: false };
};
const toLabour = (s: PShift): LabourShift => ({ id: s.id, user_id: s.user, ...timesOf(s.day, s.start, s.end) });

const SEED: PShift[] = [
    { id: 'e0', user: 'eva', day: 0, start: '07:00', end: '15:00', published: null },
    { id: 'e1', user: 'eva', day: 1, start: '07:00', end: '15:00', published: null },
    { id: 'e2', user: 'eva', day: 2, start: '14:00', end: '22:00', published: null },
    { id: 'e3', user: 'eva', day: 3, start: '07:00', end: '15:00', published: null },
    { id: 'e6', user: 'eva', day: 6, start: '07:00', end: '15:00', published: null },
    { id: 't4', user: 'tomas', day: 4, start: '10:00', end: '16:00', published: null },
    { id: 't5', user: 'tomas', day: 5, start: '10:00', end: '16:00', published: null },
    { id: 'k0', user: 'klara', day: 0, start: '14:00', end: '22:00', published: null },
    { id: 'k2', user: 'klara', day: 2, start: '07:00', end: '15:00', published: null },
    { id: 'k5', user: 'klara', day: 5, start: '14:00', end: '22:00', published: null },
];

const PRESETS = ['07:00-15:00', '14:00-22:00', '10:00-16:00', '07:00-21:00', '06:00-14:00'];

type WhyKey = RestIssue['kind'] | Exclude<LabourIssue['kind'], 'dpp-crossed'> | 'outside' | 'coverage' | 'notice';

interface Copy {
    context: string;
    tryThis: string;
    pick: string;
    time: string;
    emptyCell: string;
    preview: string;
    previewNew: string;
    clean: string;
    cleanWhy: string;
    allTitle: string;
    allClean: string;
    allCleanWhy: string;
    planned: string;
    plannedWhy: string;
    removed: string;
    published: string;
    publishedWhy: string;
    publishedLate: string;
    publishedLateWhy: string;
    inTime: string;
    kontoHint: string;
    holidayWhy: string;
    resetWhy: string;
    sum: string;
    legend: { serious: string; caution: string; short: string; holiday: string; draft: string };
    why: Record<WhyKey, string>;
}

const COPY: Record<Language, Copy> = {
    cs: {
        context:
            'Příklad: dnes je pátek 18. 12. 2026, 10:00. Počítají se i hodiny odpracované letos: Tomáš (DPP) má 282 h, Klára (DPČ, od 7. 12.) 42 h a Eva (HPP, 40 h týdně) má 138 h přesčasů.',
        tryThis: 'Zkuste: Evě posunout čtvrtek na 9:00 · přidat Tomášovi směnu · naplánovat Evě pátek a sobotu · směnu 07:00–21:00 · zveřejnit.',
        pick: 'Klepnutím na buňku naplánujete nebo upravíte směnu.',
        time: 'Čas směny',
        emptyCell: 'Tady zatím nic není. Vyberte čas a naplánujte směnu.',
        preview: 'Tato směna',
        previewNew: 'Co ukáže editor dne ještě před uložením',
        clean: 'Bez upozornění',
        cleanWhy: 'Odpočinek, délka směny, hodiny i lhůta pro rozpis sedí.',
        allTitle: 'Upozornění v tomto týdnu: {count}',
        allClean: 'Týden je bez upozornění',
        allCleanWhy: 'Všechna pravidla sedí. Přidejte směnu nebo posuňte čas a uvidíte, co se změní.',
        planned: 'Směna naplánována jako koncept',
        plannedWhy: 'Koncepty se hned počítají do všech kontrol; tým je uvidí až po zveřejnění.',
        removed: 'Směna odebrána',
        published: 'Rozpis zveřejněn',
        publishedWhy: 'Všechny směny jsou oznámené včas. Úpravy zveřejněných směn teď hlídá lhůta pro rozpis.',
        publishedLate: 'Zveřejněno i přes krátkou lhůtu',
        publishedLateWhy: 'Nic se neblokuje — pozdní směny jen musí zaměstnanci odsouhlasit.',
        inTime: 'Teď je všechno včas',
        kontoHint: 'Zkracuje lhůtu pro rozpis u HPP ze 14 na 7 dní.',
        holidayWhy: 'Za práci ve svátek náleží náhradní volno, nebo příplatek aspoň ve výši průměrného výdělku (§ 115), proto se aplikace nejdřív zeptá.',
        resetWhy: 'V aplikaci to znovu zapnete v Nastavení.',
        sum: 'Σ = plánované čisté hodiny (bez přestávek)',
        legend: {
            serious: 'Červený rámeček: překročen zákonný limit',
            caution: 'Oranžový rámeček: zkontrolujte',
            short: 'Tečka pod datem: málo lidí',
            holiday: 'Růžový sloupec: státní svátek',
            draft: 'Bledé: koncept',
        },
        why: {
            'short-rest': '§ 90: mezi dvěma směnami musí být aspoň 11 hodin nepřetržitého odpočinku. Začněte později, nebo předchozí směnu ukončete dřív.',
            streak: '§ 92: každý potřebuje nepřetržitý odpočinek v týdnu aspoň 35 hodin. Sedm pracovních dní v řadě na něj nenechá místo.',
            'long-shift': '§ 83: jedna směna smí trvat nejvýš 12 hodin, bez přestávek (30 min za každých započatých 6 h).',
            'dpp-near': '§ 75: na DPP lze u jednoho zaměstnavatele odpracovat nejvýš 300 h za rok — odpracované hodiny plus vše naplánované do 31. 12. Odznak se ukáže od 270 h.',
            'dpp-over': 'S těmito směnami DPP letos přesáhne 300 h. Hodiny navíc naplánujte někomu jinému, nebo uzavřete DPČ či pracovní smlouvu.',
            'dpc-average': '§ 76: na DPČ lze pracovat nejvýš 20 h týdně v průměru. Shiftella počítá průměr od prvního odpracovaného týdne v roce do konce zobrazeného měsíce.',
            'overtime-week': '§ 93: u HPP jsou přesčas hodiny nad týdenní pracovní dobu (tady 40 h). Nařídit lze nejvýš 8 h týdně, víc jen po dohodě.',
            'overtime-year': '§ 93: nařízený přesčas je nejvýš 150 h za rok (odpracováno + plán). Nad to jen se souhlasem zaměstnance.',
            outside: 'Kavárna má otevřeno {hours}. Není čas překlep? Pokud ne, upravte otevírací dobu místa.',
            coverage: 'Minimální obsazení pro tento den je {need}, v plánu je jen {have}. Přidejte někoho, nebo snižte minimum ikonou lidí.',
            notice: '§ 84: rozpis u HPP se oznamuje 14 dní předem (s kontem pracovní doby 7), u DPP / DPČ 3 dny předem (§ 74). Kratší lhůta jen se souhlasem zaměstnance.',
        },
    },
    en: {
        context:
            'Example: today is Friday 18 Dec 2026, 10:00. Hours already worked this year count too: Tomáš (DPP) has 282 h, Klára (DPČ, since 7 Dec) 42 h, and Eva (HPP, 40 h a week) has 138 h of overtime.',
        tryThis: 'Try: move Eva’s Thursday to 09:00 · give Tomáš one more shift · plan Eva on Friday and Saturday · a 07:00–21:00 shift · publish.',
        pick: 'Tap a cell to plan or change a shift.',
        time: 'Shift time',
        emptyCell: 'Nothing planned here yet. Pick a time and plan the shift.',
        preview: 'This shift',
        previewNew: 'What the day editor shows before saving',
        clean: 'No warnings',
        cleanWhy: 'Rest, shift length, hours and notice all fit.',
        allTitle: 'Warnings this week: {count}',
        allClean: 'No warnings this week',
        allCleanWhy: 'Every rule fits. Add a shift or move a time to see what changes.',
        planned: 'Shift planned as a draft',
        plannedWhy: 'Drafts count in every check straight away; the team sees them only after publishing.',
        removed: 'Shift removed',
        published: 'Rota published',
        publishedWhy: 'Every shift was announced in time. Changes to published shifts are now checked against the notice period.',
        publishedLate: 'Published despite the short notice',
        publishedLateWhy: 'Nothing is blocked — the late shifts just need the employees’ agreement.',
        inTime: 'Now everything is in time',
        kontoHint: 'Shortens the HPP rota notice from 14 to 7 days.',
        holidayWhy: 'Work on a public holiday earns time off in lieu or at least the average earnings on top (§ 115), so the app asks before you plan.',
        resetWhy: 'In the app you turn it back on in Settings.',
        sum: 'Σ = planned net hours (breaks deducted)',
        legend: {
            serious: 'Red ring: a legal limit is broken',
            caution: 'Amber ring: worth a check',
            short: 'Dot under the date: understaffed',
            holiday: 'Pink column: public holiday',
            draft: 'Faded: draft',
        },
        why: {
            'short-rest': '§ 90: between two shifts there must be at least 11 hours of rest in a row. Start later, or end the shift before earlier.',
            streak: '§ 92: everyone needs an unbroken weekly rest of at least 35 hours. Seven working days in a row leave no room for it.',
            'long-shift': '§ 83: one shift may last at most 12 hours, breaks deducted (30 min per started 6 h).',
            'dpp-near': '§ 75: a DPP allows at most 300 h a year with one employer — hours worked so far plus everything planned to 31 Dec. The badge shows from 270 h.',
            'dpp-over': 'With these shifts the DPP goes past 300 h this year. Plan the extra hours for someone else, or agree a DPČ or an employment contract.',
            'dpc-average': '§ 76: a DPČ allows at most 20 h a week on average. Shiftella averages from the first week worked this year to the end of the month shown.',
            'overtime-week': '§ 93: on HPP, hours over the weekly working time (40 h here) are overtime. An employer can order at most 8 h a week; more only by agreement.',
            'overtime-year': '§ 93: ordered overtime is capped at 150 h a year (worked + planned). Above that only with the employee’s consent.',
            outside: 'The café is open {hours}. Is the time a typo? If not, change the location’s opening hours.',
            coverage: 'Minimum staffing for this weekday is {need}, but only {have} planned. Add someone, or lower the minimum with the people icon.',
            notice: '§ 84: an HPP rota is announced 14 days ahead (7 with a working-time account), DPP / DPČ 3 days ahead (§ 74). Shorter notice only with the employee’s agreement.',
        },
    },
    sk: {
        context:
            'Príklad: dnes je piatok 18. 12. 2026, 10:00. Počítajú sa aj hodiny odpracované tento rok: Tomáš (DPP) má 282 h, Klára (DPČ, od 7. 12.) 42 h a Eva (HPP, 40 h týždenne) má 138 h nadčasov.',
        tryThis: 'Skúste: Eve posunúť štvrtok na 9:00 · pridať Tomášovi zmenu · naplánovať Eve piatok a sobotu · zmenu 07:00–21:00 · zverejniť.',
        pick: 'Ťuknutím na bunku naplánujete alebo upravíte zmenu.',
        time: 'Čas zmeny',
        emptyCell: 'Tu zatiaľ nič nie je. Vyberte čas a naplánujte zmenu.',
        preview: 'Táto zmena',
        previewNew: 'Čo ukáže editor dňa ešte pred uložením',
        clean: 'Bez upozornení',
        cleanWhy: 'Odpočinok, dĺžka zmeny, hodiny aj lehota na rozpis sedia.',
        allTitle: 'Upozornenia v tomto týždni: {count}',
        allClean: 'Týždeň je bez upozornení',
        allCleanWhy: 'Všetky pravidlá sedia. Pridajte zmenu alebo posuňte čas a uvidíte, čo sa zmení.',
        planned: 'Zmena naplánovaná ako koncept',
        plannedWhy: 'Koncepty sa hneď započítajú do všetkých kontrol; tím ich uvidí až po zverejnení.',
        removed: 'Zmena odobratá',
        published: 'Rozpis zverejnený',
        publishedWhy: 'Všetky zmeny sú oznámené včas. Úpravy zverejnených zmien teraz stráži lehota na rozpis.',
        publishedLate: 'Zverejnené aj napriek krátkej lehote',
        publishedLateWhy: 'Nič sa neblokuje — neskoré zmeny musia zamestnanci len odsúhlasiť.',
        inTime: 'Teraz je všetko včas',
        kontoHint: 'Skracuje lehotu na rozpis pri HPP zo 14 na 7 dní.',
        holidayWhy: 'Za prácu vo sviatok patrí náhradné voľno alebo príplatok aspoň vo výške priemerného zárobku (§ 115), preto sa aplikácia najprv opýta.',
        resetWhy: 'V aplikácii to znova zapnete v Nastaveniach.',
        sum: 'Σ = plánované čisté hodiny (bez prestávok)',
        legend: {
            serious: 'Červený rámik: prekročený zákonný limit',
            caution: 'Oranžový rámik: skontrolujte',
            short: 'Bodka pod dátumom: málo ľudí',
            holiday: 'Ružový stĺpec: štátny sviatok',
            draft: 'Bledé: koncept',
        },
        why: {
            'short-rest': '§ 90: medzi dvoma zmenami musí byť aspoň 11 hodín nepretržitého odpočinku. Začnite neskôr alebo predchádzajúcu zmenu ukončite skôr.',
            streak: '§ 92: každý potrebuje nepretržitý odpočinok v týždni aspoň 35 hodín. Sedem pracovných dní za sebou naň nenechá miesto.',
            'long-shift': '§ 83: jedna zmena smie trvať najviac 12 hodín, bez prestávok (30 min za každých začatých 6 h).',
            'dpp-near': '§ 75: na DPP možno u jedného zamestnávateľa odpracovať najviac 300 h za rok — odpracované hodiny plus všetko naplánované do 31. 12. Odznak sa ukáže od 270 h.',
            'dpp-over': 'S týmito zmenami DPP tento rok prekročí 300 h. Hodiny navyše naplánujte niekomu inému alebo uzavrite DPČ či pracovnú zmluvu.',
            'dpc-average': '§ 76: na DPČ možno pracovať najviac 20 h týždenne v priemere. Shiftella počíta priemer od prvého odpracovaného týždňa v roku do konca zobrazeného mesiaca.',
            'overtime-week': '§ 93: pri HPP sú nadčas hodiny nad týždenný pracovný čas (tu 40 h). Nariadiť možno najviac 8 h týždenne, viac len po dohode.',
            'overtime-year': '§ 93: nariadený nadčas je najviac 150 h za rok (odpracované + plán). Nad to len so súhlasom zamestnanca.',
            outside: 'Kaviareň má otvorené {hours}. Nie je čas preklep? Ak nie, upravte otváracie hodiny miesta.',
            coverage: 'Minimálne obsadenie pre tento deň je {need}, v pláne je len {have}. Pridajte niekoho alebo znížte minimum ikonou ľudí.',
            notice: '§ 84: rozpis pri HPP sa oznamuje 14 dní vopred (s kontom pracovného času 7), pri DPP / DPČ 3 dni vopred (§ 74). Kratšia lehota len so súhlasom zamestnanca.',
        },
    },
    uk: {
        context:
            'Приклад: сьогодні пʼятниця, 18. 12. 2026, 10:00. Враховуються й години, уже відпрацьовані цього року: Tomáš (DPP) має 282 год, Klára (DPČ, з 7. 12.) — 42 год, а Eva (HPP, 40 год на тиждень) — 138 год понаднормових.',
        tryThis: 'Спробуйте: Eva — четвер на 09:00 · Tomáš — ще одна зміна · Eva — пʼятниця й субота · зміна 07:00–21:00 · оприлюднити.',
        pick: 'Натисніть клітинку, щоб запланувати або змінити зміну.',
        time: 'Час зміни',
        emptyCell: 'Тут ще нічого не заплановано. Виберіть час і заплануйте зміну.',
        preview: 'Ця зміна',
        previewNew: 'Що покаже редактор дня ще до збереження',
        clean: 'Без попереджень',
        cleanWhy: 'Відпочинок, тривалість зміни, години й строк для графіка — усе гаразд.',
        allTitle: 'Попередження цього тижня: {count}',
        allClean: 'Цього тижня без попереджень',
        allCleanWhy: 'Усі правила дотримано. Додайте зміну або змініть час — і побачите, що зміниться.',
        planned: 'Зміну заплановано як чернетку',
        plannedWhy: 'Чернетки одразу враховуються в усіх перевірках; команда побачить їх лише після оприлюднення.',
        removed: 'Зміну прибрано',
        published: 'Графік оприлюднено',
        publishedWhy: 'Усі зміни оголошено вчасно. Тепер редагування оприлюднених змін перевіряється за строком для графіка.',
        publishedLate: 'Оприлюднено попри короткий строк',
        publishedLateWhy: 'Нічого не блокується — пізні зміни лише мають погодити працівники.',
        inTime: 'Тепер усе вчасно',
        kontoHint: 'Скорочує строк для графіка HPP з 14 до 7 днів.',
        holidayWhy: 'За роботу у свято належить відгул або доплата щонайменше в розмірі середнього заробітку (§ 115), тому застосунок спершу перепитує.',
        resetWhy: 'У застосунку це знову вмикається в Налаштуваннях.',
        sum: 'Σ = заплановані чисті години (без перерв)',
        legend: {
            serious: 'Червона рамка: порушено законний ліміт',
            caution: 'Помаранчева рамка: варто перевірити',
            short: 'Крапка під датою: бракує людей',
            holiday: 'Рожевий стовпець: державне свято',
            draft: 'Бліде: чернетка',
        },
        why: {
            'short-rest': '§ 90: між двома змінами має бути щонайменше 11 годин безперервного відпочинку. Почніть пізніше або закінчіть попередню зміну раніше.',
            streak: '§ 92: кожному потрібен безперервний щотижневий відпочинок щонайменше 35 годин. Сім робочих днів поспіль не лишають на нього місця.',
            'long-shift': '§ 83: одна зміна може тривати щонайбільше 12 годин без перерв (30 хв за кожні розпочаті 6 год).',
            'dpp-near': '§ 75: за DPP в одного роботодавця можна відпрацювати щонайбільше 300 год на рік — відпрацьоване плюс усе заплановане до 31. 12. Значок зʼявляється від 270 год.',
            'dpp-over': 'З цими змінами DPP цього року перевищить 300 год. Заплануйте зайві години комусь іншому або укладіть DPČ чи трудовий договір.',
            'dpc-average': '§ 76: за DPČ можна працювати щонайбільше 20 год на тиждень у середньому. Shiftella рахує середнє від першого відпрацьованого тижня року до кінця показаного місяця.',
            'overtime-week': '§ 93: для HPP понаднормові — це години понад тижневий робочий час (тут 40 год). Наказати можна щонайбільше 8 год на тиждень, більше — лише за згодою.',
            'overtime-year': '§ 93: наказані понаднормові — щонайбільше 150 год на рік (відпрацьоване + план). Понад це лише за згодою працівника.',
            outside: 'Кавʼярня працює {hours}. Може, час введено з помилкою? Якщо ні, змініть години роботи локації.',
            coverage: 'Мінімум для цього дня — {need}, а заплановано лише {have}. Додайте когось або зменште мінімум значком людей.',
            notice: '§ 84: графік HPP оголошують за 14 днів (з рахунком робочого часу — за 7), DPP / DPČ — за 3 дні (§ 74). Коротший строк лише за згодою працівника.',
        },
    },
};

const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k] ?? ''));

interface Warn {
    key: string;
    who: string;
    text: string;
    why: string;
    serious: boolean;
    /** The cell this warning points at (tapping it in the list selects the cell). */
    target?: { user: PersonId; day: number };
}

interface Msg {
    tone: Tone;
    title: string;
    why?: string;
}

const INPUT =
    'h-9 w-full min-w-0 rounded-xl border border-ink/10 bg-white/70 px-3 text-sm text-ink tabular-nums outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 dark:border-white/10 dark:bg-white/5 dark:text-white dark:scheme-dark';

export default function RotaWarningsPlayground() {
    const { language, t } = usePreferences();
    const c = COPY[language];
    const locale = INTL_LOCALE[language];
    const docs = DOCS[language];

    const [shifts, setShifts] = useState<PShift[]>(SEED);
    const [seq, setSeq] = useState(1);
    // Start on Eva's Thursday: the red rest warning, ready to fix.
    const [sel, setSel] = useState<{ user: PersonId; day: number } | null>({ user: 'eva', day: 3 });
    const [draft, setDraft] = useState({ start: '07:00', end: '15:00' });
    const [konto, setKonto] = useState(false);
    const [holidayOff, setHolidayOff] = useState(false);
    const [dontShow, setDontShow] = useState(false);
    const [holidayAsk, setHolidayAsk] = useState(false);
    const [editMsg, setEditMsg] = useState<Msg | null>(null);
    const [pubAsk, setPubAsk] = useState(false);
    const [pubMsg, setPubMsg] = useState<Msg | null>(null);

    // --- the app's rules over the sample week ---
    const ls = useMemo(() => shifts.map(toLabour), [shifts]);
    const rest = useMemo(() => restIssues(ls), [ls]);
    const labour = useMemo(() => labourIssues(ls, CTX), [ls]);

    // --- text, as SchedulePage writes it ---
    const hrs = (h: number) => formatPlannedHours(h, language);
    const daysText = (n: number) => t(n >= 2 && n <= 4 ? 'labour.daysFew' : 'labour.days', { n });
    const restText = (i: RestIssue) => (i.kind === 'short-rest' ? t('rest.short', { h: i.hours }) : t('rest.streak', { n: i.day }));
    const labourText = (i: LabourIssue): string => {
        switch (i.kind) {
            case 'long-shift':
                return t('labour.longShift', { hours: hrs(i.hours) });
            case 'dpp-near':
                return t('labour.dppNear', { total: hrs(i.total) });
            case 'dpp-over':
                return t('labour.dppOver', { over: hrs(i.over) });
            case 'dpp-crossed':
                return t('labour.dppCrossed', { total: hrs(i.total) });
            case 'dpc-average':
                return t('labour.dpcAverage', { hours: hrs(i.average) });
            case 'overtime-week':
                return t('labour.overtimeWeek', { hours: hrs(i.overtime), week: String(Number(i.week.slice(-2))) });
            case 'overtime-year':
                return t('labour.overtimeYear', { hours: hrs(i.total) });
        }
    };
    const whyOf = (i: LabourIssue) => c.why[i.kind === 'dpp-crossed' ? 'dpp-over' : i.kind];
    const noticeText = (s: PShift, days: number) => t('labour.noticeEdit', { days: daysText(days), type: t(`contract.short.${contractOf(s.user)}`) });

    const wd = (d: Date) => d.toLocaleDateString(locale, { weekday: 'short' });
    const dm = (d: Date) => d.toLocaleDateString(locale, { day: 'numeric', month: 'numeric' });
    const longDate = (d: Date) => d.toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
    const holidayOn = (day: number) => {
        const cz = HOLIDAYS.get(DAYS[day].key);
        return cz ? holidayName(docs, cz) : null;
    };

    const cellOf = (user: PersonId, day: number) => shifts.find((s) => s.user === user && s.day === day);

    /** § 84 / § 74(2) for a published shift whose times changed (SchedulePage.editorNotice). */
    const noticeOf = (s: PShift): number | null => {
        if (!s.published || s.published === `${s.start}-${s.end}`) return null;
        const [ps, pe] = s.published.split('-');
        const type = contractOf(s.user);
        return noticeShortfall(timesOf(s.day, ps, pe).starts_at, NOW, type, konto) ?? noticeShortfall(timesOf(s.day, s.start, s.end).starts_at, NOW, type, konto);
    };

    /** What rings a cell: serious (rose) vs softer (amber), like RosterGrid's restFor / cautionFor. */
    const cellWarnings = (s: PShift): Warn[] => {
        const who = `${nameOf(s.user)} · ${wd(DAYS[s.day].date)} ${dm(DAYS[s.day].date)}`;
        const target = { user: s.user, day: s.day };
        const out: Warn[] = [
            ...(rest.get(s.id) ?? []).map((i) => ({ key: `${s.id}|${i.kind}`, who, text: restText(i), why: c.why[i.kind], serious: true, target })),
            ...(labour.byShift.get(s.id) ?? []).map((i) => ({ key: `${s.id}|${i.kind}`, who, text: labourText(i), why: whyOf(i), serious: isSerious(i), target })),
        ];
        const tm = timesOf(s.day, s.start, s.end);
        if (isOutsideHours(tm.starts_at, tm.ends_at, OPENING)) out.push({ key: `${s.id}|outside`, who, text: t('locset.outsideShort'), why: fill(c.why.outside, { hours: OPENING_TEXT }), serious: false, target });
        const days = noticeOf(s);
        if (days !== null) out.push({ key: `${s.id}|notice`, who, text: noticeText(s, days), why: c.why.notice, serious: false, target });
        return out;
    };

    const headcount = (day: number) => new Set(shifts.filter((s) => s.day === day).map((s) => s.user)).size;

    // --- the week's list (the "Labour law: n" summary, plus staffing, opening hours and notice) ---
    const all: Warn[] = [];
    for (const p of PEOPLE) {
        for (const i of labour.byPerson.get(p.id) ?? []) {
            all.push({ key: `${p.id}|${i.kind}|${i.kind === 'overtime-week' ? i.week : ''}`, who: p.name, text: labourText(i), why: whyOf(i), serious: isSerious(i) });
        }
    }
    for (const s of [...shifts].sort((a, b) => a.day - b.day || a.user.localeCompare(b.user))) {
        // Row notes (DPP / DPČ / overtime) are listed per person above; per shift only the rest, 12 h, hours and notice.
        for (const w of cellWarnings(s)) if (!/\|(dpp-crossed|overtime-week)$/.test(w.key)) all.push(w);
    }
    for (const d of DAYS) {
        const need = NEED[d.dow];
        const have = headcount(d.i);
        if (have < need) {
            const free = PEOPLE.find((p) => !cellOf(p.id, d.i));
            all.push({
                key: `cov|${d.key}`,
                who: `Karlín · ${wd(d.date)} ${dm(d.date)}`,
                text: t('coverage.short', { have, need }),
                why: fill(c.why.coverage, { have, need }),
                serious: false,
                target: free ? { user: free.id, day: d.i } : undefined,
            });
        }
    }
    all.sort((a, b) => Number(b.serious) - Number(a.serious));

    // --- the selected cell: the day editor's preview (SchedulePage.editorWarnings) ---
    const existing = sel ? cellOf(sel.user, sel.day) : undefined;
    const cand = existing ? { start: existing.start, end: existing.end } : draft;
    const preview: Warn[] = (() => {
        if (!sel) return [];
        const tm = timesOf(sel.day, cand.start, cand.end);
        const others = ls.filter((s) => s.id !== existing?.id);
        const candidate = { user_id: sel.user, ...tm };
        const out: Warn[] = [
            ...restIssuesFor(candidate, others).map((i, n) => ({ key: `r${n}`, who: '', text: restText(i), why: c.why[i.kind], serious: true })),
            ...labourIssuesFor(candidate, others, CTX).map((i, n) => ({ key: `l${n}`, who: '', text: labourText(i), why: whyOf(i), serious: isSerious(i) })),
        ];
        if (isOutsideHours(tm.starts_at, tm.ends_at, OPENING)) out.push({ key: 'o', who: '', text: t('locset.outsideShort'), why: fill(c.why.outside, { hours: OPENING_TEXT }), serious: false });
        const days = existing ? noticeOf(existing) : null;
        if (existing && days !== null) out.push({ key: 'n', who: '', text: noticeText(existing, days), why: c.why.notice, serious: false });
        return out;
    })();

    // --- actions ---
    const select = (target: { user: PersonId; day: number }) => {
        setSel(target);
        setEditMsg(null);
        setHolidayAsk(false);
    };
    const setTimes = (start: string, end: string) => {
        setEditMsg(null);
        if (existing) setShifts((list) => list.map((s) => (s.id === existing.id ? { ...s, start, end } : s)));
        else setDraft({ start, end });
    };
    const doPlan = () => {
        if (!sel) return;
        setShifts((list) => [...list, { id: `n${seq}`, user: sel.user, day: sel.day, start: draft.start, end: draft.end, published: null }]);
        setSeq((n) => n + 1);
        if (holidayAsk && dontShow) setHolidayOff(true);
        setHolidayAsk(false);
        setEditMsg({ tone: 'ok', title: c.planned, why: c.plannedWhy });
    };
    const plan = () => {
        if (!sel) return;
        // Planning onto a public holiday asks once first (silenceable on this device).
        if (holidayOn(sel.day) && !holidayOff) return setHolidayAsk(true);
        doPlan();
    };
    const remove = () => {
        if (!existing) return;
        const type = contractOf(existing.user);
        const [ps, pe] = (existing.published ?? '').split('-');
        const days = existing.published ? noticeShortfall(timesOf(existing.day, ps, pe).starts_at, NOW, type, konto) : null;
        setShifts((list) => list.filter((s) => s.id !== existing.id));
        setEditMsg(days !== null ? { tone: 'warn', title: `${c.removed} · ${noticeText(existing, days)}`, why: c.why.notice } : { tone: 'info', title: c.removed });
    };

    const drafts = shifts.filter((s) => !s.published);
    const late = lateDrafts(drafts.map(toLabour), NOW, contractOf, konto);
    const doPublish = (anyway: boolean) => {
        setShifts((list) => list.map((s) => (s.published ? s : { ...s, published: `${s.start}-${s.end}` })));
        setPubAsk(false);
        setPubMsg(anyway ? { tone: 'warn', title: c.publishedLate, why: c.publishedLateWhy } : { tone: 'ok', title: c.published, why: c.publishedWhy });
    };
    const publish = () => {
        setPubMsg(null);
        if (late.length) setPubAsk(true);
        else doPublish(false);
    };

    const selHoliday = sel ? holidayOn(sel.day) : null;
    const presetValue = `${cand.start}-${cand.end}`;

    return (
        <div className="space-y-3">
            {/* THE ROTA GRID */}
            <Panel title={`${t('schedule.roster')} · Karlín · ${dm(DAYS[0].date)}–${dm(DAYS[6].date)} 2026`}>
                <p className="text-caption text-pretty text-ink-soft dark:text-slate-400">{c.context}</p>
                <p className="text-caption text-pretty text-ink-soft dark:text-slate-400">{c.tryThis}</p>
                <div className="emerald-scrollbar -mx-1 overflow-x-auto px-1 pb-1">
                    <table className="w-full min-w-112 table-fixed border-collapse text-center">
                        <caption className="sr-only">{`${t('schedule.roster')} · Karlín`}</caption>
                        <thead>
                            <tr>
                                <th scope="col" className="w-24 @md:w-32 sticky left-0 z-10 bg-white/90 backdrop-blur-sm dark:bg-slate-900/90" />
                                {DAYS.map((d) => {
                                    const holiday = holidayOn(d.i);
                                    const need = NEED[d.dow];
                                    const have = headcount(d.i);
                                    const short = have < need;
                                    return (
                                        <th
                                            key={d.key}
                                            scope="col"
                                            title={[holiday && `${t('holiday.label')}: ${holiday}`, short && t('coverage.short', { have, need })].filter(Boolean).join('\n') || undefined}
                                            className={`relative rounded-t-lg px-0 pt-1 pb-2 ${holiday ? 'bg-rose-100/70 dark:bg-rose-900/20' : d.dow === 0 || d.dow === 6 ? 'bg-amber-100/60 dark:bg-amber-900/15' : ''}`}
                                        >
                                            <span className="block text-micro text-ink-soft dark:text-slate-400">{wd(d.date)}</span>
                                            <span className={`text-caption font-bold tabular-nums ${holiday ? 'text-rose-600 dark:text-rose-400' : 'text-ink dark:text-slate-200'}`}>{d.date.getDate()}.</span>
                                            {holiday && <span className="sr-only">{`${t('holiday.label')}: ${holiday}`}</span>}
                                            {short && (
                                                <>
                                                    <span aria-hidden="true" className="absolute bottom-0.5 left-1/2 size-1.5 -translate-x-1/2 rounded-full bg-rose-500" />
                                                    <span className="sr-only">{t('coverage.short', { have, need })}</span>
                                                </>
                                            )}
                                        </th>
                                    );
                                })}
                                <th scope="col" className="w-12 text-caption font-bold text-ink-soft dark:text-slate-400">
                                    Σ
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {PEOPLE.map((p) => {
                                const notes = labour.byPerson.get(p.id) ?? [];
                                const total = shifts.filter((s) => s.user === p.id).reduce((sum, s) => sum + plannedShiftHours(timesOf(s.day, s.start, s.end)), 0);
                                return (
                                    <tr key={p.id}>
                                        <th scope="row" className="sticky left-0 z-10 bg-white/90 backdrop-blur-sm dark:bg-slate-900/90 border-t border-ink/5 py-1 pr-1 pl-1 text-left align-middle dark:border-white/6">
                                            <span className="block text-caption font-semibold break-words text-ink dark:text-white">{p.name}</span>
                                            <span className="mt-0.5 flex items-center gap-1">
                                                <span className="rounded bg-ink/5 px-1 py-px text-micro text-ink-soft dark:bg-white/8 dark:text-slate-300">{t(`contract.short.${p.contract}`)}</span>
                                                {notes.length > 0 && (
                                                    <span
                                                        role="img"
                                                        title={notes.map(labourText).join('\n')}
                                                        aria-label={`${t('labour.rowBadge', { count: notes.length })}: ${notes.map(labourText).join('; ')}`}
                                                        className={`inline-flex items-center rounded-full px-1 leading-4 ${notes.some(isSerious) ? 'bg-rose-500/12 text-rose-600 dark:text-rose-300' : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'}`}
                                                    >
                                                        <WarningIcon weight="fill" className="size-3" />
                                                    </span>
                                                )}
                                            </span>
                                        </th>
                                        {DAYS.map((d) => {
                                            const s = cellOf(p.id, d.i);
                                            const ws = s ? cellWarnings(s) : [];
                                            const ring = ws.some((w) => w.serious) ? 'ring-2 ring-rose-500' : ws.length ? 'ring-2 ring-amber-400' : '';
                                            const on = sel?.user === p.id && sel.day === d.i;
                                            const label = `${p.name}, ${longDate(d.date)}: ${s ? `${s.start}–${s.end}` : t('schedule.add')}${ws.length ? ` — ${ws.map((w) => w.text).join('; ')}` : ''}`;
                                            return (
                                                <td key={d.key} className={`border-t border-ink/5 p-0.5 dark:border-white/6 ${holidayOn(d.i) ? 'bg-rose-100/50 dark:bg-rose-900/15' : ''}`}>
                                                    <button
                                                        type="button"
                                                        aria-pressed={on}
                                                        aria-label={label}
                                                        title={label}
                                                        onClick={() => select({ user: p.id, day: d.i })}
                                                        className={`grid h-11 w-full place-items-center rounded-lg transition-colors ${FOCUS} ${
                                                            on ? 'bg-emerald-500/15 ring-2 ring-emerald-500' : 'hover:bg-emerald-500/10'
                                                        }`}
                                                    >
                                                        {s ? (
                                                            // The ring sits outside the faded draft chip, so a warning stays at full strength.
                                                            <span className={`inline-block rounded-md ${ring}`}>
                                                                <span
                                                                    className={`block rounded-md bg-emerald-100 px-0.5 py-0.5 text-caption leading-tight font-bold text-emerald-800 tabular-nums dark:bg-emerald-900/40 dark:text-emerald-300 ${s.published ? '' : 'opacity-60'}`}
                                                                >
                                                                    {s.start}
                                                                    <br />
                                                                    {s.end}
                                                                </span>
                                                            </span>
                                                        ) : (
                                                            <PlusIcon aria-hidden="true" className="size-3.5 text-ink-soft/40 dark:text-slate-500" />
                                                        )}
                                                    </button>
                                                </td>
                                            );
                                        })}
                                        <td className="border-t border-ink/5 text-caption font-bold whitespace-nowrap text-ink-soft tabular-nums dark:border-white/6 dark:text-slate-300">{hrs(total)}</td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
                <ul className="flex flex-wrap gap-x-3 gap-y-1 text-caption text-ink-soft dark:text-slate-400">
                    <li className="flex items-center gap-1">
                        <span aria-hidden="true" className="size-2.5 rounded-sm ring-2 ring-rose-500" />
                        {c.legend.serious}
                    </li>
                    <li className="flex items-center gap-1">
                        <span aria-hidden="true" className="size-2.5 rounded-sm ring-2 ring-amber-400" />
                        {c.legend.caution}
                    </li>
                    <li className="flex items-center gap-1">
                        <span aria-hidden="true" className="size-1.5 rounded-full bg-rose-500" />
                        {c.legend.short}
                    </li>
                    <li className="flex items-center gap-1">
                        <span aria-hidden="true" className="size-2.5 rounded-sm bg-rose-200 dark:bg-rose-900/50" />
                        {c.legend.holiday}
                    </li>
                    <li>{c.legend.draft}</li>
                    <li>{c.sum}</li>
                </ul>

                <div className="flex flex-col gap-2.5 border-t border-ink/5 pt-2.5 @md:flex-row @md:items-start dark:border-white/6">
                    <Action icon={PaperPlaneTiltIcon} onClick={publish} disabled={drafts.length === 0}>
                        {t('schedule.publish', { count: drafts.length })}
                    </Action>
                    <div className="min-w-0 flex-1">
                        <Switch label={t('leave.workingTimeAccount')} hint={c.kontoHint} on={konto} onChange={setKonto} />
                    </div>
                </div>
                {pubAsk &&
                    (late.length ? (
                        <Outcome tone="warn" title={t('labour.publishTitle')} why={t('labour.publishLate', { count: late.reduce((sum, l) => sum + l.count, 0) })}>
                            <ul className="space-y-0.5 text-caption font-semibold text-ink dark:text-white">
                                {late.map((l) => (
                                    <li key={l.user_id}>{t('labour.publishLine', { name: nameOf(l.user_id), count: l.count, days: daysText(l.days) })}</li>
                                ))}
                            </ul>
                            <p className="text-caption text-pretty text-ink-soft dark:text-slate-300">{c.why.notice}</p>
                            <div className="flex flex-wrap gap-2 pt-1">
                                <Action onClick={() => doPublish(true)}>{t('labour.publishAnyway')}</Action>
                                <Action quiet onClick={() => setPubAsk(false)}>
                                    {t('common.cancel')}
                                </Action>
                            </div>
                        </Outcome>
                    ) : (
                        <Outcome tone="ok" title={c.inTime}>
                            <div className="pt-1">
                                <Action icon={PaperPlaneTiltIcon} onClick={() => doPublish(false)}>
                                    {t('schedule.publish', { count: drafts.length })}
                                </Action>
                            </div>
                        </Outcome>
                    ))}
                {!pubAsk && pubMsg && <Outcome tone={pubMsg.tone} title={pubMsg.title} why={pubMsg.why} />}
            </Panel>

            <div className="grid gap-3 @2xl:grid-cols-2">
                {/* THE DAY EDITOR for the tapped cell */}
                <Panel title={sel ? `${nameOf(sel.user)} · ${longDate(DAYS[sel.day].date)}` : t('schedule.editTitle')}>
                    {!sel ? (
                        <p className="text-caption text-ink-soft dark:text-slate-400">{c.pick}</p>
                    ) : (
                        <>
                            <p className="text-caption text-ink-soft dark:text-slate-400">{t(`contract.long.${contractOf(sel.user)}`)}</p>
                            {selHoliday && (
                                <p className="flex items-start gap-1.5 rounded-lg bg-rose-500/10 px-2.5 py-1.5 text-caption font-semibold text-rose-700 dark:text-rose-300">
                                    <CalendarStarIcon weight="fill" aria-hidden="true" className="mt-px size-3.5 shrink-0" />
                                    {`${t('holiday.label')}: ${selHoliday}`}
                                </p>
                            )}
                            {!existing && <p className="text-caption text-ink-soft dark:text-slate-400">{c.emptyCell}</p>}
                            <Choice
                                label={c.time}
                                value={presetValue}
                                onChange={(v) => {
                                    const [a, b] = v.split('-');
                                    setTimes(a, b);
                                }}
                                options={PRESETS.map((p) => ({ value: p, label: <span className="tabular-nums">{p.replace('-', '–')}</span> }))}
                            />
                            <div className="grid grid-cols-2 gap-2">
                                <label className="min-w-0 space-y-1">
                                    <span className="block text-caption font-semibold text-ink-soft dark:text-slate-400">{t('shiftEditor.startTime')}</span>
                                    <input type="time" value={cand.start} onChange={(e) => e.target.value && setTimes(e.target.value, cand.end)} className={INPUT} />
                                </label>
                                <label className="min-w-0 space-y-1">
                                    <span className="block text-caption font-semibold text-ink-soft dark:text-slate-400">{t('shiftEditor.endTime')}</span>
                                    <input type="time" value={cand.end} onChange={(e) => e.target.value && setTimes(cand.start, e.target.value)} className={INPUT} />
                                </label>
                            </div>
                            {cand.end <= cand.start && <p className="text-caption text-ink-soft dark:text-slate-400">{t('shiftEditor.overnight')}</p>}
                            <div className="flex flex-wrap gap-2">
                                {existing ? (
                                    <Action quiet icon={TrashIcon} onClick={remove}>
                                        {t('schedule.deleteTitle')}
                                    </Action>
                                ) : (
                                    <Action icon={PlusIcon} onClick={plan}>
                                        {t('schedule.add')}
                                    </Action>
                                )}
                            </div>

                            {holidayAsk && selHoliday && (
                                <Outcome tone="warn" title={t('holiday.warnBody', { date: longDate(DAYS[sel.day].date), name: selHoliday })} why={c.holidayWhy}>
                                    <label className="flex cursor-pointer items-center gap-2 pt-1 text-caption text-ink-soft dark:text-slate-300">
                                        <input type="checkbox" checked={dontShow} onChange={(e) => setDontShow(e.target.checked)} className="size-4 accent-emerald-600" />
                                        {t('holiday.dontShow')}
                                    </label>
                                    <div className="flex flex-wrap gap-2 pt-1">
                                        <Action onClick={doPlan}>{t('holiday.assignAnyway')}</Action>
                                        <Action quiet onClick={() => setHolidayAsk(false)}>
                                            {t('common.cancel')}
                                        </Action>
                                    </div>
                                </Outcome>
                            )}
                            {editMsg && <Outcome tone={editMsg.tone} title={editMsg.title} why={editMsg.why} />}

                            <p className="pt-1 text-eyebrow text-ink-soft dark:text-slate-400">{existing ? c.preview : c.previewNew}</p>
                            {preview.length === 0 ? (
                                <Outcome tone="ok" title={c.clean} why={c.cleanWhy} />
                            ) : (
                                preview.map((w) => <Outcome key={w.key} tone={w.serious ? 'error' : 'warn'} title={w.text} why={w.why} />)
                            )}
                            {holidayOff && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setHolidayOff(false);
                                        setDontShow(false);
                                        setEditMsg({ tone: 'info', title: t('holiday.resetDone'), why: c.resetWhy });
                                    }}
                                    className={`rounded-lg text-left text-caption font-semibold text-emerald-700 underline underline-offset-2 dark:text-emerald-300 ${FOCUS}`}
                                >
                                    {t('holiday.resetWarnings')}
                                </button>
                            )}
                        </>
                    )}
                </Panel>

                {/* THE WEEK'S WARNINGS, each with its rule */}
                <Panel title={fill(c.allTitle, { count: all.length })}>
                    <p className="text-caption text-pretty text-ink-soft dark:text-slate-400">{t('labour.summaryHint')}</p>
                    {all.length === 0 ? (
                        <Outcome tone="ok" title={c.allClean} why={c.allCleanWhy} />
                    ) : (
                        <ul className="space-y-1.5">
                            {all.map((w) => {
                                const body = (
                                    <>
                                        <span className={`mt-1 size-2 shrink-0 rounded-full ${w.serious ? 'bg-rose-500' : 'bg-amber-500'}`} aria-hidden="true" />
                                        <span className="min-w-0 space-y-0.5">
                                            <span className="block text-caption font-semibold break-words text-ink-soft dark:text-slate-400">{w.who}</span>
                                            <span className="block text-meta font-semibold break-words text-ink dark:text-white">{w.text}</span>
                                            <span className="block text-caption text-pretty text-ink-soft dark:text-slate-300">{w.why}</span>
                                        </span>
                                    </>
                                );
                                const box = 'flex w-full items-start gap-2 rounded-lg bg-white/60 px-2.5 py-2 text-left ring-1 ring-ink/5 dark:bg-white/4 dark:ring-white/6';
                                return (
                                    <li key={w.key}>
                                        {w.target ? (
                                            <button type="button" onClick={() => select(w.target!)} className={`${box} transition-colors hover:bg-emerald-500/10 ${FOCUS}`}>
                                                {body}
                                            </button>
                                        ) : (
                                            <div className={box}>{body}</div>
                                        )}
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                </Panel>
            </div>
        </div>
    );
}
