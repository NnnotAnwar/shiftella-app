import { useState } from 'react';
import { AppleLogoIcon, ArrowsClockwiseIcon, CalendarBlankIcon, CalendarPlusIcon, CopyIcon, GoogleLogoIcon } from '@phosphor-icons/react';
import type { Language } from '@shared/i18n/translations';
import { usePreferences } from '@shared/preferences/PreferencesContext';
import { copyText } from '@shared/utils/clipboard';
import { calendarLinks } from '@features/settings/calendar/calendarLinks';
import { buildCalendar, type FeedLanguage, type FeedShift, type FeedTimeOff } from '../../../../supabase/functions/calendar-feed/ics.ts';
import { Action, FOCUS, Outcome, Panel, type Tone } from './kit';

/**
 * --- PLAYGROUND: shifts in your calendar (article calendar-feed) ---
 * Settings → Calendar (the same card as the app: add, copy, Google, Apple /
 * Outlook, create new link), a sample rota the manager changes, and the
 * phone calendar that only sees those changes when it refreshes. The feed is
 * built by the Edge Function's own pure builder (calendar-feed/ics.ts) and
 * read back like a calendar app would: published shifts + approved time off,
 * stable UIDs so a change updates the same event, removed rows disappear.
 * The link is an obviously fake sample (example.com, SAMPLE token).
 */

const SAMPLE_BASE = 'https://example.com';
const sampleToken = (n: number) => `SAMPLE-${String(n).padStart(4, '0')}`;
const TZ = 'Europe/Prague';
const LOCALE: Record<Language, string> = { cs: 'cs-CZ', en: 'en-GB', sk: 'sk-SK', uk: 'uk-UA' };
/** January 2027 is CET (UTC+1): local hh:mm → ISO instant. */
const at = (day: number, hh: number, mm = 0) => new Date(Date.UTC(2027, 0, day, hh - 1, mm)).toISOString();
const MADE = '2026-12-28T10:00:00Z';
const NOW = '2027-01-04T09:15:00Z';

type ShiftId = 'mon' | 'wed' | 'thu' | 'sat';
interface RotaShift extends FeedShift {
    id: ShiftId;
    published: boolean;
    removed: boolean;
}
const INITIAL_SHIFTS: RotaShift[] = [
    { id: 'mon', starts_at: at(4, 8), ends_at: at(4, 16), all_day: false, note: null, location_name: 'Karlín', updated_at: MADE, created_at: MADE, published: true, removed: false },
    { id: 'wed', starts_at: at(6, 12), ends_at: at(6, 20), all_day: false, note: null, location_name: 'Karlín', updated_at: MADE, created_at: MADE, published: true, removed: false },
    { id: 'thu', starts_at: at(7, 8), ends_at: at(7, 16), all_day: false, note: null, location_name: 'Karlín', updated_at: MADE, created_at: MADE, published: false, removed: false },
    { id: 'sat', starts_at: at(9, 9), ends_at: at(9, 15), all_day: false, note: null, location_name: 'Karlín', updated_at: MADE, created_at: MADE, published: true, removed: false },
];
const INITIAL_LEAVE: FeedTimeOff & { approved: boolean } = { id: 'fri', kind: 'vacation', starts_on: '2027-01-08', ends_on: '2027-01-08', created_at: null, approved: false };

type Step = 'publish' | 'change' | 'remove' | 'approve';

interface CalEvent {
    uid: string;
    stamp: string;
    start: string; // 20270104T070000Z or 20270108
    end: string;
    summary: string;
    location: string;
    free: boolean;
}

/** Read events back from the ICS text, the way a calendar app does (unfold, split, unescape). */
function parseIcs(ics: string): CalEvent[] {
    const lines = ics.replace(/\r\n /g, '').split('\r\n');
    const out: CalEvent[] = [];
    let cur: Partial<CalEvent> | null = null;
    const unescape = (v: string) => v.replace(/\\n/g, '\n').replace(/\\([,;\\])/g, '$1');
    for (const line of lines) {
        if (line === 'BEGIN:VEVENT') cur = { location: '', free: false };
        else if (line === 'END:VEVENT' && cur) {
            out.push(cur as CalEvent);
            cur = null;
        } else if (cur) {
            const i = line.indexOf(':');
            const key = line.slice(0, i).split(';')[0];
            const value = line.slice(i + 1);
            if (key === 'UID') cur.uid = value;
            if (key === 'DTSTAMP') cur.stamp = value;
            if (key === 'DTSTART') cur.start = value;
            if (key === 'DTEND') cur.end = value;
            if (key === 'SUMMARY') cur.summary = unescape(value);
            if (key === 'LOCATION') cur.location = unescape(value);
            if (key === 'TRANSP') cur.free = value === 'TRANSPARENT';
        }
    }
    return out.sort((a, b) => a.start.slice(0, 8).localeCompare(b.start.slice(0, 8)) || a.start.localeCompare(b.start));
}
const toDate = (v: string) =>
    v.length === 8
        ? new Date(`${v.slice(0, 4)}-${v.slice(4, 6)}-${v.slice(6, 8)}T12:00:00Z`)
        : new Date(`${v.slice(0, 4)}-${v.slice(4, 6)}-${v.slice(6, 8)}T${v.slice(9, 11)}:${v.slice(11, 13)}:${v.slice(13, 15)}Z`);

interface Copy {
    owner: string;
    sampleNote: string;
    rota: string;
    status: { published: string; draft: string; removed: string; pending: string; approved: string };
    leave: string;
    steps: Record<Step, string>;
    calendar: string;
    refresh: string;
    notSubscribed: string;
    empty: string;
    allDay: string;
    free: string;
    tagNew: string;
    tagChanged: string;
    showIcs: string;
    windowNote: string;
    created: string;
    createdWhy: string;
    copiedWhy: string;
    copyFailed: string;
    subscribed: string;
    subscribedWhy: string;
    resubWhy: string;
    refreshed: string;
    added: string;
    changed: string;
    removedLine: string;
    noChanges: string;
    deadTitle: string;
    deadWhy: string;
    saved: string;
    stepWhy: Record<Step, string>;
    waitRefresh: string;
    resetWhy: string;
    resetCancelled: string;
}

const COPY: Record<Language, Copy> = {
    cs: {
        owner: 'Eva Dvořáková',
        sampleNote: 'Ukázkový odkaz — skutečný kalendář ho neotevře.',
        rota: 'Rozpis · co dělá vedoucí',
        status: { published: 'zveřejněno', draft: 'koncept', removed: 'odebráno', pending: 'čeká', approved: 'schváleno' },
        leave: 'Dovolená',
        steps: { publish: 'Zveřejnit čtvrtek', change: 'Posunout středu na 14:00–22:00', remove: 'Odebrat sobotu', approve: 'Schválit páteční volno' },
        calendar: 'Kalendář v telefonu',
        refresh: 'Obnovit teď',
        notSubscribed: 'Zatím žádný kalendář — nahoře klepněte na Google nebo Apple / Outlook.',
        empty: 'Zatím žádné události.',
        allDay: 'celý den',
        free: 'volno',
        tagNew: 'nové',
        tagChanged: 'změněno',
        showIcs: 'Ukázat soubor kalendáře (.ics)',
        windowNote: 'Odkaz obsahuje posledních 30 dní a příštích 180 dní.',
        created: 'Odkaz je připravený',
        createdWhy: 'Je to tajná adresa vašich zveřejněných směn a schváleného volna. Kalendář se přes ni nepřihlašuje, proto ji nikomu nedávejte.',
        copiedWhy: 'Tohle je jen ukázkový odkaz, skutečný kalendář ho neotevře. Ten pravý najdete v aplikaci.',
        copyFailed: 'Kopírování se nepovedlo — odkaz můžete označit a zkopírovat ručně.',
        subscribed: '{app}: kalendář přidán',
        subscribedWhy: 'Kalendář si stáhl {n} událostí. Koncepty a neschválené volno v něm nejsou — jen zveřejněné směny a schválené volno.',
        resubWhy: 'Starý odběr v kalendáři smažte, ať nevidíte směny dvakrát.',
        refreshed: 'Kalendář se obnovil',
        added: 'Nové: {n}.',
        changed: 'Změněné: {n} — stejná událost se upravila, nepřibyla druhá.',
        removedLine: 'Zmizelé: {n} — v odkazu už nejsou, tak je kalendář smazal.',
        noChanges: 'Od posledního obnovení se nic nezměnilo.',
        deadTitle: 'Starý odkaz už nefunguje',
        deadWhy: 'Vytvořili jste nový odkaz, takže starý hlásí „nenalezeno“. Kalendář si nechá poslední kopii a přestane se aktualizovat — přidejte nový odkaz.',
        saved: 'Uloženo v rozpisu',
        stepWhy: {
            publish: 'Do kalendáře jdou jen zveřejněné směny.',
            change: 'Směna si drží své ID, takže kalendář upraví stejnou událost místo přidání nové.',
            remove: 'Z odkazu zmizí, takže ji kalendář při dalším obnovení smaže.',
            approve: 'Schválené volno se ukáže jako celodenní událost označená jako volno.',
        },
        waitRefresh: 'Kalendáře si odkaz stahují jednou za pár hodin — klepněte na Obnovit teď.',
        resetWhy: 'Starý odkaz přestal fungovat. Kalendář, který ho používá, se už neaktualizuje, dokud nepřidáte nový.',
        resetCancelled: 'Odkaz zůstává stejný.',
    },
    en: {
        owner: 'Eva Dvořáková',
        sampleNote: 'Sample link — a real calendar can’t open it.',
        rota: 'Rota · what the manager does',
        status: { published: 'published', draft: 'draft', removed: 'removed', pending: 'pending', approved: 'approved' },
        leave: 'Vacation',
        steps: { publish: 'Publish Thursday', change: 'Move Wednesday to 14:00–22:00', remove: 'Remove Saturday', approve: 'Approve Friday’s time off' },
        calendar: 'Phone calendar',
        refresh: 'Refresh now',
        notSubscribed: 'No calendar yet — tap Google or Apple / Outlook above.',
        empty: 'No events yet.',
        allDay: 'all day',
        free: 'free',
        tagNew: 'new',
        tagChanged: 'updated',
        showIcs: 'Show the calendar file (.ics)',
        windowNote: 'The link covers the last 30 days and the next 180 days.',
        created: 'Your link is ready',
        createdWhy: 'It’s a secret address for your published shifts and approved time off. Calendars don’t sign in with it, so keep it to yourself.',
        copiedWhy: 'This is only a sample link — a real calendar can’t open it. Your real one is in the app.',
        copyFailed: 'Copying didn’t work — select the link and copy it by hand.',
        subscribed: '{app}: calendar added',
        subscribedWhy: 'The calendar downloaded {n} events. Drafts and pending time off aren’t in it — only published shifts and approved time off.',
        resubWhy: 'Remove the old subscription from your calendar so you don’t see shifts twice.',
        refreshed: 'The calendar refreshed',
        added: 'New: {n}.',
        changed: 'Updated: {n} — the same event changed, no second one appeared.',
        removedLine: 'Gone: {n} — no longer in the link, so the calendar deleted them.',
        noChanges: 'Nothing changed since the last refresh.',
        deadTitle: 'The old link no longer works',
        deadWhy: 'You created a new link, so the old one answers “not found”. The calendar keeps its last copy and stops updating — add the new link.',
        saved: 'Saved in the rota',
        stepWhy: {
            publish: 'Only published shifts go into the calendar.',
            change: 'The shift keeps its ID, so the calendar updates the same event instead of adding a new one.',
            remove: 'It drops out of the link, so the calendar deletes it at the next refresh.',
            approve: 'Approved time off shows as an all-day event marked free.',
        },
        waitRefresh: 'Calendars fetch the link every few hours — tap Refresh now.',
        resetWhy: 'The old link stopped working. A calendar using it no longer updates until you add the new one.',
        resetCancelled: 'The link stays the same.',
    },
    sk: {
        owner: 'Eva Dvořáková',
        sampleNote: 'Ukážkový odkaz — skutočný kalendár ho neotvorí.',
        rota: 'Rozpis · čo robí vedúci',
        status: { published: 'zverejnené', draft: 'koncept', removed: 'odobraté', pending: 'čaká', approved: 'schválené' },
        leave: 'Dovolenka',
        steps: { publish: 'Zverejniť štvrtok', change: 'Posunúť stredu na 14:00–22:00', remove: 'Odobrať sobotu', approve: 'Schváliť piatkové voľno' },
        calendar: 'Kalendár v telefóne',
        refresh: 'Obnoviť teraz',
        notSubscribed: 'Zatiaľ žiadny kalendár — hore ťuknite na Google alebo Apple / Outlook.',
        empty: 'Zatiaľ žiadne udalosti.',
        allDay: 'celý deň',
        free: 'voľno',
        tagNew: 'nové',
        tagChanged: 'zmenené',
        showIcs: 'Ukázať súbor kalendára (.ics)',
        windowNote: 'Odkaz obsahuje posledných 30 dní a najbližších 180 dní.',
        created: 'Odkaz je pripravený',
        createdWhy: 'Je to tajná adresa vašich zverejnených zmien a schváleného voľna. Kalendár sa cez ňu neprihlasuje, preto ju nikomu nedávajte.',
        copiedWhy: 'Toto je len ukážkový odkaz, skutočný kalendár ho neotvorí. Ten pravý nájdete v aplikácii.',
        copyFailed: 'Kopírovanie sa nepodarilo — odkaz môžete označiť a skopírovať ručne.',
        subscribed: '{app}: kalendár pridaný',
        subscribedWhy: 'Kalendár si stiahol {n} udalostí. Koncepty a neschválené voľno v ňom nie sú — len zverejnené zmeny a schválené voľno.',
        resubWhy: 'Starý odber v kalendári zmažte, nech nevidíte zmeny dvakrát.',
        refreshed: 'Kalendár sa obnovil',
        added: 'Nové: {n}.',
        changed: 'Zmenené: {n} — upravila sa tá istá udalosť, nepribudla druhá.',
        removedLine: 'Zmiznuté: {n} — v odkaze už nie sú, tak ich kalendár zmazal.',
        noChanges: 'Od posledného obnovenia sa nič nezmenilo.',
        deadTitle: 'Starý odkaz už nefunguje',
        deadWhy: 'Vytvorili ste nový odkaz, takže starý hlási „nenájdené“. Kalendár si nechá poslednú kópiu a prestane sa aktualizovať — pridajte nový odkaz.',
        saved: 'Uložené v rozpise',
        stepWhy: {
            publish: 'Do kalendára idú len zverejnené zmeny.',
            change: 'Zmena si drží svoje ID, takže kalendár upraví tú istú udalosť namiesto pridania novej.',
            remove: 'Z odkazu zmizne, takže ju kalendár pri ďalšom obnovení zmaže.',
            approve: 'Schválené voľno sa ukáže ako celodenná udalosť označená ako voľno.',
        },
        waitRefresh: 'Kalendáre si odkaz sťahujú raz za pár hodín — ťuknite na Obnoviť teraz.',
        resetWhy: 'Starý odkaz prestal fungovať. Kalendár, ktorý ho používa, sa už neaktualizuje, kým nepridáte nový.',
        resetCancelled: 'Odkaz zostáva rovnaký.',
    },
    uk: {
        owner: 'Eva Dvořáková',
        sampleNote: 'Приклад посилання — справжній календар його не відкриє.',
        rota: 'Графік · що робить керівник',
        status: { published: 'опубліковано', draft: 'чернетка', removed: 'прибрано', pending: 'очікує', approved: 'схвалено' },
        leave: 'Відпустка',
        steps: { publish: 'Опублікувати четвер', change: 'Перенести середу на 14:00–22:00', remove: 'Прибрати суботу', approve: 'Схвалити відпустку в п’ятницю' },
        calendar: 'Календар у телефоні',
        refresh: 'Оновити зараз',
        notSubscribed: 'Календаря ще немає — натисніть угорі Google або Apple / Outlook.',
        empty: 'Подій поки немає.',
        allDay: 'увесь день',
        free: 'вільно',
        tagNew: 'нове',
        tagChanged: 'змінено',
        showIcs: 'Показати файл календаря (.ics)',
        windowNote: 'Посилання охоплює останні 30 днів і наступні 180 днів.',
        created: 'Посилання готове',
        createdWhy: 'Це секретна адреса ваших опублікованих змін і схвалених відпусток. Календар не входить через неї в акаунт, тож нікому її не давайте.',
        copiedWhy: 'Це лише приклад посилання — справжній календар його не відкриє. Справжнє є в застосунку.',
        copyFailed: 'Скопіювати не вдалося — виділіть посилання і скопіюйте вручну.',
        subscribed: '{app}: календар додано',
        subscribedWhy: 'Календар завантажив подій: {n}. Чернеток і несхвалених відпусток там немає — лише опубліковані зміни та схвалені відпустки.',
        resubWhy: 'Видаліть стару підписку в календарі, щоб не бачити зміни двічі.',
        refreshed: 'Календар оновився',
        added: 'Нові: {n}.',
        changed: 'Змінені: {n} — оновилася та сама подія, друга не з’явилася.',
        removedLine: 'Зниклі: {n} — їх більше немає в посиланні, тож календар їх видалив.',
        noChanges: 'Після останнього оновлення нічого не змінилося.',
        deadTitle: 'Старе посилання більше не працює',
        deadWhy: 'Ви створили нове посилання, тож старе відповідає «не знайдено». Календар залишить останню копію й перестане оновлюватися — додайте нове посилання.',
        saved: 'Збережено в графіку',
        stepWhy: {
            publish: 'У календар потрапляють лише опубліковані зміни.',
            change: 'Зміна зберігає свій ID, тож календар оновлює ту саму подію, а не додає нову.',
            remove: 'Вона зникає з посилання, тож календар видалить її під час наступного оновлення.',
            approve: 'Схвалена відпустка з’являється як подія на весь день, позначена як вільний час.',
        },
        waitRefresh: 'Календарі завантажують посилання раз на кілька годин — натисніть «Оновити зараз».',
        resetWhy: 'Старе посилання перестало працювати. Календар, що його використовує, більше не оновлюється, доки ви не додасте нове.',
        resetCancelled: 'Посилання залишається тим самим.',
    },
};

const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k] ?? ''));

export default function CalendarFeedPlayground() {
    const { language, t } = usePreferences();
    const c = COPY[language];
    const [link, setLink] = useState(0); // 0 = no link yet; n = the n-th link
    const [confirmReset, setConfirmReset] = useState(false);
    const [shifts, setShifts] = useState<RotaShift[]>(INITIAL_SHIFTS);
    const [leave, setLeave] = useState(INITIAL_LEAVE);
    const [done, setDone] = useState<Step[]>([]);
    const [subscribedTo, setSubscribedTo] = useState(0); // which link the calendar uses
    const [events, setEvents] = useState<CalEvent[] | null>(null);
    const [prev, setPrev] = useState<CalEvent[] | null>(null);
    const [result, setResult] = useState<{ where: 'card' | 'rota' | 'cal'; tone: Tone; title: string; why: string } | null>(null);

    // The Edge Function serves cs to Czech and Slovak users, en to everyone else.
    const feedLang: FeedLanguage = language === 'cs' || language === 'sk' ? 'cs' : 'en';
    const ics = buildCalendar({
        language: feedLang,
        shifts: shifts.filter((s) => s.published && !s.removed),
        timeOff: leave.approved ? [leave] : [],
    });
    const url = link ? calendarLinks(SAMPLE_BASE, sampleToken(link)).https : '';
    const say = (where: 'card' | 'rota' | 'cal', tone: Tone, title: string, why: string) => setResult({ where, tone, title, why });

    const dayFmt = new Intl.DateTimeFormat(LOCALE[language], { timeZone: TZ, weekday: 'short', day: 'numeric', month: language === 'en' ? 'short' : 'numeric' });
    const timeFmt = new Intl.DateTimeFormat(LOCALE[language], { timeZone: TZ, hour: 'numeric', minute: '2-digit', hourCycle: 'h23' });
    const rotaWhen = (s: RotaShift) => `${dayFmt.format(new Date(s.starts_at))} · ${timeFmt.format(new Date(s.starts_at))}–${timeFmt.format(new Date(s.ends_at))}`;

    const add = () => {
        setLink(1);
        say('card', 'ok', c.created, c.createdWhy);
    };
    const copy = async () => {
        const ok = await copyText(url);
        say('card', ok ? 'ok' : 'warn', ok ? t('cal.copied') : t('cal.error'), ok ? c.copiedWhy : c.copyFailed);
    };
    const subscribe = (app: string) => {
        const again = subscribedTo !== 0 && subscribedTo !== link;
        const now = parseIcs(ics);
        setSubscribedTo(link);
        setPrev(null);
        setEvents(now);
        say('card', 'ok', fill(c.subscribed, { app }), `${fill(c.subscribedWhy, { n: now.length })}${again ? ` ${c.resubWhy}` : ''}`);
    };
    const reset = () => {
        setConfirmReset(false);
        setLink((n) => n + 1);
        say('card', 'warn', t('cal.resetDone'), c.resetWhy);
    };

    const refresh = () => {
        if (!subscribedTo || !events) return say('cal', 'info', c.refresh, c.notSubscribed);
        if (subscribedTo !== link) return say('cal', 'error', c.deadTitle, c.deadWhy);
        const now = parseIcs(ics);
        const before = new Map(events.map((e) => [e.uid, e]));
        const added = now.filter((e) => !before.has(e.uid)).length;
        const changed = now.filter((e) => before.has(e.uid) && before.get(e.uid)!.stamp !== e.stamp).length;
        const gone = events.filter((e) => !now.some((x) => x.uid === e.uid)).length;
        setPrev(events);
        setEvents(now);
        const parts = [added && fill(c.added, { n: added }), changed && fill(c.changed, { n: changed }), gone && fill(c.removedLine, { n: gone })].filter(Boolean);
        say('cal', parts.length ? 'ok' : 'info', c.refreshed, parts.length ? parts.join(' ') : c.noChanges);
    };

    const step = (s: Step) => {
        setDone((d) => [...d, s]);
        if (s === 'publish') setShifts((list) => list.map((x) => (x.id === 'thu' ? { ...x, published: true, updated_at: NOW } : x)));
        if (s === 'change') setShifts((list) => list.map((x) => (x.id === 'wed' ? { ...x, starts_at: at(6, 14), ends_at: at(6, 22), updated_at: NOW } : x)));
        if (s === 'remove') setShifts((list) => list.map((x) => (x.id === 'sat' ? { ...x, removed: true } : x)));
        if (s === 'approve') setLeave((l) => ({ ...l, approved: true, created_at: NOW }));
        say('rota', 'ok', `${c.saved}: ${c.steps[s]}`, `${c.stepWhy[s]} ${subscribedTo ? c.waitRefresh : ''}`.trim());
    };

    const tag = (e: CalEvent) => {
        if (!prev) return null;
        const old = prev.find((x) => x.uid === e.uid);
        if (!old) return c.tagNew;
        return old.stamp !== e.stamp ? c.tagChanged : null;
    };
    const days = events ? [...new Set(events.map((e) => e.start.slice(0, 8)))] : [];
    const outcome = (where: 'card' | 'rota' | 'cal') => result?.where === where && <Outcome tone={result.tone} title={result.title} why={result.why} />;
    const chip = (text: string, tone: 'ok' | 'muted' | 'warn') => (
        <span
            className={`shrink-0 rounded-full px-1.5 py-px text-caption font-semibold ${
                tone === 'ok' ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-200' : tone === 'warn' ? 'bg-amber-500/15 text-amber-800 dark:text-amber-200' : 'bg-ink/6 text-ink-soft dark:bg-white/8 dark:text-slate-300'
            }`}
        >
            {text}
        </span>
    );

    return (
        <div className="grid gap-3 @2xl:grid-cols-2">
            {/* THE APP'S CARD: Settings → Calendar */}
            <Panel title={`${t('nav.settings')} · ${t('cal.title')} · ${c.owner}`}>
                {!link ? (
                    <button
                        type="button"
                        onClick={add}
                        className={`flex w-full items-center gap-3 rounded-xl bg-white/70 px-3 py-2.5 text-left ring-1 ring-ink/5 transition-colors hover:bg-white dark:bg-white/5 dark:ring-white/6 dark:hover:bg-white/8 ${FOCUS}`}
                    >
                        <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
                            <CalendarPlusIcon weight="bold" aria-hidden="true" className="size-4" />
                        </span>
                        <span className="min-w-0 flex-1">
                            <span className="block text-meta font-semibold text-ink dark:text-white">{t('cal.add')}</span>
                            <span className="block text-caption text-pretty text-ink-soft dark:text-slate-400">{t('cal.addHint')}</span>
                        </span>
                    </button>
                ) : (
                    <div className="space-y-2.5">
                        <p className="text-caption text-pretty text-ink-soft dark:text-slate-400">{t('cal.addHint')}</p>
                        <input
                            readOnly
                            value={url}
                            aria-label={t('cal.add')}
                            onFocus={(e) => e.currentTarget.select()}
                            className="h-9 w-full min-w-0 rounded-xl border border-ink/10 bg-white/70 px-3 font-mono text-caption text-ink outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 dark:border-white/10 dark:bg-white/5 dark:text-white"
                        />
                        <p className="text-caption text-ink-soft dark:text-slate-400">{c.sampleNote}</p>
                        <div className="flex flex-wrap gap-1.5">
                            <Action quiet icon={CopyIcon} onClick={() => void copy()}>
                                {t('cal.copy')}
                            </Action>
                            <Action quiet icon={GoogleLogoIcon} onClick={() => subscribe(t('cal.google'))}>
                                {t('cal.google')}
                            </Action>
                            <Action quiet icon={AppleLogoIcon} onClick={() => subscribe(t('cal.apple'))}>
                                {t('cal.apple')}
                            </Action>
                        </div>
                        <p className="text-caption text-pretty text-ink-soft dark:text-slate-400">{t('cal.help')}</p>
                        <p className="text-caption text-pretty text-amber-700 dark:text-amber-400">{t('cal.private')}</p>
                        {confirmReset ? (
                            <div role="alertdialog" aria-label={t('cal.reset')} className="space-y-2 rounded-xl bg-amber-500/10 p-2.5 ring-1 ring-amber-500/30">
                                <p className="text-caption text-pretty text-ink dark:text-slate-200">{t('cal.resetConfirm')}</p>
                                <div className="flex flex-wrap gap-1.5">
                                    <Action icon={ArrowsClockwiseIcon} onClick={reset}>
                                        {t('cal.reset')}
                                    </Action>
                                    <Action
                                        quiet
                                        onClick={() => {
                                            setConfirmReset(false);
                                            say('card', 'info', t('common.cancel'), c.resetCancelled);
                                        }}
                                    >
                                        {t('common.cancel')}
                                    </Action>
                                </div>
                            </div>
                        ) : (
                            <Action quiet icon={ArrowsClockwiseIcon} onClick={() => setConfirmReset(true)}>
                                {t('cal.reset')}
                            </Action>
                        )}
                    </div>
                )}
                {outcome('card')}
            </Panel>

            {/* THE ROTA: what the manager changes */}
            <Panel title={c.rota}>
                <ul className="space-y-1.5">
                    {shifts.map((s) => (
                        <li key={s.id} className="flex flex-wrap items-center gap-x-2 gap-y-0.5 rounded-lg bg-white/70 px-2.5 py-1.5 ring-1 ring-ink/5 dark:bg-white/5 dark:ring-white/6">
                            <span className={`min-w-0 flex-1 text-meta font-semibold text-ink tabular-nums dark:text-white ${s.removed ? 'line-through opacity-50' : ''}`}>
                                {rotaWhen(s)} · {s.location_name}
                            </span>
                            {chip(s.removed ? c.status.removed : s.published ? c.status.published : c.status.draft, s.removed ? 'muted' : s.published ? 'ok' : 'warn')}
                        </li>
                    ))}
                    <li className="flex flex-wrap items-center gap-x-2 gap-y-0.5 rounded-lg bg-white/70 px-2.5 py-1.5 ring-1 ring-ink/5 dark:bg-white/5 dark:ring-white/6">
                        <span className="min-w-0 flex-1 text-meta font-semibold text-ink dark:text-white">
                            {dayFmt.format(new Date(`${leave.starts_on}T12:00:00Z`))} · {c.leave}
                        </span>
                        {chip(leave.approved ? c.status.approved : c.status.pending, leave.approved ? 'ok' : 'warn')}
                    </li>
                </ul>
                <div className="flex flex-wrap gap-1.5">
                    {(['publish', 'change', 'remove', 'approve'] as Step[]).map((s) => (
                        <Action key={s} quiet disabled={done.includes(s)} onClick={() => step(s)}>
                            {c.steps[s]}
                        </Action>
                    ))}
                </div>
                {outcome('rota')}
            </Panel>

            {/* THE PHONE CALENDAR: sees the feed only when it refreshes */}
            <Panel title={c.calendar} className="@2xl:col-span-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="flex min-w-0 items-center gap-1.5 text-meta font-semibold text-ink dark:text-white">
                        <CalendarBlankIcon weight="bold" aria-hidden="true" className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                        {/X-WR-CALNAME:(.*)/.exec(ics)?.[1] ?? 'Shiftella'}
                    </p>
                    <Action quiet icon={ArrowsClockwiseIcon} onClick={refresh}>
                        {c.refresh}
                    </Action>
                </div>
                {outcome('cal')}
                <div className="grid gap-3 @2xl:grid-cols-2">
                    {!events ? (
                        <p className="text-caption text-ink-soft dark:text-slate-400">{c.notSubscribed}</p>
                    ) : events.length === 0 ? (
                        <p className="text-caption text-ink-soft dark:text-slate-400">{c.empty}</p>
                    ) : (
                        <div className="space-y-2">
                            {days.map((d) => (
                                <div key={d} className="space-y-1">
                                    <p className="text-caption font-semibold text-ink-soft dark:text-slate-400">{dayFmt.format(toDate(d))}</p>
                                    {events
                                        .filter((e) => e.start.startsWith(d))
                                        .map((e) => {
                                            const allDay = e.start.length === 8;
                                            const label = tag(e);
                                            return (
                                                <div
                                                    key={e.uid}
                                                    className={`flex flex-wrap items-center gap-x-2 gap-y-0.5 rounded-lg border-l-4 px-2.5 py-1.5 ${
                                                        e.free ? 'border-dashed border-sky-400 bg-sky-500/8' : 'border-emerald-500 bg-emerald-500/8'
                                                    }`}
                                                >
                                                    <span className="text-caption text-ink-soft tabular-nums dark:text-slate-400">
                                                        {allDay ? `${c.allDay} · ${c.free}` : `${timeFmt.format(toDate(e.start))}–${timeFmt.format(toDate(e.end))}`}
                                                    </span>
                                                    <span className="min-w-0 flex-1 text-meta font-semibold break-words text-ink dark:text-white">{e.summary}</span>
                                                    {label && chip(label, label === c.tagNew ? 'ok' : 'warn')}
                                                </div>
                                            );
                                        })}
                                </div>
                            ))}
                        </div>
                    )}
                    <details className="min-w-0 rounded-lg bg-ink/4 px-2.5 py-1.5 dark:bg-white/4">
                        <summary className={`cursor-pointer rounded text-caption font-semibold text-ink-soft dark:text-slate-300 ${FOCUS}`}>{c.showIcs}</summary>
                        <pre className="mt-1.5 max-h-64 overflow-y-auto font-mono text-caption break-all whitespace-pre-wrap text-ink dark:text-slate-200">{ics.replace(/\r\n/g, '\n')}</pre>
                    </details>
                </div>
                <p className="text-caption text-ink-soft dark:text-slate-400">{c.windowNote}</p>
            </Panel>
        </div>
    );
}
