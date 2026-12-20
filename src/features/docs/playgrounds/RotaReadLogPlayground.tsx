import { useMemo, useState } from 'react';
import {
    BellRingingIcon,
    CheckCircleIcon,
    CheckIcon,
    ChecksIcon,
    CircleIcon,
    ClipboardTextIcon,
    ClockIcon,
    DownloadSimpleIcon,
    NotePencilIcon,
    PencilSimpleIcon,
    WarningCircleIcon,
} from '@phosphor-icons/react';
import { BASE_LANGUAGE, type Language } from '@shared/i18n/translations';
import { usePreferences } from '@shared/preferences/PreferencesContext';
import { formatDateTime, monthLong } from '@shared/utils/date';
import { readLogCsv, readState, readSummary, sortForSheet, type RotaReadRow, type RotaReadState } from '@features/schedule/readLog/rotaReadLog';
import { Action, Choice, FOCUS, Outcome, Panel, type Tone } from './kit';
import { HOUR, MIN, SIM, at, fill, iso, stepLabel } from './attendanceKit';
import { NAMES, type PersonId } from './scheduleKit';

/**
 * --- PLAYGROUND: who has read the published rota (article rota-read-log) ---
 * January 2027's rota at Karlín, published on 15 December. Left: a member's
 * phone with the "I have read it" line (RotaAckBanner). Right: the manager's
 * "Read 2 / 4" chip and its sheet (RotaReadChip) with Remind and the CSV for
 * an inspection. Status, sorting, the summary and the CSV come from the app's
 * own rotaReadLog.ts; the server rules are mirrored from migration
 * 20261215130000_rota_read_log.sql:
 *   - stale = read before the member's latest PUBLISHED change (rota_read_status);
 *   - drafts never count, only published shifts change the log (_track_rota_change);
 *   - acknowledge_rota stores the time and the version the member saw;
 *   - remind_rota_ack skips the sender, people who have read the current
 *     version, and anyone reminded for this month in the last 12 hours.
 * Time is simulated (Sunday 20 December 2026, noon); nothing is downloaded.
 */

const MONTH = '2027-01';
const MANAGER: PersonId = 'jakub';
const START_NOW = at(2026, 12, 20, 12, 0);
const PUBLISHED = at(2026, 12, 15, 14, 0);
const REMIND_GAP = 12 * HOUR;
const STEP_MIN = 12 * 60;

interface Rec {
    id: PersonId;
    shifts: number;
    published: number;
    /** Latest change to the member's PUBLISHED January (the first publish counts). */
    changed: number;
    ack: number | null;
    /** The `changed` the member saw when confirming (published_version). */
    version: number | null;
    reminded: number | null;
}

const START: Rec[] = [
    { id: 'eva', shifts: 12, published: PUBLISHED, changed: PUBLISHED, ack: at(2026, 12, 15, 18, 22), version: PUBLISHED, reminded: null },
    // Read on the 16th, then a shift of his was moved on the 17th → stale.
    { id: 'tomas', shifts: 10, published: PUBLISHED, changed: at(2026, 12, 17, 9, 10), ack: at(2026, 12, 16, 7, 45), version: PUBLISHED, reminded: null },
    // Not read yet; Jakub reminded her this morning.
    { id: 'klara', shifts: 6, published: PUBLISHED, changed: PUBLISHED, ack: null, version: null, reminded: at(2026, 12, 20, 9, 0) },
    { id: 'jakub', shifts: 14, published: PUBLISHED, changed: PUBLISHED, ack: at(2026, 12, 15, 14, 5), version: PUBLISHED, reminded: null },
];
const PEOPLE: PersonId[] = ['eva', 'tomas', 'klara', 'jakub'];

const isStale = (r: Rec) => r.ack !== null && (r.version === null || r.version < r.changed);
const toRow = (r: Rec): RotaReadRow => ({
    user_id: r.id,
    member_name: NAMES[r.id],
    shift_count: r.shifts,
    first_published_at: iso(r.published),
    last_change_at: iso(r.changed),
    acknowledged_at: r.ack === null ? null : iso(r.ack),
    stale: isStale(r),
});

interface Copy {
    phone: string;
    manager: string;
    whoAmI: string;
    nothing: string;
    ackWhy: string;
    ackAgain: string;
    tapChip: string;
    month: string;
    tryChange: string;
    whose: string;
    movePublished: string;
    editDraft: string;
    movedTitle: string;
    movedStale: string;
    movedAgain: string;
    movedUnread: string;
    draftTitle: string;
    draftWhy: string;
    remindSent: string;
    remindSkipped: string;
    remindNotYou: string;
    remindNoneWhy: string;
    csvTitle: string;
    csvWhy: string;
    timeTitle: string;
    timeWhy: string;
}

const COPY: Record<Language, Copy> = {
    cs: {
        phone: 'Telefon člena týmu',
        manager: 'Rozpis vedoucího · Jakub Marek',
        whoAmI: 'Za koho se díváte?',
        nothing: '{name} nemá nic k potvrzení: rozpis na {month} přečetl(a) a od té doby se nezměnil. Řádek se proto neukazuje.',
        ackWhy: 'Uložil se čas potvrzení ({at}) a verze rozpisu, kterou {name} právě viděl(a). Vedoucímu se hned zvýší počet na štítku a do Protokolu aktivit přibude záznam.',
        ackAgain: 'Tím je potvrzená i poslední změna, takže „Změněno po přečtení“ zmizí.',
        tapChip: 'Štítek je vedle výběru měsíce. Klepnutím otevřete přehled.',
        month: 'Měsíc',
        tryChange: 'Vyzkoušejte změnu rozpisu',
        whose: 'Čí směnu měníte?',
        movePublished: 'Posunout zveřejněnou směnu',
        editDraft: 'Upravit koncept',
        movedTitle: 'Zveřejněná směna se změnila: {name}',
        movedStale:
            '{name} potvrdil(a) rozpis před touto změnou. Potvrzení zůstává uložené jako doklad, ale už se nepočítá („{stale}“) a na telefonu se znovu objeví řádek s prosbou o potvrzení.',
        movedAgain: 'Potvrzení už bylo zastaralé; zapsal se jen novější čas změny. Jedno nové potvrzení pokryje obě změny.',
        movedUnread: '{name} rozpis ještě nepotvrdil(a), takže se ve stavu nic nemění. Až ho potvrdí, potvrdí rovnou novou verzi.',
        draftTitle: 'Záznam o přečtení se nezměnil',
        draftWhy: 'Koncept členové nevidí, takže se do záznamu nepočítá. Ozve se až po zveřejnění, stejně jako posunutá zveřejněná směna.',
        remindSent: 'Upozornění dostal(a): {names}.',
        remindSkipped: '{names} už upozornění dostal(a) před méně než 12 hodinami, takže teď ne.',
        remindNotYou: 'Vám samotným se nic neposílá.',
        remindNoneWhy: 'Všem, kdo ještě nepotvrdili, odešlo upozornění během posledních 12 hodin. Posuňte simulovaný čas o 12 h a zkuste to znovu.',
        csvTitle: 'Přehled připravený: {file}',
        csvWhy:
            'V aplikaci se soubor stáhne (na telefonu se nabídne ke sdílení). Je to doklad pro kontrolu inspektorátu práce (SÚIP): kdy byl rozpis zveřejněn, kdy se naposledy změnil a kdy ho kdo potvrdil. Tady jen ukazujeme obsah, nic se nestahuje.',
        timeTitle: 'Teď je {at}',
        timeWhy: 'Připomenout jde znovu každému, komu poslední upozornění na tento měsíc odešlo před víc než 12 hodinami.',
    },
    en: {
        phone: 'A team member’s phone',
        manager: 'Manager’s rota · Jakub Marek',
        whoAmI: 'Whose phone is it?',
        nothing: '{name} has nothing to confirm: they read the {month} rota and it hasn’t changed since, so the line doesn’t show.',
        ackWhy: 'The time of the confirmation ({at}) is saved, together with the version of the rota {name} just saw. The manager’s chip goes up at once and the Activity Log gets an entry.',
        ackAgain: 'That also covers the latest change, so “Changed after reading” is gone.',
        tapChip: 'The chip sits next to the month picker. Tap it to open the overview.',
        month: 'Month',
        tryChange: 'Try changing the rota',
        whose: 'Whose shift are you changing?',
        movePublished: 'Move a published shift',
        editDraft: 'Edit a draft',
        movedTitle: 'A published shift changed: {name}',
        movedStale:
            '{name} confirmed the rota before this change. The confirmation stays on file as evidence but no longer counts (“{stale}”), and the line asking to confirm comes back on their phone.',
        movedAgain: 'The confirmation was already out of date; only the newer change time is stored. One new confirmation covers both changes.',
        movedUnread: '{name} hasn’t confirmed the rota yet, so the status stays the same. When they confirm, they confirm the new version straight away.',
        draftTitle: 'The read log didn’t change',
        draftWhy: 'Members can’t see drafts, so a draft doesn’t count. It only shows up once published, just like a moved published shift.',
        remindSent: 'Reminder sent to: {names}.',
        remindSkipped: '{names} got a reminder less than 12 hours ago, so not this time.',
        remindNotYou: 'You never remind yourself.',
        remindNoneWhy: 'Everyone who hasn’t confirmed was reminded in the last 12 hours. Move the simulated clock on by 12 h and try again.',
        csvTitle: 'Summary ready: {file}',
        csvWhy:
            'In the app the file downloads (on a phone you get the share sheet). It is evidence for a labour inspection (SÚIP): when the rota was published, when it last changed and when each person confirmed it. Here we only show what’s inside; nothing is downloaded.',
        timeTitle: 'It is now {at}',
        timeWhy: 'Anyone whose last reminder for this month went out more than 12 hours ago can be reminded again.',
    },
    sk: {
        phone: 'Telefón člena tímu',
        manager: 'Rozpis vedúceho · Jakub Marek',
        whoAmI: 'Za koho sa pozeráte?',
        nothing: '{name} nemá nič na potvrdenie: rozpis na {month} prečítal(a) a odvtedy sa nezmenil. Riadok sa preto neukazuje.',
        ackWhy: 'Uložil sa čas potvrdenia ({at}) a verzia rozpisu, ktorú {name} práve videl(a). Vedúcemu sa hneď zvýši počet na štítku a do Protokolu aktivít pribudne záznam.',
        ackAgain: 'Tým je potvrdená aj posledná zmena, takže „Zmenené po prečítaní“ zmizne.',
        tapChip: 'Štítok je vedľa výberu mesiaca. Ťuknutím otvoríte prehľad.',
        month: 'Mesiac',
        tryChange: 'Vyskúšajte zmenu rozpisu',
        whose: 'Koho zmenu meníte?',
        movePublished: 'Posunúť zverejnenú zmenu',
        editDraft: 'Upraviť koncept',
        movedTitle: 'Zverejnená zmena sa zmenila: {name}',
        movedStale:
            '{name} potvrdil(a) rozpis pred touto zmenou. Potvrdenie zostáva uložené ako doklad, ale už sa nepočíta („{stale}“) a na telefóne sa znova objaví riadok s prosbou o potvrdenie.',
        movedAgain: 'Potvrdenie už bolo zastarané; zapísal sa len novší čas zmeny. Jedno nové potvrdenie pokryje obe zmeny.',
        movedUnread: '{name} rozpis ešte nepotvrdil(a), takže sa v stave nič nemení. Keď ho potvrdí, potvrdí rovno novú verziu.',
        draftTitle: 'Záznam o prečítaní sa nezmenil',
        draftWhy: 'Koncept členovia nevidia, takže sa do záznamu nepočíta. Prejaví sa až po zverejnení, rovnako ako posunutá zverejnená zmena.',
        remindSent: 'Upozornenie dostal(a): {names}.',
        remindSkipped: '{names} už upozornenie dostal(a) pred menej ako 12 hodinami, takže teraz nie.',
        remindNotYou: 'Vám samotným sa nič neposiela.',
        remindNoneWhy: 'Všetkým, kto ešte nepotvrdili, odišlo upozornenie počas posledných 12 hodín. Posuňte simulovaný čas o 12 h a skúste to znova.',
        csvTitle: 'Prehľad pripravený: {file}',
        csvWhy:
            'V aplikácii sa súbor stiahne (na telefóne sa ponúkne na zdieľanie). Je to doklad pre kontrolu inšpektorátu práce (SÚIP): kedy bol rozpis zverejnený, kedy sa naposledy zmenil a kedy ho kto potvrdil. Tu len ukazujeme obsah, nič sa nesťahuje.',
        timeTitle: 'Teraz je {at}',
        timeWhy: 'Pripomenúť sa dá znova každému, komu posledné upozornenie na tento mesiac odišlo pred viac ako 12 hodinami.',
    },
    uk: {
        phone: 'Телефон працівника',
        manager: 'Графік керівника · Jakub Marek',
        whoAmI: 'Чий це телефон?',
        nothing: '{name}: підтверджувати нічого — графік на {month} прочитано, і відтоді він не змінювався. Тому рядка немає.',
        ackWhy: 'Збережено час підтвердження ({at}) і саме ту версію графіка, яку бачить {name}. Лічильник на позначці керівника одразу зростає, а в Журналі дій з’являється запис.',
        ackAgain: 'Так підтверджено й останню зміну, тож «Змінено після прочитання» зникає.',
        tapChip: 'Позначка стоїть біля вибору місяця. Натисніть її, щоб відкрити огляд.',
        month: 'Місяць',
        tryChange: 'Спробуйте змінити графік',
        whose: 'Чию зміну змінюєте?',
        movePublished: 'Пересунути опубліковану зміну',
        editDraft: 'Змінити чернетку',
        movedTitle: 'Опублікована зміна змінилася: {name}',
        movedStale:
            'Підтвердження від {name} зроблено до цієї зміни. Воно лишається збереженим як доказ, але вже не рахується («{stale}»), і на телефоні знову з’являється рядок із проханням підтвердити.',
        movedAgain: 'Підтвердження вже було застарілим; записано лише новіший час зміни. Одне нове підтвердження охопить обидві зміни.',
        movedUnread: 'Від {name} ще немає підтвердження, тож стан не змінюється. Коли воно надійде, то вже для нової версії.',
        draftTitle: 'Журнал прочитання не змінився',
        draftWhy: 'Чернеток працівники не бачать, тож вони не рахуються. Зміна проявиться лише після публікації — так само, як пересунута опублікована зміна.',
        remindSent: 'Нагадування отримали: {names}.',
        remindSkipped: '{names}: нагадування вже надійшло менш ніж 12 годин тому, тож цього разу ні.',
        remindNotYou: 'Собі нагадування не надсилаються.',
        remindNoneWhy: 'Усім, хто ще не підтвердив, нагадування вже надійшло протягом останніх 12 годин. Переведіть змодельований час на 12 год і спробуйте ще раз.',
        csvTitle: 'Огляд готовий: {file}',
        csvWhy:
            'У застосунку файл завантажиться (на телефоні відкриється меню «Поділитися»). Це доказ для перевірки інспекції праці (SÚIP): коли графік опубліковано, коли він востаннє змінився і коли хто його підтвердив. Тут ми лише показуємо вміст, нічого не завантажується.',
        timeTitle: 'Зараз {at}',
        timeWhy: 'Нагадати знову можна кожному, кому останнє нагадування на цей місяць надійшло понад 12 годин тому.',
    },
};

const STATE_STYLE: Record<RotaReadState, { Icon: typeof CheckCircleIcon; cls: string }> = {
    read: { Icon: CheckCircleIcon, cls: 'text-emerald-600 dark:text-emerald-300' },
    stale: { Icon: WarningCircleIcon, cls: 'text-amber-600 dark:text-amber-400' },
    unread: { Icon: CircleIcon, cls: 'text-ink-soft dark:text-slate-400' },
};

type Result = { side: 'phone' | 'manager'; tone: Tone; title: string; why?: string; csv?: string };

export default function RotaReadLogPlayground() {
    const { language, t } = usePreferences();
    const c = COPY[language];
    const [recs, setRecs] = useState<Rec[]>(START);
    const [now, setNow] = useState(START_NOW);
    const [me, setMe] = useState<PersonId>('tomas');
    const [whose, setWhose] = useState<PersonId>('eva');
    const [open, setOpen] = useState(false);
    const [result, setResult] = useState<Result | null>(null);

    const rows = useMemo(() => recs.map(toRow), [recs]);
    const sorted = useMemo(() => sortForSheet(rows), [rows]);
    const sum = readSummary(rows);
    const all = sum.read === sum.total;
    const month = monthLong(new Date(2027, 0, 1));
    const monthTitle = `${month.charAt(0).toUpperCase()}${month.slice(1)} 2027`;
    const stateLabel: Record<RotaReadState, string> = {
        read: t('rotaRead.state.read'),
        unread: t('rotaRead.state.unread'),
        stale: t('rotaRead.state.stale'),
    };
    // The sheet's count (the server never reminds the sender).
    const toRemind = rows.filter((r) => readState(r) !== 'read' && r.user_id !== MANAGER).length;
    const update = (id: PersonId, patch: Partial<Rec>) => setRecs((list) => list.map((r) => (r.id === id ? { ...r, ...patch } : r)));
    const names = (ids: PersonId[]) => ids.map((id) => NAMES[id]).join(', ');

    // ---- member's phone ----------------------------------------------------
    const mine = recs.find((r) => r.id === me)!;
    const myState = readState(toRow(mine));
    const confirm = () => {
        const wasStale = myState === 'stale';
        update(me, { ack: now, version: mine.changed });
        setResult({
            side: 'phone',
            tone: 'ok',
            title: t('rotaAck.done'),
            why: `${fill(c.ackWhy, { at: formatDateTime(iso(now)), name: NAMES[me] })}${wasStale ? ` ${c.ackAgain}` : ''}`,
        });
    };

    // ---- manager -----------------------------------------------------------
    const changeRota = (published: boolean) => {
        if (!published) return setResult({ side: 'manager', tone: 'info', title: c.draftTitle, why: c.draftWhy });
        const r = recs.find((x) => x.id === whose)!;
        const before = readState(toRow(r));
        update(whose, { changed: now });
        const why =
            before === 'read'
                ? fill(c.movedStale, { name: NAMES[whose], stale: stateLabel.stale })
                : before === 'stale'
                  ? c.movedAgain
                  : fill(c.movedUnread, { name: NAMES[whose] });
        setResult({ side: 'manager', tone: before === 'read' ? 'warn' : 'info', title: fill(c.movedTitle, { name: NAMES[whose] }), why });
    };

    const remind = () => {
        const due = recs.filter((r) => r.id !== MANAGER && (r.ack === null || isStale(r)));
        const sent = due.filter((r) => r.reminded === null || r.reminded <= now - REMIND_GAP).map((r) => r.id);
        const skipped = due.filter((r) => !sent.includes(r.id)).map((r) => r.id);
        if (sent.length === 0) return setResult({ side: 'manager', tone: 'info', title: t('rotaRead.remindedNone'), why: c.remindNoneWhy });
        setRecs((list) => list.map((r) => (sent.includes(r.id) ? { ...r, reminded: now } : r)));
        setResult({
            side: 'manager',
            tone: 'ok',
            title: t('rotaRead.reminded', { n: sent.length }),
            why: [fill(c.remindSent, { names: names(sent) }), skipped.length ? fill(c.remindSkipped, { names: names(skipped) }) : '', c.remindNotYou].filter(Boolean).join(' '),
        });
    };

    const csv = () => {
        const text = readLogCsv(
            rows,
            MONTH,
            {
                member: t('rotaRead.col.member'),
                month: t('rotaRead.col.month'),
                shifts: t('rotaRead.col.shifts'),
                published: t('rotaRead.col.published'),
                changed: t('rotaRead.col.changed'),
                acknowledged: t('rotaRead.col.acknowledged'),
                status: t('rotaRead.col.status'),
                state: stateLabel,
            },
            BASE_LANGUAGE[language] === 'cs',
        );
        setResult({ side: 'manager', tone: 'ok', title: fill(c.csvTitle, { file: `${t('rotaRead.fileStem')}_${MONTH}.csv` }), why: c.csvWhy, csv: text.replace(/^\uFEFF/, '') });
    };

    const advance = () => {
        const next = now + STEP_MIN * MIN;
        setNow(next);
        setResult({ side: 'manager', tone: 'info', title: fill(c.timeTitle, { at: formatDateTime(iso(next)) }), why: c.timeWhy });
    };

    const outcome = (side: Result['side']) =>
        result?.side === side && (
            <Outcome tone={result.tone} title={result.title} why={result.why}>
                {result.csv && (
                    <pre className="emerald-scrollbar mt-1.5 max-h-48 overflow-auto rounded-lg bg-white/70 p-2 font-mono text-caption font-normal normal-case tracking-normal whitespace-pre text-ink ring-1 ring-ink/5 dark:bg-black/30 dark:text-slate-200 dark:ring-white/6">
                        {result.csv}
                    </pre>
                )}
            </Outcome>
        );

    const chipLabel = t('rotaRead.chip', { read: sum.read, total: sum.total });

    return (
        <div className="space-y-3">
            {/* Simulated clock */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white/55 px-3 py-2 ring-1 ring-ink/5 dark:bg-white/4 dark:ring-white/6">
                <p className="flex min-w-0 items-center gap-1.5 text-meta text-ink dark:text-white">
                    <ClockIcon weight="bold" aria-hidden="true" className="size-4 shrink-0 text-emerald-600 dark:text-emerald-300" />
                    <span>
                        <span className="text-ink-soft dark:text-slate-400">{SIM[language].title}:</span> <span className="font-semibold tabular-nums">{formatDateTime(iso(now))}</span>
                    </span>
                </p>
                <Action quiet onClick={advance}>
                    {fill(SIM[language].advance, { step: stepLabel(STEP_MIN) })}
                </Action>
            </div>

            <div className="grid gap-3 @2xl:grid-cols-2">
                {/* THE MEMBER: Home / My shifts line */}
                <Panel title={c.phone}>
                    <Choice label={c.whoAmI} value={me} onChange={setMe} options={PEOPLE.map((p) => ({ value: p, label: NAMES[p] }))} />
                    {myState === 'read' ? (
                        <p className="rounded-xl bg-ink/4 px-3 py-2 text-caption text-pretty text-ink-soft dark:bg-white/5 dark:text-slate-400">
                            {fill(c.nothing, { name: NAMES[me], month })}
                        </p>
                    ) : (
                        <div
                            role="status"
                            className={`flex flex-wrap items-center gap-x-2.5 gap-y-2 rounded-xl bg-white/70 px-3 py-2 ring-1 dark:bg-white/5 ${myState === 'stale' ? 'ring-amber-500/30' : 'ring-emerald-500/25'}`}
                        >
                            {myState === 'stale' ? (
                                <WarningCircleIcon weight="fill" aria-hidden="true" className="size-4 shrink-0 text-amber-500" />
                            ) : (
                                <ClipboardTextIcon weight="fill" aria-hidden="true" className="size-4 shrink-0 text-emerald-600 dark:text-emerald-300" />
                            )}
                            <p className="min-w-0 flex-1 basis-40 text-meta text-pretty text-ink dark:text-white">
                                <span className="font-semibold">{t(myState === 'stale' ? 'rotaAck.changed' : 'rotaAck.published', { month })}</span>
                                <span className="text-ink-soft dark:text-slate-400"> · {t(myState === 'stale' ? 'rotaAck.changedSub' : 'rotaAck.publishedSub')}</span>
                            </p>
                            <Action quiet icon={CheckIcon} onClick={confirm}>
                                {t('rotaAck.confirm')}
                            </Action>
                        </div>
                    )}
                    {outcome('phone')}
                </Panel>

                {/* THE MANAGER: chip next to the month picker → the sheet */}
                <Panel title={c.manager}>
                    <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex h-9 items-center rounded-xl bg-white/70 px-3 text-meta font-semibold text-ink ring-1 ring-ink/5 dark:bg-white/5 dark:text-white dark:ring-white/6">
                            <span className="sr-only">{c.month}: </span>
                            {monthTitle}
                        </span>
                        <button
                            type="button"
                            onClick={() => setOpen((o) => !o)}
                            aria-expanded={open}
                            title={chipLabel}
                            aria-label={chipLabel}
                            className={`flex h-9 items-center gap-1.5 rounded-xl bg-white/70 px-2.5 text-meta font-semibold tabular-nums ring-1 ring-ink/10 transition-colors hover:bg-emerald-500/10 dark:bg-white/5 dark:ring-white/10 ${FOCUS} ${
                                all ? 'text-emerald-700 dark:text-emerald-300' : 'text-ink dark:text-white'
                            }`}
                        >
                            <ChecksIcon weight="bold" aria-hidden="true" className={`size-4 ${all ? 'text-emerald-500' : 'text-ink-soft dark:text-slate-400'}`} />
                            <span>{t('rotaRead.chipWord')}</span>
                            <span>
                                {sum.read} / {sum.total}
                            </span>
                            {sum.stale > 0 && <span aria-hidden="true" className="size-1.5 rounded-full bg-amber-500" />}
                        </button>
                    </div>
                    {!open && <p className="text-caption text-ink-soft dark:text-slate-400">{c.tapChip}</p>}

                    {open && (
                        <div className="space-y-2.5 rounded-xl bg-white/70 p-2.5 ring-1 ring-ink/5 dark:bg-white/4 dark:ring-white/6">
                            <div>
                                <p className="text-body-strong text-ink dark:text-white">{t('rotaRead.title', { month })}</p>
                                <p className="text-caption text-ink-soft dark:text-slate-400">{t('rotaRead.subtitle', { read: sum.read, total: sum.total })}</p>
                            </div>
                            <p className="text-caption text-pretty text-ink-soft dark:text-slate-400">{t('rotaRead.hint')}</p>
                            <ul className="divide-y divide-ink/5 rounded-xl bg-white/55 ring-1 ring-ink/5 dark:divide-white/6 dark:bg-white/4 dark:ring-white/6">
                                {sorted.map((r) => {
                                    const s = readState(r);
                                    const { Icon, cls } = STATE_STYLE[s];
                                    return (
                                        <li key={r.user_id} className="flex items-start gap-2 px-2.5 py-2">
                                            <Icon weight={s === 'unread' ? 'regular' : 'fill'} aria-hidden="true" className={`mt-0.5 size-4 shrink-0 ${cls}`} />
                                            <div className="min-w-0 flex-1">
                                                <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                                                    <span className="text-meta font-semibold text-ink dark:text-white">{r.member_name}</span>
                                                    <span className={`text-caption font-semibold tabular-nums ${cls}`}>{s === 'read' ? formatDateTime(r.acknowledged_at) : stateLabel[s]}</span>
                                                </div>
                                                <p className="text-caption text-pretty text-ink-soft tabular-nums dark:text-slate-400">
                                                    {[
                                                        t('rotaRead.publishedAt', { at: formatDateTime(r.first_published_at) }),
                                                        r.last_change_at && r.last_change_at !== r.first_published_at ? t('rotaRead.changedAt', { at: formatDateTime(r.last_change_at) }) : null,
                                                        s === 'stale' && r.acknowledged_at ? t('rotaRead.readAt', { at: formatDateTime(r.acknowledged_at) }) : null,
                                                    ]
                                                        .filter(Boolean)
                                                        .join(' · ')}
                                                </p>
                                            </div>
                                        </li>
                                    );
                                })}
                            </ul>
                            <div className="flex flex-wrap items-center justify-end gap-2">
                                <Action quiet icon={DownloadSimpleIcon} onClick={csv}>
                                    {t('rotaRead.csv')}
                                </Action>
                                <Action icon={BellRingingIcon} disabled={toRemind === 0} onClick={remind}>
                                    {t('rotaRead.remind')} ({toRemind})
                                </Action>
                            </div>
                        </div>
                    )}

                    <div className="space-y-2 border-t border-ink/5 pt-2.5 dark:border-white/6">
                        <p className="text-meta font-semibold text-ink dark:text-white">{c.tryChange}</p>
                        <Choice label={c.whose} value={whose} onChange={setWhose} options={PEOPLE.map((p) => ({ value: p, label: NAMES[p] }))} />
                        <div className="flex flex-wrap gap-2">
                            <Action icon={PencilSimpleIcon} onClick={() => changeRota(true)}>
                                {c.movePublished}
                            </Action>
                            <Action quiet icon={NotePencilIcon} onClick={() => changeRota(false)}>
                                {c.editDraft}
                            </Action>
                        </div>
                    </div>
                    {outcome('manager')}
                </Panel>
            </div>
        </div>
    );
}
