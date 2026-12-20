import { useState } from 'react';
import { AtIcon, CheckIcon, ClockIcon, EnvelopeSimpleIcon, HourglassMediumIcon, LockIcon, MapPinIcon, PaperPlaneTiltIcon, PencilSimpleIcon, UploadSimpleIcon } from '@phosphor-icons/react';
import { INTL_LOCALE, LANGUAGES, translate, type Language, type TranslationKey } from '@shared/i18n/translations';
import { usePreferences, useLanguageStrings } from '@shared/preferences/PreferencesContext';
import type { TimeFormat } from '@shared/utils/date';
import { AVATAR_PRESETS, defaultPreset, type AvatarPreset } from '@shared/avatars/presets';
import { PresetAvatar } from '@shared/avatars/PresetAvatar';
import { MIN_PASSWORD, isValidEmail } from '@features/auth/authFlows';
import { Action, Choice, FOCUS, Outcome, Panel, type Tone } from './kit';
import { NAMES, fill } from './scheduleKit';
import { LOCATIONS, type LocId } from './attendanceKit';
import { INPUT, LABEL, NOW, TEXTAREA } from './accountKit';

/**
 * --- PLAYGROUND: profile & account (article profile-account) ---
 * Eva's Profile (picture, username, name) next to her Settings (language,
 * time format, default location) with a live preview, plus the "forgot
 * password" flow. Rules are the app's:
 *   • the picture picker = AvatarPicker (ready-made faces from presets.ts,
 *     the default one derived from the id by defaultPreset);
 *   • username = useProfileEditing: 3–30 of a–z 0–9 . _ -, unique, once every
 *     7 days (the regex is copied from there, it isn't exported);
 *   • the name of an employee (rank < 30) is changed only through a request;
 *   • times use the same Intl options as formatTime in utils/date.ts, but with
 *     a local language / 12h choice: the real preference is never touched;
 *   • the reset form validates with isValidEmail and sends nothing here; no
 *     password is ever typed.
 */

const USERNAME_RE = /^[a-z0-9._-]{3,30}$/; // useProfileEditing.ts
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const TAKEN = ['tomas.kral', 'klara.horakova', 'jakub.marek'];
const EVA_ID = 'sample-eva';
const EMAIL = 'eva.dvorakova@example.com';
const SHIFT = { start: '2026-12-22T07:00:00', end: '2026-12-22T15:00:00' };

interface Copy {
    profile: string;
    settings: string;
    preview: string;
    localOnly: string;
    avatarSaved: string;
    avatarWhy: string;
    uploadTitle: string;
    uploadWhy: string;
    notSaved: string;
    usernameWhy: string;
    sameName: string;
    nameSentWhy: string;
    nameCancelled: string;
    nameCancelledWhy: string;
    langTitle: string;
    langWhy: string;
    timeTitle: string;
    deviceSaved: string;
    locTitle: string;
    locNone: string;
    locWhy: string;
    locNoneWhy: string;
    password: string;
    pwIntro: string;
    resetFrom: string;
    noEmailSent: string;
    mockNote: string;
}

const COPY: Record<Language, Copy> = {
    cs: {
        profile: 'Profil',
        settings: 'Nastavení',
        preview: 'Náhled: vaše úvodní obrazovka',
        localOnly: 'Mění se jen tento náhled, vaše vlastní nastavení aplikace zůstává.',
        avatarSaved: 'Obrázek uložen',
        avatarWhy: 'Uvidí ho celý tým: na nástěnce, v rozpisu i na kiosku. Hotový obrázek platí hned, nic se nenahrává.',
        uploadTitle: 'Nahrání fotky si tu nevyzkoušíte',
        uploadWhy: 'V aplikaci se otevře výběr fotek (JPG nebo PNG, do 25 MB). Nahranou fotku jde zase odebrat, hotový obrázek se jen vymění.',
        notSaved: 'Neuloženo',
        usernameWhy: 'Teď se můžete přihlásit jako {u} místo e-mailu. Další změna půjde {date}, protože jméno jde měnit jednou za 7 dní.',
        sameName: 'Tohle jméno už máte.',
        nameSentWhy: 'Schválí ji admin v Žádostech. Do té doby zůstává {name} a odpověď vám přijde v upozornění.',
        nameCancelled: 'Žádost zrušena',
        nameCancelledWhy: 'Nic se nemění. Novou žádost můžete poslat kdykoli.',
        langTitle: 'Náhled v jazyce {lang}',
        langWhy: 'V aplikaci se hned přepne celé rozhraní a jazyk se uloží v tomto zařízení. Řídí se jím i upozornění.',
        timeTitle: 'Časy se ukazují jako {example}',
        deviceSaved: 'Uloží se v tomto zařízení.',
        locTitle: '{loc} je předvybraný',
        locNone: 'Žádné místo není předvybrané',
        locWhy: 'Ukládá se pro každého člověka zvlášť v tomto zařízení. Před příchodem můžete vybrat i jiné místo.',
        locNoneWhy: 'Při každém příchodu si místo vyberete sami.',
        password: 'Heslo',
        pwIntro: 'Heslo vidíte a zadáváte jen na přihlašovací obrazovce. Nové si nastavíte přes odkaz v e-mailu, vyzkoušejte si to (nic se neodešle):',
        resetFrom: 'Na přihlašovací obrazovce: {link}',
        noEmailSent: 'V ukázce se žádný e-mail neposílá.',
        mockNote: 'Ukázková obrazovka: sem nic nezadávejte, skutečné heslo patří jen do aplikace.',
    },
    en: {
        profile: 'Profile',
        settings: 'Settings',
        preview: 'Preview: your Home screen',
        localOnly: 'Only this preview changes; your own app settings stay as they are.',
        avatarSaved: 'Picture saved',
        avatarWhy: 'The whole team sees it: on the board, the rota and the kiosk. A ready-made picture applies at once, nothing is uploaded.',
        uploadTitle: 'Photo upload isn’t part of the playground',
        uploadWhy: 'In the app this opens your photos (JPG or PNG, up to 25 MB). An uploaded photo can be removed again; a ready-made picture is just swapped.',
        notSaved: 'Not saved',
        usernameWhy: 'You can now sign in as {u} instead of your email. The next change is possible on {date}, as it can be changed once every 7 days.',
        sameName: 'That is already your name.',
        nameSentWhy: 'An admin approves it in Requests. Until then you stay {name}, and the answer arrives as a notification.',
        nameCancelled: 'Request cancelled',
        nameCancelledWhy: 'Nothing changes. You can send a new one any time.',
        langTitle: 'Preview in {lang}',
        langWhy: 'In the app the whole interface switches at once and the language is kept on this device. Notifications follow it too.',
        timeTitle: 'Times show as {example}',
        deviceSaved: 'Saved on this device.',
        locTitle: '{loc} is pre-selected',
        locNone: 'No location is pre-selected',
        locWhy: 'It’s saved per person on this device. You can still pick another place before you start.',
        locNoneWhy: 'You pick the place yourself each time you start a shift.',
        password: 'Password',
        pwIntro: 'You only see and type your password on the sign-in screen. To set a new one, use the link from the email. Try it (nothing is sent):',
        resetFrom: 'On the sign-in screen: {link}',
        noEmailSent: 'No email is sent in the playground.',
        mockNote: 'Sample screen: don’t type anything here; your real password belongs only in the app.',
    },
    sk: {
        profile: 'Profil',
        settings: 'Nastavenia',
        preview: 'Náhľad: vaša úvodná obrazovka',
        localOnly: 'Mení sa len tento náhľad, vaše vlastné nastavenia aplikácie zostávajú.',
        avatarSaved: 'Obrázok uložený',
        avatarWhy: 'Uvidí ho celý tím: na nástenke, v rozpise aj na kiosku. Hotový obrázok platí hneď, nič sa nenahráva.',
        uploadTitle: 'Nahratie fotky si tu nevyskúšate',
        uploadWhy: 'V aplikácii sa otvorí výber fotiek (JPG alebo PNG, do 25 MB). Nahratú fotku sa dá znova odobrať, hotový obrázok sa len vymení.',
        notSaved: 'Neuložené',
        usernameWhy: 'Teraz sa môžete prihlásiť ako {u} namiesto e-mailu. Ďalšia zmena pôjde {date}, lebo meno sa dá meniť raz za 7 dní.',
        sameName: 'Toto meno už máte.',
        nameSentWhy: 'Schváli ju admin v Žiadostiach. Dovtedy zostávate {name} a odpoveď vám príde v upozornení.',
        nameCancelled: 'Žiadosť zrušená',
        nameCancelledWhy: 'Nič sa nemení. Novú žiadosť môžete poslať kedykoľvek.',
        langTitle: 'Náhľad v jazyku {lang}',
        langWhy: 'V aplikácii sa hneď prepne celé rozhranie a jazyk sa uloží v tomto zariadení. Riadia sa ním aj upozornenia.',
        timeTitle: 'Časy sa zobrazujú ako {example}',
        deviceSaved: 'Uloží sa v tomto zariadení.',
        locTitle: '{loc} je predvolené',
        locNone: 'Žiadne miesto nie je predvolené',
        locWhy: 'Ukladá sa pre každého človeka zvlášť v tomto zariadení. Pred príchodom môžete vybrať aj iné miesto.',
        locNoneWhy: 'Pri každom príchode si miesto vyberiete sami.',
        password: 'Heslo',
        pwIntro: 'Heslo vidíte a zadávate len na prihlasovacej obrazovke. Nové si nastavíte cez odkaz v e-maile, vyskúšajte si to (nič sa neodošle):',
        resetFrom: 'Na prihlasovacej obrazovke: {link}',
        noEmailSent: 'V ukážke sa žiadny e-mail neposiela.',
        mockNote: 'Ukážková obrazovka: sem nič nezadávajte, skutočné heslo patrí len do aplikácie.',
    },
    uk: {
        profile: 'Профіль',
        settings: 'Налаштування',
        preview: 'Попередній перегляд: ваш головний екран',
        localOnly: 'Змінюється лише цей перегляд, ваші власні налаштування застосунку залишаються.',
        avatarSaved: 'Зображення збережено',
        avatarWhy: 'Його бачить уся команда: на дошці, у графіку й на кіоску. Готове зображення діє одразу, нічого не завантажується.',
        uploadTitle: 'Завантаження фото тут недоступне',
        uploadWhy: 'У застосунку відкриється вибір фото (JPG або PNG, до 25 МБ). Завантажене фото можна знову прибрати, готове зображення просто замінюється.',
        notSaved: 'Не збережено',
        usernameWhy: 'Тепер ви можете входити як {u} замість e-mail. Наступна зміна можлива {date}, бо ім’я користувача змінюється раз на 7 днів.',
        sameName: 'Це вже ваше ім’я.',
        nameSentWhy: 'Його схвалює адміністратор у Запитах. Доти ви залишаєтеся {name}, а відповідь надійде у сповіщенні.',
        nameCancelled: 'Запит скасовано',
        nameCancelledWhy: 'Нічого не змінюється. Новий запит можна надіслати будь-коли.',
        langTitle: 'Перегляд мовою: {lang}',
        langWhy: 'У застосунку одразу перемикається весь інтерфейс, а мова зберігається на цьому пристрої. За нею йдуть і сповіщення.',
        timeTitle: 'Час показується як {example}',
        deviceSaved: 'Зберігається на цьому пристрої.',
        locTitle: '{loc} вибрано заздалегідь',
        locNone: 'Жодне місце не вибрано заздалегідь',
        locWhy: 'Зберігається окремо для кожної людини на цьому пристрої. Перед початком зміни можна вибрати й інше місце.',
        locNoneWhy: 'Місце ви щоразу вибираєте самі на початку зміни.',
        password: 'Пароль',
        pwIntro: 'Пароль ви бачите й вводите лише на екрані входу. Новий задаєте через посилання з листа. Спробуйте (нічого не надсилається):',
        resetFrom: 'На екрані входу: {link}',
        noEmailSent: 'У прикладі жоден лист не надсилається.',
        mockNote: 'Зразок екрана: нічого сюди не вводьте, справжній пароль вводиться лише в застосунку.',
    },
};

type Loc = 'none' | LocId;
type Note = { tone: Tone; title: string; why?: string } | null;

/** formatTime's options with an explicit language and 12h choice (no global preference). */
const clockIn = (iso: string, lang: Language, format: TimeFormat) =>
    new Date(iso).toLocaleTimeString(INTL_LOCALE[lang], {
        hour: '2-digit',
        minute: '2-digit',
        hour12: format === '12h',
    });

export default function ProfileAccountPlayground() {
    const { language, t } = usePreferences();
    const c = COPY[language];

    // profile
    const [preset, setPreset] = useState<AvatarPreset>(() => defaultPreset(EVA_ID));
    const [picking, setPicking] = useState(false);
    const [saved, setSaved] = useState('eva.dvorakova');
    const [username, setUsername] = useState('eva.dvorakova');
    const [changedAt, setChangedAt] = useState<number | null>(null);
    const [nameForm, setNameForm] = useState<{
        first: string;
        last: string;
        note: string;
    } | null>(null);
    const [pendingName, setPendingName] = useState<string | null>(null);
    const [profileNote, setProfileNote] = useState<Note>(null);

    // settings (local only)
    const [lang, setLang] = useState<Language>(language);
    const [format, setFormat] = useState<TimeFormat>('24h');
    const [loc, setLoc] = useState<Loc>('none');
    const [settingsNote, setSettingsNote] = useState<Note>(null);
    useLanguageStrings(lang); // fetch sk / uk strings for the preview when needed
    const tr = (key: TranslationKey, vars?: Record<string, string>) => fill(translate(lang, key), vars ?? {});

    // password reset
    const [email, setEmail] = useState(EMAIL);
    const [sentTo, setSentTo] = useState<string | null>(null);
    const [pwNote, setPwNote] = useState<Note>(null);

    const now = Date.parse(NOW);
    const nextAllowed = changedAt ? changedAt + WEEK_MS : null;
    const locked = nextAllowed !== null && now < nextAllowed;
    const nextStr = nextAllowed
        ? new Date(nextAllowed).toLocaleDateString(INTL_LOCALE[language], {
              day: 'numeric',
              month: 'short',
              year: 'numeric',
          })
        : '';
    const normalized = username.trim().toLowerCase();
    const dirty = normalized !== saved;

    const saveUsername = () => {
        if (!USERNAME_RE.test(normalized))
            return setProfileNote({
                tone: 'error',
                title: c.notSaved,
                why: t('profile.editor.usernameInvalid'),
            });
        if (TAKEN.includes(normalized))
            return setProfileNote({
                tone: 'error',
                title: c.notSaved,
                why: t('profile.editor.usernameTaken'),
            });
        const nextDate = new Date(now + WEEK_MS).toLocaleDateString(INTL_LOCALE[language], { day: 'numeric', month: 'short', year: 'numeric' });
        setSaved(normalized);
        setUsername(normalized);
        setChangedAt(now);
        setProfileNote({
            tone: 'ok',
            title: t('profile.editor.usernameUpdated'),
            why: fill(c.usernameWhy, { u: normalized, date: nextDate }),
        });
    };

    const sendName = () => {
        if (!nameForm) return;
        const next = [nameForm.first.trim(), nameForm.last.trim()].filter(Boolean).join(' ');
        if (!next)
            return setProfileNote({
                tone: 'error',
                title: c.notSaved,
                why: t('profile.editor.requestEmpty'),
            });
        if (next === NAMES.eva)
            return setProfileNote({
                tone: 'error',
                title: c.notSaved,
                why: c.sameName,
            });
        setPendingName(next);
        setNameForm(null);
        setProfileNote({
            tone: 'ok',
            title: t('profile.editor.pending'),
            why: fill(c.nameSentWhy, { name: NAMES.eva }),
        });
    };

    const pickPreset = (p: AvatarPreset) => {
        setPreset(p);
        setProfileNote({ tone: 'ok', title: c.avatarSaved, why: c.avatarWhy });
    };

    const pickLang = (l: Language) => {
        setLang(l);
        setSettingsNote({
            tone: 'info',
            title: fill(c.langTitle, {
                lang: LANGUAGES.find((x) => x.code === l)!.label,
            }),
            why: `${c.langWhy} ${c.localOnly}`,
        });
    };
    const pickFormat = (f: TimeFormat) => {
        setFormat(f);
        const example = `${clockIn(SHIFT.start, lang, f)}–${clockIn(SHIFT.end, lang, f)}`;
        setSettingsNote({
            tone: 'info',
            title: fill(c.timeTitle, { example }),
            why: `${t('settings.timeFormat.hint')} ${c.deviceSaved}`,
        });
    };
    const pickLoc = (l: Loc) => {
        setLoc(l);
        setSettingsNote(
            l === 'none'
                ? { tone: 'info', title: c.locNone, why: c.locNoneWhy }
                : {
                      tone: 'info',
                      title: fill(c.locTitle, {
                          loc: LOCATIONS.find((x) => x.id === l)!.name,
                      }),
                      why: `${t('settings.defaultLocation.hint')} ${c.locWhy}`,
                  },
        );
    };

    const sendReset = () => {
        const v = email.trim();
        if (!isValidEmail(v)) {
            setSentTo(null);
            return setPwNote({
                tone: 'error',
                title: t('auth.emailInvalid'),
                why: t('auth.forgot.usernameHint'),
            });
        }
        setSentTo(v);
        setPwNote({
            tone: 'ok',
            title: t('auth.forgot.sentTitle'),
            why: `${t('auth.forgot.sentBody', { email: v })} ${t('auth.forgot.sentHint')} ${c.noEmailSent}`,
        });
    };

    const [evaFirst, ...evaRest] = NAMES.eva.split(' ');
    const locName = loc === 'none' ? null : LOCATIONS.find((x) => x.id === loc)!.name;
    const day = new Date(SHIFT.start).toLocaleDateString(INTL_LOCALE[lang], {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
    });
    const tile = `relative flex size-11 items-center justify-center overflow-hidden rounded-full transition-transform active:scale-95 ${FOCUS}`;
    const lockedBox = 'flex h-9 min-w-0 items-center gap-2 rounded-xl border border-ink/10 bg-ink/4 px-3 text-sm text-ink dark:border-white/10 dark:bg-white/4 dark:text-slate-200';

    return (
        <div className="grid gap-3 @2xl:grid-cols-2">
            {/* PROFILE: picture, username, name */}
            <div className="min-w-0 space-y-3">
                <Panel title={c.profile}>
                    <div className="flex items-center gap-3">
                        <button
                            type="button"
                            onClick={() => setPicking((v) => !v)}
                            aria-expanded={picking}
                            aria-label={t('avatar.change')}
                            className={`relative shrink-0 rounded-full ${FOCUS}`}
                        >
                            <span className="flex size-14 overflow-hidden rounded-full border-2 border-white dark:border-white/10">
                                <PresetAvatar preset={preset} />
                            </span>
                            <span className="absolute -right-0.5 -bottom-0.5 flex size-6 items-center justify-center rounded-full bg-emerald-600 text-white shadow-sm ring-2 ring-white dark:ring-gray-900">
                                {picking ? <CheckIcon weight="bold" className="size-3.5" /> : <PencilSimpleIcon weight="bold" className="size-3.5" />}
                            </span>
                        </button>
                        <div className="min-w-0">
                            <p className="text-meta text-ink font-semibold break-words dark:text-white">{NAMES.eva}</p>
                            <p className="text-caption text-ink-soft break-all dark:text-slate-400">@{saved}</p>
                            <p className="text-caption text-ink-soft dark:text-slate-400">{t('roles.levelName.Employee')}</p>
                        </div>
                    </div>
                    {picking && (
                        <div>
                            <p className="text-caption text-ink-soft mb-2 dark:text-slate-400">{t('avatar.pickTitle')}</p>
                            <ul className="flex flex-wrap gap-2">
                                <li>
                                    <button
                                        type="button"
                                        onClick={() =>
                                            setProfileNote({
                                                tone: 'info',
                                                title: c.uploadTitle,
                                                why: c.uploadWhy,
                                            })
                                        }
                                        aria-label={t('avatar.upload')}
                                        title={t('avatar.upload')}
                                        className={`${tile} border-ink/20 text-ink-soft border-2 border-dashed dark:border-white/20 dark:text-slate-300`}
                                    >
                                        <UploadSimpleIcon weight="bold" className="size-5" />
                                    </button>
                                </li>
                                {AVATAR_PRESETS.map((p, i) => {
                                    const on = p.key === preset.key;
                                    return (
                                        <li key={p.key}>
                                            <button
                                                type="button"
                                                onClick={() => pickPreset(p)}
                                                aria-pressed={on}
                                                aria-label={t('avatar.face', { n: i + 1 })}
                                                className={`${tile} ${on ? 'ring-[3px] ring-emerald-500 ring-offset-2 ring-offset-white dark:ring-offset-gray-900' : ''}`}
                                            >
                                                <PresetAvatar preset={p} />
                                            </button>
                                        </li>
                                    );
                                })}
                            </ul>
                        </div>
                    )}

                    <div className="border-ink/5 space-y-1.5 border-t pt-2.5 dark:border-white/6">
                        <label htmlFor="pa-username" className={`${LABEL} flex items-center gap-1`}>
                            <AtIcon weight="bold" aria-hidden="true" className="size-3.5 text-emerald-600 dark:text-emerald-400" />
                            {t('profile.editor.username')}
                        </label>
                        <div className="flex flex-col gap-2 @md:flex-row">
                            <input
                                id="pa-username"
                                value={username}
                                onChange={(e) => setUsername(e.target.value)}
                                disabled={locked}
                                autoCapitalize="none"
                                autoCorrect="off"
                                spellCheck={false}
                                className={INPUT}
                            />
                            <Action onClick={saveUsername} disabled={locked || !dirty}>
                                {t('profile.editor.saveUsername')}
                            </Action>
                        </div>
                        {locked ? (
                            <p className="text-caption flex items-center gap-1.5 text-amber-700 dark:text-amber-300">
                                <ClockIcon weight="bold" aria-hidden="true" className="size-3.5 shrink-0" />
                                {t('profile.editor.usernameLocked', { date: nextStr })}
                            </p>
                        ) : (
                            <p className="text-caption text-ink-soft text-pretty dark:text-slate-400">{t('profile.editor.usernameHint')}</p>
                        )}
                    </div>

                    <div className="border-ink/5 space-y-1.5 border-t pt-2.5 dark:border-white/6">
                        <p className="text-meta text-ink font-semibold dark:text-white">{t('profile.editor.name')}</p>
                        <div className="grid gap-2 @md:grid-cols-2">
                            {[evaFirst, evaRest.join(' ')].map((v, i) => (
                                <div key={i} className="min-w-0">
                                    <p className={LABEL}>{i === 0 ? t('profile.field.firstName') : t('profile.field.lastName')}</p>
                                    <p className={lockedBox}>
                                        <LockIcon weight="bold" aria-hidden="true" className="text-ink-soft size-3.5 shrink-0" />
                                        <span className="truncate">{v}</span>
                                    </p>
                                </div>
                            ))}
                        </div>
                        <p className="text-caption text-ink-soft text-pretty dark:text-slate-400">{t('profile.editor.nameLocked')}</p>
                        {pendingName ? (
                            <div className="space-y-1 rounded-xl bg-amber-500/10 px-3 py-2 ring-1 ring-amber-500/25">
                                <p className="text-meta flex items-center gap-1.5 font-semibold text-amber-800 dark:text-amber-200">
                                    <HourglassMediumIcon weight="fill" aria-hidden="true" className="size-4" />
                                    {t('profile.editor.pending')}
                                </p>
                                <p className="text-caption break-words text-amber-800/90 dark:text-amber-200/80">{t('profile.editor.requested', { name: pendingName })}</p>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setPendingName(null);
                                        setProfileNote({
                                            tone: 'info',
                                            title: c.nameCancelled,
                                            why: c.nameCancelledWhy,
                                        });
                                    }}
                                    className={`text-caption h-9 rounded-lg font-semibold text-amber-800 underline underline-offset-2 dark:text-amber-200 ${FOCUS}`}
                                >
                                    {t('profile.editor.cancelRequest')}
                                </button>
                            </div>
                        ) : nameForm ? (
                            <div className="space-y-2">
                                <div className="grid gap-2 @md:grid-cols-2">
                                    <div>
                                        <label htmlFor="pa-first" className={LABEL}>
                                            {t('profile.editor.newFirstName')}
                                        </label>
                                        <input id="pa-first" value={nameForm.first} onChange={(e) => setNameForm({ ...nameForm, first: e.target.value })} className={INPUT} />
                                    </div>
                                    <div>
                                        <label htmlFor="pa-last" className={LABEL}>
                                            {t('profile.editor.newLastName')}
                                        </label>
                                        <input id="pa-last" value={nameForm.last} onChange={(e) => setNameForm({ ...nameForm, last: e.target.value })} className={INPUT} />
                                    </div>
                                </div>
                                <div>
                                    <label htmlFor="pa-note" className={LABEL}>
                                        {t('profile.editor.note')}
                                    </label>
                                    <textarea
                                        id="pa-note"
                                        rows={2}
                                        value={nameForm.note}
                                        onChange={(e) => setNameForm({ ...nameForm, note: e.target.value })}
                                        placeholder={t('profile.editor.notePlaceholder')}
                                        className={TEXTAREA}
                                    />
                                </div>
                                <div className="flex flex-wrap justify-end gap-2">
                                    <Action quiet onClick={() => setNameForm(null)}>
                                        {t('common.cancel')}
                                    </Action>
                                    <Action icon={PaperPlaneTiltIcon} onClick={sendName}>
                                        {t('profile.editor.sendRequest')}
                                    </Action>
                                </div>
                            </div>
                        ) : (
                            <Action
                                quiet
                                icon={PaperPlaneTiltIcon}
                                onClick={() =>
                                    setNameForm({
                                        first: evaFirst,
                                        last: evaRest.join(' '),
                                        note: '',
                                    })
                                }
                            >
                                {t('profile.editor.requestNameChange')}
                            </Action>
                        )}
                    </div>
                </Panel>
                {profileNote && <Outcome tone={profileNote.tone} title={profileNote.title} why={profileNote.why} />}
            </div>

            {/* SETTINGS: language, time format, default location + live preview */}
            <div className="min-w-0 space-y-3">
                <Panel title={c.settings}>
                    <Choice label={t('settings.language')} value={lang} onChange={pickLang} options={LANGUAGES.map((l) => ({ value: l.code, label: l.label }))} />
                    <Choice
                        label={t('settings.timeFormat')}
                        value={format}
                        onChange={pickFormat}
                        options={[
                            { value: '24h', label: t('settings.timeFormat.24h') },
                            { value: '12h', label: t('settings.timeFormat.12h') },
                        ]}
                    />
                    <Choice<Loc>
                        label={t('settings.defaultLocation')}
                        value={loc}
                        onChange={pickLoc}
                        options={[{ value: 'none', label: t('settings.defaultLocation.none') }, ...LOCATIONS.map((l) => ({ value: l.id, label: l.name }))]}
                    />

                    <div lang={INTL_LOCALE[lang]} className="space-y-2 rounded-xl bg-emerald-500/6 p-2.5 ring-1 ring-emerald-500/20">
                        <p className="text-eyebrow text-ink-soft dark:text-slate-400">{c.preview}</p>
                        <div className="rounded-lg bg-white/70 px-2.5 py-2 dark:bg-white/5">
                            <p className="text-caption text-ink-soft font-semibold dark:text-slate-400">{tr('schedule.nextShift')}</p>
                            <p className="text-meta text-ink font-semibold break-words tabular-nums dark:text-white">
                                {day} · {clockIn(SHIFT.start, lang, format)}–{clockIn(SHIFT.end, lang, format)} · Karlín
                            </p>
                        </div>
                        <div className="rounded-lg bg-white/70 px-2.5 py-2 dark:bg-white/5">
                            <p className="text-caption text-ink-soft dark:text-slate-400">{tr('location.startAt')}</p>
                            <p className="text-meta text-ink flex items-center gap-1.5 font-semibold break-words dark:text-white">
                                <MapPinIcon weight="bold" aria-hidden="true" className="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                                {locName ?? <span className="text-ink-soft font-normal dark:text-slate-400">{tr('shifts.selectLocation')}</span>}
                            </p>
                            <span
                                aria-hidden="true"
                                className={`text-meta mt-1.5 inline-flex h-9 items-center rounded-xl px-3 font-semibold ${locName ? 'bg-emerald-600 text-white' : 'bg-ink/8 text-ink-soft dark:bg-white/8 dark:text-slate-400'}`}
                            >
                                {tr('shifts.start')}
                            </span>
                        </div>
                    </div>
                    <p className="text-caption text-ink-soft text-pretty dark:text-slate-400">{c.localOnly}</p>
                </Panel>
                {settingsNote && <Outcome tone={settingsNote.tone} title={settingsNote.title} why={settingsNote.why} />}
            </div>

            {/* PASSWORD: the reset-by-email flow, never a real password */}
            <div className="min-w-0 space-y-3 @2xl:col-span-2">
                <Panel title={c.password}>
                    <p className="text-caption text-ink-soft text-pretty dark:text-slate-400">{c.pwIntro}</p>
                    <div className="grid gap-3 @2xl:grid-cols-2">
                        <div className="ring-ink/5 min-w-0 space-y-2 rounded-xl bg-white/70 p-2.5 ring-1 dark:bg-white/5 dark:ring-white/6">
                            <p className="text-caption text-ink-soft dark:text-slate-400">{fill(c.resetFrom, { link: t('auth.forgotLink') })}</p>
                            <p className="text-meta text-ink font-semibold dark:text-white">{t('auth.forgot.title')}</p>
                            <p className="text-caption text-ink-soft text-pretty dark:text-slate-400">{t('auth.forgot.lead')}</p>
                            <label htmlFor="pa-email" className={LABEL}>
                                {t('profile.field.email')}
                            </label>
                            <div className="flex flex-col gap-2 @md:flex-row">
                                <input
                                    id="pa-email"
                                    type="email"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    autoCapitalize="none"
                                    autoCorrect="off"
                                    spellCheck={false}
                                    className={INPUT}
                                />
                                <Action icon={EnvelopeSimpleIcon} onClick={sendReset}>
                                    {t('auth.forgot.submit')}
                                </Action>
                            </div>
                        </div>
                        {sentTo && (
                            <div className="ring-ink/5 min-w-0 space-y-2 rounded-xl bg-white/70 p-2.5 ring-1 dark:bg-white/5 dark:ring-white/6">
                                <p className="text-meta text-ink font-semibold dark:text-white">{t('auth.reset.title')}</p>
                                <p className="text-caption text-ink-soft text-pretty dark:text-slate-400">{t('auth.reset.lead')}</p>
                                <label htmlFor="pa-new" className={LABEL}>
                                    {t('auth.reset.newPassword')}
                                </label>
                                <input id="pa-new" type="password" disabled placeholder="••••••••" className={INPUT} />
                                <p className="text-caption text-ink-soft dark:text-slate-400">{t('auth.passwordHint', { n: MIN_PASSWORD })}</p>
                                <span
                                    aria-hidden="true"
                                    className="bg-ink/8 text-meta text-ink-soft inline-flex h-9 items-center rounded-xl px-3 font-semibold dark:bg-white/8 dark:text-slate-400"
                                >
                                    {t('auth.reset.submit')}
                                </span>
                                <p className="text-caption text-pretty text-amber-800 dark:text-amber-200">{c.mockNote}</p>
                            </div>
                        )}
                    </div>
                </Panel>
                {pwNote && <Outcome tone={pwNote.tone} title={pwNote.title} why={pwNote.why} />}
            </div>
        </div>
    );
}
