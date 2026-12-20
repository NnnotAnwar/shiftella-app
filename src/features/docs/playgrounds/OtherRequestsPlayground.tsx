import { useState } from 'react';
import { ArrowRightIcon, CheckIcon, EyeSlashIcon, PaperPlaneTiltIcon, XIcon } from '@phosphor-icons/react';
import type { Language, TranslationKey } from '@shared/i18n/translations';
import { usePreferences } from '@shared/preferences/PreferencesContext';
import { formatDateShort } from '@shared/utils/date';
import { Action, Choice, FOCUS, Outcome, Panel, type Tone } from './kit';
import { NAMES, Pill, fill } from './scheduleKit';
import { ADMIN_RANK, INPUT, LABEL, NOW, ROLES, TEXTAREA, roleOf, type RoleId } from './accountKit';

/**
 * --- PLAYGROUND: other requests (article other-requests) ---
 * Eva files a role request, an "other" request, a complaint (optionally
 * anonymous) or a name change; Jakub (Admin) decides it in the shared inbox.
 * The rules are the database's (the app only calls RPCs), copied here:
 *   • submit_member_request (migration 20261107100600_member_requests.sql):
 *     a role needs a pick, one pending role request at a time; other /
 *     complaint need a subject or a message, at most 5 open at once; only a
 *     complaint can be anonymous;
 *   • _may_review_member_request: a role is given only by someone above both
 *     the person and the role (Jakub is Admin = 30, so Admin itself waits for
 *     the Head Admin); approving applies the role at once;
 *   • list_member_requests hides an anonymous sender from reviewers, and the
 *     decision on it is not pushed back (it would name them);
 *   • name changes (20260623140000_name_change_requests.sql): one pending per
 *     person, not the current name; approving renames them.
 * Labels and the card layout are RequestCard / MemberRequestModal's.
 */

type Kind = 'role' | 'other' | 'complaint' | 'name';
type From = 'eva' | 'tomas' | 'klara';
type Seed = 'locker' | 'dishwasher';
type Viewer = 'eva' | 'jakub';

interface Req {
    id: number;
    from: From;
    kind: Kind;
    status: 'pending' | 'approved' | 'declined';
    createdAt: string;
    reviewedAt?: string;
    seed?: Seed;
    subject?: string;
    body?: string;
    roleId?: RoleId;
    fromRoleId?: RoleId;
    anonymous?: boolean;
    oldName?: string;
    newName?: string;
    note?: string;
    reviewNote?: string | null;
}

const SEEDS: Req[] = [
    {
        id: 1,
        from: 'tomas',
        kind: 'other',
        status: 'pending',
        createdAt: '2026-12-18T09:12:00',
        seed: 'locker',
    },
    {
        id: 2,
        from: 'klara',
        kind: 'complaint',
        status: 'pending',
        createdAt: '2026-12-19T16:40:00',
        seed: 'dishwasher',
        anonymous: true,
    },
];

interface Copy {
    youAre: string;
    inApp: string;
    seeds: Record<Seed, { subject: string; body: string }>;
    flow: string;
    flowWithdraw: string;
    profileOf: string;
    needsHigher: string;
    notSent: string;
    sameName: string;
    namePending: string;
    tooManyWhy: string;
    sentWhy: string;
    sentAnon: string;
    sentName: string;
    withdrawn: string;
    withdrawnWhy: string;
    roleGiven: string;
    roleGivenWhy: string;
    done: string;
    doneWhy: string;
    doneAnon: string;
    renamed: string;
    renamedWhy: string;
    declinedWhy: string;
    declinedNoReason: string;
    declinedAnon: string;
    roleStays: string;
}

const COPY: Record<Language, Copy> = {
    cs: {
        youAre: 'Kdo jste?',
        inApp: 'V aplikaci: {path}.',
        seeds: {
            locker: {
                subject: 'Vlastní skříňka',
                body: 'Mohl bych dostat skříňku v šatně? Teď nosím věci v batohu.',
            },
            dishwasher: {
                subject: 'Rozbitá myčka',
                body: 'Myčka na Karlíně netěsní už druhý týden a nikdo to neřeší.',
            },
        },
        flow: 'Jak žádost putuje',
        flowWithdraw: 'Stažená žádost se smaže a nikdo o ní nerozhoduje.',
        profileOf: 'Profil · {name}',
        needsHigher: 'Můžete dávat jen role pod tou svou. {role} je vaše úroveň, takže rozhodne hlavní admin.',
        notSent: 'Neodesláno',
        sameName: 'Tohle jméno už máte.',
        namePending: 'Jednu změnu jména už máte rozpracovanou. Počkejte na odpověď, nebo ji zrušte.',
        tooManyWhy: 'Žádosti o roli se do limitu nepočítají.',
        sentWhy: 'Teď čeká v Žádostech mezi žádostmi ke schválení. Přepněte na Jakuba Marka a rozhodněte.',
        sentAnon: 'Jakub místo vašeho jména uvidí „Anonymní“. Vy ji přesto dál sledujete ve svých žádostech.',
        sentName: 'Jméno zůstane stejné, dokud ho admin neschválí. Přepněte na Jakuba Marka a rozhodněte.',
        withdrawn: 'Žádost stažena',
        withdrawnWhy: 'Žádost se smazala: zmizí ze schránky a nikdo o ní nemusí rozhodovat.',
        roleGiven: '{name} má teď roli {role}',
        roleGivenWhy: 'Schválením se role přidělí hned, se všemi oprávněními. {name} dostane upozornění.',
        done: 'Označeno jako vyřízené',
        doneWhy: 'V aplikaci se tím samo nic nezmění. „Vyřízeno“ dá žadateli vědět, že se to řeší, a přijde mu upozornění.',
        doneAnon: 'Odesílatel upozornění nedostane, prozradilo by ho. Výsledek uvidí ve svých žádostech.',
        renamed: 'Jméno je teď {name}',
        renamedWhy: 'Schválením se jméno změní všude: v rozpisu, docházce i exportech. Žadatel dostane upozornění.',
        declinedWhy: 'Žadatel uvidí rozhodnutí i s vaším důvodem ve svých žádostech a dostane upozornění.',
        declinedNoReason: 'Žadatel uvidí rozhodnutí ve svých žádostech (bez důvodu) a dostane upozornění.',
        declinedAnon: 'Odesílatel rozhodnutí uvidí ve svých žádostech, ale upozornění nedostane, prozradilo by ho.',
        roleStays: 'Role zůstává beze změny.',
    },
    en: {
        youAre: 'Who are you?',
        inApp: 'In the app: {path}.',
        seeds: {
            locker: {
                subject: 'A locker of my own',
                body: 'Could I get a locker in the staff room? Right now I keep my things in a backpack.',
            },
            dishwasher: {
                subject: 'Broken dishwasher',
                body: 'The dishwasher in Karlín has been leaking for two weeks and nobody is fixing it.',
            },
        },
        flow: 'How a request moves',
        flowWithdraw: 'A withdrawn request is deleted and nobody has to decide it.',
        profileOf: 'Profile · {name}',
        needsHigher: 'You can only give roles below your own. {role} is your level, so the Head Admin decides.',
        notSent: 'Not sent',
        sameName: 'That is already your name.',
        namePending: 'You already have a name change waiting. Wait for the answer or cancel it.',
        tooManyWhy: 'Role requests don’t count towards this limit.',
        sentWhy: 'It now waits in Requests → To review. Switch to Jakub Marek to decide it.',
        sentAnon: 'Jakub sees “Anonymous” instead of your name. You still follow it in My requests.',
        sentName: 'Your name stays as it is until an admin approves. Switch to Jakub Marek to decide it.',
        withdrawn: 'Request withdrawn',
        withdrawnWhy: 'The request is deleted: it leaves the inbox and nobody has to decide it.',
        roleGiven: '{name} is now {role}',
        roleGivenWhy: 'Approving applies the role straight away, with all its permissions. {name} gets a notification.',
        done: 'Marked done',
        doneWhy: 'Nothing changes in the app by itself. “Mark done” tells the sender it’s been handled, with a notification.',
        doneAnon: 'The sender gets no notification, as it would give them away. They see the result in My requests.',
        renamed: 'The name is now {name}',
        renamedWhy: 'Approving changes the name everywhere: rota, timesheets and exports. The sender gets a notification.',
        declinedWhy: 'The sender sees the decision with your reason in My requests and gets a notification.',
        declinedNoReason: 'The sender sees the decision (without a reason) in My requests and gets a notification.',
        declinedAnon: 'The sender sees the decision in My requests but gets no notification, as it would give them away.',
        roleStays: 'The role stays as it was.',
    },
    sk: {
        youAre: 'Kto ste?',
        inApp: 'V aplikácii: {path}.',
        seeds: {
            locker: {
                subject: 'Vlastná skrinka',
                body: 'Mohol by som dostať skrinku v šatni? Teraz nosím veci v batohu.',
            },
            dishwasher: {
                subject: 'Pokazená umývačka',
                body: 'Umývačka na Karlíne tečie už druhý týždeň a nikto to nerieši.',
            },
        },
        flow: 'Ako žiadosť putuje',
        flowWithdraw: 'Stiahnutá žiadosť sa zmaže a nikto o nej nerozhoduje.',
        profileOf: 'Profil · {name}',
        needsHigher: 'Môžete dávať len roly pod tou svojou. {role} je vaša úroveň, takže rozhodne hlavný admin.',
        notSent: 'Neodoslané',
        sameName: 'Toto meno už máte.',
        namePending: 'Jednu zmenu mena už máte rozpracovanú. Počkajte na odpoveď alebo ju zrušte.',
        tooManyWhy: 'Žiadosti o rolu sa do limitu nepočítajú.',
        sentWhy: 'Teraz čaká v Žiadostiach medzi žiadosťami na schválenie. Prepnite na Jakuba Mareka a rozhodnite.',
        sentAnon: 'Jakub namiesto vášho mena uvidí „Anonymné“. Vy ju aj tak ďalej sledujete vo svojich žiadostiach.',
        sentName: 'Meno zostane rovnaké, kým ho admin neschváli. Prepnite na Jakuba Mareka a rozhodnite.',
        withdrawn: 'Žiadosť stiahnutá',
        withdrawnWhy: 'Žiadosť sa zmazala: zmizne zo schránky a nikto o nej nemusí rozhodovať.',
        roleGiven: '{name} má teraz rolu {role}',
        roleGivenWhy: 'Schválením sa rola pridelí hneď, so všetkými oprávneniami. {name} dostane upozornenie.',
        done: 'Označené ako vybavené',
        doneWhy: 'V aplikácii sa tým samo nič nezmení. „Vybavené“ dá žiadateľovi vedieť, že sa to rieši, a príde mu upozornenie.',
        doneAnon: 'Odosielateľ upozornenie nedostane, prezradilo by ho. Výsledok uvidí vo svojich žiadostiach.',
        renamed: 'Meno je teraz {name}',
        renamedWhy: 'Schválením sa meno zmení všade: v rozpise, dochádzke aj exportoch. Žiadateľ dostane upozornenie.',
        declinedWhy: 'Žiadateľ uvidí rozhodnutie aj s vaším dôvodom vo svojich žiadostiach a dostane upozornenie.',
        declinedNoReason: 'Žiadateľ uvidí rozhodnutie vo svojich žiadostiach (bez dôvodu) a dostane upozornenie.',
        declinedAnon: 'Odosielateľ uvidí rozhodnutie vo svojich žiadostiach, ale upozornenie nedostane, prezradilo by ho.',
        roleStays: 'Rola zostáva bez zmeny.',
    },
    uk: {
        youAre: 'Хто ви?',
        inApp: 'У застосунку: {path}.',
        seeds: {
            locker: {
                subject: 'Власна шафка',
                body: 'Чи можна мені шафку в роздягальні? Зараз я ношу речі в рюкзаку.',
            },
            dishwasher: {
                subject: 'Зламана посудомийка',
                body: 'Посудомийка в Karlín протікає вже другий тиждень, і ніхто цим не займається.',
            },
        },
        flow: 'Як рухається запит',
        flowWithdraw: 'Відкликаний запит видаляється, і ніхто не мусить його вирішувати.',
        profileOf: 'Профіль · {name}',
        needsHigher: 'Ви можете давати лише ролі, нижчі за вашу. {role} — це ваш рівень, тож вирішить головний адміністратор.',
        notSent: 'Не надіслано',
        sameName: 'Це вже ваше ім’я.',
        namePending: 'Одна зміна імені вже чекає. Дочекайтеся відповіді або скасуйте її.',
        tooManyWhy: 'Запити на роль до цього ліміту не рахуються.',
        sentWhy: 'Тепер він чекає в Запитах серед тих, що на розгляді. Перемкніться на Jakub Marek і вирішіть.',
        sentAnon: 'Jakub замість вашого імені побачить «Анонімно». Ви все одно стежите за скаргою у своїх запитах.',
        sentName: 'Ім’я залишиться тим самим, доки адміністратор не схвалить зміну. Перемкніться на Jakub Marek і вирішіть.',
        withdrawn: 'Запит відкликано',
        withdrawnWhy: 'Запит видалено: він зникає зі скриньки, і ніхто не мусить його вирішувати.',
        roleGiven: '{name} тепер має роль {role}',
        roleGivenWhy: 'Схвалення одразу надає роль з усіма її дозволами. {name} отримає сповіщення.',
        done: 'Позначено як виконане',
        doneWhy: 'Сам по собі в застосунку нічого не змінюється. «Виконано» повідомляє автора, що питання вирішено, і надходить сповіщення.',
        doneAnon: 'Автор не отримає сповіщення, бо воно видало б його. Результат він побачить у своїх запитах.',
        renamed: 'Ім’я тепер {name}',
        renamedWhy: 'Схвалення змінює ім’я всюди: у графіку, табелі й експортах. Автор отримає сповіщення.',
        declinedWhy: 'Автор побачить рішення з вашою причиною у своїх запитах і отримає сповіщення.',
        declinedNoReason: 'Автор побачить рішення (без причини) у своїх запитах і отримає сповіщення.',
        declinedAnon: 'Автор побачить рішення у своїх запитах, але сповіщення не отримає, бо воно видало б його.',
        roleStays: 'Роль залишається без змін.',
    },
};

const FROM_NAME: Record<From, string> = {
    eva: NAMES.eva,
    tomas: NAMES.tomas,
    klara: NAMES.klara,
};
const JAKUB_RANK = ADMIN_RANK;
const MAX_OPEN = 5;
const isFreeText = (k: Kind) => k === 'other' || k === 'complaint';
const byCreated = (a: Req, b: Req) => a.createdAt.localeCompare(b.createdAt) || a.id - b.id;

export default function OtherRequestsPlayground() {
    const { language, t } = usePreferences();
    const c = COPY[language];
    const [viewer, setViewer] = useState<Viewer>('eva');
    const [items, setItems] = useState<Req[]>(SEEDS);
    const [evaRole, setEvaRole] = useState<RoleId>('employee');
    const [evaName, setEvaName] = useState(NAMES.eva);
    // the form
    const [kind, setKind] = useState<Kind>('role');
    const [roleId, setRoleId] = useState<RoleId | ''>('');
    const [subject, setSubject] = useState('');
    const [body, setBody] = useState('');
    const [anonymous, setAnonymous] = useState(false);
    const [first, setFirst] = useState('');
    const [last, setLast] = useState('');
    // decide
    const [declining, setDeclining] = useState<number | null>(null);
    const [reason, setReason] = useState('');
    const [result, setResult] = useState<{
        tone: Tone;
        title: string;
        why?: string;
    } | null>(null);
    const [nextId, setNextId] = useState(10);

    const roleName = (id: RoleId) => t(`roles.levelName.${roleOf(id).level}` as TranslationKey);
    const nameOf = (r: Req) => (r.from === 'eva' ? evaName : FROM_NAME[r.from]);
    const subjectOf = (r: Req) => (r.seed ? c.seeds[r.seed].subject : r.subject);
    const bodyOf = (r: Req) => (r.seed ? c.seeds[r.seed].body : r.body);
    const typeLabel = (k: Kind) => (k === 'name' ? t('requests.typeName') : t(`mreq.kind.${k}` as TranslationKey));

    /** _may_review_member_request for Jakub (Admin, rank 30): role requests also need rank above the person and the role. */
    const mayReview = (r: Req) => r.kind !== 'role' || (roleOf(evaRole).sort < JAKUB_RANK && roleOf(r.roleId!).sort < JAKUB_RANK);

    const pickKind = (k: Kind) => {
        setKind(k);
        setResult(null);
        if (k === 'name') {
            const [f, ...l] = evaName.split(' ');
            setFirst(f);
            setLast(l.join(' '));
        }
    };

    const fail = (why: string) => setResult({ tone: 'error', title: c.notSent, why });
    const add = (r: Omit<Req, 'id' | 'from' | 'status' | 'createdAt'>) => {
        setItems((list) => [...list, { ...r, id: nextId, from: 'eva', status: 'pending', createdAt: NOW }]);
        setNextId((n) => n + 1);
    };

    const send = () => {
        const mine = items.filter((i) => i.from === 'eva' && i.status === 'pending');
        if (kind === 'role') {
            if (!roleId) return fail(t('mreq.pickRole'));
            if (mine.some((i) => i.kind === 'role')) return fail(t('mreq.err.request_role_pending'));
            add({
                kind: 'role',
                roleId,
                fromRoleId: evaRole,
                note: body.trim() || undefined,
            });
            setResult({ tone: 'ok', title: t('mreq.sent'), why: c.sentWhy });
        } else if (kind === 'name') {
            const next = [first.trim(), last.trim()].filter(Boolean).join(' ');
            if (!next) return fail(t('profile.editor.requestEmpty'));
            if (next === evaName) return fail(c.sameName);
            if (mine.some((i) => i.kind === 'name')) return fail(c.namePending);
            add({
                kind: 'name',
                oldName: evaName,
                newName: next,
                note: body.trim() || undefined,
            });
            setResult({ tone: 'ok', title: t('mreq.sent'), why: c.sentName });
        } else {
            if (!subject.trim() && !body.trim()) return fail(t('mreq.err.request_empty'));
            if (mine.filter((i) => isFreeText(i.kind)).length >= MAX_OPEN) return fail(`${t('mreq.err.request_too_many')} ${c.tooManyWhy}`);
            const anon = kind === 'complaint' && anonymous;
            add({
                kind,
                subject: subject.trim() || undefined,
                body: body.trim() || undefined,
                anonymous: anon,
            });
            setResult({
                tone: 'ok',
                title: t('mreq.sent'),
                why: anon ? c.sentAnon : c.sentWhy,
            });
        }
        setRoleId('');
        setSubject('');
        setBody('');
        setAnonymous(false);
    };

    const withdraw = (r: Req) => {
        setItems((list) => list.filter((i) => i.id !== r.id));
        setResult({ tone: 'info', title: c.withdrawn, why: c.withdrawnWhy });
    };

    const decide = (r: Req, approve: boolean, note: string | null) => {
        setItems((list) =>
            list.map((i) =>
                i.id === r.id
                    ? {
                          ...i,
                          status: approve ? 'approved' : 'declined',
                          reviewedAt: NOW,
                          reviewNote: note,
                      }
                    : i,
            ),
        );
        setDeclining(null);
        setReason('');
        const who = nameOf(r);
        if (!approve) {
            const why = r.anonymous ? c.declinedAnon : note ? c.declinedWhy : c.declinedNoReason;
            return setResult({
                tone: 'warn',
                title: t('requests.declined'),
                why: r.kind === 'role' ? `${why} ${c.roleStays}` : why,
            });
        }
        if (r.kind === 'role') {
            if (r.from === 'eva') setEvaRole(r.roleId!);
            return setResult({
                tone: 'ok',
                title: fill(c.roleGiven, { name: who, role: roleName(r.roleId!) }),
                why: fill(c.roleGivenWhy, { name: who }),
            });
        }
        if (r.kind === 'name') {
            if (r.from === 'eva') setEvaName(r.newName!);
            return setResult({
                tone: 'ok',
                title: fill(c.renamed, { name: r.newName! }),
                why: c.renamedWhy,
            });
        }
        setResult({
            tone: 'ok',
            title: c.done,
            why: r.anonymous ? c.doneAnon : c.doneWhy,
        });
    };

    const statusLabel = (r: Req) =>
        r.status === 'pending' ? t('requests.statusPending') : r.status === 'approved' ? (isFreeText(r.kind) ? t('mreq.done') : t('timeoff.approved')) : t('timeoff.declined');
    const statusTone = (r: Req) => (r.status === 'pending' ? 'amber' : r.status === 'approved' ? 'emerald' : 'rose') as 'amber' | 'emerald' | 'rose';

    /** One request as RequestCard shows it. */
    const card = (r: Req, mode: 'mine' | 'review' | 'history') => {
        const anonHidden = mode !== 'mine' && r.anonymous;
        const canDecide = mode === 'review' && mayReview(r);
        const approveLabel = r.kind === 'role' ? t('mreq.giveRole') : isFreeText(r.kind) ? t('mreq.markDone') : t('requests.approve');
        return (
            <li key={r.id} className="ring-ink/5 space-y-1.5 rounded-xl bg-white/55 p-2.5 ring-1 dark:bg-white/4 dark:ring-white/6">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    {mode !== 'mine' && (
                        <span className="text-meta text-ink inline-flex min-w-0 items-center gap-1 font-semibold break-words dark:text-white">
                            {anonHidden && <EyeSlashIcon weight="bold" aria-hidden="true" className="size-3.5 shrink-0" />}
                            {anonHidden ? t('mreq.anonymousSender') : nameOf(r)}
                        </span>
                    )}
                    <Pill tone="ink">{typeLabel(r.kind)}</Pill>
                    {r.anonymous && (
                        <span className="text-caption inline-flex items-center gap-1 rounded-full bg-violet-500/12 px-2 py-0.5 font-semibold text-violet-700 dark:text-violet-300">
                            <EyeSlashIcon weight="bold" aria-hidden="true" className="size-3" />
                            {t('mreq.anonymousBadge')}
                        </span>
                    )}
                    {!canDecide && <Pill tone={statusTone(r)}>{statusLabel(r)}</Pill>}
                    <span className="text-caption text-ink-soft ml-auto dark:text-slate-400">{t('requests.submitted', { date: formatDateShort(r.createdAt) })}</span>
                </div>

                {r.kind === 'role' ? (
                    <p className="text-meta text-ink flex flex-wrap items-center gap-1.5 dark:text-slate-200">
                        <span className="text-ink-soft dark:text-slate-400">{roleName(r.fromRoleId!)}</span>
                        <ArrowRightIcon weight="bold" aria-hidden="true" className="text-ink-soft size-3" />
                        <span className="inline-flex items-center gap-1.5 font-semibold">
                            <span className="size-2.5 rounded-full" style={{ backgroundColor: roleOf(r.roleId!).color }} aria-hidden="true" />
                            {roleName(r.roleId!)}
                        </span>
                    </p>
                ) : r.kind === 'name' ? (
                    <p className="text-meta text-ink flex flex-wrap items-center gap-1.5 dark:text-slate-200">
                        <span className="text-ink-soft decoration-ink/30 line-through dark:text-slate-400">{r.oldName}</span>
                        <ArrowRightIcon weight="bold" aria-hidden="true" className="text-ink-soft size-3" />
                        <span className="font-semibold">{r.newName}</span>
                    </p>
                ) : (
                    <div className="space-y-0.5">
                        {subjectOf(r) && <p className="text-meta text-ink font-semibold break-words dark:text-white">{subjectOf(r)}</p>}
                        {bodyOf(r) && <p className="text-meta text-ink break-words whitespace-pre-line dark:text-slate-200">{bodyOf(r)}</p>}
                    </div>
                )}
                {r.note && <p className="text-caption text-ink-soft break-words italic dark:text-slate-400">“{r.note}”</p>}

                {r.status !== 'pending' && r.reviewNote && (
                    <p className="text-caption text-ink-soft break-words dark:text-slate-400">
                        {isFreeText(r.kind) ? t('mreq.reply') : t('requests.reason')}: {r.reviewNote}
                    </p>
                )}
                {r.status !== 'pending' && r.kind !== 'name' && <p className="text-caption text-ink-soft dark:text-slate-400">{t('mreq.decidedBy', { name: NAMES.jakub })}</p>}
                {mode === 'review' && !canDecide && <p className="text-caption text-ink-soft text-pretty dark:text-slate-400">{fill(c.needsHigher, { role: t('roles.levelName.Admin') })}</p>}

                {canDecide &&
                    (declining === r.id ? (
                        <div className="space-y-2 pt-0.5">
                            <textarea
                                rows={2}
                                value={reason}
                                maxLength={240}
                                onChange={(e) => setReason(e.target.value)}
                                placeholder={t('requests.reasonPh')}
                                aria-label={t('requests.reasonPh')}
                                className={TEXTAREA}
                            />
                            <div className="flex flex-wrap justify-end gap-2">
                                <Action quiet onClick={() => setDeclining(null)}>
                                    {t('common.cancel')}
                                </Action>
                                <Action icon={XIcon} onClick={() => decide(r, false, reason.trim() || null)}>
                                    {t('requests.decline')}
                                </Action>
                            </div>
                        </div>
                    ) : (
                        <div className="flex flex-wrap justify-end gap-2 pt-0.5">
                            <Action
                                quiet
                                icon={XIcon}
                                onClick={() => {
                                    setDeclining(r.id);
                                    setReason('');
                                }}
                            >
                                {t('requests.decline')}
                            </Action>
                            <Action icon={CheckIcon} onClick={() => decide(r, true, null)}>
                                {approveLabel}
                            </Action>
                        </div>
                    ))}

                {mode === 'mine' && r.status === 'pending' && (
                    <div className="flex justify-end">
                        <button
                            type="button"
                            onClick={() => withdraw(r)}
                            className={`text-meta text-ink-soft hover:bg-ink/5 hover:text-ink h-9 rounded-lg px-2.5 font-semibold dark:text-slate-300 dark:hover:bg-white/8 ${FOCUS}`}
                        >
                            {r.kind === 'name' ? t('profile.editor.cancelRequest') : t('timeoff.withdraw')}
                        </button>
                    </div>
                )}
            </li>
        );
    };

    const empty = (text: string) => <p className="text-meta text-ink-soft dark:text-slate-400">{text}</p>;
    const outcome = result && <Outcome tone={result.tone} title={result.title} why={result.why} />;
    const pickable = ROLES.filter((r) => r.id !== 'head' && r.id !== evaRole);

    let screen;
    if (viewer === 'eva') {
        const mine = items.filter((i) => i.from === 'eva').sort((a, b) => byCreated(b, a));
        screen = (
            <>
                <Panel title={t('mreq.new')}>
                    <Choice
                        label={t('mreq.type')}
                        value={kind}
                        onChange={pickKind}
                        options={(['role', 'other', 'complaint', 'name'] as Kind[]).map((k) => ({ value: k, label: typeLabel(k) }))}
                    />
                    <p className="text-caption text-ink-soft text-pretty dark:text-slate-400">
                        {kind === 'name'
                            ? `${t('profile.editor.nameLocked')} ${fill(c.inApp, { path: `${t('nav.profile')} → ${t('profile.editor.requestNameChange')}` })}`
                            : t(`mreq.hint.${kind}` as TranslationKey)}
                    </p>

                    {kind === 'role' && (
                        <>
                            <Choice<RoleId | ''>
                                label={t('mreq.role')}
                                value={roleId}
                                onChange={setRoleId}
                                options={pickable.map((r) => ({
                                    value: r.id,
                                    label: roleName(r.id),
                                }))}
                            />
                            <p className="text-caption text-ink-soft dark:text-slate-400">{t('mreq.currentRole', { role: roleName(evaRole) })}</p>
                        </>
                    )}
                    {isFreeText(kind) && (
                        <div>
                            <label htmlFor="oreq-subject" className={LABEL}>
                                {t('mreq.subject')}
                            </label>
                            <input
                                id="oreq-subject"
                                value={subject}
                                maxLength={120}
                                onChange={(e) => setSubject(e.target.value)}
                                placeholder={t(kind === 'complaint' ? 'mreq.subjectPhComplaint' : 'mreq.subjectPh')}
                                className={INPUT}
                            />
                        </div>
                    )}
                    {kind === 'name' && (
                        <div className="grid gap-2 @md:grid-cols-2">
                            <div>
                                <label htmlFor="oreq-first" className={LABEL}>
                                    {t('profile.editor.newFirstName')}
                                </label>
                                <input id="oreq-first" value={first} onChange={(e) => setFirst(e.target.value)} className={INPUT} />
                            </div>
                            <div>
                                <label htmlFor="oreq-last" className={LABEL}>
                                    {t('profile.editor.newLastName')}
                                </label>
                                <input id="oreq-last" value={last} onChange={(e) => setLast(e.target.value)} className={INPUT} />
                            </div>
                        </div>
                    )}
                    <div>
                        <label htmlFor="oreq-body" className={LABEL}>
                            {kind === 'role' ? t('mreq.why') : kind === 'name' ? t('profile.editor.note') : t('mreq.message')}
                        </label>
                        <textarea
                            id="oreq-body"
                            rows={kind === 'role' || kind === 'name' ? 2 : 3}
                            value={body}
                            maxLength={2000}
                            onChange={(e) => setBody(e.target.value)}
                            placeholder={kind === 'role' ? t('mreq.whyPh') : kind === 'name' ? t('profile.editor.notePlaceholder') : t('mreq.messagePh')}
                            className={TEXTAREA}
                        />
                    </div>
                    {kind === 'complaint' && (
                        <label className="bg-ink/4 flex cursor-pointer items-start gap-2 rounded-xl px-3 py-2 dark:bg-white/4">
                            <input type="checkbox" checked={anonymous} onChange={(e) => setAnonymous(e.target.checked)} className="mt-0.5 size-4 shrink-0 accent-emerald-600" />
                            <span className="min-w-0">
                                <span className="text-meta text-ink flex items-center gap-1 font-semibold dark:text-white">
                                    <EyeSlashIcon weight="bold" aria-hidden="true" className="size-3.5" />
                                    {t('mreq.anonymous')}
                                </span>
                                <span className="text-caption text-ink-soft block text-pretty dark:text-slate-400">{t('mreq.anonymousHint')}</span>
                            </span>
                        </label>
                    )}
                    <div className="flex justify-end">
                        <Action icon={PaperPlaneTiltIcon} onClick={send}>
                            {kind === 'name' ? t('profile.editor.sendRequest') : t('mreq.send')}
                        </Action>
                    </div>
                </Panel>
                {outcome}
                <Panel title={t('requests.mine')}>{mine.length ? <ul className="space-y-1.5">{mine.map((r) => card(r, 'mine'))}</ul> : empty(t('requests.mineEmpty'))}</Panel>
            </>
        );
    } else {
        const queue = items.filter((i) => i.status === 'pending').sort(byCreated);
        const history = items.filter((i) => i.status !== 'pending').sort((a, b) => byCreated(b, a));
        screen = (
            <>
                <Panel title={`${t('requests.toReview')}${queue.length ? ` (${queue.length})` : ''}`}>
                    {queue.length ? <ul className="space-y-1.5">{queue.map((r) => card(r, 'review'))}</ul> : empty(t('requests.allCaughtUp'))}
                </Panel>
                {outcome}
                <Panel title={t('requests.history')}>{history.length ? <ul className="space-y-1.5">{history.map((r) => card(r, 'history'))}</ul> : empty(t('requests.historyEmpty'))}</Panel>
            </>
        );
    }

    const evaRoleRow = roleOf(evaRole);
    return (
        <div className="grid gap-3 @2xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <div className="min-w-0 space-y-3">
                <Choice
                    label={c.youAre}
                    value={viewer}
                    onChange={(v) => {
                        setViewer(v);
                        setDeclining(null);
                        setResult(null);
                    }}
                    options={[
                        {
                            value: 'eva',
                            label: (
                                <>
                                    {evaName} <span className="font-medium opacity-75">· {roleName(evaRole)}</span>
                                </>
                            ),
                        },
                        {
                            value: 'jakub',
                            label: (
                                <>
                                    {NAMES.jakub} <span className="font-medium opacity-75">· {t('roles.levelName.Admin')}</span>
                                </>
                            ),
                        },
                    ]}
                />
                {screen}
            </div>

            <div className="min-w-0 space-y-3 self-start">
                {/* What a decision changes: Eva's own profile. */}
                <Panel title={fill(c.profileOf, { name: evaName })}>
                    <dl className="text-meta grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1">
                        <dt className="text-ink-soft dark:text-slate-400">{t('profile.editor.name')}</dt>
                        <dd className="text-ink font-semibold break-words dark:text-white">{evaName}</dd>
                        <dt className="text-ink-soft dark:text-slate-400">{t('profile.field.role')}</dt>
                        <dd className="text-ink inline-flex items-center gap-1.5 font-semibold dark:text-white">
                            <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: evaRoleRow.color }} aria-hidden="true" />
                            {roleName(evaRole)}
                        </dd>
                    </dl>
                </Panel>
                <Panel title={c.flow}>
                    <div className="flex flex-wrap items-center gap-1.5">
                        <Pill tone="amber">{t('requests.statusPending')}</Pill>
                        <ArrowRightIcon weight="bold" aria-hidden="true" className="text-ink-soft size-3" />
                        <Pill tone="emerald">
                            {t('timeoff.approved')} / {t('mreq.done')}
                        </Pill>
                        <span className="text-caption text-ink-soft dark:text-slate-400">·</span>
                        <Pill tone="rose">{t('timeoff.declined')}</Pill>
                    </div>
                    <p className="text-caption text-ink-soft text-pretty dark:text-slate-400">{c.flowWithdraw}</p>
                </Panel>
            </div>
        </div>
    );
}
