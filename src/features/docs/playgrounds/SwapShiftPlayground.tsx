import { useState, type ReactNode } from 'react';
import { ArrowRightIcon, ArrowsLeftRightIcon, CalendarXIcon, CheckIcon, HourglassMediumIcon, ProhibitIcon, XIcon } from '@phosphor-icons/react';
import type { Language } from '@shared/i18n/translations';
import { usePreferences } from '@shared/preferences/PreferencesContext';
import { formatDateShort } from '@shared/utils/date';
import { restIssues, restIssuesFor, type RestShift } from '@features/schedule/restRules';
import { Action, Choice, FOCUS, Outcome, Panel, type Tone } from './kit';
import { LOCATION, NAMES, Pill, RowButton, ShiftLine, at, fill, isAfterNow, overlaps, timeRange, type PersonId } from './scheduleKit';

/**
 * --- PLAYGROUND: swap a shift (article swap-shift) ---
 * Eva offers one of her upcoming shifts, a colleague takes it, an admin
 * approves or declines — switch between the four people to see each screen.
 * The rules mirror the database (supabase/migrations/20261106150000_shift_swaps.sql
 * and its later re-definitions), which the app only calls through RPCs:
 *   • _swap_block_reason: the taker can't take it with an overlapping shift
 *     (busy), approved leave that day (leave) or "can't work" then (unavailable),
 *     checked in that order on take AND again on approval;
 *   • open → taken → approved / declined; the offerer can withdraw while open or
 *     taken, the taker can give it back (the offer reopens);
 *   • approval moves the shift to the taker; the taker never approves their own.
 * The rest rule (11 h, restRules.ts) is the rota's warning, never a block.
 */

type ShiftId = 's22' | 's24' | 's27';
type Colleague = 'tomas' | 'klara';
type Role = PersonId;
type Status = 'open' | 'taken' | 'approved' | 'declined' | 'withdrawn';
type Block = 'busy' | 'leave' | 'unavailable';

const EVA_SHIFTS: { id: ShiftId; starts_at: string; ends_at: string }[] = [
    { id: 's22', starts_at: at('2026-12-22', '07:00'), ends_at: at('2026-12-22', '15:00') },
    { id: 's24', starts_at: at('2026-12-24', '07:00'), ends_at: at('2026-12-24', '13:00') },
    { id: 's27', starts_at: at('2026-12-27', '14:00'), ends_at: at('2026-12-27', '22:00') },
];

/** What the colleagues already have: a shift, leave, a weekly "can't work". */
const OWN_SHIFTS: Record<Colleague, { id: string; starts_at: string; ends_at: string }[]> = {
    tomas: [{ id: 't21', starts_at: at('2026-12-21', '14:00'), ends_at: at('2026-12-21', '23:00') }],
    klara: [{ id: 'k22', starts_at: at('2026-12-22', '09:00'), ends_at: at('2026-12-22', '17:00') }],
};
const LEAVE: Partial<Record<Colleague, { from: string; to: string }>> = { tomas: { from: '2026-12-24', to: '2026-12-25' } };
const CANT_WORK_DOW: Partial<Record<Colleague, number>> = { klara: 0 }; // Sundays, all day

interface Swap {
    id: number;
    shiftId: ShiftId;
    status: Status;
    taker: Colleague | null;
}

interface Copy {
    youAre: string;
    roles: Record<Role, string>;
    rota: string;
    planned: string;
    leaveLine: string;
    cantSundays: string;
    noOffers: string;
    noRequests: string;
    noShifts: string;
    offered: string;
    withdrawnOpen: string;
    withdrawnTaken: string;
    taken: string;
    takenRest: string;
    blocked: Record<Block, string>;
    blockedSuffix: string;
    gaveBackTitle: string;
    gaveBack: string;
    approvedTitle: string;
    approved: string;
    approvedRest: string;
    declined: string;
    fourEyes: string;
    swappedPill: string;
}

const COPY: Record<Language, Copy> = {
    cs: {
        youAre: 'Kdo jste?',
        roles: { eva: 'nabízí směnu', tomas: 'kolega', klara: 'kolegyně', jakub: 'admin' },
        rota: 'Rozpis',
        planned: 'Už naplánováno',
        leaveLine: 'Čt 24. – Pá 25. 12. · schválené volno',
        cantSundays: 'Neděle · nemohu',
        noOffers: 'Teď tu nic není. Přepněte na Evu a nabídněte směnu.',
        noRequests: 'Nic ke schválení. Výměna sem přijde, až ji někdo vezme.',
        noShifts: 'Eva už nemá žádné nadcházející směny.',
        offered: 'Kolegové ji teď vidí na kartě „{title}“. Směna zůstává vaše, dokud ji někdo nevezme a admin neschválí.',
        withdrawnOpen: 'Kolegové už nabídku nevidí.',
        withdrawnTaken: 'Nabídka zmizela i ze žádostí u admina — {taker} směnu nedostane.',
        taken: '{from} dostane upozornění a výměna čeká v sekci {requests} na admina. Do té doby ji má v rozpisu dál {from}.',
        takenRest: 'Vzít ji jde — pravidla odpočinku jen upozorňují. Po schválení ji rozpis označí: „{rest}“.',
        blocked: {
            busy: '{name} už ten den pracuje ({time}) a časy se překrývají.',
            leave: '{name} má ten den schválené volno.',
            unavailable: '{name} má neděle označené jako „nemohu“.',
        },
        blockedSuffix: 'Aplikace to hlídá, když někdo směnu bere, a znovu při schválení.',
        gaveBackTitle: 'Směna vrácena',
        gaveBack: 'Nabídka je zase otevřená pro všechny a žádost zmizela ze sekce {requests}.',
        approvedTitle: 'Schváleno — směnu má teď {name}',
        approved: 'Směna se v rozpisu přesunula. Upozornění dostane {from} i {taker}.',
        approvedRest: 'V rozpisu u ní bude upozornění: „{rest}“. Jen varování — rozhoduje plánující.',
        declined: 'Směnu má dál {from} a nabídka je uzavřená. {from} ji může nabídnout znovu.',
        fourEyes: 'Schvaluje admin. Kdo směnu bere, svou vlastní výměnu nikdy neschvaluje.',
        swappedPill: 'Vyměněno',
    },
    en: {
        youAre: 'Who are you?',
        roles: { eva: 'offers a shift', tomas: 'colleague', klara: 'colleague', jakub: 'admin' },
        rota: 'Rota',
        planned: 'Already planned',
        leaveLine: 'Thu 24 – Fri 25 Dec · approved leave',
        cantSundays: 'Sundays · can’t work',
        noOffers: 'Nothing on offer. Switch to Eva and offer a shift.',
        noRequests: 'Nothing to approve. A swap lands here once a colleague takes it.',
        noShifts: 'Eva has no upcoming shifts left.',
        offered: 'Colleagues now see it on the “{title}” card. The shift stays yours until someone takes it and an admin approves.',
        withdrawnOpen: 'Colleagues no longer see the offer.',
        withdrawnTaken: 'The request left the admin’s inbox too — {taker} won’t get the shift.',
        taken: '{from} gets a notification and the swap waits in {requests} for an admin. Until then {from} still has the shift.',
        takenRest: 'Taking it is allowed — rest rules only warn. After approval the rota flags it: “{rest}”.',
        blocked: {
            busy: '{name} already works that day ({time}) and the times overlap.',
            leave: '{name} has approved leave that day.',
            unavailable: '{name} marked Sundays as “can’t work”.',
        },
        blockedSuffix: 'The app checks this when someone takes a shift, and again when the admin approves.',
        gaveBackTitle: 'Shift given back',
        gaveBack: 'The offer is open to everyone again and the request left {requests}.',
        approvedTitle: 'Approved — the shift is now {name}’s',
        approved: 'It moved in the rota. {from} and {taker} both get a notification.',
        approvedRest: 'The rota marks it: “{rest}”. Only a warning — the planner decides.',
        declined: '{from} keeps the shift and the offer is closed. {from} can offer it again.',
        fourEyes: 'An admin approves. Whoever takes the shift never approves their own swap.',
        swappedPill: 'Swapped',
    },
    sk: {
        youAre: 'Kto ste?',
        roles: { eva: 'ponúka zmenu', tomas: 'kolega', klara: 'kolegyňa', jakub: 'admin' },
        rota: 'Rozpis',
        planned: 'Už naplánované',
        leaveLine: 'Št 24. – Pi 25. 12. · schválené voľno',
        cantSundays: 'Nedele · nemôžem',
        noOffers: 'Teraz tu nič nie je. Prepnite na Evu a ponúknite zmenu.',
        noRequests: 'Nič na schválenie. Výmena sem príde, keď ju niekto zoberie.',
        noShifts: 'Eva už nemá žiadne nadchádzajúce zmeny.',
        offered: 'Kolegovia ju teraz vidia na karte „{title}“. Zmena zostáva vaša, kým ju niekto nezoberie a admin neschváli.',
        withdrawnOpen: 'Kolegovia už ponuku nevidia.',
        withdrawnTaken: 'Ponuka zmizla aj zo žiadostí u admina — {taker} zmenu nedostane.',
        taken: '{from} dostane upozornenie a výmena čaká v sekcii {requests} na admina. Dovtedy ju má v rozpise naďalej {from}.',
        takenRest: 'Zobrať ju možno — pravidlá odpočinku len upozorňujú. Po schválení ju rozpis označí: „{rest}“.',
        blocked: {
            busy: '{name} už v ten deň pracuje ({time}) a časy sa prekrývajú.',
            leave: '{name} má v ten deň schválené voľno.',
            unavailable: '{name} má nedele označené ako „nemôžem“.',
        },
        blockedSuffix: 'Aplikácia to stráži, keď niekto zmenu berie, a znova pri schválení.',
        gaveBackTitle: 'Zmena vrátená',
        gaveBack: 'Ponuka je znova otvorená pre všetkých a žiadosť zmizla zo sekcie {requests}.',
        approvedTitle: 'Schválené — zmenu má teraz {name}',
        approved: 'Zmena sa v rozpise presunula. Upozornenie dostane {from} aj {taker}.',
        approvedRest: 'V rozpise pri nej bude upozornenie: „{rest}“. Len varovanie — rozhoduje plánujúci.',
        declined: 'Zmenu má naďalej {from} a ponuka je uzavretá. {from} ju môže ponúknuť znova.',
        fourEyes: 'Schvaľuje admin. Kto zmenu berie, svoju vlastnú výmenu nikdy neschvaľuje.',
        swappedPill: 'Vymenené',
    },
    uk: {
        youAre: 'Хто ви?',
        roles: { eva: 'пропонує зміну', tomas: 'колега', klara: 'колега', jakub: 'адміністратор' },
        rota: 'Графік',
        planned: 'Уже заплановано',
        leaveLine: 'Чт 24 – Пт 25 груд. · схвалена відпустка',
        cantSundays: 'Неділі · не можу',
        noOffers: 'Зараз пропозицій немає. Перемкніться на Еву й запропонуйте зміну.',
        noRequests: 'Нічого схвалювати. Обмін з’явиться тут, коли хтось візьме зміну.',
        noShifts: 'В Еви більше немає майбутніх змін.',
        offered: 'Колеги тепер бачать її на картці «{title}». Зміна лишається вашою, доки хтось її не візьме й адміністратор не схвалить.',
        withdrawnOpen: 'Колеги більше не бачать пропозиції.',
        withdrawnTaken: 'Пропозиція зникла й із запитів адміністратора — {taker} зміну не отримає.',
        taken: '{from} отримає сповіщення, а обмін чекає на адміністратора в розділі {requests}. Доти зміну й далі має {from}.',
        takenRest: 'Взяти можна — правила відпочинку лише попереджають. Після схвалення графік позначить її: «{rest}».',
        blocked: {
            busy: '{name} того дня вже працює ({time}), і час перетинається.',
            leave: '{name} має того дня схвалену відпустку.',
            unavailable: '{name} позначила неділі як «не можу».',
        },
        blockedSuffix: 'Застосунок перевіряє це, коли хтось бере зміну, і ще раз під час схвалення.',
        gaveBackTitle: 'Зміну повернено',
        gaveBack: 'Пропозиція знову відкрита для всіх, а запит зник із розділу {requests}.',
        approvedTitle: 'Схвалено — тепер зміну має {name}',
        approved: 'Зміна перемістилася в графіку. Сповіщення отримають {from} і {taker}.',
        approvedRest: 'У графіку біля неї буде попередження: «{rest}». Це лише попередження — вирішує плановик.',
        declined: 'Зміну й далі має {from}, а пропозицію закрито. {from} може запропонувати її знову.',
        fourEyes: 'Схвалює адміністратор. Хто бере зміну, ніколи не схвалює власний обмін.',
        swappedPill: 'Обміняно',
    },
};

const ROLES: Role[] = ['eva', 'tomas', 'klara', 'jakub'];
const shiftById = (id: ShiftId) => EVA_SHIFTS.find((s) => s.id === id)!;
const isLive = (s: Swap) => s.status === 'open' || s.status === 'taken';

interface Result {
    tone: Tone;
    title: string;
    why: string;
    undo?: number;
}

export default function SwapShiftPlayground() {
    const { language, t } = usePreferences();
    const c = COPY[language];
    const [role, setRole] = useState<Role>('eva');
    const [owner, setOwner] = useState<Record<ShiftId, PersonId>>({ s22: 'eva', s24: 'eva', s27: 'eva' });
    const [swaps, setSwaps] = useState<Swap[]>([]);
    const [nextId, setNextId] = useState(1);
    const [result, setResult] = useState<Result | null>(null);

    /** Everything a person works, as the rota has it right now. */
    const rotaOf = (p: PersonId): RestShift[] => [
        ...(p === 'tomas' || p === 'klara' ? OWN_SHIFTS[p] : []).map((s) => ({ ...s, user_id: p, all_day: false })),
        ...EVA_SHIFTS.filter((s) => owner[s.id] === p).map((s) => ({ ...s, user_id: p, all_day: false })),
    ];

    /** Mirror of _swap_block_reason (SQL): busy → leave → unavailable, else free. */
    const blockReason = (p: Colleague, shiftId: ShiftId): { reason: Block; time?: string } | null => {
        const shift = shiftById(shiftId);
        const clash = rotaOf(p).find((s) => s.id !== shiftId && overlaps(s, shift));
        if (clash) return { reason: 'busy', time: timeRange(clash) };
        const day = shift.starts_at.slice(0, 10);
        const leave = LEAVE[p];
        if (leave && day >= leave.from && day <= leave.to) return { reason: 'leave' };
        if (CANT_WORK_DOW[p] === new Date(shift.starts_at).getDay()) return { reason: 'unavailable' };
        return null;
    };

    /** The rota's 11-hour warning the shift would get in the taker's rota. */
    const restWarning = (p: Colleague, shiftId: ShiftId) => {
        const shift = shiftById(shiftId);
        const others = rotaOf(p).filter((s) => s.id !== shiftId);
        const issue = restIssuesFor({ user_id: p, starts_at: shift.starts_at, ends_at: shift.ends_at, all_day: false }, others).find((i) => i.kind === 'short-rest');
        return issue && issue.kind === 'short-rest' ? t('rest.short', { h: issue.hours }) : null;
    };

    const update = (id: number, patch: Partial<Swap>) => setSwaps((list) => list.map((s) => (s.id === id ? { ...s, ...patch } : s)));
    const liveFor = (shiftId: ShiftId) => swaps.find((s) => s.shiftId === shiftId && isLive(s));
    const requests = t('nav.requests');

    // --- actions (one per RPC) ---
    const offer = (shiftId: ShiftId) => {
        const id = nextId;
        setNextId(id + 1);
        setSwaps((list) => [...list, { id, shiftId, status: 'open', taker: null }]);
        setResult({ tone: 'ok', title: t('swap.offered'), why: fill(c.offered, { title: t('swap.title') }), undo: id });
    };
    const withdrawByOfferer = (swap: Swap) => {
        update(swap.id, { status: 'withdrawn' });
        setResult({
            tone: 'info',
            title: t('swap.withdrawn'),
            why: swap.status === 'taken' && swap.taker ? fill(c.withdrawnTaken, { taker: NAMES[swap.taker] }) : c.withdrawnOpen,
        });
    };
    const take = (swap: Swap, me: Colleague) => {
        const block = blockReason(me, swap.shiftId);
        if (block) {
            return setResult({ tone: 'error', title: t(`swap.blocked_${block.reason}`), why: `${fill(c.blocked[block.reason], { name: NAMES[me], time: block.time ?? '' })} ${c.blockedSuffix}` });
        }
        update(swap.id, { status: 'taken', taker: me });
        const rest = restWarning(me, swap.shiftId);
        const why = fill(c.taken, { from: NAMES.eva, requests });
        setResult(rest ? { tone: 'warn', title: t('swap.taken'), why: `${why} ${fill(c.takenRest, { rest })}` } : { tone: 'ok', title: t('swap.taken'), why });
    };
    const giveBack = (swap: Swap) => {
        update(swap.id, { status: 'open', taker: null });
        setResult({ tone: 'info', title: c.gaveBackTitle, why: fill(c.gaveBack, { requests }) });
    };
    const review = (swap: Swap, approve: boolean) => {
        const taker = swap.taker!;
        if (!approve) {
            update(swap.id, { status: 'declined' });
            return setResult({ tone: 'info', title: t('requests.declined'), why: fill(c.declined, { from: NAMES.eva }) });
        }
        // The server re-checks the taker before moving the shift.
        const block = blockReason(taker, swap.shiftId);
        if (block) {
            return setResult({ tone: 'error', title: t(`swap.blocked_${block.reason}`), why: `${fill(c.blocked[block.reason], { name: NAMES[taker], time: block.time ?? '' })} ${c.blockedSuffix}` });
        }
        const rest = restWarning(taker, swap.shiftId);
        update(swap.id, { status: 'approved' });
        setOwner((o) => ({ ...o, [swap.shiftId]: taker }));
        const why = fill(c.approved, { from: NAMES.eva, taker: NAMES[taker] });
        setResult({ tone: rest ? 'warn' : 'ok', title: fill(c.approvedTitle, { name: NAMES[taker] }), why: rest ? `${why} ${fill(c.approvedRest, { rest })}` : why });
    };

    const pickRole = (r: Role) => {
        setRole(r);
        setResult(null);
    };

    // The rota's own flags (restRules over everyone's shifts), by shift id.
    const flags = restIssues(ROLES.flatMap((p) => rotaOf(p)));
    const where = (s: { starts_at: string; ends_at: string }) => `${LOCATION} · ${timeRange(s)}`;

    // --- the four screens ---
    let screen: ReactNode;
    if (role === 'eva') {
        const mine = EVA_SHIFTS.filter((s) => owner[s.id] === 'eva' && isAfterNow(s.starts_at));
        screen = (
            <Panel title={t('schedule.tabMine')}>
                {mine.length === 0 ? (
                    <p className="text-meta text-ink-soft dark:text-slate-400">{c.noShifts}</p>
                ) : (
                    <ul className="space-y-1">
                        {mine.map((s) => {
                            const live = liveFor(s.id);
                            return (
                                <ShiftLine key={s.id} iso={s.starts_at} title={LOCATION} sub={timeRange(s)}>
                                    {live ? (
                                        <button
                                            type="button"
                                            onClick={() => withdrawByOfferer(live)}
                                            title={t('swap.withdraw')}
                                            aria-label={`${live.status === 'taken' && live.taker ? t('swap.takenBy', { name: NAMES[live.taker] }) : t('swap.offeredShort')} · ${t('swap.withdraw')}`}
                                            className={`inline-flex min-h-9 max-w-full items-center gap-1 rounded-lg px-2 py-1 text-left text-caption font-semibold break-words ${FOCUS} ${
                                                live.status === 'taken' ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300' : 'bg-amber-500/12 text-amber-700 dark:text-amber-300'
                                            }`}
                                        >
                                            {live.status === 'taken' && live.taker ? t('swap.takenBy', { name: NAMES[live.taker] }) : t('swap.offeredShort')}
                                            <XIcon weight="bold" aria-hidden="true" className="size-3 shrink-0" />
                                        </button>
                                    ) : (
                                        <RowButton tone="ghost" label={t('swap.offer')} onClick={() => offer(s.id)} icon={<ArrowsLeftRightIcon weight="bold" aria-hidden="true" className="size-4" />} />
                                    )}
                                </ShiftLine>
                            );
                        })}
                    </ul>
                )}
            </Panel>
        );
    } else if (role === 'jakub') {
        const pending = swaps.filter((s) => s.status === 'taken');
        screen = (
            <Panel title={t('nav.requests')}>
                <p className="text-caption text-pretty text-ink-soft dark:text-slate-400">{c.fourEyes}</p>
                {pending.length === 0 ? (
                    <p className="text-meta text-ink-soft dark:text-slate-400">{c.noRequests}</p>
                ) : (
                    <ul className="space-y-1.5">
                        {pending.map((w) => {
                            const s = shiftById(w.shiftId);
                            return (
                                <li key={w.id} className="space-y-1.5 rounded-xl bg-white/55 p-2.5 ring-1 ring-ink/5 dark:bg-white/4 dark:ring-white/6">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                        <span className="text-meta font-semibold text-ink dark:text-white">{t('swap.typeLabel')}</span>
                                        <Pill tone="amber">{t('requests.statusPending')}</Pill>
                                    </div>
                                    <p className="text-meta text-ink tabular-nums dark:text-slate-200">
                                        {formatDateShort(s.starts_at)} · {timeRange(s)} · {LOCATION}
                                    </p>
                                    <p className="flex flex-wrap items-center gap-1.5 text-meta">
                                        <span className="text-ink-soft dark:text-slate-400">{NAMES.eva}</span>
                                        <ArrowRightIcon weight="bold" aria-hidden="true" className="size-3 text-ink-soft" />
                                        <span className="font-semibold text-ink dark:text-white">{NAMES[w.taker!]}</span>
                                    </p>
                                    <div className="flex flex-wrap gap-2 pt-0.5">
                                        <Action icon={CheckIcon} onClick={() => review(w, true)}>
                                            {t('requests.approve')}
                                        </Action>
                                        <Action quiet icon={XIcon} onClick={() => review(w, false)}>
                                            {t('requests.decline')}
                                        </Action>
                                    </div>
                                </li>
                            );
                        })}
                    </ul>
                )}
            </Panel>
        );
    } else {
        const me = role;
        const offers = swaps.filter((s) => s.status === 'open' && isAfterNow(shiftById(s.shiftId).starts_at));
        const mineTaken = swaps.filter((s) => s.status === 'taken' && s.taker === me);
        screen = (
            <>
                <Panel title={t('swap.title')}>
                    {offers.length + mineTaken.length === 0 ? (
                        <p className="text-meta text-ink-soft dark:text-slate-400">{c.noOffers}</p>
                    ) : (
                        <ul className="space-y-1">
                            {mineTaken.map((w) => {
                                const s = shiftById(w.shiftId);
                                return (
                                    <ShiftLine key={w.id} iso={s.starts_at} title={where(s)} sub={`${t('swap.waiting')} · ${t('swap.from', { name: NAMES.eva })}`}>
                                        <RowButton tone="ghost" onClick={() => giveBack(w)}>
                                            {t('swap.giveBack')}
                                        </RowButton>
                                    </ShiftLine>
                                );
                            })}
                            {offers.map((w) => {
                                const s = shiftById(w.shiftId);
                                return (
                                    <ShiftLine key={w.id} iso={s.starts_at} title={where(s)} sub={t('swap.from', { name: NAMES.eva })}>
                                        <RowButton onClick={() => take(w, me)}>{t('swap.take')}</RowButton>
                                    </ShiftLine>
                                );
                            })}
                        </ul>
                    )}
                    {mineTaken.length > 0 && (
                        <p className="flex items-start gap-1 text-caption text-pretty text-ink-soft dark:text-slate-400">
                            <HourglassMediumIcon weight="bold" aria-hidden="true" className="mt-px size-3.5 shrink-0" />
                            {t('swap.waitingHint')}
                        </p>
                    )}
                </Panel>
                <Panel title={`${c.planned} · ${NAMES[me]}`}>
                    <ul className="space-y-1">
                        {rotaOf(me).map((s) => (
                            <ShiftLine key={s.id} iso={s.starts_at} title={where(s)} />
                        ))}
                    </ul>
                    {LEAVE[me] && (
                        <p className="flex items-center gap-1.5 text-caption text-ink-soft dark:text-slate-400">
                            <CalendarXIcon weight="bold" aria-hidden="true" className="size-3.5 shrink-0" />
                            {c.leaveLine}
                        </p>
                    )}
                    {CANT_WORK_DOW[me] !== undefined && (
                        <p className="flex items-center gap-1.5 text-caption text-ink-soft dark:text-slate-400">
                            <ProhibitIcon weight="bold" aria-hidden="true" className="size-3.5 shrink-0" />
                            {c.cantSundays}
                        </p>
                    )}
                </Panel>
            </>
        );
    }

    return (
        <div className="grid gap-3 @2xl:grid-cols-2">
            <div className="min-w-0 space-y-3">
                <Choice
                    label={c.youAre}
                    value={role}
                    onChange={pickRole}
                    options={ROLES.map((r) => ({
                        value: r,
                        label: (
                            <>
                                {NAMES[r]} <span className="font-medium opacity-75">· {c.roles[r]}</span>
                            </>
                        ),
                    }))}
                />
                {screen}
                {result && (
                    <Outcome tone={result.tone} title={result.title} why={result.why}>
                        {result.undo !== undefined && swaps.some((s) => s.id === result.undo && s.status === 'open') && (
                            <button
                                type="button"
                                onClick={() => withdrawByOfferer(swaps.find((s) => s.id === result.undo)!)}
                                className={`h-9 rounded-lg px-2 text-meta font-semibold text-emerald-700 hover:bg-emerald-500/10 dark:text-emerald-300 ${FOCUS}`}
                            >
                                {t('common.undo')}
                            </button>
                        )}
                    </Outcome>
                )}
            </div>

            {/* The rota as everyone sees it: who works Eva's three shifts now. */}
            <Panel title={`${c.rota} · ${LOCATION}`} className="self-start">
                <ul className="space-y-1">
                    {EVA_SHIFTS.map((s) => {
                        const live = liveFor(s.id);
                        const last = [...swaps].reverse().find((w) => w.shiftId === s.id);
                        const flag = (flags.get(s.id) ?? []).find((i) => i.kind === 'short-rest');
                        return (
                            <ShiftLine key={s.id} iso={s.starts_at} title={NAMES[owner[s.id]]} sub={where(s)} highlight={owner[s.id] !== 'eva'}>
                                {live?.status === 'open' && <Pill tone="amber">{t('swap.offeredShort')}</Pill>}
                                {live?.status === 'taken' && live.taker && <Pill tone="amber">{t('swap.takenBy', { name: NAMES[live.taker] })}</Pill>}
                                {!live && last?.status === 'approved' && <Pill tone="emerald">{c.swappedPill}</Pill>}
                                {flag && flag.kind === 'short-rest' && <Pill tone="amber">{t('rest.short', { h: flag.hours })}</Pill>}
                            </ShiftLine>
                        );
                    })}
                </ul>
            </Panel>
        </div>
    );
}
