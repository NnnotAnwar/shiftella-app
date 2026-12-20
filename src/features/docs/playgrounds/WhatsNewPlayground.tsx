import { useState } from 'react';
import { DeviceMobileIcon, PaperPlaneTiltIcon, PushPinIcon } from '@phosphor-icons/react';
import { INTL_LOCALE, type Language } from '@shared/i18n/translations';
import { usePreferences } from '@shared/preferences/PreferencesContext';
import { compareVersionsDesc, textFor, unseenCount, type AppUpdate, type UpdateText } from '@features/updates/types';
import { KINDS } from '@features/updates/kinds';
import { ORG, fill } from './attendanceKit';
import { Action, Outcome, Panel, Switch, type Tone } from './kit';

/**
 * --- PLAYGROUND: What's new (article whats-new) ---
 * Announcements with its two tabs, the What's new tab holding sample release
 * posts drawn like the real feed (UpdatesFeed.tsx). The number on the tab is
 * the app's `unseenCount` against the newest version this device has seen
 * (updatesSeen.ts: opening the tab marks the newest as seen, a device that
 * never opened it starts at the newest); the text per post is `textFor`, so an
 * untranslated post shows in Czech with the "In Czech" label. The posts are
 * made-up samples with made-up version numbers, not real release notes.
 */

type Texts = AppUpdate['texts'];
const post = (version: string, released_on: string, texts: Texts): AppUpdate => ({
    id: version,
    version,
    released_on,
    codename: null,
    published: true,
    texts,
});
const txt = (title: string, summary: string, items: UpdateText['items']): UpdateText => ({ title, summary, items });

const P900 = post('9.0.0', '2026-12-01', {
    cs: txt('Poznámky u plánovaných směn', 'Ke kterékoli směně v rozpisu jde připsat krátkou poznámku.', [
        {
            kind: 'new',
            text: 'Vedoucí může ke směně v rozpisu připsat poznámku; dotyčný ji uvidí u své směny.',
        },
        {
            kind: 'improved',
            text: 'Rozpis se rychleji otevře i na pomalém připojení.',
        },
    ]),
    en: txt('Notes on planned shifts', 'Leave a short note on any shift in the rota.', [
        {
            kind: 'new',
            text: 'Managers can add a note to a planned shift; the person sees it with their shift.',
        },
        { kind: 'improved', text: 'The rota opens faster on a slow connection.' },
    ]),
    sk: txt('Poznámky pri plánovaných zmenách', 'K akejkoľvek zmene v rozpise sa dá pripísať krátka poznámka.', [
        {
            kind: 'new',
            text: 'Vedúci môže k zmene v rozpise pripísať poznámku; dotyčný ju uvidí pri svojej zmene.',
        },
        {
            kind: 'improved',
            text: 'Rozpis sa rýchlejšie otvorí aj na pomalom pripojení.',
        },
    ]),
    uk: txt('Нотатки до запланованих змін', 'До будь-якої зміни в графіку можна додати коротку нотатку.', [
        {
            kind: 'new',
            text: 'Керівник може додати нотатку до запланованої зміни; людина побачить її біля своєї зміни.',
        },
        {
            kind: 'improved',
            text: 'Графік швидше відкривається навіть на повільному з’єднанні.',
        },
    ]),
});

const P910 = post('9.1.0', '2026-12-08', {
    cs: txt('Klidnější večery', 'Vyberte si hodiny, kdy push notifikace mlčí.', [
        { kind: 'new', text: 'Tichý režim pro push notifikace v Nastavení.' },
        {
            kind: 'fixed',
            text: 'Data v exportovaných souborech se řídí vaším jazykem.',
        },
    ]),
    en: txt('Quieter evenings', 'Pick the hours when push notifications stay silent.', [
        { kind: 'new', text: 'Quiet hours for push notifications in Settings.' },
        { kind: 'fixed', text: 'Dates in exported files follow your language.' },
    ]),
    sk: txt('Pokojnejšie večery', 'Vyberte si hodiny, keď push notifikácie mlčia.', [
        { kind: 'new', text: 'Tichý režim pre push notifikácie v Nastaveniach.' },
        {
            kind: 'fixed',
            text: 'Dátumy v exportovaných súboroch sa riadia vaším jazykom.',
        },
    ]),
    uk: txt('Тихіші вечори', 'Оберіть години, коли push-сповіщення мовчать.', [
        { kind: 'new', text: 'Тихий режим для push-сповіщень у Налаштуваннях.' },
        {
            kind: 'fixed',
            text: 'Дати в експортованих файлах відповідають вашій мові.',
        },
    ]),
});

/** Written in Czech first; the other languages arrive with the switch. */
const P911_CS = txt('Drobné opravy', 'Stabilnější domovská obrazovka a větší tlačítka v rozpisu.', [
    {
        kind: 'improved',
        text: 'Na telefonu jsou tlačítka v rozpisu větší a snáz se trefují.',
    },
    {
        kind: 'fixed',
        text: 'Domovská obrazovka už neposkočí, když skončí směna.',
    },
]);
const P911_MORE: Record<Exclude<Language, 'cs'>, UpdateText> = {
    en: txt('Small fixes', 'A steadier Home screen and bigger buttons in the rota.', [
        {
            kind: 'improved',
            text: 'On phones the rota buttons are bigger and easier to hit.',
        },
        {
            kind: 'fixed',
            text: 'The Home screen no longer jumps when a shift ends.',
        },
    ]),
    sk: txt('Drobné opravy', 'Stabilnejšia domovská obrazovka a väčšie tlačidlá v rozpise.', [
        {
            kind: 'improved',
            text: 'Na telefóne sú tlačidlá v rozpise väčšie a ľahšie sa trafia.',
        },
        {
            kind: 'fixed',
            text: 'Domovská obrazovka už neposkočí, keď sa skončí zmena.',
        },
    ]),
    uk: txt('Дрібні виправлення', 'Стабільніший головний екран і більші кнопки в графіку.', [
        {
            kind: 'improved',
            text: 'На телефоні кнопки в графіку більші, і в них легше влучити.',
        },
        {
            kind: 'fixed',
            text: 'Головний екран більше не стрибає, коли закінчується зміна.',
        },
    ]),
};

const P920 = post('9.2.0', '2027-01-12', {
    cs: txt('Zimní pomocníci pro rozpis', 'Zkopírujte týden jedním klepnutím a podívejte se, kdo má narozeniny.', [
        { kind: 'new', text: 'Celý týden rozpisu jde zkopírovat do dalšího.' },
        { kind: 'new', text: 'Narozeniny se ukážou v záhlaví rozpisu.' },
        {
            kind: 'improved',
            text: 'U každé žádosti je vidět, kdo o ní může rozhodnout.',
        },
    ]),
    en: txt('Winter rota helpers', 'Copy a week in one tap and see who has a birthday.', [
        { kind: 'new', text: 'Copy a whole week of the rota to the next one.' },
        { kind: 'new', text: 'Birthdays show in the rota header.' },
        { kind: 'improved', text: 'Each request shows who can decide it.' },
    ]),
    sk: txt('Zimné pomôcky pre rozpis', 'Skopírujte týždeň jedným ťuknutím a pozrite sa, kto má narodeniny.', [
        {
            kind: 'new',
            text: 'Celý týždeň rozpisu sa dá skopírovať do ďalšieho.',
        },
        { kind: 'new', text: 'Narodeniny sa ukážu v záhlaví rozpisu.' },
        {
            kind: 'improved',
            text: 'Pri každej žiadosti vidno, kto o nej môže rozhodnúť.',
        },
    ]),
    uk: txt('Зимові помічники для графіка', 'Копіюйте тиждень одним дотиком і дивіться, в кого день народження.', [
        {
            kind: 'new',
            text: 'Увесь тиждень графіка можна скопіювати на наступний.',
        },
        { kind: 'new', text: 'Дні народження видно в заголовку графіка.' },
        {
            kind: 'improved',
            text: 'У кожного запиту видно, хто може його вирішити.',
        },
    ]),
});

interface Copy {
    sample: string;
    sampleNote: string;
    tester: string;
    seenLine: string;
    seenNone: string;
    release: string;
    newDevice: string;
    translated: string;
    translatedHint: string;
    czechHint: string;
    post: { title: string; body: string };
    out: {
        opened: string;
        openedWhy: string;
        nothing: string;
        nothingWhy: string;
        released: string;
        releasedWhy: string;
        releasedOpen: string;
        releasedOpenWhy: string;
        device: string;
        deviceWhy: string;
        on: string;
        onWhy: string;
        off: string;
        offWhy: string;
    };
}

const COPY: Record<Language, Copy> = {
    cs: {
        sample: 'Ukázka',
        sampleNote: 'Ukázkové příspěvky s vymyšlenými verzemi. Skutečné novinky jsou na shiftella.app/updates.',
        tester: 'Vyzkoušejte',
        seenLine: 'Tento telefon naposledy viděl verzi {version}.',
        seenNone: 'Tento telefon záložku Novinky ještě neotevřel.',
        release: 'Vydat další verzi',
        newDevice: 'Nový telefon',
        translated: 'Verze 9.1.1 je přeložená do češtiny',
        translatedHint: 'Novinky píšeme nejdřív česky, překlady přicházejí potom.',
        czechHint: 'Čeština je základní jazyk novinek, takže je tu vždy.',
        post: {
            title: 'Otevírací doba o Vánocích',
            body: 'Na Štědrý den zavíráme ve 14:00, 25. 12. je zavřeno.',
        },
        out: {
            opened: 'Číslo zmizelo',
            openedWhy: 'Otevřením záložky si telefon zapamatuje verzi {version} jako viděnou. Číslo se znovu ukáže až u novější aktualizace.',
            nothing: 'Nic nového',
            nothingWhy: 'Telefon už verzi {version} viděl, proto u záložky žádné číslo nebylo.',
            released: 'Vyšla verze {version}: u záložky je {n}',
            releasedWhy: 'Číslo počítá aktualizace novější než {seen}, tedy než ta, kterou telefon viděl naposledy.',
            releasedOpen: 'Vyšla verze {version} a je rovnou viděná',
            releasedOpenWhy: 'Záložku máte otevřenou, takže se nový příspěvek hned počítá jako viděný a žádné číslo se neukáže.',
            device: 'Nový telefon: žádné číslo',
            deviceWhy: 'Zařízení, které záložku nikdy neotevřelo, začíná u nejnovější verze ({version}). Nový telefon ani nový kolega tak nedostane číslo za starou historii.',
            on: 'Verze 9.1.1 je teď česky',
            onWhy: 'Jakmile má příspěvek váš jazyk, štítek {label} zmizí.',
            off: 'Verze 9.1.1 se ukazuje česky',
            offWhy: 'Dokud překlad chybí, příspěvek se ukáže česky se štítkem {label}.',
        },
    },
    en: {
        sample: 'Sample',
        sampleNote: 'Sample posts with made-up versions. The real updates are at shiftella.app/updates.',
        tester: 'Try it',
        seenLine: 'This phone last saw version {version}.',
        seenNone: 'This phone has never opened What’s new.',
        release: 'Release next update',
        newDevice: 'New phone',
        translated: 'Version 9.1.1 is translated into English',
        translatedHint: 'Updates are written in Czech first; translations follow.',
        czechHint: '',
        post: {
            title: 'Christmas opening hours',
            body: 'On 24 December we close at 14:00; on 25 December we are closed.',
        },
        out: {
            opened: 'The number is gone',
            openedWhy: 'Opening the tab makes this phone remember version {version} as seen. A number shows again only for a newer update.',
            nothing: 'Nothing new',
            nothingWhy: 'This phone had already seen version {version}, so the tab had no number.',
            released: 'Version {version} is out: the tab shows {n}',
            releasedWhy: 'The number counts updates newer than {seen}, the last one this phone saw.',
            releasedOpen: 'Version {version} is out and already seen',
            releasedOpenWhy: 'You have the tab open, so the new post counts as seen at once and no number appears.',
            device: 'New phone: no number',
            deviceWhy: 'A device that has never opened the tab starts at the newest version ({version}). So a new phone or a new colleague gets no number for old history.',
            on: 'Version 9.1.1 is now in English',
            onWhy: 'Once a post has your language, the {label} label disappears.',
            off: 'Version 9.1.1 shows in Czech',
            offWhy: 'Until the translation is added, the post shows in Czech with the {label} label.',
        },
    },
    sk: {
        sample: 'Ukážka',
        sampleNote: 'Ukážkové príspevky s vymyslenými verziami. Skutočné novinky sú na shiftella.app/updates.',
        tester: 'Vyskúšajte',
        seenLine: 'Tento telefón naposledy videl verziu {version}.',
        seenNone: 'Tento telefón záložku Novinky ešte neotvoril.',
        release: 'Vydať ďalšiu verziu',
        newDevice: 'Nový telefón',
        translated: 'Verzia 9.1.1 je preložená do slovenčiny',
        translatedHint: 'Novinky píšeme najprv po česky, preklady prichádzajú potom.',
        czechHint: '',
        post: {
            title: 'Otváracie hodiny cez Vianoce',
            body: 'Na Štedrý deň zatvárame o 14:00, 25. 12. je zatvorené.',
        },
        out: {
            opened: 'Číslo zmizlo',
            openedWhy: 'Otvorením záložky si telefón zapamätá verziu {version} ako videnú. Číslo sa znova ukáže až pri novšej aktualizácii.',
            nothing: 'Nič nové',
            nothingWhy: 'Telefón už verziu {version} videl, preto pri záložke nebolo žiadne číslo.',
            released: 'Vyšla verzia {version}: pri záložke je {n}',
            releasedWhy: 'Číslo počíta aktualizácie novšie než {seen}, teda než tá, ktorú telefón videl naposledy.',
            releasedOpen: 'Vyšla verzia {version} a je hneď videná',
            releasedOpenWhy: 'Záložku máte otvorenú, takže sa nový príspevok hneď počíta ako videný a žiadne číslo sa neukáže.',
            device: 'Nový telefón: žiadne číslo',
            deviceWhy: 'Zariadenie, ktoré záložku nikdy neotvorilo, začína pri najnovšej verzii ({version}). Nový telefón ani nový kolega tak nedostane číslo za starú históriu.',
            on: 'Verzia 9.1.1 je teraz po slovensky',
            onWhy: 'Keď má príspevok váš jazyk, štítok {label} zmizne.',
            off: 'Verzia 9.1.1 sa ukazuje po česky',
            offWhy: 'Kým preklad chýba, príspevok sa ukáže po česky so štítkom {label}.',
        },
    },
    uk: {
        sample: 'Зразок',
        sampleNote: 'Зразкові дописи з вигаданими версіями. Справжні оновлення — на shiftella.app/updates.',
        tester: 'Спробуйте',
        seenLine: 'Цей телефон востаннє бачив версію {version}.',
        seenNone: 'Цей телефон ще не відкривав «Що нового».',
        release: 'Випустити оновлення',
        newDevice: 'Новий телефон',
        translated: 'Версію 9.1.1 перекладено українською',
        translatedHint: 'Новини ми спершу пишемо чеською, переклади з’являються згодом.',
        czechHint: '',
        post: {
            title: 'Різдвяний графік роботи',
            body: '24 грудня зачиняємося о 14:00, 25 грудня зачинено.',
        },
        out: {
            opened: 'Число зникло',
            openedWhy: 'Коли ви відкриваєте вкладку, телефон запам’ятовує версію {version} як переглянуту. Число з’явиться знову лише для новішого оновлення.',
            nothing: 'Нічого нового',
            nothingWhy: 'Телефон уже бачив версію {version}, тому біля вкладки не було числа.',
            released: 'Вийшла версія {version}: на вкладці {n}',
            releasedWhy: 'Число рахує оновлення, новіші за {seen} — останню версію, яку бачив цей телефон.',
            releasedOpen: 'Вийшла версія {version}, і її вже переглянуто',
            releasedOpenWhy: 'Вкладка відкрита, тож новий допис одразу вважається переглянутим, і числа немає.',
            device: 'Новий телефон: без числа',
            deviceWhy: 'Пристрій, який ніколи не відкривав вкладку, починає з найновішої версії ({version}). Тож новий телефон чи новий колега не отримає число за стару історію.',
            on: 'Версія 9.1.1 тепер українською',
            onWhy: 'Щойно допис має вашу мову, позначка «{label}» зникає.',
            off: 'Версія 9.1.1 показується чеською',
            offWhy: 'Поки перекладу немає, допис показується чеською з позначкою «{label}».',
        },
    },
};

type Tab = 'team' | 'updates';

export default function WhatsNewPlayground() {
    const { language, t } = usePreferences();
    const c = COPY[language];
    const [released, setReleased] = useState(false);
    const [translated, setTranslated] = useState(false);
    // The newest version this device has seen (localStorage in the app).
    const [seen, setSeen] = useState<string | null>('9.1.0');
    const [tab, setTab] = useState<Tab>('team');
    const [result, setResult] = useState<{
        tone: Tone;
        title: string;
        why: string;
    } | null>(null);

    const p911 = post('9.1.1', '2026-12-15', translated && language !== 'cs' ? { cs: P911_CS, [language]: P911_MORE[language] } : { cs: P911_CS });
    const posts = [P900, P910, p911, ...(released ? [P920] : [])].sort((a, b) => compareVersionsDesc(a.version, b.version));
    const versions = posts.map((p) => p.version);
    const latest = versions[0];
    const badge = unseenCount(versions, seen);
    const label = t('updates.inCzech');

    const open = (next: Tab) => {
        setTab(next);
        if (next !== 'updates' || tab === 'updates') return;
        setResult(
            badge > 0
                ? {
                      tone: 'ok',
                      title: c.out.opened,
                      why: fill(c.out.openedWhy, { version: latest }),
                  }
                : {
                      tone: 'info',
                      title: c.out.nothing,
                      why: fill(c.out.nothingWhy, { version: latest }),
                  },
        );
        setSeen(latest);
    };

    const release = () => {
        setReleased(true);
        const nextVersions = [...versions, P920.version].sort(compareVersionsDesc);
        if (tab === 'updates') {
            // The open tab marks the newest as seen as soon as it arrives.
            setSeen(nextVersions[0]);
            return setResult({
                tone: 'info',
                title: fill(c.out.releasedOpen, { version: P920.version }),
                why: c.out.releasedOpenWhy,
            });
        }
        setResult({
            tone: 'ok',
            title: fill(c.out.released, {
                version: P920.version,
                n: unseenCount(nextVersions, seen),
            }),
            why: fill(c.out.releasedWhy, { seen: seen ?? latest }),
        });
    };

    const newDevice = () => {
        // First run on a device: nothing stored yet → start at the newest release.
        setSeen(latest);
        setTab('team');
        setResult({
            tone: 'info',
            title: c.out.device,
            why: fill(c.out.deviceWhy, { version: latest }),
        });
    };

    const translate = (on: boolean) => {
        setTranslated(on);
        setResult(
            on
                ? { tone: 'ok', title: c.out.on, why: fill(c.out.onWhy, { label }) }
                : {
                      tone: 'info',
                      title: c.out.off,
                      why: fill(c.out.offWhy, { label }),
                  },
        );
    };

    const tabButton = (id: Tab, text: string, count = 0) => (
        <button
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => open(id)}
            className={`text-meta inline-flex h-8 items-center gap-1.5 rounded-lg px-3 font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500 ${
                tab === id ? 'segment-active text-ink dark:text-white' : 'text-ink-soft dark:text-slate-400'
            }`}
        >
            {text}
            {count > 0 && <span className="text-caption min-w-4 rounded-full bg-emerald-500 px-1 text-center leading-4 font-bold text-white tabular-nums">{count}</span>}
        </button>
    );

    return (
        <div className="grid gap-3 @2xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            {/* THE APP: Announcements, two tabs */}
            <Panel title={`${t('announcements.heading')} · ${ORG[language]}`}>
                <div role="tablist" aria-label={t('announcements.heading')} className="segmented inline-flex max-w-full flex-wrap">
                    {tabButton('team', t('announcements.tabTeam'))}
                    {tabButton('updates', t('nav.updates'), badge)}
                </div>

                {tab === 'team' ? (
                    <article className="ring-ink/5 rounded-xl bg-white/70 px-3 py-2.5 ring-1 dark:bg-white/5 dark:ring-white/6">
                        <p className="text-body-strong text-ink flex items-center gap-1.5 dark:text-white">
                            <PushPinIcon weight="fill" aria-hidden="true" className="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                            {c.post.title}
                        </p>
                        <p className="text-meta text-ink-soft mt-0.5 dark:text-slate-300">{c.post.body}</p>
                        <p className="text-caption text-ink-soft mt-1 dark:text-slate-400">Jakub Marek</p>
                    </article>
                ) : (
                    <div className="space-y-2">
                        <p className="text-meta text-ink-soft dark:text-slate-400">{t('updates.description')}</p>
                        <ol className="space-y-2">
                            {posts.map((p) => (
                                <li key={p.id}>
                                    <Post post={p} language={language} sample={c.sample} />
                                </li>
                            ))}
                        </ol>
                        <p className="text-caption text-ink-soft text-pretty dark:text-slate-400">{c.sampleNote}</p>
                    </div>
                )}
            </Panel>

            {/* THE TEST */}
            <Panel title={c.tester}>
                <p className="text-caption text-ink-soft flex items-start gap-1.5 dark:text-slate-400">
                    <DeviceMobileIcon weight="bold" aria-hidden="true" className="mt-px size-3.5 shrink-0" />
                    {seen ? fill(c.seenLine, { version: seen }) : c.seenNone}
                </p>
                <div className="flex flex-wrap gap-2">
                    <Action icon={PaperPlaneTiltIcon} onClick={release} disabled={released}>
                        {c.release}
                    </Action>
                    <Action quiet icon={DeviceMobileIcon} onClick={newDevice}>
                        {c.newDevice}
                    </Action>
                </div>
                <div className="border-ink/5 border-t pt-2.5 dark:border-white/6">
                    <Switch
                        label={c.translated}
                        hint={language === 'cs' ? c.czechHint : c.translatedHint}
                        on={language === 'cs' || translated}
                        disabled={language === 'cs'}
                        onChange={translate}
                    />
                </div>
                {result && <Outcome tone={result.tone} title={result.title} why={result.why} />}
            </Panel>
        </div>
    );
}

/** One release post, drawn like the feed's card (UpdatesFeed.tsx). */
function Post({ post: p, language, sample }: { post: AppUpdate; language: Language; sample: string }) {
    const { t } = usePreferences();
    const shown = textFor(p, language);
    if (!shown) return null;
    const date = new Date(`${p.released_on}T12:00:00`).toLocaleDateString(INTL_LOCALE[language], { day: 'numeric', month: 'long', year: 'numeric' });
    return (
        <article className="ring-ink/5 rounded-xl bg-white/70 px-3 py-2.5 ring-1 dark:bg-white/5 dark:ring-white/6">
            <p className="text-caption text-ink-soft flex flex-wrap items-center gap-x-2 gap-y-1 dark:text-slate-400">
                <span className="rounded-full bg-emerald-500/10 px-2 py-px font-semibold text-emerald-700 tabular-nums dark:text-emerald-300">{p.version}</span>
                <time dateTime={p.released_on}>{date}</time>
                <span className="rounded-full bg-amber-500/15 px-2 py-px font-semibold text-amber-800 dark:text-amber-200">{sample}</span>
                {shown.fallback && <span className="bg-ink/5 rounded-full px-2 py-px dark:bg-white/10">{t('updates.inCzech')}</span>}
            </p>
            <h3 lang={shown.fallback ? 'cs' : undefined} className="text-title text-ink mt-1 text-pretty dark:text-white">
                {shown.text.title}
            </h3>
            {shown.text.summary && (
                <p lang={shown.fallback ? 'cs' : undefined} className="text-meta text-ink-soft mt-0.5 dark:text-slate-400">
                    {shown.text.summary}
                </p>
            )}
            <div className="mt-2 space-y-2">
                {KINDS.map(({ kind, labelKey, dot }) => {
                    const items = shown.text.items.filter((i) => i.kind === kind);
                    if (items.length === 0) return null;
                    return (
                        <section key={kind} aria-label={t(labelKey)}>
                            <h4 className="text-eyebrow text-ink-soft flex items-center gap-1.5 dark:text-slate-400">
                                <span aria-hidden="true" className={`size-1.5 rounded-full ${dot}`} />
                                {t(labelKey)}
                            </h4>
                            <ul className="mt-1 space-y-1 pl-3">
                                {items.map((item, i) => (
                                    <li key={i} lang={shown.fallback ? 'cs' : undefined} className="text-meta text-ink relative pl-3 text-pretty dark:text-slate-200">
                                        <span aria-hidden="true" className="bg-ink/25 absolute top-[0.6em] left-0 size-1 rounded-full dark:bg-white/30" />
                                        {item.text}
                                    </li>
                                ))}
                            </ul>
                        </section>
                    );
                })}
            </div>
        </article>
    );
}
