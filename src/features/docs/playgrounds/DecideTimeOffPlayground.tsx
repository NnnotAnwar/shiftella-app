import { useState } from 'react';
import { CheckIcon, FloppyDiskIcon, WarningIcon, XIcon } from '@phosphor-icons/react';
import type { Language } from '@shared/i18n/translations';
import { usePreferences } from '@shared/preferences/PreferencesContext';
import { DatePicker } from '@shared/components/DatePicker';
import { Select } from '@shared/components/Select';
import { Textarea } from '@shared/components/Input';
import { KIND_KEYS, LEAVE_KINDS, fmtLeaveHours, type LeaveKind } from '@features/schedule/timeOffShared';
import { agreementNotYetShort, vacationNotYet, vacationOnlyThreshold, vacationTotal } from '@features/leave/vacationText';
import { Action, Choice, FOCUS, Outcome, Panel, type Tone } from './kit';
import {
    PEOPLE,
    ROTA,
    SAMPLE_LEAVES,
    balanceOf,
    clampSample,
    dayCount,
    fmtDay,
    fmtDayWd,
    fmtRange,
    leaveDays,
    leaveHours,
    overlaps,
    personOf,
    plannedOn,
    type PersonId,
    type PlannedShift,
    type SampleLeave,
} from './timeOffSample';

/**
 * --- PLAYGROUND: approve or decline time off (article decide-time-off) ---
 * Requests → To review as Jakub Marek, who decides requests: three requests
 * from the team plus his own (which someone else decides). Each card is the
 * app's RequestCard: the planned-shift warning, "Approve and remove N
 * shift(s)", Decline with an optional reason. Approving removes the person's
 * planned shifts on those days (trigger clear_shifts_for_time_off) and takes
 * the hours off the balance (leave_balances) — both mirrored in
 * ./timeOffSample.ts and shown in the rota and balances beside it. "Add leave"
 * enters leave that is approved at once, except your own, which stays a
 * request. Labour-law notes (DPP before 80 h) only warn, never block.
 */

const ME: PersonId = 'jakub';
const YEAR = 2026;

const req = (id: string, person: PersonId, kind: LeaveKind, from: string, to: string, noteKey: NoteKey | null, submitted: string): SampleLeave => ({
    id,
    person,
    kind,
    from,
    to,
    hours: leaveHours(leaveDays(personOf(person), from, to)),
    hoursAuto: true,
    status: 'pending',
    note: noteKey ?? undefined,
    submitted,
});

type NoteKey = 'xmas' | 'move' | 'ski';
const INBOX: SampleLeave[] = [
    req('r1', 'eva', 'vacation', '2026-12-21', '2026-12-23', 'xmas', '2026-12-01'),
    req('r2', 'tomas', 'comp_time', '2026-12-28', '2026-12-28', 'move', '2026-12-07'),
    req('r3', 'klara', 'vacation', '2026-12-30', '2026-12-31', null, '2026-12-09'),
    req('r4', 'jakub', 'vacation', '2027-01-11', '2027-01-12', 'ski', '2026-12-10'),
];

interface Copy {
    notes: Record<NoteKey, string>;
    approvedTitle: string;
    declinedTitle: string;
    declinedWhy: string;
    noReason: string;
    removed: string;
    noShifts: string;
    vacation: string;
    comp: string;
    noBalance: string;
    dppWarn: string;
    overWarn: string;
    rotaTitle: string;
    removedTag: string;
    noRota: string;
    balancesTitle: string;
    addedTitle: string;
    addedWhy: string;
    ownTitle: string;
    ownWhy: string;
    notSaved: string;
    overlapWhy: string;
}

const COPY: Record<Language, Copy> = {
    cs: {
        notes: { xmas: 'Vánoce u rodičů v Brně', move: 'Stěhování', ski: 'Hory s dětmi' },
        approvedTitle: 'Schváleno: {name} dostane upozornění',
        declinedTitle: 'Zamítnuto: {name} dostane upozornění',
        declinedWhy: 'Směny v rozpisu zůstávají a zůstatek se nemění. Zamítnuté dny nic neblokují, takže může požádat znovu.',
        noReason: 'Důvod jste nevyplnili, žádost bude bez vysvětlení.',
        removed: 'Odstraněno {n} naplánovaných směn: {list}.',
        noShifts: 'Na ty dny neměl(a) naplánovanou směnu, rozpis se nemění.',
        vacation: 'Dovolená: zbývá {before} → {after}.',
        comp: 'Náhradní volno: {before} → {after}.',
        noBalance: 'Tento typ nečerpá žádný zůstatek.',
        dppWarn: 'Klára je na DPP a letos ještě neodpracovala 80 h (chybí {n}), takže dovolená jde do minusu. Shiftella jen upozorní, rozhodnutí je na vás.',
        overWarn: 'Zůstatek jde do minusu. Shiftella jen upozorní, nic neblokuje.',
        rotaTitle: 'Rozpis · Karlín',
        removedTag: 'odstraněno',
        noRota: 'Bez naplánovaných směn',
        balancesTitle: 'Zůstatky {year}',
        addedTitle: 'Volno zadáno a rovnou schváleno',
        addedWhy: 'Volno, které vedoucí zadá za někoho jiného, je hned schválené.',
        ownTitle: 'Vaše volno odešlo jako žádost',
        ownWhy: 'Vlastní volno je žádost jako u kohokoli jiného: schválí ji kolega, ne vy.',
        notSaved: 'Neuloženo',
        overlapWhy: 'Ten člověk už má na tyto dny čekající nebo schválené volno.',
    },
    en: {
        notes: { xmas: 'Christmas at my parents’ in Brno', move: 'Moving flats', ski: 'Mountains with the kids' },
        approvedTitle: 'Approved: {name} gets a notification',
        declinedTitle: 'Declined: {name} gets a notification',
        declinedWhy: 'The shifts stay in the rota and the balance does not change. Declined days block nothing, so they can ask again.',
        noReason: 'You gave no reason, so the request is declined without one.',
        removed: 'Removed {n} planned shift(s): {list}.',
        noShifts: 'No shift was planned on those days, so the rota stays as it is.',
        vacation: 'Vacation left: {before} → {after}.',
        comp: 'Time off in lieu: {before} → {after}.',
        noBalance: 'This type draws on no balance.',
        dppWarn: 'Klára is on a DPP and has not worked 80 h this year yet ({n} to go), so her vacation goes negative. Shiftella only warns; the decision is yours.',
        overWarn: 'The balance goes negative. Shiftella only warns, nothing is blocked.',
        rotaTitle: 'Rota · Karlín',
        removedTag: 'removed',
        noRota: 'No planned shifts',
        balancesTitle: 'Balances {year}',
        addedTitle: 'Leave added and approved at once',
        addedWhy: 'Leave a manager enters for someone else is approved straight away.',
        ownTitle: 'Your leave went out as a request',
        ownWhy: 'Your own leave is a request like anyone’s: a colleague approves it, not you.',
        notSaved: 'Not saved',
        overlapWhy: 'This person already has pending or approved leave on these days.',
    },
    sk: {
        notes: { xmas: 'Vianoce u rodičov v Brne', move: 'Sťahovanie', ski: 'Hory s deťmi' },
        approvedTitle: 'Schválené: {name} dostane upozornenie',
        declinedTitle: 'Zamietnuté: {name} dostane upozornenie',
        declinedWhy: 'Zmeny v rozpise zostávajú a zostatok sa nemení. Zamietnuté dni nič neblokujú, takže môže požiadať znova.',
        noReason: 'Dôvod ste nevyplnili, žiadosť bude bez vysvetlenia.',
        removed: 'Odstránených {n} naplánovaných zmien: {list}.',
        noShifts: 'Na tie dni nemal(a) naplánovanú zmenu, rozpis sa nemení.',
        vacation: 'Dovolenka: zostáva {before} → {after}.',
        comp: 'Náhradné voľno: {before} → {after}.',
        noBalance: 'Tento typ nečerpá žiadny zostatok.',
        dppWarn: 'Klára je na DPP a tento rok ešte neodpracovala 80 h (chýba {n}), takže dovolenka ide do mínusu. Shiftella len upozorní, rozhodnutie je na vás.',
        overWarn: 'Zostatok ide do mínusu. Shiftella len upozorní, nič neblokuje.',
        rotaTitle: 'Rozpis · Karlín',
        removedTag: 'odstránené',
        noRota: 'Bez naplánovaných zmien',
        balancesTitle: 'Zostatky {year}',
        addedTitle: 'Voľno zadané a hneď schválené',
        addedWhy: 'Voľno, ktoré vedúci zadá za niekoho iného, je hneď schválené.',
        ownTitle: 'Vaše voľno odišlo ako žiadosť',
        ownWhy: 'Vlastné voľno je žiadosť ako u kohokoľvek iného: schváli ju kolega, nie vy.',
        notSaved: 'Neuložené',
        overlapWhy: 'Ten človek už má na tieto dni čakajúce alebo schválené voľno.',
    },
    uk: {
        notes: { xmas: 'Різдво в батьків у Брно', move: 'Переїзд', ski: 'Гори з дітьми' },
        approvedTitle: 'Схвалено: {name} отримає сповіщення',
        declinedTitle: 'Відхилено: {name} отримає сповіщення',
        declinedWhy: 'Зміни в графіку лишаються, залишок не змінюється. Відхилені дні нічого не блокують, тож можна попросити знову.',
        noReason: 'Ви не вказали причину, запит відхилено без пояснення.',
        removed: 'Прибрано запланованих змін: {n} ({list}).',
        noShifts: 'На ці дні змін не було заплановано, графік не змінюється.',
        vacation: 'Відпустка: лишається {before} → {after}.',
        comp: 'Відгули: {before} → {after}.',
        noBalance: 'Цей тип не списується з жодного залишку.',
        dppWarn: 'Клара на DPP і цього року ще не відпрацювала 80 год (бракує {n}), тож відпустка йде в мінус. Shiftella лише попереджає, рішення за вами.',
        overWarn: 'Залишок іде в мінус. Shiftella лише попереджає, нічого не блокує.',
        rotaTitle: 'Графік · Karlín',
        removedTag: 'прибрано',
        noRota: 'Без запланованих змін',
        balancesTitle: 'Залишки {year}',
        addedTitle: 'Вихідний внесено й одразу схвалено',
        addedWhy: 'Вихідний, який керівник вносить за когось іншого, схвалюється одразу.',
        ownTitle: 'Ваш вихідний пішов як запит',
        ownWhy: 'Власний вихідний — це запит, як у будь-кого: схвалює колега, а не ви.',
        notSaved: 'Не збережено',
        overlapWhy: 'Ця людина вже має на ці дні вихідний, що чекає або схвалений.',
    },
};

const fill = (s: string, v: Record<string, string>) => s.replace(/\{(\w+)\}/g, (_, k: string) => v[k] ?? '');
const initials = (name: string) =>
    name
        .split(/\s+/)
        .map((w) => w[0])
        .slice(0, 2)
        .join('')
        .toUpperCase();

const STATUS_TONE: Record<SampleLeave['status'], string> = {
    pending: 'bg-amber-500/12 text-amber-700 dark:text-amber-300',
    approved: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
    declined: 'bg-rose-500/12 text-rose-700 dark:text-rose-300',
};
const BADGE = 'rounded-full px-2 py-0.5 text-micro font-semibold normal-case tracking-normal';
const LABEL = 'text-caption font-semibold text-ink-soft dark:text-slate-400';

const BTN_TONE = {
    primary: 'bg-emerald-600 text-white shadow-sm shadow-emerald-600/25 hover:bg-emerald-700',
    quiet: 'bg-emerald-500/10 text-emerald-800 hover:bg-emerald-500/15 dark:text-emerald-200',
    danger: 'bg-rose-600 text-white hover:bg-rose-700',
} as const;

/** The kit's Action, but its label may wrap: "Approve and remove 3 shift(s)" is long on a 320 px phone. */
function DecideButton({ tone, icon: Icon, onClick, children }: { tone: keyof typeof BTN_TONE; icon?: typeof CheckIcon; onClick: () => void; children: string }) {
    return (
        <button
            type="button"
            onClick={onClick}
            className={`inline-flex min-h-9 max-w-full items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 text-center text-meta font-semibold text-balance transition-colors ${FOCUS} ${BTN_TONE[tone]}`}
        >
            {Icon && <Icon weight="bold" aria-hidden="true" className="size-4 shrink-0" />}
            {children}
        </button>
    );
}

interface Result {
    tone: Tone;
    title: string;
    lines: string[];
    at: 'inbox' | 'add';
}

export default function DecideTimeOffPlayground() {
    const { language, t } = usePreferences();
    const c = COPY[language];
    const [leaves, setLeaves] = useState<SampleLeave[]>(() => [...SAMPLE_LEAVES.filter((l) => l.status !== 'pending'), ...INBOX]);
    const [rota, setRota] = useState<PlannedShift[]>(ROTA);
    const [removed, setRemoved] = useState<PlannedShift[]>([]);
    const [declining, setDeclining] = useState<string | null>(null);
    const [reason, setReason] = useState('');
    const [result, setResult] = useState<Result | null>(null);
    // Add leave
    const [who, setWho] = useState<PersonId>('tomas');
    const [kind, setKind] = useState<LeaveKind>('sick');
    const [from, setFrom] = useState('2027-01-02');
    const [to, setTo] = useState('2027-01-02');

    const noteText = (l: SampleLeave) => (l.note && l.note in c.notes ? c.notes[l.note as NoteKey] : l.note);
    const inbox = leaves.filter((l) => l.status === 'pending');
    const history = leaves.filter((l) => l.status !== 'pending' && (l.id.startsWith('r') || l.id.startsWith('add')));
    const shiftLabel = (s: PlannedShift) => `${fmtDayWd(s.date, language)} ${s.start}–${s.end}`;

    /** What approving did to the balance, in words (and whether to warn). */
    const balanceLines = (l: SampleLeave, before: SampleLeave[], after: SampleLeave[]): { lines: string[]; warn: boolean } => {
        const p = personOf(l.person);
        const year = Number(l.from.slice(0, 4));
        const b0 = balanceOf(p, before, year);
        const b1 = balanceOf(p, after, year);
        if (l.kind === 'vacation') {
            const lines = [fill(c.vacation, { before: fmtLeaveHours(b0.vacation_left), after: fmtLeaveHours(b1.vacation_left) })];
            if (b1.vacation_left < 0) lines.push(vacationNotYet(b1) ? fill(c.dppWarn, { n: fmtLeaveHours(b1.vacation_hours_missing) }) : c.overWarn);
            return { lines, warn: b1.vacation_left < 0 };
        }
        if (l.kind === 'comp_time') {
            const lines = [fill(c.comp, { before: fmtLeaveHours(b0.comp_left), after: fmtLeaveHours(b1.comp_left) })];
            if (b1.comp_left < 0) lines.push(c.overWarn);
            return { lines, warn: b1.comp_left < 0 };
        }
        return { lines: [c.noBalance], warn: false };
    };

    /** Approve: recount hours from the rota (as the trigger does), remove the planned shifts, take the balance. */
    const approve = (l: SampleLeave, at: Result['at'], titleKey: 'approvedTitle' | 'addedTitle', base: SampleLeave[] = leaves) => {
        const gone = plannedOn(l.person, l.from, l.to, rota);
        const hours = l.hoursAuto ? leaveHours(leaveDays(personOf(l.person), l.from, l.to, rota)) : l.hours;
        const approved: SampleLeave = { ...l, hours, status: 'approved', reviewer: personOf(ME).name };
        // Decided entries move to the end, so History lists the latest decision first.
        const next = [...base.filter((x) => x.id !== l.id), approved];
        const bal = balanceLines(approved, base.filter((x) => x.id !== l.id), next);
        setLeaves(next);
        setRota((r) => r.filter((s) => !gone.includes(s)));
        setRemoved((list) => [...list, ...gone]);
        setResult({
            tone: bal.warn ? 'warn' : 'ok',
            title: titleKey === 'approvedTitle' ? fill(c.approvedTitle, { name: personOf(l.person).name }) : c.addedTitle,
            lines: [
                ...(titleKey === 'addedTitle' ? [c.addedWhy] : []),
                gone.length ? fill(c.removed, { n: String(gone.length), list: gone.map(shiftLabel).join(', ') }) : c.noShifts,
                ...bal.lines,
            ],
            at,
        });
    };

    const decline = (l: SampleLeave) => {
        const why = reason.trim();
        setLeaves((list) => [...list.filter((x) => x.id !== l.id), { ...l, status: 'declined', review: why || undefined, reviewer: personOf(ME).name }]);
        setDeclining(null);
        setReason('');
        setResult({ tone: 'info', title: fill(c.declinedTitle, { name: personOf(l.person).name }), lines: [c.declinedWhy, ...(why ? [] : [c.noReason])], at: 'inbox' });
    };

    const addLeave = () => {
        if (to < from) return setResult({ tone: 'error', title: `${c.notSaved}: ${t('timeoff.badRange')}`, lines: [], at: 'add' });
        if (overlaps(leaves, who, from, to)) return setResult({ tone: 'error', title: `${c.notSaved}: ${t('timeoff.overlap')}`, lines: [c.overlapWhy], at: 'add' });
        const entry: SampleLeave = { ...req(`add-${leaves.length}`, who, kind, from, to, null, '2026-12-14'), hours: leaveHours(leaveDays(personOf(who), from, to, rota)) };
        if (who === ME) {
            setLeaves((list) => [...list, entry]);
            return setResult({ tone: 'info', title: c.ownTitle, lines: [c.ownWhy], at: 'add' });
        }
        approve(entry, 'add', 'addedTitle');
    };

    const outcome = (at: Result['at']) =>
        result?.at === at && (
            <Outcome tone={result.tone} title={result.title}>
                {result.lines.map((line) => (
                    <p key={line} className="text-caption text-pretty text-ink-soft dark:text-slate-300">
                        {line}
                    </p>
                ))}
            </Outcome>
        );

    const card = (l: SampleLeave) => {
        const p = personOf(l.person);
        const own = l.person === ME;
        const conflicts = l.status === 'pending' ? plannedOn(l.person, l.from, l.to, rota).length : 0;
        const canDecide = l.status === 'pending' && !own;
        return (
            <li key={l.id} className="rounded-xl bg-white/70 p-2.5 ring-1 ring-ink/5 dark:bg-white/5 dark:ring-white/6">
                <div className="flex items-start gap-2.5">
                    <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded-full bg-emerald-500/12 text-caption font-bold text-emerald-700 dark:text-emerald-300">
                        {initials(p.name)}
                    </span>
                    <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
                            <span className="min-w-0 text-meta font-semibold break-words text-ink dark:text-white">{p.name}</span>
                            <span className={`${BADGE} bg-ink/6 text-ink-soft dark:bg-white/8 dark:text-slate-300`}>{t(KIND_KEYS[l.kind])}</span>
                            {own && <span className={`${BADGE} bg-emerald-500/12 text-emerald-700 dark:text-emerald-300`}>{t('requests.yours')}</span>}
                            {!canDecide && (
                                <span className={`${BADGE} ${STATUS_TONE[l.status]}`}>
                                    {l.status === 'pending' ? t('requests.statusPending') : t(l.status === 'approved' ? 'timeoff.approved' : 'timeoff.declined')}
                                </span>
                            )}
                        </div>
                        <p className="mt-1 text-meta break-words text-ink tabular-nums dark:text-slate-200">
                            {fmtRange(l.from, l.to, language)} · {t('requests.days', { n: dayCount(l.from, l.to) })} · {fmtLeaveHours(l.hours)}
                        </p>
                        <p className="text-caption text-ink-soft dark:text-slate-400">{t('requests.submitted', { date: fmtDay(l.submitted, language) })}</p>
                        {l.note && <p className="mt-1 text-caption text-ink-soft italic dark:text-slate-400">“{noteText(l)}”</p>}
                        {conflicts > 0 && (
                            <p className="mt-1.5 flex items-start gap-1 text-caption font-medium text-amber-700 dark:text-amber-300">
                                <WarningIcon weight="fill" aria-hidden="true" className="mt-px size-3.5 shrink-0" />
                                {t('requests.conflicts', { n: conflicts })}
                            </p>
                        )}
                        {l.status !== 'pending' && l.review && (
                            <p className="mt-1 text-caption text-ink-soft dark:text-slate-400">
                                {t('requests.reason')}: {l.review}
                            </p>
                        )}
                        {l.status !== 'pending' && l.reviewer && <p className="text-caption text-ink-soft dark:text-slate-400">{t('mreq.decidedBy', { name: l.reviewer })}</p>}
                        {l.status === 'pending' && own && <p className="mt-1 text-caption text-ink-soft dark:text-slate-400">{t('requests.decidedByOther')}</p>}

                    </div>
                </div>

                {/* Decide: full card width, so long labels wrap instead of running off a phone. */}
                {canDecide &&
                    (declining === l.id ? (
                        <div className="mt-2 space-y-2">
                            <Textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t('requests.reasonPh')} aria-label={t('requests.reason')} maxLength={240} />
                            <div className="flex flex-wrap justify-end gap-2">
                                <DecideButton tone="quiet" onClick={() => setDeclining(null)}>
                                    {t('common.cancel')}
                                </DecideButton>
                                <DecideButton tone="danger" icon={XIcon} onClick={() => decline(l)}>
                                    {t('requests.decline')}
                                </DecideButton>
                            </div>
                        </div>
                    ) : (
                        <div className="mt-2 flex flex-wrap justify-end gap-2">
                            <DecideButton
                                tone="quiet"
                                icon={XIcon}
                                onClick={() => {
                                    setDeclining(l.id);
                                    setReason('');
                                }}
                            >
                                {t('requests.decline')}
                            </DecideButton>
                            <DecideButton tone="primary" icon={CheckIcon} onClick={() => approve(l, 'inbox', 'approvedTitle')}>
                                {conflicts > 0 ? t('requests.approveRemoving', { n: conflicts }) : t('requests.approve')}
                            </DecideButton>
                        </div>
                    ))}
            </li>
        );
    };

    return (
        <div className="grid gap-3 @2xl:grid-cols-2">
            <div className="min-w-0 space-y-3">
                {/* THE APP'S INBOX: Requests → To review */}
                <Panel title={`${t('nav.requests')} · ${t('requests.toReview')}`}>
                    {outcome('inbox')}
                    {inbox.length ? <ul className="space-y-2">{inbox.map(card)}</ul> : <p className="text-caption text-ink-soft dark:text-slate-400">{t('requests.allCaughtUp')}</p>}
                </Panel>
                {history.length > 0 && (
                    <Panel title={t('requests.history')}>
                        <ul className="space-y-2">{[...history].reverse().map(card)}</ul>
                    </Panel>
                )}
            </div>

            <div className="min-w-0 space-y-3">
                {/* THE ROTA: planned shifts, removed ones struck through */}
                <Panel title={c.rotaTitle}>
                    <ul className="space-y-2">
                        {PEOPLE.map((p) => {
                            const shifts = ROTA.filter((s) => s.person === p.id);
                            return (
                                <li key={p.id} className="space-y-1">
                                    <p className="text-meta font-semibold text-ink dark:text-white">{p.name}</p>
                                    {shifts.length ? (
                                        <ul className="flex flex-wrap gap-1">
                                            {shifts.map((s) => {
                                                const gone = removed.includes(s);
                                                return (
                                                    <li
                                                        key={s.id}
                                                        className={`rounded-md px-1.5 py-0.5 text-caption tabular-nums ${
                                                            gone ? 'bg-rose-500/10 text-rose-700 line-through dark:text-rose-300' : 'bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
                                                        }`}
                                                    >
                                                        {shiftLabel(s)}
                                                        {gone && <span className="sr-only"> ({c.removedTag})</span>}
                                                    </li>
                                                );
                                            })}
                                        </ul>
                                    ) : (
                                        <p className="text-caption text-ink-soft dark:text-slate-400">{c.noRota}</p>
                                    )}
                                </li>
                            );
                        })}
                    </ul>
                </Panel>

                {/* THE APP'S BALANCES TABLE (Time off → Balances) */}
                <Panel title={fill(c.balancesTitle, { year: String(YEAR) })}>
                    <div className="overflow-hidden rounded-lg ring-1 ring-ink/5 dark:ring-white/8">
                        <div className="grid grid-cols-[minmax(4.5rem,1fr)_auto_auto] items-end gap-x-2 bg-ink/3 px-2.5 py-1.5 text-micro leading-tight font-semibold text-ink-soft uppercase dark:bg-white/4 dark:text-slate-400">
                            <span>{t('leave.colPerson')}</span>
                            <span className="text-right">{t('leave.colVacation')}</span>
                            <span className="text-right">{t('leave.colComp')}</span>
                        </div>
                        <ul className="divide-y divide-ink/5 dark:divide-white/6">
                            {PEOPLE.map((p) => {
                                const b = balanceOf(p, leaves, YEAR);
                                return (
                                    <li key={p.id} className="grid grid-cols-[minmax(4.5rem,1fr)_auto_auto] items-center gap-x-2 px-2.5 py-1.5 text-meta">
                                        <span className="min-w-0 font-semibold break-words text-ink dark:text-white">{p.name}</span>
                                        <span className="text-right tabular-nums">
                                            {vacationOnlyThreshold(b) ? (
                                                <span className="block max-w-[8.5rem] text-caption text-ink-soft dark:text-slate-400">{agreementNotYetShort(b, t)}</span>
                                            ) : (
                                                <span className={`whitespace-nowrap ${b.vacation_left < 0 ? 'font-semibold text-rose-600 dark:text-rose-400' : 'text-ink dark:text-white'}`}>
                                                    {t('leave.ofTotal', { left: fmtLeaveHours(b.vacation_left), total: fmtLeaveHours(vacationTotal(b)) })}
                                                </span>
                                            )}
                                            {!vacationOnlyThreshold(b) && vacationNotYet(b) && (
                                                <span className="block max-w-[8.5rem] text-caption text-ink-soft dark:text-slate-400">{agreementNotYetShort(b, t)}</span>
                                            )}
                                            {b.vacation_pending > 0 && <span className="block text-caption text-amber-600 dark:text-amber-400">{t('leave.pending', { n: fmtLeaveHours(b.vacation_pending) })}</span>}
                                        </span>
                                        <span className="text-right tabular-nums">
                                            <span className={`whitespace-nowrap ${b.comp_left < 0 ? 'font-semibold text-rose-600 dark:text-rose-400' : 'text-ink dark:text-white'}`}>{fmtLeaveHours(b.comp_left)}</span>
                                            {b.comp_pending > 0 && <span className="block text-caption text-amber-600 dark:text-amber-400">{t('leave.pending', { n: fmtLeaveHours(b.comp_pending) })}</span>}
                                        </span>
                                    </li>
                                );
                            })}
                        </ul>
                    </div>
                </Panel>

                {/* THE APP'S "ADD LEAVE" (manager mode of the time-off form) */}
                <Panel title={t('timeoff.add')}>
                    <Choice label={t('schedule.member')} value={who} onChange={setWho} options={PEOPLE.map((p) => ({ value: p.id, label: p.name }))} />
                    <div className="space-y-1.5">
                        <p className={LABEL}>{t('timeoff.kind')}</p>
                        <Select value={kind} onChange={(e) => setKind(e.target.value as LeaveKind)} aria-label={t('timeoff.kind')}>
                            {LEAVE_KINDS.map((k) => (
                                <option key={k} value={k}>
                                    {t(KIND_KEYS[k])}
                                </option>
                            ))}
                        </Select>
                    </div>
                    <div className="grid grid-cols-1 gap-2 @sm:grid-cols-2">
                        <div className="min-w-0 space-y-1.5">
                            <p className={LABEL}>{t('timeoff.from')}</p>
                            <DatePicker value={from} onChange={(v) => setFrom(clampSample(v))} aria-label={t('timeoff.from')} />
                        </div>
                        <div className="min-w-0 space-y-1.5">
                            <p className={LABEL}>{t('timeoff.to')}</p>
                            <DatePicker value={to} onChange={(v) => setTo(clampSample(v))} aria-label={t('timeoff.to')} />
                        </div>
                    </div>
                    <Action icon={FloppyDiskIcon} onClick={addLeave}>
                        {t('common.save')}
                    </Action>
                    {outcome('add')}
                </Panel>
            </div>
        </div>
    );
}
