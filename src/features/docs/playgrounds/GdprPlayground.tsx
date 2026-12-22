import { useState } from 'react';
import { DownloadSimpleIcon, SignOutIcon, TrashIcon } from '@phosphor-icons/react';
import type { Language } from '@shared/i18n/translations';
import { usePreferences } from '@shared/preferences/PreferencesContext';
import { MY_DATA_SECTIONS, MY_DATA_SECTION_LABELS } from '@features/settings/myDataSections';
import { formatDateShort, formatTime } from '@shared/utils/date';
import { legalContent } from '@features/legal/legalContent';
import { Action, Choice, FOCUS, Outcome, Panel, type Tone } from './kit';
import { NAMES, Pill, fill } from './scheduleKit';
import { ADMIN_RANK, NOW } from './accountKit';

/**
 * --- PLAYGROUND: your data — export or delete (article gdpr) ---
 * Settings → Privacy & data for a sample person: "Export my data" shows the
 * JSON the app would download (same sections and order as buildMyDataExport
 * in settings/accountService.ts, sample rows shortened), "Delete account"
 * runs the delete-account Edge Function's guards
 * (supabase/functions/delete-account/index.ts), copied here:
 *   • an admin (rank ≥ 30) who is the last admin of a team that still has
 *     other members is refused until someone else is made admin (the Head
 *     Admin, rank 40, likewise until someone else is Head Admin — no sample
 *     person here is Head Admin);
 *   • the last person in a team has the paid subscription cancelled first
 *     (and the empty organization is deleted after the account);
 *   • otherwise the auth user is deleted, which cascades (ON DELETE CASCADE) to
 *     attendance, rota, leave, requests …; the activity log keeps a
 *     "member left" entry. What goes and what stays is the public
 *     /delete-account page's own text (legalContent).
 * Nothing is downloaded or deleted; the real account is never touched.
 */

type Scenario = 'eva' | 'jakubOnly' | 'jakubKlara' | 'jakubAlone';
type Who = 'eva' | 'jakub';
/** The sections this sample fills; the real file has all MY_DATA_SECTIONS (the rest are listed by name). */
type Section = 'profile' | 'worked_shifts' | 'scheduled_shifts' | 'time_off' | 'activity_about_you' | 'feedback';
const SECTIONS: Section[] = ['profile', 'worked_shifts', 'scheduled_shifts', 'time_off', 'activity_about_you', 'feedback'];
const OTHER_SECTIONS = MY_DATA_SECTIONS.filter((s) => !(SECTIONS as string[]).includes(s));

const ORG_ID = 'b1c0ffee-0000-4000-8000-000000000001';
const LOC_ID = {
    Karlín: 'b1c0ffee-0000-4000-8000-00000000000a',
    Vinohrady: 'b1c0ffee-0000-4000-8000-00000000000b',
};
const FILE = 'shiftella-data-2026-12-20.json'; // exportMyData names it by the export day

interface Person {
    id: string;
    username: string;
    email: string;
    level: 'Employee' | 'Admin';
    worked: { start: string; end: string; loc: keyof typeof LOC_ID }[];
    planned: { start: string; end: string; loc: keyof typeof LOC_ID }[];
    timeOff: { from: string; to: string }[];
    notifications: { action: string; at: string }[];
    feedback: number;
}

// Local Prague wall-clock times; the JSON shows them as the database does (UTC).
const PEOPLE: Record<Who, Person> = {
    eva: {
        id: 'e7a00000-0000-4000-8000-0000000000e1',
        username: 'eva.dvorakova',
        email: 'eva.dvorakova@example.com',
        level: 'Employee',
        worked: [
            {
                start: '2026-12-15T07:02:00',
                end: '2026-12-15T15:05:00',
                loc: 'Karlín',
            },
            {
                start: '2026-12-17T06:58:00',
                end: '2026-12-17T15:01:00',
                loc: 'Karlín',
            },
            {
                start: '2026-12-18T07:00:00',
                end: '2026-12-18T13:10:00',
                loc: 'Vinohrady',
            },
        ],
        planned: [
            {
                start: '2026-12-22T07:00:00',
                end: '2026-12-22T15:00:00',
                loc: 'Karlín',
            },
            {
                start: '2026-12-24T07:00:00',
                end: '2026-12-24T13:00:00',
                loc: 'Karlín',
            },
            {
                start: '2026-12-27T14:00:00',
                end: '2026-12-27T22:00:00',
                loc: 'Karlín',
            },
        ],
        timeOff: [{ from: '2027-01-04', to: '2027-01-08' }],
        notifications: [
            { action: 'timeoff_approved', at: '2026-12-12T10:15:00' },
            { action: 'schedule_published', at: '2026-12-14T18:00:00' },
        ],
        feedback: 1,
    },
    jakub: {
        id: 'e7a00000-0000-4000-8000-0000000000a1',
        username: 'jakub.marek',
        email: 'jakub.marek@example.com',
        level: 'Admin',
        worked: [
            {
                start: '2026-12-16T08:00:00',
                end: '2026-12-16T16:30:00',
                loc: 'Vinohrady',
            },
        ],
        planned: [
            {
                start: '2026-12-23T08:00:00',
                end: '2026-12-23T16:00:00',
                loc: 'Vinohrady',
            },
        ],
        timeOff: [],
        notifications: [{ action: 'request_submitted', at: '2026-12-19T16:40:00' }],
        feedback: 0,
    },
};

/** Ranks of everyone else in the team, per scenario (Admin = 30, Employee = 0). */
const OTHERS: Record<Scenario, number[]> = {
    eva: [0, 0, ADMIN_RANK], // Tomáš, Klára, Jakub
    jakubOnly: [0, 0, 0], // Eva, Tomáš, Klára
    jakubKlara: [0, 0, ADMIN_RANK], // Klára is an admin too
    jakubAlone: [],
};
const whoOf = (s: Scenario): Who => (s === 'eva' ? 'eva' : 'jakub');

/** delete-account's guards, in its order. */
function deleteVerdict(s: Scenario): 'lastAdmin' | 'lastPerson' | 'ok' {
    const rank = PEOPLE[whoOf(s)].level === 'Admin' ? ADMIN_RANK : 0;
    const others = OTHERS[s];
    if (rank >= ADMIN_RANK && others.length > 0 && !others.some((r) => r >= ADMIN_RANK)) return 'lastAdmin';
    return others.length === 0 ? 'lastPerson' : 'ok';
}

/** "2026-12-15T07:02:00" (Prague, winter = UTC+1) → "2026-12-15T06:02:00+00:00". */
const utc = (local: string) => {
    const [d, tm] = local.split('T');
    const [y, mo, da] = d.split('-').map(Number);
    const [h, mi] = tm.split(':').map(Number);
    return new Date(Date.UTC(y, mo - 1, da, h - 1, mi)).toISOString().replace('.000Z', '+00:00');
};
const sid = (prefix: string, n: number) => `${prefix}000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

/** The export file, shaped like buildMyDataExport (sample rows, fewer columns). */
function exportJson(who: Who, feedbackText: string): string {
    const p = PEOPLE[who];
    const [first, last] = NAMES[who].split(' ');
    const payload = {
        exported_at: utc(NOW),
        user_id: p.id,
        profile: {
            id: p.id,
            organization_id: ORG_ID,
            username: p.username,
            first_name: first,
            last_name: last,
            email: p.email,
            role: p.level,
            username_changed_at: null,
            created_at: '2026-09-01T08:00:00+00:00',
        },
        worked_shifts: p.worked.map((s, i) => ({
            id: sid('a', i + 1),
            user_id: p.id,
            location_id: LOC_ID[s.loc],
            organization_id: ORG_ID,
            started_at: utc(s.start),
            ended_at: utc(s.end),
            role: p.level,
            clock_source: 'app',
        })),
        scheduled_shifts: p.planned.map((s, i) => ({
            id: sid('b', i + 1),
            user_id: p.id,
            organization_id: ORG_ID,
            location_id: LOC_ID[s.loc],
            starts_at: utc(s.start),
            ends_at: utc(s.end),
            all_day: false,
            published: true,
        })),
        time_off: p.timeOff.map((o, i) => ({
            id: sid('c', i + 1),
            user_id: p.id,
            organization_id: ORG_ID,
            kind: 'vacation',
            starts_on: o.from,
            ends_on: o.to,
            hours: 40,
            status: 'approved',
        })),
        activity_about_you: p.notifications.map((n, i) => ({
            id: sid('d', i + 1),
            organization_id: ORG_ID,
            target_user_id: p.id,
            action: n.action,
            details: { actor_name: NAMES.jakub },
            created_at: utc(n.at),
        })),
        feedback: Array.from({ length: p.feedback }, () => ({
            kind: 'idea',
            message: feedbackText,
            may_contact: true,
            route: '/schedule',
            status: 'seen',
            created_at: '2026-12-10T19:20:00+00:00',
        })),
    };
    return JSON.stringify(payload, null, 2);
}

interface Copy {
    scenario: string;
    scenarios: Record<Scenario, string>;
    stored: string;
    fileNote: string;
    more: string;
    exportTitle: string;
    exportWhy: string;
    feedback: string;
    cancelled: string;
    cancelledWhy: string;
    blocked: string;
    blockedWhy: string;
    deleted: string;
    deletedWhy: string;
    aloneWhy: string;
    signedOut: string;
    team: string;
    planned: string;
    worked: string;
    log: string;
    removed: string;
    aloneTeam: string;
}

const COPY: Record<Language, Copy> = {
    cs: {
        scenario: 'Kdo maže účet?',
        scenarios: {
            eva: 'Eva Dvořáková · zaměstnankyně',
            jakubOnly: 'Jakub Marek · jediný admin',
            jakubKlara: 'Jakub Marek · Klára je také admin',
            jakubAlone: 'Jakub Marek · v týmu sám',
        },
        stored: 'Co o osobě {name} uchováváme',
        fileNote: 'Zkrácená ukázka: skutečný soubor má všech {n} částí a všechny sloupce.',
        more: 'a dalších {n} částí',
        exportTitle: 'Export připraven: {file}',
        exportWhy: 'V aplikaci se soubor stáhne (v telefonu se otevře nabídka sdílení). Obsahuje jen vaše vlastní záznamy. Tady ho jen ukazujeme.',
        feedback: 'Bylo by fajn vidět v rozpisu i přestávky.',
        cancelled: 'Nic se nesmazalo',
        cancelledWhy: 'Zrušením se okno zavře a účet zůstává, jak byl.',
        blocked: 'Účet se nesmazal',
        blockedWhy: 'Jakub je posledním adminem týmu, ve kterém jsou další lidé. Bez admina by tým nikdo nespravoval, takže nejdřív musí roli admina dát někomu dalšímu (Tým → člen → role).',
        deleted: 'Účet osoby {name} je smazaný',
        deletedWhy: 'Smaže se hned a nejde obnovit. {name} se v tomto zařízení odhlásí.',
        aloneWhy: 'Jakub byl v týmu poslední, takže se nejdřív zruší placené předplatné týmu (hned, bez vrácení peněz). Kdyby to nešlo, účet se nesmaže.',
        signedOut: 'Odhlášeno. Účet už neexistuje. Klepněte na „Začít znovu“ a vyzkoušejte jinou situaci.',
        team: 'Co vidí tým',
        planned: 'Rozpis',
        worked: 'Docházka',
        log: 'Protokol změn',
        removed: 'Smazáno',
        aloneTeam: 'V týmu už nikdo není. Organizaci smažeme na žádost vlastníka, jakmile z ní všichni odejdou.',
    },
    en: {
        scenario: 'Who deletes their account?',
        scenarios: {
            eva: 'Eva Dvořáková · employee',
            jakubOnly: 'Jakub Marek · the only admin',
            jakubKlara: 'Jakub Marek · Klára is an admin too',
            jakubAlone: 'Jakub Marek · alone in the team',
        },
        stored: 'What we hold about {name}',
        fileNote: 'Shortened sample: the real file has all {n} sections and every column.',
        more: 'and {n} more sections',
        exportTitle: 'Export ready: {file}',
        exportWhy: 'In the app the file downloads (on a phone the share sheet opens). It holds only your own records. Here we just show it.',
        feedback: 'It would be nice to see breaks in the rota too.',
        cancelled: 'Nothing was deleted',
        cancelledWhy: 'Cancel closes the dialog and the account stays as it was.',
        blocked: 'The account was not deleted',
        blockedWhy:
            'Jakub is the last admin of a team that still has other people. Without an admin nobody could run the team, so he must first give the admin role to someone else (Team → member → role).',
        deleted: '{name}’s account is deleted',
        deletedWhy: 'It goes at once and can’t be restored. {name} is signed out on this device.',
        aloneWhy: 'Jakub was the last person in the team, so the team’s paid subscription is cancelled first (immediately, no refund). If that fails, the account is not deleted.',
        signedOut: 'Signed out. The account no longer exists. Tap “Start over” to try another situation.',
        team: 'What the team sees',
        planned: 'Rota',
        worked: 'Attendance',
        log: 'Activity log',
        removed: 'Deleted',
        aloneTeam: 'Nobody is left in the team. We delete the organization at its owner’s request once everyone has left.',
    },
    sk: {
        scenario: 'Kto maže účet?',
        scenarios: {
            eva: 'Eva Dvořáková · zamestnankyňa',
            jakubOnly: 'Jakub Marek · jediný admin',
            jakubKlara: 'Jakub Marek · Klára je tiež admin',
            jakubAlone: 'Jakub Marek · v tíme sám',
        },
        stored: 'Čo o osobe {name} uchovávame',
        fileNote: 'Skrátená ukážka: skutočný súbor má všetkých {n} častí a všetky stĺpce.',
        more: 'a ďalších {n} častí',
        exportTitle: 'Export pripravený: {file}',
        exportWhy: 'V aplikácii sa súbor stiahne (v telefóne sa otvorí ponuka zdieľania). Obsahuje len vaše vlastné záznamy. Tu ho len ukazujeme.',
        feedback: 'Bolo by fajn vidieť v rozpise aj prestávky.',
        cancelled: 'Nič sa nezmazalo',
        cancelledWhy: 'Zrušením sa okno zatvorí a účet zostáva, ako bol.',
        blocked: 'Účet sa nezmazal',
        blockedWhy: 'Jakub je posledným adminom tímu, v ktorom sú ďalší ľudia. Bez admina by tím nikto nespravoval, takže najprv musí dať rolu admina niekomu ďalšiemu (Tím → člen → rola).',
        deleted: 'Účet osoby {name} je zmazaný',
        deletedWhy: 'Zmaže sa hneď a nedá sa obnoviť. {name} sa v tomto zariadení odhlási.',
        aloneWhy: 'Jakub bol v tíme posledný, takže sa najprv zruší platené predplatné tímu (hneď, bez vrátenia peňazí). Keby to nešlo, účet sa nezmaže.',
        signedOut: 'Odhlásené. Účet už neexistuje. Ťuknite na „Začať znova“ a vyskúšajte inú situáciu.',
        team: 'Čo vidí tím',
        planned: 'Rozpis',
        worked: 'Dochádzka',
        log: 'Protokol zmien',
        removed: 'Zmazané',
        aloneTeam: 'V tíme už nikto nie je. Organizáciu zmažeme na žiadosť vlastníka, keď z nej všetci odídu.',
    },
    uk: {
        scenario: 'Хто видаляє обліковий запис?',
        scenarios: {
            eva: 'Eva Dvořáková · працівниця',
            jakubOnly: 'Jakub Marek · єдиний адміністратор',
            jakubKlara: 'Jakub Marek · Klára теж адміністраторка',
            jakubAlone: 'Jakub Marek · сам у команді',
        },
        stored: 'Що ми зберігаємо про: {name}',
        fileNote: 'Скорочений зразок: справжній файл має всі {n} розділів і всі стовпці.',
        more: 'і ще {n} розділів',
        exportTitle: 'Експорт готовий: {file}',
        exportWhy: 'У застосунку файл завантажується (на телефоні відкривається меню «Поділитися»). У ньому лише ваші власні записи. Тут ми його лише показуємо.',
        feedback: 'Було б добре бачити в графіку й перерви.',
        cancelled: 'Нічого не видалено',
        cancelledWhy: 'Скасування закриває вікно, і обліковий запис залишається як був.',
        blocked: 'Обліковий запис не видалено',
        blockedWhy:
            'Jakub — останній адміністратор команди, де є інші люди. Без адміністратора командою ніхто не керуватиме, тож спершу він має дати роль адміністратора комусь іншому (Команда → учасник → роль).',
        deleted: 'Обліковий запис видалено: {name}',
        deletedWhy: 'Видаляється одразу, відновити не можна. {name} виходить із системи на цьому пристрої.',
        aloneWhy: 'Jakub був останнім у команді, тож спершу скасовується платна підписка команди (одразу, без повернення коштів). Якщо це не вдасться, обліковий запис не видаляється.',
        signedOut: 'Ви вийшли. Облікового запису вже немає. Натисніть «Почати знову», щоб спробувати іншу ситуацію.',
        team: 'Що бачить команда',
        planned: 'Графік',
        worked: 'Облік часу',
        log: 'Журнал змін',
        removed: 'Видалено',
        aloneTeam: 'У команді нікого не залишилося. Організацію ми видаляємо на прохання власника, коли всі з неї вийшли.',
    },
};

const tidy = (s: string) => s.replace(/[,;.]$/, '');

export default function GdprPlayground() {
    const { language, t } = usePreferences();
    const c = COPY[language];
    const [scenario, setScenario] = useState<Scenario>('eva');
    const [exported, setExported] = useState(false);
    const [confirming, setConfirming] = useState(false);
    const [deleted, setDeleted] = useState(false);
    const [result, setResult] = useState<{
        tone: Tone;
        title: string;
        why: string;
    } | null>(null);

    const who = whoOf(scenario);
    const p = PEOPLE[who];
    const name = NAMES[who];
    // The public /delete-account page: sections 3 and 4 are "What is deleted" / "What is kept".
    const legal = legalContent('deleteAccount', language).sections;
    const goes = legal[2];
    const stays = legal[3];

    const counts: Record<Section, number> = {
        profile: 1,
        worked_shifts: p.worked.length,
        scheduled_shifts: p.planned.length,
        time_off: p.timeOff.length,
        activity_about_you: p.notifications.length,
        feedback: p.feedback,
    };

    const pick = (s: Scenario) => {
        setScenario(s);
        setExported(false);
        setConfirming(false);
        setDeleted(false);
        setResult(null);
    };

    const doExport = () => {
        setExported(true);
        setConfirming(false);
        setResult({
            tone: 'ok',
            title: fill(c.exportTitle, { file: FILE }),
            why: c.exportWhy,
        });
    };

    const confirmDelete = () => {
        setConfirming(false);
        const verdict = deleteVerdict(scenario);
        if (verdict === 'lastAdmin') return setResult({ tone: 'error', title: c.blocked, why: c.blockedWhy });
        setDeleted(true);
        setExported(false);
        const why = fill(c.deletedWhy, { name });
        setResult({
            tone: verdict === 'lastPerson' ? 'warn' : 'ok',
            title: fill(c.deleted, { name }),
            why: verdict === 'lastPerson' ? `${why} ${c.aloneWhy}` : why,
        });
    };

    const row = 'flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors';
    const icon = 'flex size-8 shrink-0 items-center justify-center rounded-lg';
    const line = (key: string, text: string, sub: string) => (
        <li key={key} className="ring-ink/5 flex flex-wrap items-center gap-x-2 gap-y-0.5 rounded-lg bg-white/55 px-2.5 py-1.5 ring-1 dark:bg-white/4 dark:ring-white/6">
            <span className="min-w-0 flex-1 basis-40">
                <span className={`text-meta block break-words tabular-nums ${deleted ? 'text-ink-soft decoration-ink/30 line-through dark:text-slate-500' : 'text-ink dark:text-slate-200'}`}>
                    {text}
                </span>
                <span className="text-caption text-ink-soft block break-words tabular-nums dark:text-slate-400">{sub}</span>
            </span>
            {deleted && <Pill tone="rose">{c.removed}</Pill>}
        </li>
    );

    return (
        <div className="grid gap-3 @2xl:grid-cols-2">
            <div className="min-w-0 space-y-3">
                <Choice
                    label={c.scenario}
                    value={scenario}
                    onChange={pick}
                    options={(Object.keys(c.scenarios) as Scenario[]).map((s) => ({
                        value: s,
                        label: c.scenarios[s],
                    }))}
                />

                <Panel title={`${t('nav.settings')} → ${t('settings.dataPrivacy')}`}>
                    {deleted ? (
                        <p className="text-meta text-ink-soft flex items-start gap-2 text-pretty dark:text-slate-400">
                            <SignOutIcon weight="bold" aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                            {c.signedOut}
                        </p>
                    ) : (
                        <div className="divide-ink/5 ring-ink/5 divide-y overflow-hidden rounded-xl bg-white/60 ring-1 dark:divide-white/6 dark:bg-white/4 dark:ring-white/6">
                            <button type="button" onClick={doExport} className={`${row} hover:bg-white/70 dark:hover:bg-white/5 ${FOCUS}`}>
                                <span className={`${icon} bg-ink/5 text-ink-soft dark:bg-white/6 dark:text-slate-400`}>
                                    <DownloadSimpleIcon weight="bold" aria-hidden="true" className="size-4" />
                                </span>
                                <span className="min-w-0 flex-1">
                                    <span className="text-meta text-ink block font-semibold dark:text-white">{t('settings.exportData')}</span>
                                    <span className="text-caption text-ink-soft block text-pretty dark:text-slate-400">{t('settings.exportDataHint')}</span>
                                </span>
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    setConfirming(true);
                                    setResult(null);
                                }}
                                className={`${row} hover:bg-rose-500/5 ${FOCUS}`}
                            >
                                <span className={`${icon} bg-rose-500/10 text-rose-600 dark:text-rose-400`}>
                                    <TrashIcon weight="bold" aria-hidden="true" className="size-4" />
                                </span>
                                <span className="min-w-0 flex-1">
                                    <span className="text-meta block font-semibold text-rose-600 dark:text-rose-400">{t('settings.deleteAccount')}</span>
                                    <span className="text-caption text-ink-soft block text-pretty dark:text-slate-400">{t('settings.deleteAccountHint')}</span>
                                </span>
                            </button>
                        </div>
                    )}

                    {/* The app's ConfirmDialog, inline. */}
                    {confirming && (
                        <div role="alertdialog" aria-label={t('settings.deleteAccount')} className="space-y-2 rounded-xl bg-rose-500/8 p-3 ring-1 ring-rose-500/25">
                            <p className="text-meta text-ink font-semibold dark:text-white">{t('settings.deleteAccount')}</p>
                            <p className="text-caption text-ink-soft text-pretty dark:text-slate-300">{t('settings.deleteAccountConfirm')}</p>
                            <div className="flex flex-wrap justify-end gap-2">
                                <Action
                                    quiet
                                    onClick={() => {
                                        setConfirming(false);
                                        setResult({
                                            tone: 'info',
                                            title: c.cancelled,
                                            why: c.cancelledWhy,
                                        });
                                    }}
                                >
                                    {t('common.cancel')}
                                </Action>
                                <button
                                    type="button"
                                    onClick={confirmDelete}
                                    className={`text-meta inline-flex h-9 items-center gap-1.5 rounded-xl bg-rose-600 px-3 font-semibold text-white shadow-sm shadow-rose-600/25 hover:bg-rose-700 ${FOCUS}`}
                                >
                                    <TrashIcon weight="bold" aria-hidden="true" className="size-4" />
                                    {t('settings.deleteAccount')}
                                </button>
                            </div>
                        </div>
                    )}
                </Panel>

                {result && <Outcome tone={result.tone} title={result.title} why={result.why} />}

                {exported && (
                    <Panel title={FILE}>
                        <pre className="bg-ink/5 text-caption font-normal normal-case tracking-normal text-ink max-h-72 overflow-auto rounded-lg p-2.5 font-mono leading-relaxed dark:bg-black/30 dark:text-slate-200">
                            {exportJson(who, c.feedback)}
                        </pre>
                        <p className="text-caption text-ink-soft text-pretty dark:text-slate-400">{fill(c.fileNote, { n: MY_DATA_SECTIONS.length })}</p>
                    </Panel>
                )}
            </div>

            <div className="min-w-0 space-y-3 self-start">
                <Panel title={fill(c.stored, { name })}>
                    <ul className="space-y-1">
                        {SECTIONS.map((s) => (
                            <li key={s} className="text-meta flex items-center justify-between gap-2">
                                <span className={`min-w-0 break-words ${deleted ? 'text-ink-soft decoration-ink/30 line-through dark:text-slate-500' : 'text-ink dark:text-slate-200'}`}>
                                    {MY_DATA_SECTION_LABELS[language][s]}
                                </span>
                                <span className="text-caption text-ink-soft shrink-0 font-mono tabular-nums dark:text-slate-400">{deleted ? 0 : counts[s]}</span>
                            </li>
                        ))}
                    </ul>
                    <details className="group">
                        <summary className={`text-caption text-ink-soft cursor-pointer rounded font-semibold dark:text-slate-400 ${FOCUS}`}>
                            {fill(c.more, { n: OTHER_SECTIONS.length })}
                        </summary>
                        <ul className="text-caption text-ink mt-1.5 flex flex-wrap gap-1 dark:text-slate-200">
                            {OTHER_SECTIONS.map((s) => (
                                <li key={s} className={`bg-ink/5 rounded px-1.5 py-0.5 dark:bg-white/6 ${deleted ? 'line-through opacity-60' : ''}`}>
                                    {MY_DATA_SECTION_LABELS[language][s]}
                                </li>
                            ))}
                        </ul>
                    </details>
                </Panel>

                {deleted && (
                    <>
                        <Panel title={goes.h}>
                            <ul className="text-caption text-ink list-disc space-y-0.5 pl-4 text-pretty dark:text-slate-200">
                                {(goes.items ?? []).map((i) => (
                                    <li key={i}>{tidy(i)}</li>
                                ))}
                            </ul>
                        </Panel>
                        <Panel title={stays.h}>
                            <p className="text-caption text-ink text-pretty dark:text-slate-200">{stays.p}</p>
                            {stays.note && <p className="text-caption text-ink-soft text-pretty dark:text-slate-400">{stays.note}</p>}
                        </Panel>
                    </>
                )}

                <Panel title={c.team}>
                    {deleted && scenario === 'jakubAlone' ? (
                        <p className="text-caption text-ink-soft text-pretty dark:text-slate-400">{c.aloneTeam}</p>
                    ) : (
                        <>
                            <p className="text-caption text-ink-soft font-semibold dark:text-slate-400">{c.planned}</p>
                            <ul className="space-y-1">
                                {p.planned.map((s) => line(s.start, `${name} · ${formatDateShort(s.start)}`, `${formatTime(s.start)}–${formatTime(s.end)} · ${s.loc}`))}
                            </ul>
                            <p className="text-caption text-ink-soft font-semibold dark:text-slate-400">{c.worked}</p>
                            <ul className="space-y-1">
                                {p.worked.map((s) => line(s.start, `${name} · ${formatDateShort(s.start)}`, `${formatTime(s.start)}–${formatTime(s.end)} · ${s.loc}`))}
                            </ul>
                            {deleted && (
                                <>
                                    <p className="text-caption text-ink-soft font-semibold dark:text-slate-400">{c.log}</p>
                                    <p className="text-meta text-ink ring-ink/5 rounded-lg bg-white/55 px-2.5 py-1.5 break-words ring-1 dark:bg-white/4 dark:text-slate-200 dark:ring-white/6">
                                        {t('audit.a.member_left')} · <span className="font-semibold">{name}</span>
                                        <span className="text-caption text-ink-soft block dark:text-slate-400">
                                            {formatDateShort(NOW)} · {formatTime(NOW)}
                                        </span>
                                    </p>
                                </>
                            )}
                        </>
                    )}
                </Panel>
            </div>
        </div>
    );
}
