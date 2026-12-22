// =============================================================================
// telegram-webhook — pure helpers: command parsing, copy (CS/EN/SK/UK), formatting,
// Prague-time math and the My hours break rule. No I/O here (see bot_test.ts).
// =============================================================================

import { escapeHtml, truncate, type Lang } from '../_shared/telegram.ts';
import { pragueDate, pragueMidnight, TZ } from '../_shared/prague.ts';
import { ukPlural } from '../_shared/notify_sk_uk.ts';

export { pragueDate, pragueMidnight, TZ };

// --- Commands ------------------------------------------------------------------

export type Command = 'start' | 'help' | 'stop' | 'shifts' | 'today' | 'hours' | 'news' | 'requests' | 'open' | 'brief' | 'language' | 'unknown';

// English commands only (the same in every language; the menu and replies are localized).
const ALIASES: Record<string, Command> = {
    start: 'start',
    help: 'help',
    menu: 'help',
    stop: 'stop',
    shifts: 'shifts',
    today: 'today',
    hours: 'hours',
    news: 'news',
    requests: 'requests',
    open: 'open',
    openshifts: 'open',
    brief: 'brief',
    prehled: 'brief',
    prehlad: 'brief',
    language: 'language',
    lang: 'language',
};

/**
 * `/cmd[@bot] [arg]` → the command + its argument. Null for plain text and for
 * commands addressed to another bot. Unknown commands come back as 'unknown'.
 */
export function parseCommand(text: string | undefined | null, botUsername: string): { cmd: Command; arg: string } | null {
    const m = /^\/([A-Za-z0-9_]{1,32})(?:@([A-Za-z0-9_]{1,64}))?(?:\s+([\s\S]*))?$/.exec((text ?? '').trim());
    if (!m) return null;
    if (m[2] && botUsername && m[2].toLowerCase() !== botUsername.replace(/^@/, '').toLowerCase()) return null;
    return { cmd: ALIASES[m[1].toLowerCase()] ?? 'unknown', arg: (m[3] ?? '').trim() };
}

/** A deep-link code from /start (40 hex chars, see create_telegram_link_code). */
export function isLinkCode(arg: string): boolean {
    return /^[a-f0-9]{40}$/.test(arg);
}

// --- Main menu (persistent reply keyboard) ---------------------------------------

export type MenuCommand = 'shifts' | 'today' | 'hours' | 'news' | 'open' | 'requests' | 'help';

const MENU_LABELS: Record<Lang, Record<MenuCommand, string>> = {
    en: { shifts: '📅 Shifts', today: '📍 Today', hours: '⏱ Hours', news: '📣 News', open: '🙋 Open shifts', requests: '📥 Requests', help: '❓ Help' },
    cs: { shifts: '📅 Směny', today: '📍 Dnes', hours: '⏱ Hodiny', news: '📣 Oznámení', open: '🙋 Volné směny', requests: '📥 Žádosti', help: '❓ Nápověda' },
    sk: { shifts: '📅 Zmeny', today: '📍 Dnes', hours: '⏱ Hodiny', news: '📣 Oznámenia', open: '🙋 Voľné zmeny', requests: '📥 Žiadosti', help: '❓ Pomocník' },
    uk: { shifts: '📅 Зміни', today: '📍 Сьогодні', hours: '⏱ Години', news: '📣 Оголошення', open: '🙋 Вільні зміни', requests: '📥 Запити', help: '❓ Довідка' },
};

export interface ReplyKeyboard {
    keyboard: { text: string }[][];
    resize_keyboard: true;
    is_persistent: true;
    input_field_placeholder?: string;
}

/** The 🌐 menu button opens the language picker (four languages don't fit a one-tap toggle). */
const LANGUAGE_BUTTON: Record<Lang, string> = { en: '🌐 Language', cs: '🌐 Jazyk', sk: '🌐 Jazyk', uk: '🌐 Мова' };
/** The old one-tap toggle labels, still on keyboards sent before the picker → the language they switched TO. */
const LEGACY_LANGUAGE_BUTTON: Record<string, Lang> = { '🌐 Čeština': 'cs', '🌐 English': 'en' };
const PLACEHOLDER: Record<Lang, string> = { en: 'Pick from the menu…', cs: 'Vyberte v menu…', sk: 'Vyberte v menu…', uk: 'Оберіть у меню…' };
export const LANGS: Lang[] = ['cs', 'en', 'sk', 'uk'];

/** The menu under the message box. Reviewers get a Requests button. */
export function mainMenu(lang: Lang, canReview: boolean): ReplyKeyboard {
    const l = MENU_LABELS[lang];
    return {
        keyboard: [
            [{ text: l.shifts }, { text: l.today }],
            [{ text: l.hours }, { text: l.news }],
            [{ text: l.open }, ...(canReview ? [{ text: l.requests }] : [])],
            [{ text: l.help }, { text: LANGUAGE_BUTTON[lang] }],
        ],
        resize_keyboard: true,
        is_persistent: true,
        input_field_placeholder: PLACEHOLDER[lang],
    };
}

/** A menu button's text (any language) → its command; null for anything else. */
export function parseMenuButton(text: string | undefined | null): MenuCommand | null {
    const t = (text ?? '').trim();
    if (!t) return null;
    for (const lang of LANGS) {
        for (const [cmd, label] of Object.entries(MENU_LABELS[lang])) if (label === t) return cmd as MenuCommand;
    }
    return null;
}

/**
 * The 🌐 menu button: 'picker' for the current button (any language), a language
 * for an old one-tap toggle still on someone's keyboard, null for anything else.
 */
export function parseLanguageButton(text: string | undefined | null): Lang | 'picker' | null {
    const t = (text ?? '').trim();
    if (Object.values(LANGUAGE_BUTTON).includes(t)) return 'picker';
    return LEGACY_LANGUAGE_BUTTON[t] ?? null;
}

/** `/language cs|en|sk|uk` (also the languages' names) → that language. */
export function parseLanguageArg(arg: string): Lang | null {
    const a = arg.trim().toLowerCase();
    if (['cs', 'cz', 'czech', 'cestina', 'čeština'].includes(a)) return 'cs';
    if (['en', 'english', 'anglictina', 'angličtina'].includes(a)) return 'en';
    if (['sk', 'slovak', 'slovencina', 'slovenčina', 'slovenština'].includes(a)) return 'sk';
    if (['uk', 'ua', 'ukrainian', 'ukrajinsky', 'українська', 'ukrajinština', 'ukrajinčina'].includes(a)) return 'uk';
    return null;
}

/** The picker's buttons, in each language's own name. */
export const LANGUAGE_NAMES: Record<Lang, string> = { cs: '🇨🇿 Čeština', en: '🇬🇧 English', sk: '🇸🇰 Slovenčina', uk: '🇺🇦 Українська' };

// --- Views with arrows: how far they may page ---------------------------------------
export const SHIFTS_MAX_WEEKS = 8; // weeks ahead
export const HOURS_MAX_MONTHS = 12; // months back

// --- Copy ----------------------------------------------------------------------------

const S = {
    en: {
        welcome: (name: string) => `Done${name ? `, ${name}` : ''}! This chat is now linked to Shiftella.\nYou'll get your notifications here — and the menu below has everything else.`,
        startUnlinked: 'Hi! I\'m the <b>Shiftella</b> bot — shift notifications, announcements and quick answers about your schedule.\n\nTo link this chat, open the app: <b>Settings → Notifications → Telegram → Connect</b>.',
        badCode: 'This link has expired or was already used. In the app, tap <b>Connect Telegram</b> again.',
        notLinked: 'This chat isn\'t linked to a Shiftella account. Link it in the app: <b>Settings → Notifications → Telegram</b>.',
        stopped: 'Disconnected. I won\'t send you anything more. You can link again from the app any time.',
        stopNotLinked: 'This chat isn\'t linked — nothing to disconnect.',
        plan: 'Telegram notifications are part of the <b>Team</b> plan. Ask the account owner to upgrade.',
        unknown: 'I don\'t know that one — use the menu below or /help.',
        privateOnly: 'I only work in a private chat.',
        error: 'Something went wrong. Please try again in a moment.',
        help: [
            '<b>Shiftella bot</b>',
            '/shifts — your shifts for the next 7 days',
            '/today — today\'s shift and who else is on',
            '/hours — hours worked this month',
            '/news — latest announcements',
            '/open — open shifts you can take',
            '/brief — today\'s team brief (managers; also every morning at 7)',
            '/requests — requests waiting for your decision',
            '/language — change the bot\'s language',
            '/stop — disconnect this chat',
            '',
            'Or just use the menu under the message box.',
        ].join('\n'),
        shiftsTitle: 'Your shifts · next 7 days',
        shiftsRange: (range: string) => `Your shifts · ${range}`,
        noShifts: 'No shifts in the next 7 days.',
        noShiftsRange: 'No shifts in this week.',
        prevWeek: '◀ Previous',
        nextWeek: 'Next week ▶',
        prevMonth: '◀ Previous month',
        nextMonth: 'Next month ▶',
        thisWeek: 'This week',
        thisMonth: 'This month',
        refresh: '🔄 Refresh',
        languageTitle: 'Bot language',
        languageSet: 'Done — I\'ll speak English here now. Notifications in Telegram will be in English too.',
        confirmAll: 'Confirm shifts',
        allDay: 'all day',
        todayTitle: 'Today',
        noShiftToday: 'No shift for you today.',
        alsoOn: 'Also on',
        nobodyElse: 'Nobody else is scheduled.',
        clockedIn: (t: string) => `Clocked in since ${t}.`,
        hoursTitle: (month: string) => `Hours · ${month}`,
        worked: 'Worked',
        planned: 'Planned',
        breaksNote: 'after mandatory breaks',
        newsTitle: 'Latest announcements',
        noNews: 'No announcements yet.',
        noRequests: 'Nothing is waiting for your decision.',
        cantReview: 'You don\'t decide requests in your team.',
        briefOnly: 'The morning brief is for managers.',
        requestsTitle: (n: number) => `${n} request${n === 1 ? '' : 's'} waiting for you`,
        moreInApp: (n: number) => `…and ${n} more in the app.`,
        openApp: 'Open app',
        approve: 'Approve',
        decline: 'Decline',
        approved: 'Approved',
        declined: 'Declined',
        decided: {
            not_allowed: 'You can\'t decide this one.',
            not_found: 'This request no longer exists.',
            already: 'Already decided.',
            blocked: 'Can\'t approve — the shift clashes with the taker\'s schedule.',
            overlap: 'Can\'t approve — it overlaps other leave.',
            gone: 'That role no longer exists.',
            error: 'Something went wrong. Try it in the app.',
        } as Record<string, string>,
        badButton: 'This button has expired.',
        confirmed: (n: number) => (n === 0 ? 'Everything was already confirmed.' : `Confirmed ${n} shift${n === 1 ? '' : 's'}.`),
        kind: {
            vacation: 'Vacation', sick: 'Sick leave', other: 'Leave', ocr: 'Family care (OČR)', comp_time: 'Time off in lieu',
            unpaid: 'Unpaid leave', doctor: 'Doctor', sick_day: 'Sick day', business_trip: 'Business trip', home_office: 'Home office',
            parental: 'Parental leave', obstacle: 'Employer-side obstacle',
        } as Record<string, string>,
        reqKind: { name: 'Name change', swap: 'Shift swap', role: 'Role request', complaint: 'Complaint', other: 'Request' } as Record<string, string>,
        anonymous: 'Anonymous',
        openTitle: 'Open shifts',
        noOpen: 'No open shifts right now.',
        openCount: (n: number) => `🙋 Open shifts (${n})`,
        busyNote: 'you\'re on a shift then',
        moreOpenInApp: (n: number) => `…and ${n} more in the app.`,
        claim: {
            ok: '✓ It\'s yours. Your manager will add it to the rota.',
            taken: 'Someone was faster — this shift is taken.',
            busy: 'You already have a shift at that time.',
            past: 'This shift has already started.',
            not_found: 'This open shift no longer exists.',
            not_allowed: 'Managers assign open shifts in the app.',
            error: 'Something went wrong. Try it in the app.',
        } as Record<string, string>,
    },
    cs: {
        welcome: (name: string) => `Hotovo${name ? `, ${name}` : ''}! Tento chat je propojený se Shiftellou.\nOznámení vám budu posílat sem — a vše ostatní najdete v menu dole.`,
        startUnlinked: 'Ahoj! Jsem bot <b>Shiftella</b> — oznámení o směnách, novinky z týmu a rychlé odpovědi na váš rozpis.\n\nChat propojíte v aplikaci: <b>Nastavení → Oznámení → Telegram → Propojit</b>.',
        badCode: 'Odkaz vypršel nebo už byl použit. V aplikaci klepněte znovu na <b>Propojit Telegram</b>.',
        notLinked: 'Tento chat není propojený s účtem Shiftella. Propojíte ho v aplikaci: <b>Nastavení → Oznámení → Telegram</b>.',
        stopped: 'Odpojeno. Už vám nic posílat nebudu. Znovu propojit můžete kdykoli v aplikaci.',
        stopNotLinked: 'Tento chat není propojený — není co odpojit.',
        plan: 'Oznámení v Telegramu jsou součástí tarifu <b>Team</b>. Požádejte majitele účtu o přechod.',
        unknown: 'Tomu nerozumím — použijte menu dole nebo /help.',
        privateOnly: 'Funguji jen v soukromém chatu.',
        error: 'Něco se pokazilo. Zkuste to prosím za chvíli.',
        help: [
            '<b>Shiftella bot</b>',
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
        ].join('\n'),
        shiftsTitle: 'Vaše směny · příštích 7 dní',
        shiftsRange: (range: string) => `Vaše směny · ${range}`,
        noShifts: 'Na příštích 7 dní nemáte žádnou směnu.',
        noShiftsRange: 'Tento týden nemáte žádnou směnu.',
        prevWeek: '◀ Předchozí',
        nextWeek: 'Další týden ▶',
        prevMonth: '◀ Předchozí měsíc',
        nextMonth: 'Další měsíc ▶',
        thisWeek: 'Tento týden',
        thisMonth: 'Tento měsíc',
        refresh: '🔄 Obnovit',
        languageTitle: 'Jazyk bota',
        languageSet: 'Hotovo — teď s vámi mluvím česky. Oznámení v Telegramu budou také česky.',
        confirmAll: 'Potvrdit směny',
        allDay: 'celý den',
        todayTitle: 'Dnes',
        noShiftToday: 'Dnes nemáte směnu.',
        alsoOn: 'S vámi',
        nobodyElse: 'Nikdo další není naplánovaný.',
        clockedIn: (t: string) => `V práci od ${t}.`,
        hoursTitle: (month: string) => `Hodiny · ${month}`,
        worked: 'Odpracováno',
        planned: 'Naplánováno',
        breaksNote: 'po povinných přestávkách',
        newsTitle: 'Nejnovější oznámení',
        noNews: 'Zatím žádná oznámení.',
        noRequests: 'Nic na vaše rozhodnutí nečeká.',
        cantReview: 'Žádosti ve vašem týmu neschvalujete.',
        briefOnly: 'Ranní přehled je pro vedoucí.',
        requestsTitle: (n: number) => `Na vaše rozhodnutí čeká ${n} ${csPlural(n, 'žádost', 'žádosti', 'žádostí')}`,
        moreInApp: (n: number) => `…a ${n} ${csPlural(n, 'další', 'další', 'dalších')} v aplikaci.`,
        openApp: 'Otevřít aplikaci',
        approve: 'Schválit',
        decline: 'Zamítnout',
        approved: 'Schváleno',
        declined: 'Zamítnuto',
        decided: {
            not_allowed: 'O této žádosti rozhodovat nemůžete.',
            not_found: 'Tato žádost už neexistuje.',
            already: 'Už je rozhodnuto.',
            blocked: 'Nelze schválit — směna koliduje s rozpisem přebírajícího.',
            overlap: 'Nelze schválit — překrývá se s jiným volnem.',
            gone: 'Tato role už neexistuje.',
            error: 'Něco se pokazilo. Zkuste to v aplikaci.',
        } as Record<string, string>,
        badButton: 'Platnost tlačítka vypršela.',
        confirmed: (n: number) =>
            n === 0 ? 'Vše už bylo potvrzené.' : `${csPlural(n, 'Potvrzena', 'Potvrzeny', 'Potvrzeno')} ${n} ${csPlural(n, 'směna', 'směny', 'směn')}.`,
        kind: {
            vacation: 'Dovolená', sick: 'Nemocenská', other: 'Volno', ocr: 'OČR', comp_time: 'Náhradní volno',
            unpaid: 'Neplacené volno', doctor: 'Lékař', sick_day: 'Sick day', business_trip: 'Služební cesta', home_office: 'Home office',
            parental: 'Mateřská / rodičovská', obstacle: 'Překážka na straně zaměstnavatele',
        } as Record<string, string>,
        reqKind: { name: 'Změna jména', swap: 'Výměna směny', role: 'Žádost o roli', complaint: 'Stížnost', other: 'Žádost' } as Record<string, string>,
        anonymous: 'Anonymně',
        openTitle: 'Volné směny',
        noOpen: 'Teď nejsou žádné volné směny.',
        openCount: (n: number) => `🙋 Volné směny (${n})`,
        busyNote: 'v tu dobu máte směnu',
        moreOpenInApp: (n: number) => `…a ${n} ${csPlural(n, 'další', 'další', 'dalších')} v aplikaci.`,
        claim: {
            ok: '✓ Je vaše. Vedoucí ji přidá do rozpisu.',
            taken: 'Někdo byl rychlejší — směna je obsazená.',
            busy: 'V tu dobu už máte směnu.',
            past: 'Tato směna už začala.',
            not_found: 'Tato volná směna už neexistuje.',
            not_allowed: 'Volné směny přiděluje vedoucí v aplikaci.',
            error: 'Něco se pokazilo. Zkuste to v aplikaci.',
        } as Record<string, string>,
    },
    sk: {
        welcome: (name: string) => `Hotovo${name ? `, ${name}` : ''}! Tento chat je prepojený so Shiftellou.\nUpozornenia vám budem posielať sem — a všetko ostatné nájdete v menu dole.`,
        startUnlinked: 'Ahoj! Som bot <b>Shiftella</b> — upozornenia na zmeny, novinky z tímu a rýchle odpovede o vašom rozpise.\n\nChat prepojíte v aplikácii: <b>Nastavenia → Upozornenia → Telegram → Prepojiť</b>.',
        badCode: 'Odkaz vypršal alebo už bol použitý. V aplikácii ťuknite znova na <b>Prepojiť Telegram</b>.',
        notLinked: 'Tento chat nie je prepojený s účtom Shiftella. Prepojíte ho v aplikácii: <b>Nastavenia → Upozornenia → Telegram</b>.',
        stopped: 'Odpojené. Už vám nič posielať nebudem. Znova prepojiť môžete kedykoľvek v aplikácii.',
        stopNotLinked: 'Tento chat nie je prepojený — nie je čo odpojiť.',
        plan: 'Upozornenia v Telegrame sú súčasťou tarifu <b>Team</b>. Požiadajte majiteľa účtu o prechod.',
        unknown: 'Tomu nerozumiem — použite menu dole alebo /help.',
        privateOnly: 'Fungujem len v súkromnom chate.',
        error: 'Niečo sa pokazilo. Skúste to, prosím, o chvíľu.',
        help: [
            '<b>Shiftella bot</b>',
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
        ].join('\n'),
        shiftsTitle: 'Vaše zmeny · najbližších 7 dní',
        shiftsRange: (range: string) => `Vaše zmeny · ${range}`,
        noShifts: 'Na najbližších 7 dní nemáte žiadnu zmenu.',
        noShiftsRange: 'Tento týždeň nemáte žiadnu zmenu.',
        prevWeek: '◀ Predchádzajúci',
        nextWeek: 'Ďalší týždeň ▶',
        prevMonth: '◀ Predchádzajúci mesiac',
        nextMonth: 'Ďalší mesiac ▶',
        thisWeek: 'Tento týždeň',
        thisMonth: 'Tento mesiac',
        refresh: '🔄 Obnoviť',
        languageTitle: 'Jazyk bota',
        languageSet: 'Hotovo — teraz s vami hovorím po slovensky. Upozornenia v Telegrame budú tiež po slovensky.',
        confirmAll: 'Potvrdiť zmeny',
        allDay: 'celý deň',
        todayTitle: 'Dnes',
        noShiftToday: 'Dnes nemáte zmenu.',
        alsoOn: 'S vami',
        nobodyElse: 'Nikto ďalší nie je naplánovaný.',
        clockedIn: (t: string) => `V práci od ${t}.`,
        hoursTitle: (month: string) => `Hodiny · ${month}`,
        worked: 'Odpracované',
        planned: 'Naplánované',
        breaksNote: 'po povinných prestávkach',
        newsTitle: 'Najnovšie oznámenia',
        noNews: 'Zatiaľ žiadne oznámenia.',
        noRequests: 'Nič na vaše rozhodnutie nečaká.',
        cantReview: 'Žiadosti vo vašom tíme neschvaľujete.',
        briefOnly: 'Ranný prehľad je pre vedúcich.',
        requestsTitle: (n: number) => `Na vaše rozhodnutie ${csPlural(n, 'čaká', 'čakajú', 'čaká')} ${n} ${csPlural(n, 'žiadosť', 'žiadosti', 'žiadostí')}`,
        moreInApp: (n: number) => `…a ${n} ${csPlural(n, 'ďalšia', 'ďalšie', 'ďalších')} v aplikácii.`,
        openApp: 'Otvoriť aplikáciu',
        approve: 'Schváliť',
        decline: 'Zamietnuť',
        approved: 'Schválené',
        declined: 'Zamietnuté',
        decided: {
            not_allowed: 'O tejto žiadosti rozhodovať nemôžete.',
            not_found: 'Táto žiadosť už neexistuje.',
            already: 'Už je rozhodnuté.',
            blocked: 'Nedá sa schváliť — zmena koliduje s rozpisom preberajúceho.',
            overlap: 'Nedá sa schváliť — prekrýva sa s iným voľnom.',
            gone: 'Táto rola už neexistuje.',
            error: 'Niečo sa pokazilo. Skúste to v aplikácii.',
        } as Record<string, string>,
        badButton: 'Platnosť tlačidla vypršala.',
        confirmed: (n: number) =>
            n === 0 ? 'Všetko už bolo potvrdené.' : `${csPlural(n, 'Potvrdená', 'Potvrdené', 'Potvrdených')} ${n} ${csPlural(n, 'zmena', 'zmeny', 'zmien')}.`,
        kind: {
            vacation: 'Dovolenka', sick: 'PN', other: 'Voľno', ocr: 'OČR', comp_time: 'Náhradné voľno',
            unpaid: 'Neplatené voľno', doctor: 'Lekár', sick_day: 'Sick day', business_trip: 'Služobná cesta', home_office: 'Home office',
            parental: 'Materská / rodičovská', obstacle: 'Prekážka na strane zamestnávateľa',
        } as Record<string, string>,
        reqKind: { name: 'Zmena mena', swap: 'Výmena zmeny', role: 'Žiadosť o rolu', complaint: 'Sťažnosť', other: 'Žiadosť' } as Record<string, string>,
        anonymous: 'Anonymne',
        openTitle: 'Voľné zmeny',
        noOpen: 'Teraz nie sú žiadne voľné zmeny.',
        openCount: (n: number) => `🙋 Voľné zmeny (${n})`,
        busyNote: 'v tom čase máte zmenu',
        moreOpenInApp: (n: number) => `…a ${n} ${csPlural(n, 'ďalšia', 'ďalšie', 'ďalších')} v aplikácii.`,
        claim: {
            ok: '✓ Je vaša. Vedúci ju pridá do rozpisu.',
            taken: 'Niekto bol rýchlejší — zmena je obsadená.',
            busy: 'V tom čase už máte zmenu.',
            past: 'Táto zmena už začala.',
            not_found: 'Táto voľná zmena už neexistuje.',
            not_allowed: 'Voľné zmeny prideľuje vedúci v aplikácii.',
            error: 'Niečo sa pokazilo. Skúste to v aplikácii.',
        } as Record<string, string>,
    },
    uk: {
        welcome: (name: string) => `Готово${name ? `, ${name}` : ''}! Цей чат тепер пов’язаний із Shiftella.\nСповіщення надходитимуть сюди, а все інше — у меню нижче.`,
        startUnlinked: 'Привіт! Я бот <b>Shiftella</b> — сповіщення про зміни, новини команди та швидкі відповіді про ваш графік.\n\nЩоб пов’язати цей чат, відкрийте застосунок: <b>Налаштування → Сповіщення → Telegram → Під’єднати</b>.',
        badCode: 'Посилання застаріло або вже використане. У застосунку натисніть <b>Під’єднати Telegram</b> ще раз.',
        notLinked: 'Цей чат не пов’язаний з обліковим записом Shiftella. Пов’яжіть його в застосунку: <b>Налаштування → Сповіщення → Telegram</b>.',
        stopped: 'Від’єднано. Більше нічого не надсилатиму. Пов’язати знову можна будь-коли в застосунку.',
        stopNotLinked: 'Цей чат не пов’язаний — нічого від’єднувати.',
        plan: 'Сповіщення в Telegram входять до тарифу <b>Team</b>. Попросіть власника облікового запису перейти на нього.',
        unknown: 'Цього я не знаю — скористайтеся меню нижче або /help.',
        privateOnly: 'Я працюю лише в особистому чаті.',
        error: 'Щось пішло не так. Спробуйте, будь ласка, за хвилину.',
        help: [
            '<b>Shiftella bot</b>',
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
        ].join('\n'),
        shiftsTitle: 'Ваші зміни · найближчі 7 днів',
        shiftsRange: (range: string) => `Ваші зміни · ${range}`,
        noShifts: 'На найближчі 7 днів змін немає.',
        noShiftsRange: 'Цього тижня змін немає.',
        prevWeek: '◀ Попередній',
        nextWeek: 'Наступний тиждень ▶',
        prevMonth: '◀ Попередній місяць',
        nextMonth: 'Наступний місяць ▶',
        thisWeek: 'Цей тиждень',
        thisMonth: 'Цей місяць',
        refresh: '🔄 Оновити',
        languageTitle: 'Мова бота',
        languageSet: 'Готово — тепер я розмовляю українською. Сповіщення в Telegram теж будуть українською.',
        confirmAll: 'Підтвердити зміни',
        allDay: 'увесь день',
        todayTitle: 'Сьогодні',
        noShiftToday: 'Сьогодні у вас немає зміни.',
        alsoOn: 'Разом з вами',
        nobodyElse: 'Більше нікого не заплановано.',
        clockedIn: (t: string) => `На роботі з ${t}.`,
        hoursTitle: (month: string) => `Години · ${month}`,
        worked: 'Відпрацьовано',
        planned: 'Заплановано',
        breaksNote: 'після обов’язкових перерв',
        newsTitle: 'Останні оголошення',
        noNews: 'Оголошень поки немає.',
        noRequests: 'На ваше рішення нічого не чекає.',
        cantReview: 'Ви не розглядаєте запити у своїй команді.',
        briefOnly: 'Ранкове зведення — для керівників.',
        requestsTitle: (n: number) => `На ваше рішення ${ukPlural(n, 'чекає', 'чекають', 'чекають')} ${n} ${ukPlural(n, 'запит', 'запити', 'запитів')}`,
        moreInApp: (n: number) => `…і ще ${n} у застосунку.`,
        openApp: 'Відкрити застосунок',
        approve: 'Схвалити',
        decline: 'Відхилити',
        approved: 'Схвалено',
        declined: 'Відхилено',
        decided: {
            not_allowed: 'Ви не можете вирішувати цей запит.',
            not_found: 'Цього запиту вже немає.',
            already: 'Рішення вже ухвалено.',
            blocked: 'Не можна схвалити — зміна збігається з графіком того, хто її бере.',
            overlap: 'Не можна схвалити — перетинається з іншою відсутністю.',
            gone: 'Цієї ролі вже немає.',
            error: 'Щось пішло не так. Спробуйте в застосунку.',
        } as Record<string, string>,
        badButton: 'Ця кнопка вже не діє.',
        confirmed: (n: number) =>
            n === 0 ? 'Усе вже було підтверджено.' : `Підтверджено ${n} ${ukPlural(n, 'зміну', 'зміни', 'змін')}.`,
        kind: {
            vacation: 'Відпустка', sick: 'Лікарняний', other: 'Відсутність', ocr: 'Догляд за членом родини (OČR)', comp_time: 'Відгул',
            unpaid: 'Відпустка за свій рахунок', doctor: 'Лікар', sick_day: 'Sick day', business_trip: 'Відрядження', home_office: 'Робота з дому',
            parental: 'Декретна відпустка', obstacle: 'Простій з вини роботодавця',
        } as Record<string, string>,
        reqKind: { name: 'Зміна імені', swap: 'Обмін змінами', role: 'Запит на роль', complaint: 'Скарга', other: 'Запит' } as Record<string, string>,
        anonymous: 'Анонімно',
        openTitle: 'Вільні зміни',
        noOpen: 'Зараз вільних змін немає.',
        openCount: (n: number) => `🙋 Вільні зміни (${n})`,
        busyNote: 'у цей час у вас зміна',
        moreOpenInApp: (n: number) => `…і ще ${n} у застосунку.`,
        claim: {
            ok: '✓ Зміна ваша. Керівник додасть її в графік.',
            taken: 'Хтось був швидшим — зміну вже взяли.',
            busy: 'У цей час у вас уже є зміна.',
            past: 'Ця зміна вже почалася.',
            not_found: 'Цієї вільної зміни вже немає.',
            not_allowed: 'Вільні зміни призначає керівник у застосунку.',
            error: 'Щось пішло не так. Спробуйте в застосунку.',
        } as Record<string, string>,
    },
};

export type Copy = typeof S.en;
export const copy = (lang: Lang): Copy => S[lang] as Copy;

/** Czech (and Slovak) plural pick: (1) one, (2–4) few, (else) many. */
export function csPlural(n: number, one: string, few: string, many: string): string {
    if (n === 1) return one;
    if (n >= 2 && n <= 4) return few;
    return many;
}

export { ukPlural };

// --- Prague time ------------------------------------------------------------------------

const LOCALE: Record<Lang, string> = { cs: 'cs-CZ', en: 'en-GB', sk: 'sk-SK', uk: 'uk-UA' };
const locale = (lang: Lang) => LOCALE[lang];
/** Czech and Slovak write "8:00"; English and Ukrainian "08:00". */
const shortHour = (lang: Lang) => lang === 'cs' || lang === 'sk';

/** [start of today, start of today + n days) in Prague. */
export function daysWindow(now: Date, n: number): { from: Date; to: Date } {
    const { y, m, d } = pragueDate(now);
    return { from: pragueMidnight(y, m, d), to: pragueMidnight(y, m, d + n) };
}

/** [first of this month, first of next month) in Prague; `offset` months away (−1 = last month). */
export function monthWindow(now: Date, offset = 0): { from: Date; to: Date } {
    const { y, m } = pragueDate(now);
    return { from: pragueMidnight(y, m + offset, 1), to: pragueMidnight(y, m + offset + 1, 1) };
}

/** The /shifts page: week `offset` = [today + 7·offset days, +7 days) in Prague. */
export function weekWindow(now: Date, offset = 0): { from: Date; to: Date } {
    const { y, m, d } = pragueDate(now);
    return { from: pragueMidnight(y, m, d + 7 * offset), to: pragueMidnight(y, m, d + 7 * offset + 7) };
}

/**
 * Start of the /shifts "Confirm all" window: the window's start, or the earliest
 * listed shift when that started earlier (an overnight shift already in
 * progress). telegram_confirm_shifts only confirms shifts starting at or after
 * it, so starting at the window would skip that one.
 */
export function confirmFrom(windowFrom: Date, rows: { starts_at: string }[]): Date {
    let min = windowFrom.getTime();
    for (const r of rows) {
        const t = new Date(r.starts_at).getTime();
        if (!Number.isNaN(t) && t < min) min = t;
    }
    // Callback data carries whole seconds: round down so the shift stays inside.
    return new Date(Math.floor(min / 1000) * 1000);
}

export function fmtTime(iso: string | Date, lang: Lang): string {
    return new Intl.DateTimeFormat(locale(lang), { timeZone: TZ, hour: shortHour(lang) ? 'numeric' : '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(iso));
}

/** "po 25. 11." / "Mon 25 Nov" / "пн 25.11". */
export function fmtDay(iso: string | Date, lang: Lang): string {
    const opts: Intl.DateTimeFormatOptions =
        lang === 'en' ? { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short' } : { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'numeric' };
    return new Intl.DateTimeFormat(locale(lang), opts).format(new Date(iso)).replace(/,/g, '');
}

/** "listopad 2026" / "November 2026". */
export function fmtMonth(at: Date, lang: Lang): string {
    return new Intl.DateTimeFormat(locale(lang), { timeZone: TZ, month: 'long', year: 'numeric' }).format(at);
}

/** "82,5 h" / "82.5 h". */
export function fmtHours(h: number, lang: Lang): string {
    const r = Math.round(h * 10) / 10;
    return `${lang === 'en' ? String(r) : String(r).replace('.', ',')} ${lang === 'uk' ? 'год' : 'h'}`;
}

// --- Hours: the same rule as My hours (src/features/shifts/shiftStats.ts) ---------------

/** −30 min for every started 6-hour block (triggers at 6h 1m, 12h 1m, …). */
export function calculateNetHours(grossHours: number): number {
    if (grossHours <= 0) return 0;
    const breakCount = Math.floor((grossHours - 0.0001) / 6);
    return Math.max(0, grossHours - breakCount * 0.5);
}

/** Net hours of worked shifts (open ones count up to `now`), like My hours. */
export function workedNetHours(shifts: { started_at: string; ended_at: string | null }[], now: number): number {
    return shifts.reduce((sum, s) => {
        const start = new Date(s.started_at).getTime();
        const end = s.ended_at ? new Date(s.ended_at).getTime() : now;
        return sum + calculateNetHours(Math.max(0, (end - start) / 3_600_000));
    }, 0);
}

// --- Formatting ----------------------------------------------------------------------------

export interface ShiftRow {
    starts_at: string;
    ends_at: string;
    all_day: boolean;
    location?: string | null;
    confirmed?: boolean;
}

export function shiftLine(s: ShiftRow, lang: Lang, withDay = true): string {
    const time = s.all_day ? copy(lang).allDay : `${fmtTime(s.starts_at, lang)}–${fmtTime(s.ends_at, lang)}`;
    const mark = s.confirmed === undefined ? '•' : s.confirmed ? '✓' : '○';
    const head = withDay ? `<b>${escapeHtml(fmtDay(s.starts_at, lang))}</b> · ${escapeHtml(time)}` : `<b>${escapeHtml(time)}</b>`;
    return `${mark} ${head}${s.location ? ` · ${escapeHtml(s.location)}` : ''}`;
}

/**
 * The /shifts list. Without `range` it is "the next 7 days"; with one (a later
 * week from the arrows) the title names the days, e.g. "Mon 1 Dec – Sun 7 Dec".
 */
export function formatShifts(rows: ShiftRow[], lang: Lang, range?: { from: Date; to: Date }): string {
    const c = copy(lang);
    const title = range
        ? c.shiftsRange(`${fmtDay(range.from, lang)} – ${fmtDay(new Date(range.to.getTime() - 60_000), lang)}`)
        : c.shiftsTitle;
    const body = rows.length === 0 ? (range ? c.noShiftsRange : c.noShifts) : rows.map((r) => shiftLine(r, lang)).join('\n');
    return `<b>${escapeHtml(title)}</b>\n${body}`;
}

export function formatToday(
    mine: ShiftRow[],
    colleagues: { name: string; starts_at: string; ends_at: string; all_day: boolean }[],
    clockedInAt: string | null,
    lang: Lang,
): string {
    const c = copy(lang);
    const lines = [`<b>${c.todayTitle} · ${escapeHtml(fmtDay(new Date(), lang))}</b>`];
    if (mine.length === 0) lines.push(c.noShiftToday);
    else lines.push(...mine.map((r) => shiftLine({ ...r, confirmed: undefined }, lang, false)));
    if (clockedInAt) lines.push(c.clockedIn(escapeHtml(fmtTime(clockedInAt, lang))));
    if (mine.length > 0) {
        lines.push('', `<b>${c.alsoOn}</b>`);
        if (colleagues.length === 0) lines.push(c.nobodyElse);
        else
            lines.push(
                ...colleagues.map(
                    (p) => `• ${escapeHtml(p.name)} · ${escapeHtml(p.all_day ? c.allDay : `${fmtTime(p.starts_at, lang)}–${fmtTime(p.ends_at, lang)}`)}`,
                ),
            );
    }
    return lines.join('\n');
}

export function formatHours(
    worked: { hours: number; shifts: number },
    planned: { hours: number; shifts: number },
    month: Date,
    lang: Lang,
): string {
    const c = copy(lang);
    const n = (k: number) =>
        lang === 'cs'
            ? `${k} ${csPlural(k, 'směna', 'směny', 'směn')}`
            : lang === 'sk'
              ? `${k} ${csPlural(k, 'zmena', 'zmeny', 'zmien')}`
              : lang === 'uk'
                ? `${k} ${ukPlural(k, 'зміна', 'зміни', 'змін')}`
                : `${k} shift${k === 1 ? '' : 's'}`;
    return [
        `<b>${escapeHtml(c.hoursTitle(fmtMonth(month, lang)))}</b>`,
        `${c.worked}: <b>${fmtHours(worked.hours, lang)}</b> · ${n(worked.shifts)}`,
        `${c.planned}: ${fmtHours(planned.hours, lang)} · ${n(planned.shifts)}`,
        `<i>${c.breaksNote}</i>`,
    ].join('\n');
}

export function formatNews(items: { title: string; body: string; pinned: boolean; created_at: string }[], lang: Lang): string {
    const c = copy(lang);
    if (items.length === 0) return c.noNews;
    const blocks = items.map(
        (a) => `${a.pinned ? '📌 ' : ''}<b>${escapeHtml(truncate(a.title, 120))}</b> · <i>${escapeHtml(fmtDay(a.created_at, lang))}</i>\n${escapeHtml(truncate(a.body, 600))}`,
    );
    return [`<b>${c.newsTitle}</b>`, ...blocks].join('\n\n');
}

export interface PendingRequest {
    kind: 'timeoff' | 'name' | 'swap' | 'member';
    id: string;
    who?: string | null;
    type?: string | null; // time-off kind / member-request kind
    starts_on?: string;
    ends_on?: string;
    from?: string;
    to?: string;
    taker?: string | null;
    starts_at?: string;
    ends_at?: string;
    all_day?: boolean;
    location?: string | null;
    subject?: string | null;
    role?: string | null;
}

/** "25. 11. – 28. 11." from YYYY-MM-DD dates (no timezone shift: they're calendar days). */
export function fmtDateRange(a: string, b: string, lang: Lang): string {
    const f = (s: string) => {
        const [y, m, d] = s.split('-').map(Number);
        return new Intl.DateTimeFormat(locale(lang), { timeZone: 'UTC', day: 'numeric', month: lang === 'en' ? 'short' : 'numeric' }).format(new Date(Date.UTC(y, m - 1, d)));
    };
    return a === b ? f(a) : `${f(a)} – ${f(b)}`;
}

/** One request as a short HTML card (no complaint text, anonymous stays anonymous). */
export function formatRequest(r: PendingRequest, lang: Lang): string {
    const c = copy(lang);
    const who = escapeHtml(r.who || c.anonymous);
    switch (r.kind) {
        case 'timeoff':
            return `<b>${escapeHtml(c.kind[r.type ?? 'other'] ?? c.kind.other)}</b> · ${who}\n${escapeHtml(fmtDateRange(r.starts_on ?? '', r.ends_on ?? '', lang))}`;
        case 'name':
            return `<b>${c.reqKind.name}</b> · ${who}\n${escapeHtml(r.from ?? '')} → ${escapeHtml(r.to ?? '')}`;
        case 'swap': {
            const when = r.starts_at
                ? `${fmtDay(r.starts_at, lang)} · ${r.all_day ? c.allDay : `${fmtTime(r.starts_at, lang)}–${fmtTime(r.ends_at ?? r.starts_at, lang)}`}`
                : '';
            return `<b>${c.reqKind.swap}</b> · ${who} → ${escapeHtml(r.taker || '—')}\n${escapeHtml([when, r.location].filter(Boolean).join(' · '))}`;
        }
        default: {
            const k = r.type === 'role' || r.type === 'complaint' ? r.type : 'other';
            const detail = k === 'role' ? r.role : k === 'complaint' ? null : r.subject;
            return `<b>${c.reqKind[k]}</b> · ${who}${detail ? `\n${escapeHtml(truncate(detail, 200))}` : ''}`;
        }
    }
}

export interface OpenShiftRow {
    id: string;
    starts_at: string;
    ends_at: string;
    role?: string | null;
    note?: string | null;
    location?: string | null;
    busy?: boolean;
}

/** One open shift as a short HTML card: when · where · role, the note, and "you're busy then". */
export function formatOpenShift(o: OpenShiftRow, lang: Lang): string {
    const c = copy(lang);
    const head = `<b>${escapeHtml(fmtDay(o.starts_at, lang))} · ${escapeHtml(`${fmtTime(o.starts_at, lang)}–${fmtTime(o.ends_at, lang)}`)}</b>`;
    const where = [o.location, o.role].filter(Boolean).map((x) => escapeHtml(x)).join(' · ');
    const lines = [`🙋 ${head}${where ? ` · ${where}` : ''}`];
    if (o.note) lines.push(`<i>${escapeHtml(truncate(o.note, 200))}</i>`);
    if (o.busy) lines.push(`⚠️ ${escapeHtml(c.busyNote)}`);
    return lines.join('\n');
}
