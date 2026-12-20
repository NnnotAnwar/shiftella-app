import { useState } from 'react';
import { BellIcon, DeviceMobileIcon } from '@phosphor-icons/react';
import type { Language, TranslationKey } from '@shared/i18n/translations';
import { usePreferences } from '@shared/preferences/PreferencesContext';
import { Choice, FOCUS, Outcome, Panel, Switch, type Tone } from './kit';

/**
 * --- PLAYGROUND: notifications and reminders (article notifications) ---
 * Settings → Notifications (the same four switches as the app) next to the
 * events a person would get, each marked "phone + bell" or "bell only".
 * The rule mirrors the send-push Edge Function: no push at all when Push
 * notifications is off; otherwise an event with a category (shifts / account /
 * requests, as messagesFromWebhook in supabase/functions/_shared/notify.ts
 * assigns them) needs its switch on; announcements have no category. The bell
 * (in-app feed) always shows everything. The Requests switch is shown only to
 * reviewers (rank ≥ 30, as in SettingsPage). Copied here because the app's
 * prefs hook talks to the database (notificationPrefs.ts); nothing is saved.
 */

type Category = 'shifts' | 'account' | 'requests';
interface Prefs {
    push_enabled: boolean;
    shifts: boolean;
    account: boolean;
    requests: boolean;
}
/** DEFAULT_NOTIFICATION_PREFS: a missing row means "all on". */
const DEFAULT_PREFS: Prefs = { push_enabled: true, shifts: true, account: true, requests: true };

type PersonId = 'eva' | 'tomas';
const PEOPLE: Record<PersonId, { name: string; rank: number; level: 'Employee' | 'Admin' }> = {
    eva: { name: 'Eva Dvořáková', rank: 0, level: 'Employee' },
    tomas: { name: 'Tomáš Král', rank: 30, level: 'Admin' },
};
const isReviewer = (p: PersonId) => PEOPLE[p].rank >= 30;

type EventId =
    | 'reminder'
    | 'published'
    | 'changed'
    | 'openShift'
    | 'late'
    | 'digest'
    | 'timeoffDecided'
    | 'nameApproved'
    | 'docExpiring'
    | 'announcement'
    | 'timeoffRequested'
    | 'swapRequested';

const EVENTS: { id: EventId; cat: Category | null; reviewerOnly?: boolean }[] = [
    { id: 'reminder', cat: 'shifts' },
    { id: 'published', cat: 'shifts' },
    { id: 'changed', cat: 'shifts' },
    { id: 'openShift', cat: 'shifts' },
    { id: 'late', cat: 'shifts' },
    { id: 'digest', cat: 'shifts', reviewerOnly: true },
    { id: 'timeoffDecided', cat: 'requests' },
    { id: 'timeoffRequested', cat: 'requests', reviewerOnly: true },
    { id: 'swapRequested', cat: 'requests', reviewerOnly: true },
    { id: 'nameApproved', cat: 'account' },
    { id: 'docExpiring', cat: 'account' },
    { id: 'announcement', cat: null },
];

const CAT_KEY: Record<Category, TranslationKey> = { shifts: 'settings.notif.shifts', account: 'settings.notif.account', requests: 'settings.notif.requests' };

interface Copy {
    who: string;
    arrives: string;
    phone: string;
    bellOnly: string;
    healthCert: string;
    announcement: string;
    meta: Record<EventId, string>;
    whyPushOff: string;
    whyCatOff: string;
    whyCatOn: string;
    whyNoCat: string;
    whyHidden: string;
    on: string;
    off: string;
    tally: string;
    greyed: string;
    personEva: string;
    personTomas: string;
    tapHint: string;
}

const COPY: Record<Language, Copy> = {
    cs: {
        who: 'Čí nastavení?',
        arrives: 'Co dostane {name}',
        phone: 'Telefon + zvonek',
        bellOnly: 'Jen zvonek',
        healthCert: 'Zdravotní průkaz',
        announcement: 'Otevírací doba o svátcích',
        meta: {
            reminder: 'Hodinu před zveřejněnou směnou, pokud ještě není zapsaný příchod.',
            published: 'Vedoucí zveřejnil rozpis na další týden.',
            changed: 'Někdo upravil směnu ve zveřejněném rozpisu.',
            openShift: 'Vedoucí nabídl volnou směnu — kdo dřív přijde.',
            late: '15 minut po začátku směny bez příchodu — dostane ho člověk i jeho vedoucí.',
            digest: 'V 7:00 adminům, když je co hlásit: směny, lidé, volná místa, žádosti.',
            timeoffDecided: 'Odpověď na vlastní žádost o volno.',
            timeoffRequested: 'Někdo z týmu žádá o volno — čeká na schválení.',
            swapRequested: 'Výměna směny čeká na schválení.',
            nameApproved: 'Změna jména v profilu byla schválena.',
            docExpiring: 'Dokument v profilu brzy vyprší (30 dní předem).',
            announcement: 'Nové oznámení pro tým.',
        },
        whyPushOff: 'Přepínač „{push}“ je vypnutý, takže do telefonu nepřijde nic — zvonek to ale ukáže.',
        whyCatOff: 'Patří pod „{switch}“, a ten je vypnutý, takže zůstane jen ve zvonku.',
        whyCatOn: 'Patří pod „{switch}“, který je zapnutý, takže telefon zavibruje a zvonek to ukáže.',
        whyNoCat: 'Oznámení nemají vlastní přepínač — vypne je jen „{push}“.',
        whyHidden: '{name} žádosti neschvaluje, a tak přepínač „{switch}“ nevidí — odpovědi na vlastní žádosti chodí vždy, když je push zapnutý.',
        on: 'zapnuto',
        off: 'vypnuto',
        tally: 'Do telefonu teď dorazí {n} z {total} událostí; ve zvonku zůstane všech {total}.',
        greyed: 'Ostatní přepínače zešednou, ale své nastavení si pamatují pro chvíli, kdy push zase zapnete.',
        personEva: 'Zaměstnanec žádosti neschvaluje, proto nemá přepínač „{switch}“ ani ranní přehled.',
        personTomas: 'Admin schvaluje žádosti, a tak má navíc přepínač „{switch}“ a v 7:00 ranní přehled.',
        tapHint: 'Klepněte na událost a uvidíte proč.',
    },
    en: {
        who: 'Whose settings?',
        arrives: 'What {name} gets',
        phone: 'Phone + bell',
        bellOnly: 'Bell only',
        healthCert: 'Health certificate',
        announcement: 'Opening hours over the holidays',
        meta: {
            reminder: 'An hour before a published shift, unless they’ve already clocked in.',
            published: 'The manager published next week’s rota.',
            changed: 'Someone changed a shift in the published rota.',
            openShift: 'The manager offered an open shift — first come, first served.',
            late: '15 minutes into a shift without a clock-in — sent to the person and their manager.',
            digest: 'At 7:00 to admins when there’s something to say: shifts, people, gaps, requests.',
            timeoffDecided: 'The answer to their own time-off request.',
            timeoffRequested: 'Someone on the team asks for time off — waiting for approval.',
            swapRequested: 'A shift swap waits for approval.',
            nameApproved: 'A name change in their profile was approved.',
            docExpiring: 'A document in their profile expires soon (30 days ahead).',
            announcement: 'A new announcement for the team.',
        },
        whyPushOff: '“{push}” is off, so nothing reaches the phone — the bell still shows it.',
        whyCatOff: 'It belongs to “{switch}”, which is off, so it stays in the bell only.',
        whyCatOn: 'It belongs to “{switch}”, which is on, so the phone buzzes and the bell shows it.',
        whyNoCat: 'Announcements have no switch of their own — only “{push}” turns them off.',
        whyHidden: '{name} doesn’t review requests, so there’s no “{switch}” switch — answers to their own requests always come through while push is on.',
        on: 'on',
        off: 'off',
        tally: '{n} of {total} events now reach the phone; all {total} stay in the bell.',
        greyed: 'The other switches grey out but keep their setting for when push is back on.',
        personEva: 'Employees don’t review requests, so there’s no “{switch}” switch and no morning digest.',
        personTomas: 'Admins review requests, so they get an extra “{switch}” switch and the 7:00 digest.',
        tapHint: 'Tap an event to see why.',
    },
    sk: {
        who: 'Čie nastavenia?',
        arrives: 'Čo dostane {name}',
        phone: 'Telefón + zvonček',
        bellOnly: 'Len zvonček',
        healthCert: 'Zdravotný preukaz',
        announcement: 'Otváracie hodiny cez sviatky',
        meta: {
            reminder: 'Hodinu pred zverejnenou zmenou, ak ešte nie je zapísaný príchod.',
            published: 'Vedúci zverejnil rozpis na budúci týždeň.',
            changed: 'Niekto upravil zmenu vo zverejnenom rozpise.',
            openShift: 'Vedúci ponúkol voľnú zmenu — kto prv príde.',
            late: '15 minút po začiatku zmeny bez príchodu — dostane ho človek aj jeho vedúci.',
            digest: 'O 7:00 adminom, keď je čo hlásiť: zmeny, ľudia, voľné miesta, žiadosti.',
            timeoffDecided: 'Odpoveď na vlastnú žiadosť o voľno.',
            timeoffRequested: 'Niekto z tímu žiada o voľno — čaká na schválenie.',
            swapRequested: 'Výmena zmeny čaká na schválenie.',
            nameApproved: 'Zmena mena v profile bola schválená.',
            docExpiring: 'Dokument v profile čoskoro vyprší (30 dní vopred).',
            announcement: 'Nový oznam pre tím.',
        },
        whyPushOff: 'Prepínač „{push}“ je vypnutý, takže do telefónu nepríde nič — zvonček to však ukáže.',
        whyCatOff: 'Patrí pod „{switch}“, a ten je vypnutý, takže zostane len vo zvončeku.',
        whyCatOn: 'Patrí pod „{switch}“, ktorý je zapnutý, takže telefón zavibruje a zvonček to ukáže.',
        whyNoCat: 'Oznamy nemajú vlastný prepínač — vypne ich len „{push}“.',
        whyHidden: '{name} žiadosti neschvaľuje, a tak prepínač „{switch}“ nevidí — odpovede na vlastné žiadosti chodia vždy, keď je push zapnutý.',
        on: 'zapnuté',
        off: 'vypnuté',
        tally: 'Do telefónu teraz dorazí {n} z {total} udalostí; vo zvončeku zostane všetkých {total}.',
        greyed: 'Ostatné prepínače zosivejú, ale svoje nastavenie si pamätajú na chvíľu, keď push znova zapnete.',
        personEva: 'Zamestnanec žiadosti neschvaľuje, preto nemá prepínač „{switch}“ ani ranný prehľad.',
        personTomas: 'Admin schvaľuje žiadosti, a tak má navyše prepínač „{switch}“ a o 7:00 ranný prehľad.',
        tapHint: 'Ťuknite na udalosť a uvidíte prečo.',
    },
    uk: {
        who: 'Чиї налаштування?',
        arrives: 'Що отримає {name}',
        phone: 'Телефон + дзвіночок',
        bellOnly: 'Лише дзвіночок',
        healthCert: 'Санітарна книжка',
        announcement: 'Години роботи у свята',
        meta: {
            reminder: 'За годину до опублікованої зміни, якщо прихід ще не відмічено.',
            published: 'Керівник опублікував графік на наступний тиждень.',
            changed: 'Хтось змінив зміну в опублікованому графіку.',
            openShift: 'Керівник запропонував вільну зміну — хто перший, того й зміна.',
            late: '15 хвилин після початку зміни без приходу — отримують і працівник, і керівник.',
            digest: 'О 7:00 адміністраторам, якщо є що сказати: зміни, люди, вільні місця, запити.',
            timeoffDecided: 'Відповідь на власний запит про відпустку.',
            timeoffRequested: 'Хтось із команди просить відпустку — чекає на схвалення.',
            swapRequested: 'Обмін змінами чекає на схвалення.',
            nameApproved: 'Зміну імені в профілі схвалено.',
            docExpiring: 'Документ у профілі скоро спливає (за 30 днів).',
            announcement: 'Нове оголошення для команди.',
        },
        whyPushOff: '«{push}» вимкнено, тож на телефон нічого не надійде — але дзвіночок це покаже.',
        whyCatOff: 'Належить до «{switch}», а цей перемикач вимкнено, тож залишиться лише в дзвіночку.',
        whyCatOn: 'Належить до «{switch}», який увімкнено, тож телефон завібрує, а дзвіночок це покаже.',
        whyNoCat: 'Оголошення не мають власного перемикача — їх вимикає лише «{push}».',
        whyHidden: '{name} не розглядає запити, тож перемикача «{switch}» немає — відповіді на власні запити надходять завжди, коли push увімкнено.',
        on: 'увімкнено',
        off: 'вимкнено',
        tally: 'Тепер на телефон надійде {n} з {total} подій; у дзвіночку залишаться всі {total}.',
        greyed: 'Інші перемикачі стають сірими, але зберігають налаштування до моменту, коли push знову ввімкнете.',
        personEva: 'Працівник не розглядає запити, тож у нього немає перемикача «{switch}» і ранкового підсумку.',
        personTomas: 'Адміністратор розглядає запити, тож має додатковий перемикач «{switch}» і підсумок о 7:00.',
        tapHint: 'Натисніть на подію, щоб побачити чому.',
    },
};

const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k] ?? ''));

/** Mirror of send-push fetchPrefs(): push off → nothing; else the category's switch decides. */
const reachesPhone = (prefs: Prefs, cat: Category | null) => prefs.push_enabled && (cat ? prefs[cat] !== false : true);

export default function NotificationsPlayground() {
    const { language, t } = usePreferences();
    const c = COPY[language];
    const [person, setPerson] = useState<PersonId>('eva');
    const [prefsBy, setPrefsBy] = useState<Record<PersonId, Prefs>>({ eva: DEFAULT_PREFS, tomas: DEFAULT_PREFS });
    const [picked, setPicked] = useState<EventId | null>(null);
    const [result, setResult] = useState<{ where: 'settings' | 'events'; tone: Tone; title: string; why: string } | null>(null);

    const prefs = prefsBy[person];
    const reviewer = isReviewer(person);
    const name = PEOPLE[person].name;
    const events = EVENTS.filter((e) => !e.reviewerOnly || reviewer);
    const push = t('settings.notif.push');

    const label = (id: EventId): string => {
        switch (id) {
            case 'reminder':
                return t('notif.shiftReminder', { time: '8:00' });
            case 'published':
                return t('notif.schedulePublished');
            case 'changed':
                return t('notif.shiftChanged');
            case 'openShift':
                return t('notif.openShiftPosted');
            case 'late':
                return t('notif.late15', { name: reviewer ? 'Jakub Marek' : name });
            case 'digest':
                return t('notif.dailyDigest');
            case 'timeoffDecided':
                return t('notif.timeoffApproved');
            case 'timeoffRequested':
                return t('notif.timeoffRequested', { name: 'Klára Horáková' });
            case 'swapRequested':
                return t('notif.swapRequested', { from: 'Jakub Marek', taker: 'Klára Horáková' });
            case 'nameApproved':
                return t('notif.nameApproved');
            case 'docExpiring':
                return t('notif.docExpiring', { what: c.healthCert });
            case 'announcement':
                return `📣 ${c.announcement}`;
        }
    };

    const explain = (id: EventId, p: Prefs): { tone: Tone; why: string } => {
        const ev = EVENTS.find((e) => e.id === id)!;
        if (!p.push_enabled) return { tone: 'info', why: fill(c.whyPushOff, { push }) };
        if (!ev.cat) return { tone: 'ok', why: fill(c.whyNoCat, { push }) };
        if (ev.cat === 'requests' && !reviewer) return { tone: 'ok', why: fill(c.whyHidden, { name, switch: t(CAT_KEY.requests) }) };
        const sw = t(CAT_KEY[ev.cat]);
        return p[ev.cat] ? { tone: 'ok', why: fill(c.whyCatOn, { switch: sw }) } : { tone: 'info', why: fill(c.whyCatOff, { switch: sw }) };
    };

    const pick = (id: EventId) => {
        setPicked(id);
        const { tone, why } = explain(id, prefs);
        setResult({ where: 'events', tone, title: `${label(id)} → ${reachesPhone(prefs, EVENTS.find((e) => e.id === id)!.cat) ? c.phone : c.bellOnly}`, why });
    };

    const set = (key: keyof Prefs, labelKey: TranslationKey, on: boolean) => {
        const next = { ...prefs, [key]: on };
        setPrefsBy((all) => ({ ...all, [person]: next }));
        const n = events.filter((e) => reachesPhone(next, e.cat)).length;
        const tally = fill(c.tally, { n, total: events.length });
        setResult({ where: 'settings', tone: on ? 'ok' : 'info', title: `${t(labelKey)}: ${on ? c.on : c.off}`, why: key === 'push_enabled' && !on ? `${tally} ${c.greyed}` : tally });
    };

    const pickPerson = (p: PersonId) => {
        setPerson(p);
        setPicked(null);
        setResult({
            where: 'settings',
            tone: 'info',
            title: `${PEOPLE[p].name} · ${t(`roles.levelName.${PEOPLE[p].level}` as TranslationKey)}`,
            why: fill(isReviewer(p) ? c.personTomas : c.personEva, { switch: t(CAT_KEY.requests) }),
        });
    };

    const outcome = (where: 'settings' | 'events') => result?.where === where && <Outcome tone={result.tone} title={result.title} why={result.why} />;

    return (
        <div className="grid gap-3 @2xl:grid-cols-2">
            {/* THE APP'S CARD: Settings → Notifications */}
            <Panel title={`${t('nav.settings')} · ${t('settings.notifications')}`}>
                <Choice
                    label={c.who}
                    value={person}
                    onChange={pickPerson}
                    options={(Object.keys(PEOPLE) as PersonId[]).map((p) => ({ value: p, label: `${PEOPLE[p].name} · ${t(`roles.levelName.${PEOPLE[p].level}` as TranslationKey)}` }))}
                />
                <div className="space-y-2.5 rounded-xl bg-white/70 p-3 ring-1 ring-ink/5 dark:bg-white/5 dark:ring-white/6">
                    <Switch label={push} on={prefs.push_enabled} onChange={(v) => set('push_enabled', 'settings.notif.push', v)} />
                    <Switch label={t('settings.notif.shifts')} on={prefs.shifts} disabled={!prefs.push_enabled} onChange={(v) => set('shifts', 'settings.notif.shifts', v)} />
                    <Switch label={t('settings.notif.account')} on={prefs.account} disabled={!prefs.push_enabled} onChange={(v) => set('account', 'settings.notif.account', v)} />
                    {reviewer && (
                        <Switch label={t('settings.notif.requests')} on={prefs.requests} disabled={!prefs.push_enabled} onChange={(v) => set('requests', 'settings.notif.requests', v)} />
                    )}
                    <p className="text-caption text-pretty text-ink-soft dark:text-slate-400">{t('settings.notif.pushHint')}</p>
                </div>
                {outcome('settings')}
            </Panel>

            {/* WHAT ARRIVES: each event, phone + bell or bell only */}
            <Panel title={fill(c.arrives, { name })}>
                <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-caption text-ink-soft dark:text-slate-400">
                    <span>{c.tapHint}</span>
                    <span className="inline-flex items-center gap-1">
                        <DeviceMobileIcon weight="bold" aria-hidden="true" className="size-3.5 text-emerald-600 dark:text-emerald-400" />
                        {c.phone}
                    </span>
                    <span className="inline-flex items-center gap-1">
                        <BellIcon weight="bold" aria-hidden="true" className="size-3.5" />
                        {c.bellOnly}
                    </span>
                </p>
                <ul className="space-y-1.5">
                    {events.map((e) => {
                        const phone = reachesPhone(prefs, e.cat);
                        return (
                            <li key={e.id}>
                                <button
                                    type="button"
                                    aria-pressed={picked === e.id}
                                    onClick={() => pick(e.id)}
                                    className={`flex w-full items-start gap-2 rounded-lg px-2.5 py-1.5 text-left ring-1 transition-colors ${FOCUS} ${
                                        picked === e.id ? 'bg-emerald-500/10 ring-emerald-500/30' : 'bg-white/70 ring-ink/5 hover:bg-white dark:bg-white/5 dark:ring-white/6 dark:hover:bg-white/8'
                                    }`}
                                >
                                    <span className="min-w-0 flex-1">
                                        <span className="block text-meta font-semibold break-words text-ink dark:text-white">{label(e.id)}</span>
                                        <span className="block text-caption text-pretty text-ink-soft dark:text-slate-400">{c.meta[e.id]}</span>
                                    </span>
                                    <span
                                        className={`mt-0.5 inline-flex shrink-0 items-center gap-1 rounded-full px-1.5 py-0.5 text-caption font-semibold ${
                                            phone ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-200' : 'bg-ink/6 text-ink-soft dark:bg-white/8 dark:text-slate-300'
                                        }`}
                                    >
                                        {phone ? <DeviceMobileIcon weight="bold" aria-hidden="true" className="size-3.5" /> : <BellIcon weight="bold" aria-hidden="true" className="size-3.5" />}
                                        <span className="hidden @md:inline">{phone ? c.phone : c.bellOnly}</span>
                                        <span className="sr-only @md:hidden">{phone ? c.phone : c.bellOnly}</span>
                                    </span>
                                </button>
                            </li>
                        );
                    })}
                </ul>
                {outcome('events')}
            </Panel>
        </div>
    );
}
