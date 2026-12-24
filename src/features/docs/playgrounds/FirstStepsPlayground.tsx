import { useState, type ReactNode } from 'react';
import {
    BuildingsIcon,
    CalendarBlankIcon,
    ChartBarIcon,
    CheckCircleIcon,
    CheckIcon,
    DotsThreeOutlineIcon,
    GearIcon,
    MagnifyingGlassIcon,
    MegaphoneIcon,
    QuestionIcon,
    SignInIcon,
    SquaresFourIcon,
    UserCircleGearIcon,
    type Icon,
} from '@phosphor-icons/react';
import type { Language, TranslationKey } from '@shared/i18n/translations';
import { usePreferences } from '@shared/preferences/PreferencesContext';
import { MIN_PASSWORD } from '@features/auth/authFlows';
import { formatDateLong, formatTime } from '@shared/utils/date';
import { Action, Choice, FOCUS, Outcome, Panel, Switch, type Tone } from './kit';
import { ORG } from './attendanceKit';
import { ShiftLine } from './scheduleKit';
import { PEOPLE, Suggestions, TextField, WideAction, fill } from './setupKit';

/**
 * --- PLAYGROUND: your first day (article first-steps) ---
 * Jana Veselá, the café's new hire, goes through the article's steps, each one
 * ticking off when done:
 *   1. join — the accept-invite page (AcceptInvitePage.tsx): username pre-filled
 *      from the email (the provisioning trigger, 20261124120000), the same
 *      username rule, 8+ character password (MIN_PASSWORD), matching confirmation;
 *   2. sign in — email or username (LoginPage.tsx: an "@" means email; a
 *      username is matched as typed by username-login), one generic error;
 *   3. find your shifts — nothing until the rota is published, then Home's
 *      "Next shift" card (with Confirm) and Schedule → My shifts;
 *   4. find your way — the staff tab bar / sidebar (navigation.ts) and Settings.
 * Nothing is saved; passwords stay in this page only.
 */

type Stage = 'join' | 'signin' | 'shifts' | 'menu';
const STAGES: Stage[] = ['join', 'signin', 'shifts', 'menu'];

const JANA = PEOPLE.jana;
/** Mirrors AcceptInvitePage / Settings and the DB unique_username rule. */
const USERNAME_RE = /^[a-z0-9._-]{3,30}$/;
/** Usernames already in the café (taken). */
const TAKEN = [PEOPLE.eva.username, PEOPLE.tomas.username, PEOPLE.klara.username, PEOPLE.jakub.username];

/** Jana's first published week (local wall-clock times; "now" is Mon 4 Jan 2027). */
const SHIFTS = [
    { id: 's1', starts_at: '2027-01-05T07:00:00', ends_at: '2027-01-05T15:00:00', loc: 'Karlín' },
    { id: 's2', starts_at: '2027-01-07T11:00:00', ends_at: '2027-01-07T19:00:00', loc: 'Vinohrady' },
];

type PageId = 'home' | 'schedule' | 'myHours' | 'announcements' | 'requests' | 'settings' | 'help' | 'search';
const PAGE_KEY: Record<Exclude<PageId, 'search'>, TranslationKey> = {
    home: 'nav.home',
    schedule: 'nav.schedule',
    myHours: 'nav.myHours',
    announcements: 'nav.announcements',
    requests: 'nav.requests',
    settings: 'nav.settings',
    help: 'nav.help',
};
/** The real tab bar's short names (navigation.ts shortLabelKey): the full ones don't fit five across. */
const BAR_KEY: Partial<Record<PageId, TranslationKey>> = { myHours: 'nav.myHoursShort', announcements: 'nav.announcementsShort' };
const PAGE_ICON: Record<PageId, Icon> = {
    home: SquaresFourIcon,
    schedule: CalendarBlankIcon,
    myHours: ChartBarIcon,
    announcements: MegaphoneIcon,
    requests: UserCircleGearIcon,
    settings: GearIcon,
    help: QuestionIcon,
    search: MagnifyingGlassIcon,
};
/** The staff tab bar (navigation.ts mobileSlot.staff) and what sits under More. */
const BAR: PageId[] = ['home', 'schedule', 'myHours', 'announcements'];
const MORE: PageId[] = ['requests', 'settings', 'help'];
const SIDEBAR: PageId[] = ['home', 'schedule', 'myHours', 'announcements', 'requests', 'settings', 'help'];

interface Copy {
    steps: Record<Stage, string>;
    pwHint: string;
    tryName: string;
    joined: string;
    joinedWhy: string;
    toSignIn: string;
    tryLogin: string;
    notJoined: string;
    genericWhy: string;
    signedInEmail: string;
    signedInUser: string;
    signedInWhy: string;
    toShifts: string;
    publishedSwitch: string;
    publishedHint: string;
    homeEmpty: string;
    mineEmpty: string;
    draft: string;
    draftWhy: string;
    live: string;
    liveWhy: string;
    confirmedWhy: string;
    toMenu: string;
    device: string;
    phone: string;
    computer: string;
    tapHint: string;
    pages: Record<PageId, string>;
    moreOpen: string;
    settingsDone: string;
}

const COPY: Record<Language, Copy> = {
    cs: {
        steps: { join: 'Připojit se z pozvánky', signin: 'Přihlásit se', shifts: 'Najít své směny', menu: 'Zorientovat se' },
        pwHint: 'Stačí vymyšlené heslo — nic se neukládá.',
        tryName: 'Zkuste:',
        joined: 'Jste v týmu {org}',
        joinedWhy: 'Odteď se přihlašujete e-mailem {email} nebo jménem {username} a tímto heslem.',
        toSignIn: 'Pokračovat k přihlášení',
        tryLogin: 'Zkuste:',
        notJoined: 'Účet ještě není hotový: heslo si nastavíte až při přijetí pozvánky (krok 1).',
        genericWhy: 'Aplikace neprozradí, co přesně bylo špatně, aby nikdo nemohl hádat účty.',
        signedInEmail: 'Přihlášeno e-mailem',
        signedInUser: 'Přihlášeno uživatelským jménem',
        signedInWhy: 'Funguje obojí se stejným heslem. Obsahuje-li zadaný text „@“, bere se jako e-mail, jinak jako uživatelské jméno.',
        toShifts: 'Pokračovat ke směnám',
        publishedSwitch: 'Vedoucí zveřejnil rozpis',
        publishedHint: 'Přepněte a sledujte, co se změní.',
        homeEmpty: 'Na Domů zatím žádná další směna.',
        mineEmpty: 'Zatím žádné směny.',
        draft: 'Rozpis je zatím koncept',
        draftWhy: 'Koncepty vidí jen plánující. Vaše směny se objeví, jakmile vedoucí rozpis zveřejní.',
        live: 'Rozpis je zveřejněný',
        liveWhy: 'Obě směny jsou v sekci {where} a ta nejbližší i na Domů. Přišlo vám k tomu upozornění.',
        confirmedWhy: 'Vedoucí vidí, že o směně víte. Potvrzení je konečné — zrušit ho může jen vedoucí.',
        toMenu: 'Pokračovat k menu',
        device: 'Kde aplikaci máte?',
        phone: 'Telefon',
        computer: 'Počítač',
        tapHint: 'Klepněte na položku menu.',
        pages: {
            home: 'Domů: příchod a odchod, kdo je právě v práci a vaše další směna.',
            schedule: 'Rozpis: {mine} jsou vaše směny, {team} celý tým.',
            myHours: 'Moje hodiny: odpracovaný čas po dnech a měsících.',
            announcements: 'Oznámení od vedení.',
            requests: 'Žádosti: dovolená a jiné volno, výměny směn.',
            settings: 'Nastavení: jazyk, motiv a formát času.',
            help: 'Nápověda: návody jako tento.',
            search: '{search} (⌘K / Ctrl+K) otevře na počítači libovolnou stránku podle názvu.',
        },
        moreOpen: 'Pod „{more}“ je zbytek menu.',
        settingsDone: 'Tady změníte jazyk, motiv i formát času (24 h / 12 h).',
    },
    en: {
        steps: { join: 'Join from the invitation', signin: 'Sign in', shifts: 'Find your shifts', menu: 'Find your way' },
        pwHint: 'Any made-up password — nothing is saved.',
        tryName: 'Try:',
        joined: 'You’re in the {org} team',
        joinedWhy: 'From now on you sign in with {email} or {username} and this password.',
        toSignIn: 'Go on to sign in',
        tryLogin: 'Try:',
        notJoined: 'The account isn’t finished yet: you set the password when you accept the invitation (step 1).',
        genericWhy: 'The app doesn’t say which part was wrong, so nobody can guess accounts.',
        signedInEmail: 'Signed in with your email',
        signedInUser: 'Signed in with your username',
        signedInWhy: 'Both work with the same password. Text with an “@” is taken as an email, anything else as a username.',
        toShifts: 'Go on to your shifts',
        publishedSwitch: 'The manager has published the rota',
        publishedHint: 'Flip it and watch what changes.',
        homeEmpty: 'No next shift on Home yet.',
        mineEmpty: 'No shifts yet.',
        draft: 'The rota is still a draft',
        draftWhy: 'Only planners see drafts. Your shifts appear as soon as a manager publishes the rota.',
        live: 'The rota is published',
        liveWhy: 'Both shifts are in {where}, and the next one is on Home too. You got a notification about it.',
        confirmedWhy: 'The manager sees that you know about the shift. Confirming is final — only a manager can reset it.',
        toMenu: 'Go on to the menu',
        device: 'Where do you use the app?',
        phone: 'Phone',
        computer: 'Computer',
        tapHint: 'Tap a menu item.',
        pages: {
            home: 'Home: clock in and out, who is at work right now, and your next shift.',
            schedule: 'Schedule: {mine} are your shifts, {team} the whole team’s.',
            myHours: 'My hours: your worked time by day and month.',
            announcements: 'News from the management.',
            requests: 'Requests: holiday and other time off, shift swaps.',
            settings: 'Settings: language, theme and time format.',
            help: 'Help: how-tos like this one.',
            search: '{search} (⌘K / Ctrl+K) opens any page by its name on a computer.',
        },
        moreOpen: 'The rest of the menu is under “{more}”.',
        settingsDone: 'Change the language, theme and time format (24 h / 12 h) here.',
    },
    sk: {
        steps: { join: 'Pripojiť sa z pozvánky', signin: 'Prihlásiť sa', shifts: 'Nájsť svoje zmeny', menu: 'Zorientovať sa' },
        pwHint: 'Stačí vymyslené heslo — nič sa neukladá.',
        tryName: 'Skúste:',
        joined: 'Ste v tíme {org}',
        joinedWhy: 'Odteraz sa prihlasujete e-mailom {email} alebo menom {username} a týmto heslom.',
        toSignIn: 'Pokračovať na prihlásenie',
        tryLogin: 'Skúste:',
        notJoined: 'Účet ešte nie je hotový: heslo si nastavíte až pri prijatí pozvánky (krok 1).',
        genericWhy: 'Aplikácia neprezradí, čo presne bolo zle, aby nikto nemohol hádať účty.',
        signedInEmail: 'Prihlásené e-mailom',
        signedInUser: 'Prihlásené používateľským menom',
        signedInWhy: 'Funguje oboje s rovnakým heslom. Ak text obsahuje „@“, berie sa ako e-mail, inak ako používateľské meno.',
        toShifts: 'Pokračovať na zmeny',
        publishedSwitch: 'Vedúci zverejnil rozpis',
        publishedHint: 'Prepnite a sledujte, čo sa zmení.',
        homeEmpty: 'Na Domov zatiaľ žiadna ďalšia zmena.',
        mineEmpty: 'Zatiaľ žiadne zmeny.',
        draft: 'Rozpis je zatiaľ koncept',
        draftWhy: 'Koncepty vidia len plánujúci. Vaše zmeny sa zobrazia, keď vedúci rozpis zverejní.',
        live: 'Rozpis je zverejnený',
        liveWhy: 'Obe zmeny sú v sekcii {where} a tá najbližšia aj na Domov. Prišlo vám k tomu upozornenie.',
        confirmedWhy: 'Vedúci vidí, že o zmene viete. Potvrdenie je konečné — zrušiť ho môže len vedúci.',
        toMenu: 'Pokračovať na menu',
        device: 'Kde aplikáciu máte?',
        phone: 'Telefón',
        computer: 'Počítač',
        tapHint: 'Ťuknite na položku menu.',
        pages: {
            home: 'Domov: príchod a odchod, kto je práve v práci a vaša ďalšia zmena.',
            schedule: 'Rozpis: {mine} sú vaše zmeny, {team} celý tím.',
            myHours: 'Moje hodiny: odpracovaný čas po dňoch a mesiacoch.',
            announcements: 'Oznámenia od vedenia.',
            requests: 'Žiadosti: dovolenka a iné voľno, výmeny zmien.',
            settings: 'Nastavenia: jazyk, motív a formát času.',
            help: 'Pomocník: návody ako tento.',
            search: '{search} (⌘K / Ctrl+K) otvorí na počítači ľubovoľnú stránku podľa názvu.',
        },
        moreOpen: 'Pod „{more}“ je zvyšok menu.',
        settingsDone: 'Tu zmeníte jazyk, motív aj formát času (24 h / 12 h).',
    },
    uk: {
        steps: { join: 'Приєднатися із запрошення', signin: 'Увійти', shifts: 'Знайти свої зміни', menu: 'Зорієнтуватися' },
        pwHint: 'Підійде вигаданий пароль — нічого не зберігається.',
        tryName: 'Спробуйте:',
        joined: 'Ви в команді {org}',
        joinedWhy: 'Надалі ви входите за {email} або {username} і цим паролем.',
        toSignIn: 'Далі — вхід',
        tryLogin: 'Спробуйте:',
        notJoined: 'Обліковий запис ще не готовий: пароль ви задаєте, коли приймаєте запрошення (крок 1).',
        genericWhy: 'Застосунок не каже, що саме було не так, щоб ніхто не міг вгадувати облікові записи.',
        signedInEmail: 'Вхід за e-mail',
        signedInUser: 'Вхід за ім’ям користувача',
        signedInWhy: 'Обидва способи працюють з тим самим паролем. Текст із «@» вважається e-mail, решта — ім’ям користувача.',
        toShifts: 'Далі — ваші зміни',
        publishedSwitch: 'Керівник опублікував графік',
        publishedHint: 'Перемкніть і подивіться, що зміниться.',
        homeEmpty: 'На Головній поки немає наступної зміни.',
        mineEmpty: 'Поки жодних змін.',
        draft: 'Графік поки чернетка',
        draftWhy: 'Чернетки бачать лише плановики. Ваші зміни з’являться, щойно керівник опублікує графік.',
        live: 'Графік опубліковано',
        liveWhy: 'Обидві зміни є в розділі {where}, а найближча — ще й на Головній. Про це прийшло сповіщення.',
        confirmedWhy: 'Керівник бачить, що ви знаєте про зміну. Підтвердження остаточне — скинути його може лише керівник.',
        toMenu: 'Далі — меню',
        device: 'Де ви користуєтеся застосунком?',
        phone: 'Телефон',
        computer: 'Комп’ютер',
        tapHint: 'Натисніть пункт меню.',
        pages: {
            home: 'Головна: прихід і відхід, хто зараз на роботі, і ваша наступна зміна.',
            schedule: 'Графік: {mine} — ваші зміни, {team} — усієї команди.',
            myHours: 'Мої години: відпрацьований час за днями й місяцями.',
            announcements: 'Оголошення від керівництва.',
            requests: 'Запити: відпустка та інші вихідні, обмін змінами.',
            settings: 'Налаштування: мова, тема та формат часу.',
            help: 'Довідка: інструкції, як ця.',
            search: '{search} (⌘K / Ctrl+K) на комп’ютері відкриває будь-яку сторінку за назвою.',
        },
        moreOpen: 'Решта меню — під «{more}».',
        settingsDone: 'Тут можна змінити мову, тему й формат часу (24 год / 12 год).',
    },
};

interface Result {
    tone: Tone;
    title: string;
    why?: string;
}

export default function FirstStepsPlayground() {
    const { language, t } = usePreferences();
    const c = COPY[language];
    const org = ORG[language];
    const [stage, setStage] = useState<Stage>('join');
    const [done, setDone] = useState<Stage[]>([]);
    const [result, setResult] = useState<Result | null>(null);

    // 1. join
    const [username, setUsername] = useState(JANA.username);
    const [first, setFirst] = useState(JANA.first);
    const [last, setLast] = useState(JANA.last);
    const [password, setPassword] = useState('');
    const [confirm, setConfirm] = useState('');
    const [account, setAccount] = useState<{ username: string; password: string } | null>(null);
    // 2. sign in
    const [login, setLogin] = useState('');
    const [loginPw, setLoginPw] = useState('');
    // 3. shifts
    const [published, setPublished] = useState(false);
    const [confirmed, setConfirmed] = useState(false);
    // 4. menu
    const [device, setDevice] = useState<'phone' | 'computer'>('phone');
    const [page, setPage] = useState<PageId | 'more' | null>(null);

    const tick = (s: Stage) => setDone((d) => (d.includes(s) ? d : [...d, s]));
    const go = (s: Stage) => {
        setStage(s);
        setResult(null);
    };

    const join = () => {
        const uname = username.trim().toLowerCase();
        if (!USERNAME_RE.test(uname)) return setResult({ tone: 'error', title: t('profile.editor.usernameInvalid') });
        if (password.length < MIN_PASSWORD) return setResult({ tone: 'error', title: t('signup.weakPassword', { n: MIN_PASSWORD }) });
        if (password !== confirm) return setResult({ tone: 'error', title: t('invite.passwordMismatch') });
        if (TAKEN.includes(uname)) return setResult({ tone: 'error', title: t('profile.editor.usernameTaken') });
        setAccount({ username: uname, password });
        setUsername(uname);
        tick('join');
        setResult({ tone: 'ok', title: fill(c.joined, { org }), why: fill(c.joinedWhy, { email: JANA.email, username: uname }) });
    };

    const signIn = () => {
        const input = login.trim();
        const isEmail = input.includes('@');
        const fail = (extra = '') => setResult({ tone: 'error', title: t('auth.invalidCredentials'), why: `${account ? c.genericWhy : c.notJoined}${extra}` });
        if (!account) return fail();
        // The sign-in page lower-cases a username before sending it, like the e-mail.
        const who = input.toLowerCase() === (isEmail ? JANA.email : account.username);
        if (!who || loginPw !== account.password) return fail();
        tick('signin');
        setResult({ tone: 'ok', title: isEmail ? c.signedInEmail : c.signedInUser, why: c.signedInWhy });
    };

    const publish = (on: boolean) => {
        setPublished(on);
        if (on) tick('shifts');
        const where = `${t('nav.schedule')} → ${t('schedule.tabMine')}`;
        setResult(on ? { tone: 'ok', title: c.live, why: fill(c.liveWhy, { where }) } : { tone: 'info', title: c.draft, why: c.draftWhy });
    };

    const openPage = (p: PageId | 'more') => {
        setPage(p);
        if (p === 'more') return setResult({ tone: 'info', title: t('nav.more'), why: fill(c.moreOpen, { more: t('nav.more') }) });
        if (p === 'settings') tick('menu');
        const title = p === 'search' ? t('cmd.search') : t(PAGE_KEY[p]);
        const why = fill(c.pages[p], { mine: t('schedule.tabMine'), team: t('schedule.tabTeam'), search: t('cmd.search') });
        setResult({ tone: p === 'settings' ? 'ok' : 'info', title, why: p === 'settings' ? `${why} ${c.settingsDone}` : why });
    };

    const next = SHIFTS[0];
    const nextTime = `${formatTime(next.starts_at)}–${formatTime(next.ends_at)}`;

    return (
        <div className="space-y-3">
            {/* THE ARTICLE'S STEPS: tap to jump, they tick off when done */}
            <ol className="grid grid-cols-1 gap-1.5 @md:grid-cols-2 @3xl:grid-cols-4">
                {STAGES.map((s, i) => {
                    const isDone = done.includes(s);
                    const on = stage === s;
                    return (
                        <li key={s}>
                            <button
                                type="button"
                                aria-pressed={on}
                                onClick={() => go(s)}
                                className={`flex h-full min-h-9 w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left ring-1 transition-colors ${FOCUS} ${
                                    on ? 'bg-white/80 ring-emerald-500/40 dark:bg-white/8 dark:ring-emerald-400/40' : 'bg-white/40 ring-ink/5 hover:bg-white/70 dark:bg-white/3 dark:ring-white/6 dark:hover:bg-white/6'
                                }`}
                            >
                                <span
                                    className={`grid size-6 shrink-0 place-items-center rounded-lg text-caption font-bold ${isDone ? 'bg-emerald-600 text-white' : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'}`}
                                >
                                    {isDone ? <CheckIcon weight="bold" aria-hidden="true" className="size-3.5" /> : i + 1}
                                </span>
                                <span
                                    className={`min-w-0 text-meta font-semibold ${isDone ? 'text-emerald-700 line-through decoration-emerald-600/40 dark:text-emerald-300' : 'text-ink dark:text-white'}`}
                                >
                                    {c.steps[s]}
                                </span>
                            </button>
                        </li>
                    );
                })}
            </ol>

            {stage === 'join' && (
                <Panel title={t('invite.setup')}>
                    {/* Where and as what — like the top of the accept-invite page */}
                    <div className="space-y-2 rounded-xl bg-emerald-500/6 p-2.5 ring-1 ring-emerald-500/15">
                        <p className="flex items-center gap-1.5 text-caption font-semibold text-emerald-700 dark:text-emerald-300">
                            <CheckCircleIcon weight="fill" aria-hidden="true" className="size-4" />
                            {t('invite.invited')}
                        </p>
                        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-meta">
                            <BuildingsIcon weight="bold" aria-hidden="true" className="size-4 shrink-0 text-emerald-600 dark:text-emerald-300" />
                            <span className="font-semibold text-ink dark:text-white">{org}</span>
                            <span className="rounded-md bg-emerald-500/12 px-1.5 py-0.5 text-caption font-semibold text-emerald-800 dark:text-emerald-200">{t('roles.levelName.Employee')}</span>
                        </p>
                        <p className="text-caption break-all text-ink-soft dark:text-slate-400">{JANA.email}</p>
                    </div>
                    {account ? (
                        <Action icon={SignInIcon} onClick={() => go('signin')}>
                            {c.toSignIn}
                        </Action>
                    ) : (
                        <>
                            <p className="text-caption text-pretty text-ink-soft dark:text-slate-400">{t('invite.setupHint')}</p>
                            <TextField label={t('profile.field.username')} value={username} onChange={setUsername} hint={t('invite.usernameHint')} autoComplete="username" />
                            <Suggestions
                                label={c.tryName}
                                items={[{ value: PEOPLE.tomas.username }, { value: 'Jana V' }, { value: JANA.username }]}
                                onPick={setUsername}
                            />
                            <div className="grid gap-2 @sm:grid-cols-2">
                                <TextField label={t('profile.field.firstName')} value={first} onChange={setFirst} autoComplete="given-name" />
                                <TextField label={t('profile.field.lastName')} value={last} onChange={setLast} autoComplete="family-name" />
                            </div>
                            <div className="grid gap-2 @sm:grid-cols-2">
                                <TextField type="password" label={t('auth.password')} value={password} onChange={setPassword} autoComplete="new-password" />
                                <TextField type="password" label={t('auth.confirmPassword')} value={confirm} onChange={setConfirm} autoComplete="new-password" />
                            </div>
                            <p className="text-caption text-ink-soft dark:text-slate-400">{c.pwHint}</p>
                            <WideAction onClick={join}>{t('invite.join', { org })}</WideAction>
                        </>
                    )}
                    {result && <Outcome tone={result.tone} title={result.title} why={result.why} />}
                </Panel>
            )}

            {stage === 'signin' && (
                <Panel title={t('auth.welcomeBack')}>
                    <TextField label={t('auth.emailOrUsername')} value={login} onChange={setLogin} placeholder="you@example.com" autoComplete="username" />
                    <Suggestions
                        label={c.tryLogin}
                        items={[{ value: JANA.email }, { value: account?.username ?? JANA.username }, { value: 'Jana.Vesela' }]}
                        onPick={setLogin}
                    />
                    <TextField type="password" label={t('auth.password')} value={loginPw} onChange={setLoginPw} autoComplete="current-password" />
                    <div className="flex flex-wrap gap-2">
                        <Action icon={SignInIcon} onClick={signIn}>
                            {t('auth.signIn')}
                        </Action>
                        {done.includes('signin') && (
                            <Action quiet onClick={() => go('shifts')}>
                                {c.toShifts}
                            </Action>
                        )}
                    </div>
                    {result && <Outcome tone={result.tone} title={result.title} why={result.why} />}
                </Panel>
            )}

            {stage === 'shifts' && (
                <div className="grid gap-3 @2xl:grid-cols-2">
                    <Panel title={t('nav.home')}>
                        <Switch label={c.publishedSwitch} hint={c.publishedHint} on={published} onChange={publish} />
                        {published ? (
                            // NextShiftCard: date · time · place, Confirm right there
                            <div className="flex flex-wrap items-center gap-2.5 rounded-xl bg-white/70 px-3 py-2 ring-1 ring-ink/5 dark:bg-white/5 dark:ring-white/6">
                                <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-emerald-500/12 text-emerald-600 dark:text-emerald-300">
                                    <CalendarBlankIcon weight="duotone" aria-hidden="true" className="size-4" />
                                </span>
                                <span className="min-w-0 flex-1 basis-40">
                                    <span className="block text-eyebrow text-ink-soft dark:text-slate-400">{t('schedule.nextShift')}</span>
                                    <span className="mt-0.5 block text-meta font-semibold break-words text-ink dark:text-white">
                                        {formatDateLong(next.starts_at)} · {nextTime} · {next.loc}
                                    </span>
                                </span>
                                {confirmed ? (
                                    <span className="flex shrink-0 items-center gap-1 text-meta font-semibold text-emerald-600 dark:text-emerald-300">
                                        <CheckCircleIcon weight="fill" aria-hidden="true" className="size-4" />
                                        {t('confirm.done')}
                                    </span>
                                ) : (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setConfirmed(true);
                                            setResult({ tone: 'ok', title: t('confirm.toastDone'), why: c.confirmedWhy });
                                        }}
                                        className={`h-9 shrink-0 rounded-lg bg-emerald-500/12 px-3 text-meta font-semibold text-emerald-700 ring-1 ring-emerald-500/20 transition-colors hover:bg-emerald-500/20 dark:text-emerald-300 ${FOCUS}`}
                                    >
                                        {t('confirm.action')}
                                    </button>
                                )}
                            </div>
                        ) : (
                            <p className="rounded-xl border border-dashed border-ink/10 px-3 py-2.5 text-caption text-ink-soft dark:border-white/10 dark:text-slate-400">{c.homeEmpty}</p>
                        )}
                    </Panel>
                    <Panel title={`${t('nav.schedule')} → ${t('schedule.tabMine')}`}>
                        {published ? (
                            <ul className="space-y-1.5">
                                {SHIFTS.map((s) => (
                                    <ShiftLine key={s.id} iso={s.starts_at} green title={`${s.loc} · ${formatTime(s.starts_at)}–${formatTime(s.ends_at)}`} />
                                ))}
                            </ul>
                        ) : (
                            <p className="rounded-xl border border-dashed border-ink/10 px-3 py-2.5 text-caption text-ink-soft dark:border-white/10 dark:text-slate-400">{c.mineEmpty}</p>
                        )}
                    </Panel>
                    {result && (
                        <div className="@2xl:col-span-2">
                            <Outcome tone={result.tone} title={result.title} why={result.why} />
                        </div>
                    )}
                    {done.includes('shifts') && (
                        <div className="@2xl:col-span-2">
                            <Action quiet onClick={() => go('menu')}>
                                {c.toMenu}
                            </Action>
                        </div>
                    )}
                </div>
            )}

            {stage === 'menu' && (
                <Panel title={c.steps.menu}>
                    <Choice
                        label={c.device}
                        value={device}
                        onChange={(d) => {
                            setDevice(d);
                            setPage(null);
                            setResult(null);
                        }}
                        options={[
                            { value: 'phone', label: c.phone },
                            { value: 'computer', label: c.computer },
                        ]}
                    />
                    <p className="text-caption text-ink-soft dark:text-slate-400">{c.tapHint}</p>
                    {device === 'phone' ? (
                        <div className="mx-auto w-full max-w-sm space-y-1.5">
                            {page === 'more' || (page && MORE.includes(page as PageId)) ? (
                                <ul className="space-y-1 rounded-xl bg-white/70 p-1.5 ring-1 ring-ink/5 dark:bg-white/5 dark:ring-white/6">
                                    {MORE.map((p) => (
                                        <li key={p}>
                                            <NavItem icon={PAGE_ICON[p]} label={t(PAGE_KEY[p as Exclude<PageId, 'search'>])} on={page === p} onClick={() => openPage(p)} row />
                                        </li>
                                    ))}
                                </ul>
                            ) : null}
                            {/* The staff tab bar: Home, Schedule, My hours, Announcements, More */}
                            <nav className="flex gap-0.5 rounded-2xl bg-white/70 p-1 ring-1 ring-ink/5 dark:bg-white/5 dark:ring-white/6">
                                {BAR.map((p) => (
                                    <NavItem key={p} icon={PAGE_ICON[p]} label={t(PAGE_KEY[p as Exclude<PageId, 'search'>])} short={BAR_KEY[p] && t(BAR_KEY[p])} on={page === p} onClick={() => openPage(p)} />
                                ))}
                                <NavItem icon={DotsThreeOutlineIcon} label={t('nav.more')} on={page === 'more' || MORE.includes(page as PageId)} onClick={() => openPage('more')} />
                            </nav>
                        </div>
                    ) : (
                        <ul className="space-y-1 rounded-xl bg-white/70 p-1.5 ring-1 ring-ink/5 @md:max-w-xs dark:bg-white/5 dark:ring-white/6">
                            <li>
                                <NavItem icon={MagnifyingGlassIcon} label={`${t('cmd.search')} · ⌘K`} on={page === 'search'} onClick={() => openPage('search')} row />
                            </li>
                            {SIDEBAR.map((p) => (
                                <li key={p}>
                                    <NavItem
                                        icon={PAGE_ICON[p]}
                                        label={t(p === 'home' ? 'nav.dashboard' : PAGE_KEY[p as Exclude<PageId, 'search'>])}
                                        on={page === p}
                                        onClick={() => openPage(p)}
                                        row
                                    />
                                </li>
                            ))}
                        </ul>
                    )}
                    {result && <Outcome tone={result.tone} title={result.title} why={result.why} />}
                </Panel>
            )}
        </div>
    );
}

function NavItem({ icon: I, label, short, on, onClick, row }: { icon: Icon; label: ReactNode; short?: string; on: boolean; onClick: () => void; row?: boolean }) {
    return (
        <button
            type="button"
            aria-pressed={on}
            aria-label={typeof label === 'string' ? label : undefined}
            title={typeof label === 'string' ? label : undefined}
            onClick={onClick}
            className={`${row ? 'flex h-9 w-full items-center gap-2 px-2.5 text-left text-meta' : 'flex min-h-11 flex-auto flex-col items-center justify-center gap-0.5 px-0.5 py-1 text-caption @sm:flex-1'} rounded-lg font-semibold transition-colors ${FOCUS} ${
                on ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300' : 'text-ink-soft hover:bg-ink/5 hover:text-ink dark:text-slate-400 dark:hover:bg-white/8 dark:hover:text-white'
            }`}
        >
            <I weight={on ? 'fill' : 'bold'} aria-hidden="true" className="size-4.5 shrink-0" />
            {/* Tab bar: on narrow frames a button is as wide as its label needs, so no word breaks. */}
            <span aria-hidden="true" className={row ? 'min-w-0 break-words' : 'whitespace-nowrap'}>
                {short ?? label}
            </span>
        </button>
    );
}
