import { Fragment, useEffect, useRef, useState } from 'react';
import { TelegramLogoIcon } from '@phosphor-icons/react';
import type { Language } from '@shared/i18n/translations';
import { usePreferences } from '@shared/preferences/PreferencesContext';
import { Action, Choice, FOCUS, Outcome, Panel, Switch, type Tone } from './kit';

/**
 * --- PLAYGROUND: the Telegram bot (article telegram) ---
 * Settings → Telegram (connect, the bot's own switches, disconnect) next to a
 * simulated private chat with the bot. Replies are the bot's real copy and
 * layout, mirrored from supabase/functions/telegram-webhook/bot.ts (menu,
 * help, /shifts, /today, /hours, /news, /open, /requests, /brief, /language,
 * /stop) and _shared/brief.ts — that code is Deno-only, so it is copied, not
 * imported. Notification gating mirrors sendTelegramNotification (muted →
 * nothing; announcements → their switch; others → their category). Sample
 * data only; the bot has no clock-in/out and none is shown here.
 */

type Lang = Language;
type PersonId = 'eva' | 'tomas';
type Cat = 'shifts' | 'account' | 'requests' | 'announcements';
interface LinkPrefs {
    muted: boolean;
    shifts: boolean;
    account: boolean;
    requests: boolean;
    announcements: boolean;
}
const DEFAULT_LINK: LinkPrefs = { muted: false, shifts: true, account: true, requests: true, announcements: true };

// --- Time (Europe/Prague), as bot.ts formats it -------------------------------------
const TZ = 'Europe/Prague';
const LOCALE: Record<Lang, string> = { cs: 'cs-CZ', en: 'en-GB', sk: 'sk-SK', uk: 'uk-UA' };
/** December 2026 is CET (UTC+1): local hh:mm → ISO instant. */
const at = (day: number, hh: number, mm = 0) => new Date(Date.UTC(2026, 11, day, hh - 1, mm)).toISOString();
const TODAY = at(14, 9); // Monday 14 Dec 2026, 9:00
const fmtTime = (iso: string, lang: Lang) =>
    new Intl.DateTimeFormat(LOCALE[lang], { timeZone: TZ, hour: lang === 'cs' || lang === 'sk' ? 'numeric' : '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(iso));
const fmtDay = (iso: string, lang: Lang, withWeekday = true) =>
    new Intl.DateTimeFormat(LOCALE[lang], {
        timeZone: TZ,
        ...(withWeekday ? { weekday: 'short' as const } : {}),
        day: 'numeric',
        month: lang === 'en' ? 'short' : 'numeric',
    })
        .format(new Date(iso))
        .replace(/,/g, '');
const fmtMonth = (iso: string, lang: Lang) => new Intl.DateTimeFormat(LOCALE[lang], { timeZone: TZ, month: 'long', year: 'numeric' }).format(new Date(iso));
const fmtHours = (h: number, lang: Lang) => `${lang === 'en' ? String(h) : String(h).replace('.', ',')} ${lang === 'uk' ? 'год' : 'h'}`;
const range = (s: string, e: string, lang: Lang) => `${fmtTime(s, lang)}–${fmtTime(e, lang)}`;
const csPlural = (n: number, one: string, few: string, many: string) => (n === 1 ? one : n >= 2 && n <= 4 ? few : many);
const ukPlural = (n: number, one: string, few: string, many: string) => {
    const m10 = n % 10;
    const m100 = n % 100;
    if (m10 === 1 && m100 !== 11) return one;
    if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
    return many;
};
const shiftCount = (n: number, lang: Lang) =>
    lang === 'cs'
        ? `${n} ${csPlural(n, 'směna', 'směny', 'směn')}`
        : lang === 'sk'
          ? `${n} ${csPlural(n, 'zmena', 'zmeny', 'zmien')}`
          : lang === 'uk'
            ? `${n} ${ukPlural(n, 'зміна', 'зміни', 'змін')}`
            : `${n} shift${n === 1 ? '' : 's'}`;

// --- Sample café data ----------------------------------------------------------------
interface Shift {
    s: string;
    e: string;
    ok: boolean; // confirmed (✓) or not yet (○)
}
const PEOPLE: Record<PersonId, { name: string; first: string; handle: string; review: boolean; week0: Shift[]; week1: Shift[]; worked: [number, number]; planned: [number, number] }> = {
    eva: {
        name: 'Eva Dvořáková',
        first: 'Eva',
        handle: '@eva_dvorakova',
        review: false,
        week0: [
            { s: at(14, 8), e: at(14, 16), ok: true },
            { s: at(16, 12), e: at(16, 20), ok: true },
            { s: at(18, 8), e: at(18, 16), ok: false },
            { s: at(19, 9), e: at(19, 15), ok: false },
        ],
        week1: [
            { s: at(21, 8), e: at(21, 16), ok: false },
            { s: at(22, 8), e: at(22, 16), ok: false },
            { s: at(23, 12), e: at(23, 20), ok: false },
        ],
        worked: [52.5, 7],
        planned: [128, 16],
    },
    tomas: {
        name: 'Tomáš Král',
        first: 'Tomáš',
        handle: '@tomas_kral',
        review: true,
        week0: [
            { s: at(14, 7), e: at(14, 15), ok: true },
            { s: at(15, 7), e: at(15, 15), ok: true },
            { s: at(17, 7), e: at(17, 15), ok: false },
            { s: at(19, 9), e: at(19, 17), ok: false },
        ],
        week1: [
            { s: at(21, 7), e: at(21, 15), ok: false },
            { s: at(23, 7), e: at(23, 14), ok: false },
        ],
        worked: [60, 8],
        planned: [136, 17],
    },
};
const ON_TODAY = [
    { id: 'tomas', name: 'Tomáš Král', s: at(14, 7), e: at(14, 15) },
    { id: 'eva', name: 'Eva Dvořáková', s: at(14, 8), e: at(14, 16) },
    { id: 'klara', name: 'Klára Horáková', s: at(14, 12), e: at(14, 20) },
];
const OPEN_SHIFT = { s: at(19, 15), e: at(19, 21), loc: 'Karlín', role: 'Barista' };
const LOC = 'Karlín';

// --- The bot's copy (bot.ts S, brief.ts T, telegram.ts TG_TEXT) — only what the sample uses ---
interface Bot {
    menu: { shifts: string; today: string; hours: string; news: string; open: string; requests: string; help: string };
    languageButton: string;
    welcome: (name: string) => string;
    startUnlinked: string;
    notLinked: string;
    stopped: string;
    stopNotLinked: string;
    help: string;
    shiftsTitle: string;
    shiftsRange: (r: string) => string;
    nextWeek: string;
    thisWeek: string;
    confirmAll: string;
    confirmed: (n: number) => string;
    openApp: string;
    todayTitle: string;
    alsoOn: string;
    hoursTitle: (m: string) => string;
    worked: string;
    planned: string;
    breaksNote: string;
    newsTitle: string;
    news: { title: string; body: string; pinned: boolean; at: string }[];
    requestsTitle: (n: number) => string;
    approve: string;
    decline: string;
    approved: string;
    declined: string;
    cantReview: string;
    briefOnly: string;
    openTitle: string;
    noOpen: string;
    noRequests: string;
    openCount: (n: number) => string;
    busyNote: string;
    take: string;
    claimOk: string;
    languageTitle: string;
    languageSet: string;
    vacation: string;
    swap: string;
    brief: { title: string; on: string; away: string; until: string; requests: string };
    requestsButton: string;
    confirm: string;
    notif: { published: string; timeoff: string };
}

const HELP_LINES: Record<Lang, string[]> = {
    en: [
        '/shifts — your shifts for the next 7 days',
        '/today — today’s shift and who else is on',
        '/hours — hours worked this month',
        '/news — latest announcements',
        '/open — open shifts you can take',
        '/brief — today’s team brief (managers; also every morning at 7)',
        '/requests — requests waiting for your decision',
        '/language — change the bot’s language',
        '/stop — disconnect this chat',
        '',
        'Or just use the menu under the message box.',
    ],
    cs: [
        '/shifts — vaše směny na příštích 7 dní',
        '/today — dnešní směna a kdo je s vámi',
        '/hours — odpracované hodiny tento měsíc',
        '/news — nejnovější oznámení',
        '/open — volné směny, které si můžete vzít',
        '/brief — dnešní přehled týmu (vedoucí; také každé ráno v 7)',
        '/requests — žádosti, které čekají na vás',
        '/language — změnit jazyk bota',
        '/stop — odpojit tento chat',
        '',
        'Nebo prostě použijte menu pod polem pro zprávu.',
    ],
    sk: [
        '/shifts — vaše zmeny na najbližších 7 dní',
        '/today — dnešná zmena a kto je s vami',
        '/hours — odpracované hodiny tento mesiac',
        '/news — najnovšie oznámenia',
        '/open — voľné zmeny, ktoré si môžete vziať',
        '/brief — dnešný prehľad tímu (vedúci; aj každé ráno o 7)',
        '/requests — žiadosti, ktoré čakajú na vás',
        '/language — zmeniť jazyk bota',
        '/stop — odpojiť tento chat',
        '',
        'Alebo jednoducho použite menu pod poľom na správu.',
    ],
    uk: [
        '/shifts — ваші зміни на найближчі 7 днів',
        '/today — сьогоднішня зміна і хто ще працює',
        '/hours — відпрацьовані години цього місяця',
        '/news — останні оголошення',
        '/open — вільні зміни, які можна взяти',
        '/brief — зведення по команді на сьогодні (керівники; також щоранку о 7)',
        '/requests — запити, що чекають на ваше рішення',
        '/language — змінити мову бота',
        '/stop — від’єднати цей чат',
        '',
        'Або просто скористайтеся меню під полем для повідомлення.',
    ],
};

const BOT: Record<Lang, Bot> = {
    en: {
        menu: { shifts: '📅 Shifts', today: '📍 Today', hours: '⏱ Hours', news: '📣 News', open: '🙋 Open shifts', requests: '📥 Requests', help: '❓ Help' },
        languageButton: '🌐 Language',
        welcome: (n) => `Done${n ? `, ${n}` : ''}! This chat is now linked to Shiftella.\nYou’ll get your notifications here — and the menu below has everything else.`,
        startUnlinked: 'Hi! I’m the <b>Shiftella</b> bot — shift notifications, announcements and quick answers about your schedule.\n\nTo link this chat, open the app: <b>Settings → Notifications → Telegram → Connect</b>.',
        notLinked: 'This chat isn’t linked to a Shiftella account. Link it in the app: <b>Settings → Notifications → Telegram</b>.',
        stopped: 'Disconnected. I won’t send you anything more. You can link again from the app any time.',
        stopNotLinked: 'This chat isn’t linked — nothing to disconnect.',
        help: ['<b>Shiftella bot</b>', ...HELP_LINES.en].join('\n'),
        shiftsTitle: 'Your shifts · next 7 days',
        shiftsRange: (r) => `Your shifts · ${r}`,
        nextWeek: 'Next week ▶',
        thisWeek: 'This week',
        confirmAll: 'Confirm shifts',
        confirmed: (n) => (n === 0 ? 'Everything was already confirmed.' : `Confirmed ${n} shift${n === 1 ? '' : 's'}.`),
        openApp: 'Open app',
        todayTitle: 'Today',
        alsoOn: 'Also on',
        hoursTitle: (m) => `Hours · ${m}`,
        worked: 'Worked',
        planned: 'Planned',
        breaksNote: 'after mandatory breaks',
        newsTitle: 'Latest announcements',
        news: [
            { title: 'Opening hours over the holidays', body: 'On 24 Dec we close at 14:00; on 25–26 Dec we are closed. Thank you!', pinned: true, at: at(10, 10) },
            { title: 'New coffee grinder', body: 'The new grinder arrives on Wednesday. Short training at 15:00 at the bar.', pinned: false, at: at(7, 9) },
        ],
        requestsTitle: (n) => `${n} request${n === 1 ? '' : 's'} waiting for you`,
        approve: 'Approve',
        decline: 'Decline',
        approved: 'Approved',
        declined: 'Declined',
        cantReview: 'You don’t decide requests in your team.',
        briefOnly: 'The morning brief is for managers.',
        openTitle: 'Open shifts',
        noOpen: 'No open shifts right now.',
        noRequests: 'Nothing is waiting for your decision.',
        openCount: (n) => `🙋 Open shifts (${n})`,
        busyNote: 'you’re on a shift then',
        take: '🙋 I’ll take it',
        claimOk: '✓ It’s yours. Your manager will add it to the rota.',
        languageTitle: 'Bot language',
        languageSet: 'Done — I’ll speak English here now. Notifications in Telegram will be in English too.',
        vacation: 'Vacation',
        swap: 'Shift swap',
        brief: { title: 'Morning brief', on: 'On shift today', away: 'Away', until: 'until', requests: 'Requests waiting for you' },
        requestsButton: '📥 Requests',
        confirm: 'Confirm',
        notif: {
            published: '<b>Schedule published</b>\nKlára Horáková published your schedule — 4 shifts. Please confirm in the app that you have read it.',
            timeoff: '<b>Time-off request</b>\nJakub Marek requested vacation: 28 Dec – 30 Dec.',
        },
    },
    cs: {
        menu: { shifts: '📅 Směny', today: '📍 Dnes', hours: '⏱ Hodiny', news: '📣 Oznámení', open: '🙋 Volné směny', requests: '📥 Žádosti', help: '❓ Nápověda' },
        languageButton: '🌐 Jazyk',
        welcome: (n) => `Hotovo${n ? `, ${n}` : ''}! Tento chat je propojený se Shiftellou.\nOznámení vám budu posílat sem — a vše ostatní najdete v menu dole.`,
        startUnlinked: 'Ahoj! Jsem bot <b>Shiftella</b> — oznámení o směnách, novinky z týmu a rychlé odpovědi na váš rozpis.\n\nChat propojíte v aplikaci: <b>Nastavení → Oznámení → Telegram → Propojit</b>.',
        notLinked: 'Tento chat není propojený s účtem Shiftella. Propojíte ho v aplikaci: <b>Nastavení → Oznámení → Telegram</b>.',
        stopped: 'Odpojeno. Už vám nic posílat nebudu. Znovu propojit můžete kdykoli v aplikaci.',
        stopNotLinked: 'Tento chat není propojený — není co odpojit.',
        help: ['<b>Shiftella bot</b>', ...HELP_LINES.cs].join('\n'),
        shiftsTitle: 'Vaše směny · příštích 7 dní',
        shiftsRange: (r) => `Vaše směny · ${r}`,
        nextWeek: 'Další týden ▶',
        thisWeek: 'Tento týden',
        confirmAll: 'Potvrdit směny',
        confirmed: (n) => (n === 0 ? 'Vše už bylo potvrzené.' : `${csPlural(n, 'Potvrzena', 'Potvrzeny', 'Potvrzeno')} ${n} ${csPlural(n, 'směna', 'směny', 'směn')}.`),
        openApp: 'Otevřít aplikaci',
        todayTitle: 'Dnes',
        alsoOn: 'S vámi',
        hoursTitle: (m) => `Hodiny · ${m}`,
        worked: 'Odpracováno',
        planned: 'Naplánováno',
        breaksNote: 'po povinných přestávkách',
        newsTitle: 'Nejnovější oznámení',
        news: [
            { title: 'Otevírací doba o svátcích', body: '24. 12. zavíráme ve 14:00, 25.–26. 12. máme zavřeno. Děkujeme!', pinned: true, at: at(10, 10) },
            { title: 'Nový mlýnek na kávu', body: 'Ve středu přivezou nový mlýnek. Krátké zaškolení v 15:00 u baru.', pinned: false, at: at(7, 9) },
        ],
        requestsTitle: (n) => `Na vaše rozhodnutí čeká ${n} ${csPlural(n, 'žádost', 'žádosti', 'žádostí')}`,
        approve: 'Schválit',
        decline: 'Zamítnout',
        approved: 'Schváleno',
        declined: 'Zamítnuto',
        cantReview: 'Žádosti ve vašem týmu neschvalujete.',
        briefOnly: 'Ranní přehled je pro vedoucí.',
        openTitle: 'Volné směny',
        noOpen: 'Teď nejsou žádné volné směny.',
        noRequests: 'Nic na vaše rozhodnutí nečeká.',
        openCount: (n) => `🙋 Volné směny (${n})`,
        busyNote: 'v tu dobu máte směnu',
        take: '🙋 Beru',
        claimOk: '✓ Je vaše. Vedoucí ji přidá do rozpisu.',
        languageTitle: 'Jazyk bota',
        languageSet: 'Hotovo — teď s vámi mluvím česky. Oznámení v Telegramu budou také česky.',
        vacation: 'Dovolená',
        swap: 'Výměna směny',
        brief: { title: 'Ranní přehled', on: 'Dnes ve směně', away: 'Nepřítomní', until: 'do', requests: 'Žádosti čekají na vás' },
        requestsButton: '📥 Žádosti',
        confirm: 'Potvrdit',
        notif: {
            published: '<b>Rozpis zveřejněn</b>\nKlára Horáková zveřejnil(a) váš rozpis — 4 směny. Potvrďte v aplikaci, že jste ho přečetl(a).',
            timeoff: '<b>Žádost o volno</b>\nJakub Marek žádá o dovolenou: 28. 12. – 30. 12.',
        },
    },
    sk: {
        menu: { shifts: '📅 Zmeny', today: '📍 Dnes', hours: '⏱ Hodiny', news: '📣 Oznámenia', open: '🙋 Voľné zmeny', requests: '📥 Žiadosti', help: '❓ Pomocník' },
        languageButton: '🌐 Jazyk',
        welcome: (n) => `Hotovo${n ? `, ${n}` : ''}! Tento chat je prepojený so Shiftellou.\nUpozornenia vám budem posielať sem — a všetko ostatné nájdete v menu dole.`,
        startUnlinked: 'Ahoj! Som bot <b>Shiftella</b> — upozornenia na zmeny, novinky z tímu a rýchle odpovede o vašom rozpise.\n\nChat prepojíte v aplikácii: <b>Nastavenia → Upozornenia → Telegram → Prepojiť</b>.',
        notLinked: 'Tento chat nie je prepojený s účtom Shiftella. Prepojíte ho v aplikácii: <b>Nastavenia → Upozornenia → Telegram</b>.',
        stopped: 'Odpojené. Už vám nič posielať nebudem. Znova prepojiť môžete kedykoľvek v aplikácii.',
        stopNotLinked: 'Tento chat nie je prepojený — nie je čo odpojiť.',
        help: ['<b>Shiftella bot</b>', ...HELP_LINES.sk].join('\n'),
        shiftsTitle: 'Vaše zmeny · najbližších 7 dní',
        shiftsRange: (r) => `Vaše zmeny · ${r}`,
        nextWeek: 'Ďalší týždeň ▶',
        thisWeek: 'Tento týždeň',
        confirmAll: 'Potvrdiť zmeny',
        confirmed: (n) => (n === 0 ? 'Všetko už bolo potvrdené.' : `${csPlural(n, 'Potvrdená', 'Potvrdené', 'Potvrdených')} ${n} ${csPlural(n, 'zmena', 'zmeny', 'zmien')}.`),
        openApp: 'Otvoriť aplikáciu',
        todayTitle: 'Dnes',
        alsoOn: 'S vami',
        hoursTitle: (m) => `Hodiny · ${m}`,
        worked: 'Odpracované',
        planned: 'Naplánované',
        breaksNote: 'po povinných prestávkach',
        newsTitle: 'Najnovšie oznámenia',
        news: [
            { title: 'Otváracie hodiny cez sviatky', body: '24. 12. zatvárame o 14:00, 25.–26. 12. máme zatvorené. Ďakujeme!', pinned: true, at: at(10, 10) },
            { title: 'Nový mlynček na kávu', body: 'V stredu privezú nový mlynček. Krátke zaškolenie o 15:00 pri bare.', pinned: false, at: at(7, 9) },
        ],
        requestsTitle: (n) => `Na vaše rozhodnutie ${csPlural(n, 'čaká', 'čakajú', 'čaká')} ${n} ${csPlural(n, 'žiadosť', 'žiadosti', 'žiadostí')}`,
        approve: 'Schváliť',
        decline: 'Zamietnuť',
        approved: 'Schválené',
        declined: 'Zamietnuté',
        cantReview: 'Žiadosti vo vašom tíme neschvaľujete.',
        briefOnly: 'Ranný prehľad je pre vedúcich.',
        openTitle: 'Voľné zmeny',
        noOpen: 'Teraz nie sú žiadne voľné zmeny.',
        noRequests: 'Nič na vaše rozhodnutie nečaká.',
        openCount: (n) => `🙋 Voľné zmeny (${n})`,
        busyNote: 'v tom čase máte zmenu',
        take: '🙋 Beriem',
        claimOk: '✓ Je vaša. Vedúci ju pridá do rozpisu.',
        languageTitle: 'Jazyk bota',
        languageSet: 'Hotovo — teraz s vami hovorím po slovensky. Upozornenia v Telegrame budú tiež po slovensky.',
        vacation: 'Dovolenka',
        swap: 'Výmena zmeny',
        brief: { title: 'Ranný prehľad', on: 'Dnes v zmene', away: 'Neprítomní', until: 'do', requests: 'Žiadosti čakajú na vás' },
        requestsButton: '📥 Žiadosti',
        confirm: 'Potvrdiť',
        notif: {
            published: '<b>Rozpis zverejnený</b>\nKlára Horáková zverejnil(a) váš rozpis — 4 zmeny. Potvrďte v aplikácii, že ste ho prečítali.',
            timeoff: '<b>Žiadosť o voľno</b>\nJakub Marek žiada o dovolenku: 28. 12. – 30. 12.',
        },
    },
    uk: {
        menu: { shifts: '📅 Зміни', today: '📍 Сьогодні', hours: '⏱ Години', news: '📣 Оголошення', open: '🙋 Вільні зміни', requests: '📥 Запити', help: '❓ Довідка' },
        languageButton: '🌐 Мова',
        welcome: (n) => `Готово${n ? `, ${n}` : ''}! Цей чат тепер пов’язаний із Shiftella.\nСповіщення надходитимуть сюди, а все інше — у меню нижче.`,
        startUnlinked: 'Привіт! Я бот <b>Shiftella</b> — сповіщення про зміни, новини команди та швидкі відповіді про ваш графік.\n\nЩоб пов’язати цей чат, відкрийте застосунок: <b>Налаштування → Сповіщення → Telegram → Під’єднати</b>.',
        notLinked: 'Цей чат не пов’язаний з обліковим записом Shiftella. Пов’яжіть його в застосунку: <b>Налаштування → Сповіщення → Telegram</b>.',
        stopped: 'Від’єднано. Більше нічого не надсилатиму. Пов’язати знову можна будь-коли в застосунку.',
        stopNotLinked: 'Цей чат не пов’язаний — нічого від’єднувати.',
        help: ['<b>Shiftella bot</b>', ...HELP_LINES.uk].join('\n'),
        shiftsTitle: 'Ваші зміни · найближчі 7 днів',
        shiftsRange: (r) => `Ваші зміни · ${r}`,
        nextWeek: 'Наступний тиждень ▶',
        thisWeek: 'Цей тиждень',
        confirmAll: 'Підтвердити зміни',
        confirmed: (n) => (n === 0 ? 'Усе вже було підтверджено.' : `Підтверджено ${n} ${ukPlural(n, 'зміну', 'зміни', 'змін')}.`),
        openApp: 'Відкрити застосунок',
        todayTitle: 'Сьогодні',
        alsoOn: 'Разом з вами',
        hoursTitle: (m) => `Години · ${m}`,
        worked: 'Відпрацьовано',
        planned: 'Заплановано',
        breaksNote: 'після обов’язкових перерв',
        newsTitle: 'Останні оголошення',
        news: [
            { title: 'Години роботи у свята', body: '24.12 зачиняємося о 14:00, 25–26.12 не працюємо. Дякуємо!', pinned: true, at: at(10, 10) },
            { title: 'Нова кавомолка', body: 'У середу привезуть нову кавомолку. Коротке навчання о 15:00 біля бару.', pinned: false, at: at(7, 9) },
        ],
        requestsTitle: (n) => `На ваше рішення ${ukPlural(n, 'чекає', 'чекають', 'чекають')} ${n} ${ukPlural(n, 'запит', 'запити', 'запитів')}`,
        approve: 'Схвалити',
        decline: 'Відхилити',
        approved: 'Схвалено',
        declined: 'Відхилено',
        cantReview: 'Ви не розглядаєте запити у своїй команді.',
        briefOnly: 'Ранкове зведення — для керівників.',
        openTitle: 'Вільні зміни',
        noOpen: 'Зараз вільних змін немає.',
        noRequests: 'На ваше рішення нічого не чекає.',
        openCount: (n) => `🙋 Вільні зміни (${n})`,
        busyNote: 'у цей час у вас зміна',
        take: '🙋 Беру',
        claimOk: '✓ Зміна ваша. Керівник додасть її в графік.',
        languageTitle: 'Мова бота',
        languageSet: 'Готово — тепер я розмовляю українською. Сповіщення в Telegram теж будуть українською.',
        vacation: 'Відпустка',
        swap: 'Обмін змінами',
        brief: { title: 'Ранкове зведення', on: 'Сьогодні на зміні', away: 'Відсутні', until: 'до', requests: 'Запити чекають на вас' },
        requestsButton: '📥 Запити',
        confirm: 'Підтвердити',
        notif: {
            published: '<b>Графік опубліковано</b>\nKlára Horáková опублікував(ла) ваш графік — 4 зміни. Підтвердьте в застосунку, що ви його прочитали.',
            timeoff: '<b>Запит на відсутність</b>\nJakub Marek просить відпустку: 28.12 – 30.12.',
        },
    },
};
const LANGUAGE_NAMES: Record<Lang, string> = { cs: '🇨🇿 Čeština', en: '🇬🇧 English', sk: '🇸🇰 Slovenčina', uk: '🇺🇦 Українська' };

// --- Formatting (bot.ts formatShifts / formatToday / formatHours / formatNews / formatRequest / formatOpenShift) ---
const shiftLine = (sh: Shift, lang: Lang) => `${sh.ok ? '✓' : '○'} <b>${fmtDay(sh.s, lang)}</b> · ${range(sh.s, sh.e, lang)} · ${LOC}`;

// --- The playground's own copy ---------------------------------------------------------
type CmdId = 'shifts' | 'today' | 'hours' | 'news' | 'open' | 'requests' | 'brief' | 'language' | 'help' | 'stop';
interface Copy {
    who: string;
    chat: string;
    sample: string;
    samples: { published: string; announcement: string; timeoff: string };
    tapStart: string;
    connectTitle: string;
    connectWhy: string;
    linkedWhy: string;
    cancelled: string;
    cancelledWhy: string;
    disconnectedWhy: string;
    stopWhy: string;
    openBotWhy: string;
    openAppWhy: string;
    notLinkedWhy: string;
    newChat: string;
    newChatWhy: string;
    cmd: Record<CmdId, string>;
    cmdNo: { requests: string; brief: string };
    sent: string;
    sentWhy: string;
    skipped: string;
    skippedMuted: string;
    skippedCat: string;
    ownSwitches: string;
    notLinkedNotif: string;
    claimWhy: string;
    busyWhy: string;
    decideWhy: string;
    confirmWhy: string;
    nextWeekWhy: string;
    langWhy: string;
    prefWhy: string;
    on: string;
    off: string;
}

const COPY: Record<Lang, Copy> = {
    cs: {
        who: 'Kdo propojuje?',
        chat: 'Chat s botem',
        sample: 'Zkušební upozornění',
        samples: { published: 'Zveřejněný rozpis', announcement: 'Oznámení', timeoff: 'Žádost o volno' },
        tapStart: 'Telegram otevřel bota — klepněte na Start:',
        connectTitle: 'Čeká se na Telegram',
        connectWhy: 'Aplikace vytvořila jednorázový kód (platí 10 minut) a otevřela s ním bota. Dokončete to klepnutím na Start v chatu.',
        linkedWhy: 'Start poslal kód botovi a ten propojil tento chat s účtem {name}. Zkuste menu pod chatem.',
        cancelled: 'Zrušeno',
        cancelledWhy: 'Nic se nepropojilo; nepoužitý kód sám vyprší.',
        disconnectedWhy: 'Propojení je pryč a bot už nic neposílá. Propojit znovu jde kdykoli.',
        stopWhy: '/stop v chatu udělá totéž co Odpojit v aplikaci.',
        openBotWhy: 'Ve skutečnosti se otevře chat s botem v Telegramu — tady ho máte vedle.',
        openAppWhy: 'Ve skutečném chatu tohle otevře Shiftellu.',
        notLinkedWhy: 'Bot odpovídá až po propojení chatu — nejdřív klepněte na Propojit v aplikaci.',
        newChat: 'Nový chat pro {name}',
        newChatWhy: 'Každý člověk propojuje svůj vlastní chat. {more}',
        cmd: {
            shifts: 'Příštích 7 dní: ✓ potvrzené, ○ ještě nepotvrzené. Šipkou listujete týdny dopředu.',
            today: 'Dnešní směna a kdo je s vámi.',
            hours: 'Odpracované hodiny tento měsíc po povinných přestávkách — stejně jako Moje hodiny v aplikaci.',
            news: 'Nejnovější oznámení, připnutá nahoře.',
            open: 'Volné směny jedním klepnutím. Když v tu dobu už pracujete, tlačítko chybí.',
            requests: 'Žádosti, které čekají na vás — schválíte je přímo tady.',
            brief: 'Vedoucím chodí tento přehled každé ráno v 7; příkaz ho ukáže hned.',
            language: 'Vyberte jazyk bota — upozornění v Telegramu se mu přizpůsobí.',
            help: 'Všechny příkazy. Menu pod polem pro zprávu umí totéž.',
            stop: '/stop v chatu udělá totéž co Odpojit v aplikaci.',
        },
        cmdNo: { requests: 'Žádosti tu vidí jen ten, kdo je schvaluje.', brief: 'Ranní přehled je jen pro vedoucí.' },
        sent: 'Posláno do Telegramu',
        sentWhy: 'Patří pod „{switch}“, který je zapnutý.',
        skipped: 'Do Telegramu nic nepřišlo',
        skippedMuted: 'Přepínač „{switch}“ je vypnutý, takže bot mlčí.',
        skippedCat: 'Přepínač „{switch}“ je vypnutý.',
        ownSwitches: 'Telegram má vlastní přepínače — nastavení push upozornění v telefonu ho neovlivní.',
        notLinkedNotif: 'Chat ještě není propojený, takže upozornění jde jen do aplikace.',
        claimWhy: 'Směna je zamluvená pro vás; vedoucí ji přidá do rozpisu.',
        busyWhy: 'V tu dobu už máte směnu, proto u ní tlačítko Beru chybí.',
        decideWhy: 'Rozhodnuto z Telegramu — žadatel dostane upozornění jako obvykle.',
        confirmWhy: 'Potvrzením dáte vedoucímu vědět, že jste rozpis četli.',
        nextWeekWhy: 'Šipkami jde listovat až 8 týdnů dopředu.',
        langWhy: 'Bot teď odpovídá v novém jazyce, i v menu a upozorněních.',
        prefWhy: 'Platí jen pro Telegram; ostatní upozornění v aplikaci se nemění.',
        on: 'zapnuto',
        off: 'vypnuto',
    },
    en: {
        who: 'Who is connecting?',
        chat: 'Chat with the bot',
        sample: 'Sample notification',
        samples: { published: 'Rota published', announcement: 'Announcement', timeoff: 'Time-off request' },
        tapStart: 'Telegram opened the bot — tap Start:',
        connectTitle: 'Waiting for Telegram',
        connectWhy: 'The app made a one-time code (valid for 10 minutes) and opened the bot with it. Finish by tapping Start in the chat.',
        linkedWhy: 'Start sent the code to the bot, which linked this chat to {name}’s account. Try the menu under the chat.',
        cancelled: 'Cancelled',
        cancelledWhy: 'Nothing was linked; the unused code simply expires.',
        disconnectedWhy: 'The link is gone and the bot sends nothing more. You can connect again any time.',
        stopWhy: '/stop in the chat does the same as Disconnect in the app.',
        openBotWhy: 'For real this opens the bot’s chat in Telegram — here it’s right next to you.',
        openAppWhy: 'In the real chat this opens Shiftella.',
        notLinkedWhy: 'The bot only answers once the chat is linked — tap Connect in the app first.',
        newChat: 'A new chat for {name}',
        newChatWhy: 'Everyone links their own chat. {more}',
        cmd: {
            shifts: 'The next 7 days: ✓ confirmed, ○ not confirmed yet. The arrow pages through the weeks ahead.',
            today: 'Today’s shift and who else is on.',
            hours: 'Hours worked this month after mandatory breaks — the same as My hours in the app.',
            news: 'The latest announcements, pinned ones first.',
            open: 'Open shifts in one tap. If you already work then, there’s no button.',
            requests: 'Requests waiting for you — approve or decline right here.',
            brief: 'Managers get this brief every morning at 7; the command shows it now.',
            language: 'Pick the bot’s language — Telegram notifications follow it.',
            help: 'Every command. The menu under the message box does the same.',
            stop: '/stop in the chat does the same as Disconnect in the app.',
        },
        cmdNo: { requests: 'Only people who decide requests see them here.', brief: 'The morning brief is only for managers.' },
        sent: 'Sent to Telegram',
        sentWhy: 'It belongs to “{switch}”, which is on.',
        skipped: 'Nothing arrived in Telegram',
        skippedMuted: '“{switch}” is off, so the bot stays quiet.',
        skippedCat: '“{switch}” is off.',
        ownSwitches: 'Telegram has its own switches — the push settings on the phone don’t affect it.',
        notLinkedNotif: 'The chat isn’t linked yet, so the notification goes to the app only.',
        claimWhy: 'The shift is reserved for you; your manager adds it to the rota.',
        busyWhy: 'You already work then, so there’s no “I’ll take it” button.',
        decideWhy: 'Decided from Telegram — the person gets notified as usual.',
        confirmWhy: 'Confirming lets your manager know you’ve read the rota.',
        nextWeekWhy: 'The arrows page up to 8 weeks ahead.',
        langWhy: 'The bot now answers in the new language — the menu and notifications too.',
        prefWhy: 'Applies to Telegram only; other notifications in the app don’t change.',
        on: 'on',
        off: 'off',
    },
    sk: {
        who: 'Kto prepája?',
        chat: 'Chat s botom',
        sample: 'Skúšobné upozornenie',
        samples: { published: 'Zverejnený rozpis', announcement: 'Oznam', timeoff: 'Žiadosť o voľno' },
        tapStart: 'Telegram otvoril bota — ťuknite na Start:',
        connectTitle: 'Čaká sa na Telegram',
        connectWhy: 'Aplikácia vytvorila jednorazový kód (platí 10 minút) a otvorila s ním bota. Dokončite to ťuknutím na Start v chate.',
        linkedWhy: 'Start poslal kód botovi a ten prepojil tento chat s účtom {name}. Skúste menu pod chatom.',
        cancelled: 'Zrušené',
        cancelledWhy: 'Nič sa neprepojilo; nepoužitý kód sám vyprší.',
        disconnectedWhy: 'Prepojenie je preč a bot už nič neposiela. Prepojiť znova sa dá kedykoľvek.',
        stopWhy: '/stop v chate urobí to isté ako Odpojiť v aplikácii.',
        openBotWhy: 'V skutočnosti sa otvorí chat s botom v Telegrame — tu ho máte vedľa.',
        openAppWhy: 'V skutočnom chate toto otvorí Shiftellu.',
        notLinkedWhy: 'Bot odpovedá až po prepojení chatu — najprv ťuknite na Prepojiť v aplikácii.',
        newChat: 'Nový chat pre {name}',
        newChatWhy: 'Každý prepája svoj vlastný chat. {more}',
        cmd: {
            shifts: 'Najbližších 7 dní: ✓ potvrdené, ○ ešte nepotvrdené. Šípkou listujete týždne dopredu.',
            today: 'Dnešná zmena a kto je s vami.',
            hours: 'Odpracované hodiny tento mesiac po povinných prestávkach — rovnako ako Moje hodiny v aplikácii.',
            news: 'Najnovšie oznámenia, pripnuté hore.',
            open: 'Voľné zmeny jedným ťuknutím. Keď v tom čase už pracujete, tlačidlo chýba.',
            requests: 'Žiadosti, ktoré čakajú na vás — schválite ich priamo tu.',
            brief: 'Vedúcim chodí tento prehľad každé ráno o 7; príkaz ho ukáže hneď.',
            language: 'Vyberte jazyk bota — upozornenia v Telegrame sa mu prispôsobia.',
            help: 'Všetky príkazy. Menu pod poľom na správu vie to isté.',
            stop: '/stop v chate urobí to isté ako Odpojiť v aplikácii.',
        },
        cmdNo: { requests: 'Žiadosti tu vidí len ten, kto ich schvaľuje.', brief: 'Ranný prehľad je len pre vedúcich.' },
        sent: 'Poslané do Telegramu',
        sentWhy: 'Patrí pod „{switch}“, ktorý je zapnutý.',
        skipped: 'Do Telegramu nič neprišlo',
        skippedMuted: 'Prepínač „{switch}“ je vypnutý, takže bot mlčí.',
        skippedCat: 'Prepínač „{switch}“ je vypnutý.',
        ownSwitches: 'Telegram má vlastné prepínače — nastavenie push upozornení v telefóne ho neovplyvní.',
        notLinkedNotif: 'Chat ešte nie je prepojený, takže upozornenie ide len do aplikácie.',
        claimWhy: 'Zmena je zarezervovaná pre vás; vedúci ju pridá do rozpisu.',
        busyWhy: 'V tom čase už máte zmenu, preto pri nej tlačidlo Beriem chýba.',
        decideWhy: 'Rozhodnuté z Telegramu — žiadateľ dostane upozornenie ako obvykle.',
        confirmWhy: 'Potvrdením dáte vedúcemu vedieť, že ste rozpis čítali.',
        nextWeekWhy: 'Šípkami sa dá listovať až 8 týždňov dopredu.',
        langWhy: 'Bot teraz odpovedá v novom jazyku, aj v menu a upozorneniach.',
        prefWhy: 'Platí len pre Telegram; ostatné upozornenia v aplikácii sa nemenia.',
        on: 'zapnuté',
        off: 'vypnuté',
    },
    uk: {
        who: 'Хто під’єднує?',
        chat: 'Чат із ботом',
        sample: 'Пробне сповіщення',
        samples: { published: 'Графік опубліковано', announcement: 'Оголошення', timeoff: 'Запит на відпустку' },
        tapStart: 'Telegram відкрив бота — натисніть Start:',
        connectTitle: 'Очікуємо на Telegram',
        connectWhy: 'Застосунок створив одноразовий код (діє 10 хвилин) і відкрив із ним бота. Завершіть, натиснувши Start у чаті.',
        linkedWhy: 'Start надіслав код ботові, і той пов’язав цей чат з обліковим записом {name}. Спробуйте меню під чатом.',
        cancelled: 'Скасовано',
        cancelledWhy: 'Нічого не під’єднано; невикористаний код просто спливе.',
        disconnectedWhy: 'Зв’язок прибрано, і бот більше нічого не надсилає. Під’єднати знову можна будь-коли.',
        stopWhy: '/stop у чаті робить те саме, що «Від’єднати» в застосунку.',
        openBotWhy: 'Насправді відкриється чат із ботом у Telegram — тут він поруч.',
        openAppWhy: 'У справжньому чаті це відкриє Shiftella.',
        notLinkedWhy: 'Бот відповідає лише після під’єднання чату — спершу натисніть «Під’єднати» в застосунку.',
        newChat: 'Новий чат для {name}',
        newChatWhy: 'Кожен під’єднує свій власний чат. {more}',
        cmd: {
            shifts: 'Найближчі 7 днів: ✓ підтверджені, ○ ще не підтверджені. Стрілкою гортаєте тижні наперед.',
            today: 'Сьогоднішня зміна і хто ще працює.',
            hours: 'Відпрацьовані години цього місяця після обов’язкових перерв — як «Мої години» в застосунку.',
            news: 'Останні оголошення, закріплені — першими.',
            open: 'Вільні зміни одним натисканням. Якщо ви вже працюєте в цей час, кнопки немає.',
            requests: 'Запити, що чекають на вас, — схвалюйте просто тут.',
            brief: 'Керівники отримують це зведення щоранку о 7; команда показує його одразу.',
            language: 'Виберіть мову бота — сповіщення в Telegram підлаштуються.',
            help: 'Усі команди. Меню під полем для повідомлення робить те саме.',
            stop: '/stop у чаті робить те саме, що «Від’єднати» в застосунку.',
        },
        cmdNo: { requests: 'Запити тут бачать лише ті, хто їх розглядає.', brief: 'Ранкове зведення — лише для керівників.' },
        sent: 'Надіслано в Telegram',
        sentWhy: 'Належить до «{switch}», і цей перемикач увімкнено.',
        skipped: 'У Telegram нічого не надійшло',
        skippedMuted: '«{switch}» вимкнено, тож бот мовчить.',
        skippedCat: '«{switch}» вимкнено.',
        ownSwitches: 'Telegram має власні перемикачі — налаштування push на телефоні на нього не впливають.',
        notLinkedNotif: 'Чат ще не під’єднано, тож сповіщення йде лише в застосунок.',
        claimWhy: 'Зміну закріплено за вами; керівник додасть її в графік.',
        busyWhy: 'У цей час ви вже працюєте, тож кнопки «Беру» немає.',
        decideWhy: 'Рішення ухвалено в Telegram — людина отримає сповіщення як зазвичай.',
        confirmWhy: 'Підтвердженням ви повідомляєте керівника, що прочитали графік.',
        nextWeekWhy: 'Стрілками можна гортати до 8 тижнів наперед.',
        langWhy: 'Тепер бот відповідає новою мовою — і в меню, і в сповіщеннях.',
        prefWhy: 'Стосується лише Telegram; інші сповіщення в застосунку не змінюються.',
        on: 'увімкнено',
        off: 'вимкнено',
    },
};

const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k] ?? ''));

/** The bot's HTML (only <b> and <i>) as React text — never as raw HTML. */
function Rich({ text }: { text: string }) {
    const parts = text.split(/(<b>[\s\S]*?<\/b>|<i>[\s\S]*?<\/i>)/g);
    return (
        <>
            {parts.map((p, i) =>
                p.startsWith('<b>') ? (
                    <strong key={i} className="font-semibold">
                        {p.slice(3, -4)}
                    </strong>
                ) : p.startsWith('<i>') ? (
                    <em key={i}>{p.slice(3, -4)}</em>
                ) : (
                    <Fragment key={i}>{p}</Fragment>
                ),
            )}
        </>
    );
}

interface Btn {
    id: string;
    label: string;
}
interface Msg {
    id: number;
    from: 'me' | 'bot';
    text: string;
    buttons?: Btn[][];
}
type Link = 'none' | 'waiting' | 'linked';

export default function TelegramPlayground() {
    const { language, t } = usePreferences();
    const c = COPY[language];
    const [person, setPerson] = useState<PersonId>('eva');
    const [link, setLink] = useState<Link>('none');
    const [prefs, setPrefs] = useState<LinkPrefs>(DEFAULT_LINK);
    const [botLang, setBotLang] = useState<Lang>(language);
    const [msgs, setMsgs] = useState<Msg[]>([]);
    const [confirmed, setConfirmed] = useState<[boolean, boolean]>([false, false]);
    const [claimed, setClaimed] = useState(false);
    const [decided, setDecided] = useState<string[]>([]);
    const nextId = useRef(1);
    const [result, setResult] = useState<{ where: 'app' | 'chat'; tone: Tone; title: string; why: string } | null>(null);
    const chatRef = useRef<HTMLDivElement>(null);

    const p = PEOPLE[person];
    const b = BOT[botLang];

    useEffect(() => {
        const el = chatRef.current;
        if (el) el.scrollTop = el.scrollHeight;
    }, [msgs]);

    const say = (where: 'app' | 'chat', tone: Tone, title: string, why: string) => setResult({ where, tone, title, why });
    /** Append messages (my own first, then the bot's), ids stay unique. */
    const post = (...list: Omit<Msg, 'id'>[]) => {
        const first = nextId.current;
        nextId.current += list.length;
        setMsgs((m) => [...m, ...list.map((x, i) => ({ ...x, id: first + i }))]);
    };
    const editMsg = (id: number, patch: Partial<Msg>) => setMsgs((m) => m.map((x) => (x.id === id ? { ...x, ...patch } : x)));

    // --- Bot replies ---------------------------------------------------------------------
    const shiftsView = (week: 0 | 1, lang: Lang): Omit<Msg, 'id'> => {
        const bl = BOT[lang];
        const rows = (week === 0 ? p.week0 : p.week1).map((x) => ({ ...x, ok: x.ok || confirmed[week] }));
        const from = at(14 + 7 * week, 0);
        const lastDay = at(20 + 7 * week, 12);
        const title = week === 0 ? bl.shiftsTitle : bl.shiftsRange(`${fmtDay(from, lang)} – ${fmtDay(lastDay, lang)}`);
        const buttons: Btn[][] = [];
        if (rows.some((r) => !r.ok)) buttons.push([{ id: `confirm:${week}`, label: `✓ ${bl.confirmAll}` }]);
        buttons.push([week === 0 ? { id: 'week:1', label: bl.nextWeek } : { id: 'week:0', label: `◀ ${bl.thisWeek}` }]);
        if (!claimed) buttons.push([{ id: 'nav:open', label: bl.openCount(1) }]);
        buttons.push([{ id: 'app', label: bl.openApp }]);
        return { from: 'bot', text: `<b>${title}</b>\n${rows.map((r) => shiftLine(r, lang)).join('\n')}`, buttons };
    };

    const todayView = (lang: Lang): string => {
        const bl = BOT[lang];
        const mine = p.week0[0];
        const others = ON_TODAY.filter((x) => x.id !== person);
        return [
            `<b>${bl.todayTitle} · ${fmtDay(TODAY, lang)}</b>`,
            `• <b>${range(mine.s, mine.e, lang)}</b> · ${LOC}`,
            '',
            `<b>${bl.alsoOn}</b>`,
            ...others.map((x) => `• ${x.name} · ${range(x.s, x.e, lang)}`),
        ].join('\n');
    };

    const hoursView = (lang: Lang): string => {
        const bl = BOT[lang];
        return [
            `<b>${bl.hoursTitle(fmtMonth(TODAY, lang))}</b>`,
            `${bl.worked}: <b>${fmtHours(p.worked[0], lang)}</b> · ${shiftCount(p.worked[1], lang)}`,
            `${bl.planned}: ${fmtHours(p.planned[0], lang)} · ${shiftCount(p.planned[1], lang)}`,
            `<i>${bl.breaksNote}</i>`,
        ].join('\n');
    };

    const newsView = (lang: Lang): string => {
        const bl = BOT[lang];
        return [`<b>${bl.newsTitle}</b>`, ...bl.news.map((a) => `${a.pinned ? '📌 ' : ''}<b>${a.title}</b> · <i>${fmtDay(a.at, lang)}</i>\n${a.body}`)].join('\n\n');
    };

    const openCard = (lang: Lang): Omit<Msg, 'id'> => {
        const bl = BOT[lang];
        // Busy = one of my shifts overlaps the open one (the bot hides "take it" then).
        const busy = [...p.week0, ...p.week1].some((s) => s.s < OPEN_SHIFT.e && s.e > OPEN_SHIFT.s);
        const lines = [`🙋 <b>${fmtDay(OPEN_SHIFT.s, lang)} · ${range(OPEN_SHIFT.s, OPEN_SHIFT.e, lang)}</b> · ${OPEN_SHIFT.loc} · ${OPEN_SHIFT.role}`];
        if (busy) lines.push(`⚠️ ${bl.busyNote}`);
        return { from: 'bot', text: lines.join('\n'), buttons: busy ? undefined : [[{ id: 'take', label: bl.take }]] };
    };

    const requestCards = (lang: Lang): Omit<Msg, 'id'>[] => {
        const bl = BOT[lang];
        const dr = (a: string, z: string) => {
            const f = (d: number) => new Intl.DateTimeFormat(LOCALE[lang], { timeZone: 'UTC', day: 'numeric', month: lang === 'en' ? 'short' : 'numeric' }).format(new Date(Date.UTC(2026, 11, d)));
            return `${f(Number(a))} – ${f(Number(z))}`;
        };
        const swapAt = at(18, 14);
        const all: Omit<Msg, 'id'>[] = [
            {
                from: 'bot',
                text: `<b>${bl.vacation}</b> · Klára Horáková\n${dr('28', '30')}`,
                buttons: [[{ id: 'decide:1:yes', label: `✓ ${bl.approve}` }, { id: 'decide:1:no', label: `✕ ${bl.decline}` }]],
            },
            {
                from: 'bot',
                text: `<b>${bl.swap}</b> · Jakub Marek → Petra Nováková\n${fmtDay(swapAt, lang)} · ${range(swapAt, at(18, 22), lang)} · ${LOC}`,
                buttons: [[{ id: 'decide:2:yes', label: `✓ ${bl.approve}` }, { id: 'decide:2:no', label: `✕ ${bl.decline}` }]],
            },
        ];
        const cards = all.filter((_, i) => !decided.includes(String(i + 1)));
        if (cards.length === 0) return [{ from: 'bot', text: bl.noRequests }];
        return [{ from: 'bot', text: `<b>${bl.requestsTitle(cards.length)}</b>` }, ...cards];
    };

    const briefView = (lang: Lang): Omit<Msg, 'id'> => {
        const bl = BOT[lang];
        const pending = 2 - decided.length;
        const lines = [
            `☀️ <b>${bl.brief.title} · ${fmtDay(TODAY, lang)}</b>`,
            '',
            `👥 <b>${bl.brief.on} (${ON_TODAY.length})</b>`,
            ...ON_TODAY.map((x) => `${range(x.s, x.e, lang)} ${x.name} · ${LOC}`),
            '',
            `🌴 <b>${bl.brief.away} (1)</b>`,
            `Jakub Marek — ${bl.vacation}, ${bl.brief.until} ${fmtDay(at(18, 12), lang, false)}`,
            ...(pending > 0 ? ['', `📥 <b>${bl.brief.requests}: ${pending}</b>`] : []),
        ];
        return { from: 'bot', text: lines.join('\n'), buttons: [...(pending > 0 ? [[{ id: 'nav:requests', label: bl.requestsButton }]] : []), [{ id: 'app', label: bl.openApp }]] };
    };

    /** A command (typed or from the menu): my message, the bot's answer, the lesson. */
    const run = (cmd: CmdId | 'start', shown: string) => {
        const me: Omit<Msg, 'id'> = { from: 'me', text: shown };
        if (link !== 'linked') {
            if (cmd === 'start') post(me, { from: 'bot', text: b.startUnlinked });
            else if (cmd === 'stop') post(me, { from: 'bot', text: b.stopNotLinked });
            else if (cmd === 'help') post(me, { from: 'bot', text: `${b.help}\n\n${b.notLinked}` });
            else post(me, { from: 'bot', text: b.notLinked });
            return say('chat', 'info', shown, c.notLinkedWhy);
        }
        switch (cmd) {
            case 'shifts':
                post(me, shiftsView(0, botLang));
                break;
            case 'today':
                post(me, { from: 'bot', text: todayView(botLang) });
                break;
            case 'hours':
                post(me, { from: 'bot', text: hoursView(botLang) });
                break;
            case 'news':
                post(me, { from: 'bot', text: newsView(botLang) });
                break;
            case 'open':
                if (claimed) post(me, { from: 'bot', text: b.noOpen, buttons: [[{ id: 'app', label: b.openApp }]] });
                else post(me, { from: 'bot', text: `<b>${b.openTitle}</b>` }, openCard(botLang));
                break;
            case 'requests':
                if (!p.review) post(me, { from: 'bot', text: b.cantReview });
                else post(me, ...requestCards(botLang));
                if (!p.review) return say('chat', 'info', shown, c.cmdNo.requests);
                break;
            case 'brief':
                if (!p.review) {
                    post(me, { from: 'bot', text: b.briefOnly });
                    return say('chat', 'info', shown, c.cmdNo.brief);
                }
                post(me, briefView(botLang));
                break;
            case 'language':
                post(me, { from: 'bot', text: `<b>${b.languageTitle}</b>`, buttons: (Object.keys(LANGUAGE_NAMES) as Lang[]).map((l) => [{ id: `lang:${l}`, label: LANGUAGE_NAMES[l] }]) });
                break;
            case 'help':
                post(me, { from: 'bot', text: b.help });
                break;
            case 'stop':
                post(me, { from: 'bot', text: b.stopped });
                setLink('none');
                return say('chat', 'warn', t('settings.telegram.disconnected'), c.stopWhy);
            case 'start':
                post(me, { from: 'bot', text: b.welcome(p.first) });
                return say('chat', 'ok', shown, c.cmd.help);
        }
        say('chat', 'ok', shown, c.cmd[cmd]);
    };

    /** Taps on the buttons under a bot message (inline keyboard). */
    const press = (msg: Msg, btn: Btn) => {
        const [kind, arg, extra] = btn.id.split(':');
        if (kind === 'start') {
            editMsg(msg.id, { buttons: undefined });
            post({ from: 'me', text: '/start' }, { from: 'bot', text: b.welcome(p.first) });
            setLink('linked');
            return say('chat', 'ok', t('settings.telegram.connected'), fill(c.linkedWhy, { name: p.name }));
        }
        if (link !== 'linked') return say('chat', 'info', btn.label, c.notLinkedWhy);
        if (kind === 'week') {
            editMsg(msg.id, shiftsView(arg === '1' ? 1 : 0, botLang));
            return say('chat', 'ok', btn.label, c.nextWeekWhy);
        }
        if (kind === 'confirm') {
            const week = arg === '1' ? 1 : 0;
            const n = confirmed[week] ? 0 : (week === 1 ? p.week1 : p.week0).filter((x) => !x.ok).length;
            setConfirmed((cf) => (week === 1 ? [cf[0], true] : [true, cf[1]]));
            editMsg(msg.id, { buttons: msg.buttons?.filter((row) => !row.some((x) => x.id.startsWith('confirm'))) });
            post({ from: 'bot', text: b.confirmed(n) });
            return say('chat', 'ok', b.confirmed(n), c.confirmWhy);
        }
        if (kind === 'nav' && arg === 'open') return run('open', '/open');
        if (kind === 'nav' && arg === 'requests') return run('requests', '/requests');
        if (kind === 'take') {
            setClaimed(true);
            editMsg(msg.id, { buttons: undefined });
            post({ from: 'bot', text: b.claimOk });
            return say('chat', 'ok', b.claimOk, c.claimWhy);
        }
        if (kind === 'decide') {
            const yes = extra === 'yes';
            setDecided((d) => [...d, arg]);
            editMsg(msg.id, { buttons: undefined, text: `${msg.text}\n${yes ? '✓' : '✕'} <b>${yes ? b.approved : b.declined}</b>` });
            return say('chat', yes ? 'ok' : 'warn', yes ? b.approved : b.declined, c.decideWhy);
        }
        if (kind === 'lang') {
            const l = arg as Lang;
            setBotLang(l);
            editMsg(msg.id, { buttons: undefined });
            post({ from: 'bot', text: BOT[l].languageSet });
            return say('chat', 'ok', LANGUAGE_NAMES[l], c.langWhy);
        }
        say('chat', 'info', btn.label, c.openAppWhy);
    };

    // --- The app card ----------------------------------------------------------------------
    const connect = () => {
        setLink('waiting');
        post({ from: 'bot', text: c.tapStart, buttons: [[{ id: 'start', label: 'START' }]] });
        say('app', 'info', c.connectTitle, c.connectWhy);
    };
    const cancel = () => {
        setLink('none');
        setMsgs((m) => m.map((x) => (x.buttons?.some((row) => row.some((y) => y.id === 'start')) ? { ...x, buttons: undefined } : x)));
        say('app', 'info', c.cancelled, c.cancelledWhy);
    };
    const disconnect = () => {
        setLink('none');
        say('app', 'warn', t('settings.telegram.disconnected'), `${c.disconnectedWhy} ${c.stopWhy}`);
    };
    const setPref = (key: keyof LinkPrefs, label: string, value: boolean) => {
        setPrefs((x) => ({ ...x, [key]: value }));
        say('app', value ? 'ok' : 'info', `${label}: ${value ? c.on : c.off}`, c.prefWhy);
    };
    const pickPerson = (id: PersonId) => {
        setPerson(id);
        setLink('none');
        setMsgs([]);
        setPrefs(DEFAULT_LINK);
        setConfirmed([false, false]);
        setClaimed(false);
        setDecided([]);
        const more = PEOPLE[id].review ? `${c.cmd.requests} ${c.cmd.brief}` : `${c.cmdNo.requests} ${c.cmdNo.brief}`;
        say('app', 'info', fill(c.newChat, { name: PEOPLE[id].name }), fill(c.newChatWhy, { more }));
    };

    const catLabel = (cat: Cat) => (cat === 'announcements' ? t('settings.telegram.announcements') : t(`settings.notif.${cat}`));
    const notify = (kind: 'published' | 'announcement' | 'timeoff') => {
        const cat: Cat = kind === 'published' ? 'shifts' : kind === 'announcement' ? 'announcements' : 'requests';
        const label = c.samples[kind];
        if (link !== 'linked') return say('app', 'info', c.skipped, c.notLinkedNotif);
        if (prefs.muted) return say('app', 'info', c.skipped, `${fill(c.skippedMuted, { switch: t('settings.telegram.messages') })} ${c.ownSwitches}`);
        if (!prefs[cat]) return say('app', 'info', c.skipped, `${fill(c.skippedCat, { switch: catLabel(cat) })} ${c.ownSwitches}`);
        const a = b.news[0];
        if (kind === 'published') post({ from: 'bot', text: b.notif.published, buttons: [[{ id: 'confirm:0', label: `✓ ${b.confirm}` }], [{ id: 'app', label: b.openApp }]] });
        if (kind === 'announcement') post({ from: 'bot', text: `📣 <b>${a.title}</b>\n\n${a.body}`, buttons: [[{ id: 'app', label: b.openApp }]] });
        if (kind === 'timeoff') post({ from: 'bot', text: b.notif.timeoff, buttons: [[{ id: 'nav:requests', label: b.requestsButton }], [{ id: 'app', label: b.openApp }]] });
        say('app', 'ok', `${c.sent}: ${label}`, `${fill(c.sentWhy, { switch: catLabel(cat) })} ${c.ownSwitches}`);
    };

    const menu: [CmdId | 'start', string][][] = link === 'linked'
        ? [
              [
                  ['shifts', b.menu.shifts],
                  ['today', b.menu.today],
              ],
              [
                  ['hours', b.menu.hours],
                  ['news', b.menu.news],
              ],
              [['open', b.menu.open], ...(p.review ? ([['requests', b.menu.requests]] as [CmdId, string][]) : [])],
              [
                  ['help', b.menu.help],
                  ['language', b.languageButton],
              ],
          ]
        : [
              [
                  ['start', '/start'],
                  ['help', '/help'],
                  ['shifts', '/shifts'],
              ],
          ];
    const outcome = (where: 'app' | 'chat') => result?.where === where && <Outcome tone={result.tone} title={result.title} why={result.why} />;
    const btnClass = `min-h-9 rounded-lg bg-white/80 px-2 py-1.5 text-caption font-semibold text-sky-700 ring-1 ring-ink/8 hover:bg-white dark:bg-white/8 dark:text-sky-300 dark:ring-white/10 dark:hover:bg-white/12 ${FOCUS}`;

    return (
        <div className="grid gap-3 @2xl:grid-cols-2">
            {/* THE APP'S CARD: Settings → Telegram */}
            <Panel title={`${t('nav.settings')} · ${t('settings.telegram.title')}`}>
                <Choice
                    label={c.who}
                    value={person}
                    onChange={pickPerson}
                    options={(Object.keys(PEOPLE) as PersonId[]).map((id) => ({ value: id, label: `${PEOPLE[id].name} · ${t(PEOPLE[id].review ? 'roles.levelName.Admin' : 'roles.levelName.Employee')}` }))}
                />
                <div className="divide-y divide-ink/5 overflow-hidden rounded-xl bg-white/70 ring-1 ring-ink/5 dark:divide-white/6 dark:bg-white/5 dark:ring-white/6">
                    <div className="flex flex-wrap items-center gap-2.5 px-3 py-2.5">
                        <div className="grid size-8 shrink-0 place-items-center rounded-lg bg-sky-500/10 text-sky-600 dark:text-sky-300">
                            <TelegramLogoIcon weight="fill" aria-hidden="true" className="size-4" />
                        </div>
                        <div className="min-w-0 flex-1 basis-32">
                            {link === 'linked' ? (
                                <p className="text-meta font-semibold break-words text-ink dark:text-white">
                                    {p.handle}
                                    <span className="font-normal text-ink-soft dark:text-slate-400"> · {t('settings.telegram.linked')}</span>
                                </p>
                            ) : (
                                <>
                                    <p className="text-meta font-semibold text-ink dark:text-white">Telegram</p>
                                    <p className="text-caption text-ink-soft dark:text-slate-400">{link === 'waiting' ? t('settings.telegram.waiting') : t('settings.telegram.hint')}</p>
                                </>
                            )}
                        </div>
                        <div className="flex shrink-0 flex-wrap gap-1.5">
                            {link === 'linked' ? (
                                <>
                                    <Action quiet onClick={() => say('app', 'info', t('settings.telegram.openBot'), c.openBotWhy)}>
                                        {t('settings.telegram.openBot')}
                                    </Action>
                                    <Action quiet onClick={disconnect}>
                                        {t('settings.telegram.disconnect')}
                                    </Action>
                                </>
                            ) : link === 'waiting' ? (
                                <Action quiet onClick={cancel}>
                                    {t('common.cancel')}
                                </Action>
                            ) : (
                                <Action onClick={connect}>{t('settings.telegram.connect')}</Action>
                            )}
                        </div>
                    </div>
                    {link === 'linked' && (
                        <div className="space-y-2.5 px-3 py-2.5">
                            <Switch label={t('settings.telegram.messages')} on={!prefs.muted} onChange={(v) => setPref('muted', t('settings.telegram.messages'), !v)} />
                            <Switch label={t('settings.notif.shifts')} on={prefs.shifts} disabled={prefs.muted} onChange={(v) => setPref('shifts', t('settings.notif.shifts'), v)} />
                            <Switch label={t('settings.notif.account')} on={prefs.account} disabled={prefs.muted} onChange={(v) => setPref('account', t('settings.notif.account'), v)} />
                            {p.review && <Switch label={t('settings.notif.requests')} on={prefs.requests} disabled={prefs.muted} onChange={(v) => setPref('requests', t('settings.notif.requests'), v)} />}
                            <Switch
                                label={t('settings.telegram.announcements')}
                                on={prefs.announcements}
                                disabled={prefs.muted}
                                onChange={(v) => setPref('announcements', t('settings.telegram.announcements'), v)}
                            />
                        </div>
                    )}
                </div>
                <div className="space-y-1.5">
                    <p className="text-meta font-semibold text-ink dark:text-white">{c.sample}</p>
                    <div className="flex flex-wrap gap-1.5">
                        <Action quiet onClick={() => notify('published')}>
                            {c.samples.published}
                        </Action>
                        <Action quiet onClick={() => notify('announcement')}>
                            {c.samples.announcement}
                        </Action>
                        {p.review && (
                            <Action quiet onClick={() => notify('timeoff')}>
                                {c.samples.timeoff}
                            </Action>
                        )}
                    </div>
                </div>
                {outcome('app')}
            </Panel>

            {/* THE CHAT: messages, buttons under them, the menu under the message box */}
            <Panel title={`${c.chat} · Shiftella`}>
                <div
                    ref={chatRef}
                    role="log"
                    aria-label={c.chat}
                    className="h-80 space-y-2 overflow-y-auto rounded-xl bg-sky-500/6 p-2.5 ring-1 ring-sky-500/15 dark:bg-sky-400/5 dark:ring-sky-400/15"
                >
                    {msgs.map((m) => (
                        <div key={m.id} className={`flex ${m.from === 'me' ? 'justify-end' : 'justify-start'}`}>
                            <div className={`max-w-[90%] min-w-0 space-y-1.5 ${m.from === 'me' ? 'items-end' : ''}`}>
                                <div
                                    className={`rounded-2xl px-3 py-1.5 text-caption break-words whitespace-pre-wrap ${
                                        m.from === 'me'
                                            ? 'rounded-br-md bg-emerald-600 text-white'
                                            : 'rounded-bl-md bg-white text-ink shadow-sm ring-1 ring-ink/5 dark:bg-slate-800 dark:text-slate-100 dark:ring-white/8'
                                    }`}
                                >
                                    <Rich text={m.text} />
                                </div>
                                {m.buttons?.map((row, i) => (
                                    <div key={i} className="grid auto-cols-fr grid-flow-col gap-1">
                                        {row.map((btn) => (
                                            <button key={btn.id} type="button" onClick={() => press(m, btn)} className={btnClass}>
                                                {btn.label}
                                            </button>
                                        ))}
                                    </div>
                                ))}
                            </div>
                        </div>
                    ))}
                </div>
                <div className="space-y-1">
                    {menu.map((row, i) => (
                        <div key={i} className="grid auto-cols-fr grid-flow-col gap-1">
                            {row.map(([cmd, label]) => (
                                <button key={cmd} type="button" onClick={() => run(cmd, label)} className={btnClass}>
                                    {label}
                                </button>
                            ))}
                        </div>
                    ))}
                    {link === 'linked' && (
                        <div className="flex flex-wrap gap-1">
                            {(['shifts', 'today', 'hours', 'news', 'open', 'requests', 'brief', 'language', 'stop'] as CmdId[]).map((cmd) => (
                                <button
                                    key={cmd}
                                    type="button"
                                    onClick={() => run(cmd, `/${cmd}`)}
                                    className={`rounded-full bg-ink/4 px-2 py-1 font-mono text-caption text-ink-soft hover:bg-ink/8 dark:bg-white/6 dark:text-slate-300 ${FOCUS}`}
                                >
                                    /{cmd}
                                </button>
                            ))}
                        </div>
                    )}
                </div>
                {outcome('chat')}
            </Panel>
        </div>
    );
}
