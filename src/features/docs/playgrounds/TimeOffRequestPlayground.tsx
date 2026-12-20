import { useState } from 'react';
import { CheckIcon, PaperPlaneTiltIcon, TrashIcon, XIcon } from '@phosphor-icons/react';
import type { Language, TranslationKey } from '@shared/i18n/translations';
import { usePreferences } from '@shared/preferences/PreferencesContext';
import { DatePicker } from '@shared/components/DatePicker';
import { Select } from '@shared/components/Select';
import { Input, Textarea } from '@shared/components/Input';
import { BALANCE_KINDS, DEFAULT_ENABLED_KINDS, KIND_KEYS, LEAVE_KINDS, fmtLeaveHours, type LeaveKind } from '@features/schedule/timeOffShared';
import { ownVacationText, vacationNotYet } from '@features/leave/vacationText';
import type { LeaveBalance } from '@features/leave/leaveService';
import { Action, Choice, FOCUS, Outcome, Panel, type Tone } from './kit';
import {
    SAMPLE_LEAVES,
    ROTA,
    balanceOf,
    clampSample,
    fmtDayWd,
    fmtRange,
    leaveDays,
    leaveHours,
    overlaps,
    personOf,
    plannedOn,
    weeklyHoursOf,
    type DaySource,
    type LeaveDay,
    type PersonId,
    type PlannedShift,
    type SampleLeave,
} from './timeOffSample';

/**
 * --- PLAYGROUND: request time off (article request-time-off) ---
 * The app's "Request time off" form (TimeOffRequestModal, member mode) next to
 * "My requests". Same fields, same checks (end before start, part-day hours,
 * an overlapping entry) and the same balance line under the type (vacation /
 * náhradní volno, DPP threshold) from the app's vacationText. The hours a
 * request takes are counted like the database does (_leave_hours, mirrored in
 * ./timeOffSample.ts). The manager's answer can be simulated to see the
 * notification side; nothing is sent anywhere.
 */

const ASKERS: PersonId[] = ['eva', 'klara'];
const KINDS = LEAVE_KINDS.filter((k) => DEFAULT_ENABLED_KINDS.includes(k));

interface Copy {
    who: string;
    counts: string;
    countsHint: string;
    src: Record<DaySource, string>;
    more: string;
    sent: string;
    drawsVacation: string;
    drawsComp: string;
    over: string;
    notYet: string;
    noBalance: string;
    notSent: string;
    overlapWhy: string;
    hoursWhy: string;
    withdrawn: string;
    withdrawnWhy: string;
    managerSide: string;
    simApprove: string;
    simDecline: string;
    approved: string;
    approvedWhy: string;
    approvedNoShifts: string;
    declined: string;
    declinedWhy: string;
    sampleDecline: string;
    declineXmas: string;
    partOwn: string;
}

const COPY: Record<Language, Copy> = {
    cs: {
        who: 'Kdo žádá?',
        counts: 'Započítá se {h}',
        countsHint: 'Den se směnou = hodiny směny, všední den bez směny = týdenní hodiny ÷ 5, víkend a svátek 0.',
        src: { shift: 'směna', weekday: 'bez směny', weekend: 'víkend', holiday: 'svátek' },
        more: 'a další dny',
        sent: 'Žádost odeslána, čeká na schválení',
        drawsVacation: 'Ubere {h} z dovolené: teď zbývá {left}, po schválení {after}.',
        drawsComp: 'Ubere {h} z náhradního volna: teď {left}, po schválení {after}.',
        over: 'To je víc, než zbývá. Aplikace žádost neblokuje: vedoucí uvidí záporný zůstatek a rozhodne.',
        notYet: 'Na DPP vzniká nárok na dovolenou až po 80 odpracovaných hodinách v roce (chybí {n}). Žádost přesto odejde, rozhodne vedoucí.',
        noBalance: 'Tento typ nečerpá žádný zůstatek. {h} se jen zapíše do podkladů pro mzdy.',
        notSent: 'Žádost neodešla',
        overlapWhy: 'Na tyto dny už máte čekající nebo schválené volno. Zamítnutá žádost nevadí, o ty dny můžete požádat znovu.',
        hoursWhy: 'Hodiny části dne musí být víc než 0 a nejvýš 24.',
        withdrawn: 'Žádost odebrána',
        withdrawnWhy: 'Odebrat jde jen žádost, která ještě čeká. Vedoucí ji už neuvidí.',
        managerSide: 'Vyzkoušejte odpověď vedoucího:',
        simApprove: 'Vedoucí schválí',
        simDecline: 'Vedoucí zamítne',
        approved: 'Schváleno, přišlo vám upozornění',
        approvedWhy: 'Schválené volno odstranilo vaše naplánované směny v těch dnech ({n}) a hodiny se odečetly ze zůstatku.',
        approvedNoShifts: 'Na ty dny jste neměli žádnou směnu, rozpis se nemění. Hodiny se odečetly ze zůstatku, pokud ho typ čerpá.',
        declined: 'Zamítnuto, přišlo vám upozornění',
        declinedWhy: 'Důvod je u žádosti v Moje žádosti. Zamítnuté dny nic neblokují, můžete požádat znovu.',
        sampleDecline: 'Ten týden už mají volno dva lidé z Karlína.',
        declineXmas: 'Mezi svátky potřebujeme plnou směnu, zkus prosím jiný termín.',
        partOwn: 'Část dne nese vlastní hodiny místo výpočtu ze směn.',
    },
    en: {
        who: 'Who is asking?',
        counts: 'Counts {h}',
        countsHint: 'A day with a shift = the shift’s hours, a weekday with no shift = weekly hours ÷ 5, weekends and public holidays 0.',
        src: { shift: 'shift', weekday: 'no shift', weekend: 'weekend', holiday: 'holiday' },
        more: 'and more days',
        sent: 'Request sent, waiting for approval',
        drawsVacation: 'Takes {h} from vacation: {left} left now, {after} after approval.',
        drawsComp: 'Takes {h} from time off in lieu: {left} now, {after} after approval.',
        over: 'That is more than is left. The app does not block it: the manager sees a negative balance and decides.',
        notYet: 'On a DPP, vacation arises only after 80 hours worked in the year ({n} to go). The request still goes out; the manager decides.',
        noBalance: 'This type draws on no balance. The {h} only go into the payroll records.',
        notSent: 'Request not sent',
        overlapWhy: 'You already have pending or approved leave on these days. A declined request does not count, so you can ask for those days again.',
        hoursWhy: 'Part-day hours must be more than 0 and at most 24.',
        withdrawn: 'Request removed',
        withdrawnWhy: 'Only a request that is still waiting can be removed. The manager no longer sees it.',
        managerSide: 'Try the manager’s answer:',
        simApprove: 'Manager approves',
        simDecline: 'Manager declines',
        approved: 'Approved, you got a notification',
        approvedWhy: 'Approved leave removed your planned shifts on those days ({n}) and the hours came off the balance.',
        approvedNoShifts: 'You had no shift on those days, so the rota stays as it is. The hours came off the balance if the type uses one.',
        declined: 'Declined, you got a notification',
        declinedWhy: 'The reason is on the request in My requests. Declined days block nothing, so you can ask again.',
        sampleDecline: 'Two people from Karlín are already off that week.',
        declineXmas: 'We need a full team between the holidays, please pick other dates.',
        partOwn: 'Part of a day carries its own hours instead of counting the shifts.',
    },
    sk: {
        who: 'Kto žiada?',
        counts: 'Započíta sa {h}',
        countsHint: 'Deň so zmenou = hodiny zmeny, pracovný deň bez zmeny = týždenné hodiny ÷ 5, víkend a sviatok 0.',
        src: { shift: 'zmena', weekday: 'bez zmeny', weekend: 'víkend', holiday: 'sviatok' },
        more: 'a ďalšie dni',
        sent: 'Žiadosť odoslaná, čaká na schválenie',
        drawsVacation: 'Uberie {h} z dovolenky: teraz zostáva {left}, po schválení {after}.',
        drawsComp: 'Uberie {h} z náhradného voľna: teraz {left}, po schválení {after}.',
        over: 'To je viac, než zostáva. Aplikácia žiadosť neblokuje: vedúci uvidí záporný zostatok a rozhodne.',
        notYet: 'Na DPP vzniká nárok na dovolenku až po 80 odpracovaných hodinách v roku (chýba {n}). Žiadosť aj tak odíde, rozhodne vedúci.',
        noBalance: 'Tento typ nečerpá žiadny zostatok. {h} sa len zapíše do podkladov pre mzdy.',
        notSent: 'Žiadosť neodišla',
        overlapWhy: 'Na tieto dni už máte čakajúce alebo schválené voľno. Zamietnutá žiadosť nevadí, o tie dni môžete požiadať znova.',
        hoursWhy: 'Hodiny časti dňa musia byť viac ako 0 a najviac 24.',
        withdrawn: 'Žiadosť odobratá',
        withdrawnWhy: 'Odobrať sa dá len žiadosť, ktorá ešte čaká. Vedúci ju už neuvidí.',
        managerSide: 'Vyskúšajte odpoveď vedúceho:',
        simApprove: 'Vedúci schváli',
        simDecline: 'Vedúci zamietne',
        approved: 'Schválené, prišlo vám upozornenie',
        approvedWhy: 'Schválené voľno odstránilo vaše naplánované zmeny v tých dňoch ({n}) a hodiny sa odpočítali zo zostatku.',
        approvedNoShifts: 'Na tie dni ste nemali žiadnu zmenu, rozpis sa nemení. Hodiny sa odpočítali zo zostatku, ak ho typ čerpá.',
        declined: 'Zamietnuté, prišlo vám upozornenie',
        declinedWhy: 'Dôvod je pri žiadosti v Moje žiadosti. Zamietnuté dni nič neblokujú, môžete požiadať znova.',
        sampleDecline: 'V ten týždeň už majú voľno dvaja ľudia z Karlína.',
        declineXmas: 'Medzi sviatkami potrebujeme plnú zmenu, skús prosím iný termín.',
        partOwn: 'Časť dňa nesie vlastné hodiny namiesto výpočtu zo zmien.',
    },
    uk: {
        who: 'Хто просить?',
        counts: 'Зарахується {h}',
        countsHint: 'День зі зміною = години зміни, робочий день без зміни = тижневі години ÷ 5, вихідні та свята 0.',
        src: { shift: 'зміна', weekday: 'без зміни', weekend: 'вихідний', holiday: 'свято' },
        more: 'та інші дні',
        sent: 'Запит надіслано, чекає на схвалення',
        drawsVacation: 'Забере {h} з відпустки: зараз лишається {left}, після схвалення {after}.',
        drawsComp: 'Забере {h} з відгулів: зараз {left}, після схвалення {after}.',
        over: 'Це більше, ніж лишилося. Застосунок не блокує запит: керівник побачить від’ємний залишок і вирішить.',
        notYet: 'На DPP право на відпустку виникає лише після 80 відпрацьованих годин за рік (бракує {n}). Запит усе одно піде, вирішить керівник.',
        noBalance: 'Цей тип не списується з жодного залишку. {h} лише потрапить у дані для зарплати.',
        notSent: 'Запит не надіслано',
        overlapWhy: 'На ці дні у вас уже є запит, що чекає, або схвалений вихідний. Відхилений запит не заважає, на ці дні можна попросити знову.',
        hoursWhy: 'Години частини дня мають бути більше 0 і не більше 24.',
        withdrawn: 'Запит видалено',
        withdrawnWhy: 'Видалити можна лише запит, що ще чекає. Керівник його більше не побачить.',
        managerSide: 'Спробуйте відповідь керівника:',
        simApprove: 'Керівник схвалює',
        simDecline: 'Керівник відхиляє',
        approved: 'Схвалено, ви отримали сповіщення',
        approvedWhy: 'Схвалений вихідний прибрав ваші заплановані зміни в ці дні ({n}), а години списано із залишку.',
        approvedNoShifts: 'У ці дні у вас не було змін, графік не змінюється. Години списано із залишку, якщо тип його використовує.',
        declined: 'Відхилено, ви отримали сповіщення',
        declinedWhy: 'Причина — біля запиту в «Мої запити». Відхилені дні нічого не блокують, можна попросити знову.',
        sampleDecline: 'Того тижня вже відпочивають двоє людей з Карліна.',
        declineXmas: 'Між святами потрібна повна зміна, вибери, будь ласка, інші дати.',
        partOwn: 'Частина дня має власні години замість розрахунку за змінами.',
    },
};

const fill = (s: string, v: Record<string, string>) => s.replace(/\{(\w+)\}/g, (_, k: string) => v[k] ?? '');

const STATUS_TONE: Record<SampleLeave['status'], string> = {
    pending: 'bg-amber-500/12 text-amber-700 dark:text-amber-300',
    approved: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
    declined: 'bg-rose-500/12 text-rose-700 dark:text-rose-300',
};

const SRC_TONE: Record<DaySource, string> = {
    shift: 'bg-emerald-500/10 text-emerald-800 dark:text-emerald-200',
    weekday: 'bg-sky-500/10 text-sky-800 dark:text-sky-200',
    weekend: 'bg-ink/5 text-ink-soft dark:bg-white/6 dark:text-slate-400',
    holiday: 'bg-violet-500/10 text-violet-800 dark:text-violet-200',
};

type T = ReturnType<typeof usePreferences>['t'];

/** The line under "Type" in the app's form (balanceLine in TimeOffCard). */
function balanceLine(kind: LeaveKind, b: LeaveBalance, t: T): { text: string; left: number } | null {
    if (!BALANCE_KINDS.has(kind)) return null;
    if (kind === 'vacation') return { text: ownVacationText(b, t), left: b.vacation_left };
    return { text: t('timeoff.balanceComp', { left: fmtLeaveHours(b.comp_left) }), left: b.comp_left };
}

interface Result {
    tone: Tone;
    title: string;
    why?: string;
    more?: string;
    /** Shown next to what was clicked: the form or the list. */
    at: 'form' | 'list';
}

export default function TimeOffRequestPlayground() {
    const { language, t } = usePreferences();
    const c = COPY[language];
    const [who, setWho] = useState<PersonId>('eva');
    const [leaves, setLeaves] = useState<SampleLeave[]>(SAMPLE_LEAVES);
    const [rota, setRota] = useState<PlannedShift[]>(ROTA);
    const [kind, setKind] = useState<LeaveKind>('vacation');
    const [from, setFrom] = useState('2026-12-21');
    const [to, setTo] = useState('2026-12-23');
    const [partDay, setPartDay] = useState(false);
    const [hours, setHours] = useState('4');
    const [note, setNote] = useState('');
    const [result, setResult] = useState<Result | null>(null);

    const person = personOf(who);
    const year = Number(from.slice(0, 4));
    const balance = balanceOf(person, leaves, year);
    const line = balanceLine(kind, balance, t);
    const single = from === to;
    const partHours = single && partDay ? Number(hours.replace(',', '.')) : null;
    const days: LeaveDay[] = leaveDays(person, from, to, rota);
    const counted = partHours ?? leaveHours(days);
    const mine = leaves.filter((l) => l.person === who).sort((a, b) => (a.status === 'pending') === (b.status === 'pending') ? b.from.localeCompare(a.from) : a.status === 'pending' ? -1 : 1);

    const effect = (h: number, b: LeaveBalance): { tone: Tone; why: string } => {
        const hh = fmtLeaveHours(h);
        if (kind === 'vacation' && vacationNotYet(b) && b.vacation_left - h < 0) return { tone: 'warn', why: fill(c.notYet, { n: fmtLeaveHours(b.vacation_hours_missing) }) };
        if (kind === 'vacation' || kind === 'comp_time') {
            const left = kind === 'vacation' ? b.vacation_left : b.comp_left;
            const why = fill(kind === 'vacation' ? c.drawsVacation : c.drawsComp, { h: hh, left: fmtLeaveHours(left), after: fmtLeaveHours(left - h) });
            return left - h < 0 ? { tone: 'warn', why: `${why} ${c.over}` } : { tone: 'ok', why };
        }
        return { tone: 'ok', why: fill(c.noBalance, { h: hh }) };
    };

    const submit = () => {
        if (to < from) return setResult({ tone: 'error', title: `${c.notSent}: ${t('timeoff.badRange')}`, at: 'form' });
        if (partHours !== null && !(partHours > 0 && partHours <= 24)) return setResult({ tone: 'error', title: `${c.notSent}: ${t('timeoff.badHours')}`, why: c.hoursWhy, at: 'form' });
        if (overlaps(leaves, who, from, to)) return setResult({ tone: 'error', title: `${c.notSent}: ${t('timeoff.overlap')}`, why: c.overlapWhy, at: 'form' });
        const entry: SampleLeave = {
            id: `new-${leaves.length}-${from}`,
            person: who,
            kind,
            from,
            to,
            hours: counted,
            hoursAuto: partHours === null,
            status: 'pending',
            note: note.trim() || undefined,
            submitted: '2026-12-14',
        };
        const e = effect(counted, balance);
        setLeaves((list) => [entry, ...list]);
        setNote('');
        setResult({ tone: e.tone, title: c.sent, why: e.why, more: partHours !== null ? c.partOwn : undefined, at: 'form' });
    };

    const withdraw = (id: string) => {
        setLeaves((list) => list.filter((l) => l.id !== id));
        setResult({ tone: 'info', title: c.withdrawn, why: c.withdrawnWhy, at: 'list' });
    };

    const decide = (l: SampleLeave, approve: boolean) => {
        if (approve) {
            const removed = plannedOn(l.person, l.from, l.to, rota);
            setRota((r) => r.filter((s) => !removed.includes(s)));
            setLeaves((list) => list.map((x) => (x.id === l.id ? { ...x, status: 'approved', reviewer: 'Jakub Marek' } : x)));
            setResult({ tone: 'ok', title: c.approved, why: removed.length ? fill(c.approvedWhy, { n: String(removed.length) }) : c.approvedNoShifts, at: 'list' });
        } else {
            setLeaves((list) => list.map((x) => (x.id === l.id ? { ...x, status: 'declined', review: c.sampleDecline, reviewer: 'Jakub Marek' } : x)));
            setResult({ tone: 'warn', title: c.declined, why: c.declinedWhy, at: 'list' });
        }
    };

    const reviewText = (l: SampleLeave) => (l.reviewKey === 'declineXmas' ? c.declineXmas : l.review);
    const shown = days.slice(0, 14);

    return (
        <div className="space-y-3">
            <Choice
                label={c.who}
                value={who}
                onChange={(v) => {
                    setWho(v);
                    setResult(null);
                }}
                options={ASKERS.map((id) => ({ value: id, label: `${personOf(id).name} · ${t(`contract.short.${personOf(id).contract}` as TranslationKey)}` }))}
            />
            <div className="grid gap-3 @2xl:grid-cols-2">
                {/* THE APP'S FORM: Request time off */}
                <Panel title={t('timeoff.request')}>
                    <div className="space-y-1.5">
                        <p className="text-caption font-semibold text-ink-soft dark:text-slate-400">{t('timeoff.kind')}</p>
                        <Select value={kind} onChange={(e) => setKind(e.target.value as LeaveKind)} aria-label={t('timeoff.kind')}>
                            {KINDS.map((k) => (
                                <option key={k} value={k}>
                                    {t(KIND_KEYS[k])}
                                </option>
                            ))}
                        </Select>
                        {line && <p className={`text-caption ${line.left <= 0 ? 'text-amber-600 dark:text-amber-400' : 'text-ink-soft dark:text-slate-400'}`}>{line.text}</p>}
                    </div>
                    <div className="grid grid-cols-1 gap-2 @sm:grid-cols-2">
                        <div className="min-w-0 space-y-1.5">
                            <p className="text-caption font-semibold text-ink-soft dark:text-slate-400">{t('timeoff.from')}</p>
                            <DatePicker value={from} onChange={(v) => setFrom(clampSample(v))} aria-label={t('timeoff.from')} />
                        </div>
                        <div className="min-w-0 space-y-1.5">
                            <p className="text-caption font-semibold text-ink-soft dark:text-slate-400">{t('timeoff.to')}</p>
                            <DatePicker value={to} onChange={(v) => setTo(clampSample(v))} aria-label={t('timeoff.to')} />
                        </div>
                    </div>
                    {single && (
                        <div className="flex min-h-9 flex-wrap items-center gap-3">
                            <label className="flex cursor-pointer items-center gap-2 text-meta text-ink dark:text-slate-200">
                                <input type="checkbox" checked={partDay} onChange={(e) => setPartDay(e.target.checked)} className={`size-4 accent-emerald-600 ${FOCUS}`} />
                                {t('timeoff.partDay')}
                            </label>
                            {partDay && (
                                <label className="flex items-center gap-1.5 text-meta text-ink-soft dark:text-slate-400">
                                    <Input type="number" min={0.5} max={24} step={0.5} value={hours} onChange={(e) => setHours(e.target.value)} aria-label={t('timeoff.hours')} className="h-9 w-20" />
                                    h
                                </label>
                            )}
                        </div>
                    )}
                    {line && partHours !== null && partHours > line.left && (
                        <p className="text-caption text-amber-600 dark:text-amber-400">{t('timeoff.overBalance', { left: fmtLeaveHours(line.left) })}</p>
                    )}

                    {/* How the hours are counted (what the database stores on the request). */}
                    {to >= from && (
                        <div className="space-y-1.5 rounded-lg bg-ink/3 px-2.5 py-2 dark:bg-white/4">
                            <p className="text-meta font-semibold text-ink tabular-nums dark:text-white">{fill(c.counts, { h: fmtLeaveHours(counted) })}</p>
                            {partHours === null ? (
                                <>
                                    <ul className="flex flex-wrap gap-1">
                                        {shown.map((d) => (
                                            <li key={d.date} className={`rounded-md px-1.5 py-0.5 text-caption tabular-nums ${SRC_TONE[d.source]}`}>
                                                {fmtDayWd(d.date, language)} · {c.src[d.source]} · {fmtLeaveHours(d.hours)}
                                            </li>
                                        ))}
                                        {days.length > shown.length && <li className="px-1 py-0.5 text-caption text-ink-soft dark:text-slate-400">{c.more}</li>}
                                    </ul>
                                    <p className="text-caption text-pretty text-ink-soft dark:text-slate-400">
                                        {c.countsHint} ({fmtLeaveHours(weeklyHoursOf(person))} ÷ 5 = {fmtLeaveHours(weeklyHoursOf(person) / 5)})
                                    </p>
                                </>
                            ) : (
                                <p className="text-caption text-ink-soft dark:text-slate-400">{c.partOwn}</p>
                            )}
                        </div>
                    )}

                    <div className="space-y-1.5">
                        <p className="text-caption font-semibold text-ink-soft dark:text-slate-400">{t('schedule.note')}</p>
                        <Textarea value={note} onChange={(e) => setNote(e.target.value.slice(0, 120))} rows={2} placeholder={t('schedule.notePlaceholder')} aria-label={t('schedule.note')} />
                    </div>
                    <Action icon={PaperPlaneTiltIcon} onClick={submit}>
                        {t('timeoff.send')}
                    </Action>
                    {result?.at === 'form' && (
                        <Outcome tone={result.tone} title={result.title} why={result.why}>
                            {result.more && <p className="text-caption text-ink-soft dark:text-slate-300">{result.more}</p>}
                        </Outcome>
                    )}
                </Panel>

                {/* THE APP'S LIST: My requests */}
                <Panel title={t('requests.mine')}>
                    {result?.at === 'list' && <Outcome tone={result.tone} title={result.title} why={result.why} />}
                    <ul className="space-y-2">
                        {mine.map((l) => (
                            <li key={l.id} className="rounded-lg bg-white/70 px-2.5 py-2 ring-1 ring-ink/5 dark:bg-white/5 dark:ring-white/6">
                                <div className="flex items-start gap-2">
                                    <div className="min-w-0 flex-1">
                                        <div className="flex flex-wrap items-center gap-1.5">
                                            <span className={`rounded-md px-1.5 py-0.5 text-micro font-bold normal-case tracking-normal ${STATUS_TONE[l.status]}`}>{t(KIND_KEYS[l.kind])}</span>
                                            <span className={`rounded-full px-2 py-0.5 text-micro font-semibold normal-case tracking-normal ${STATUS_TONE[l.status]}`}>
                                                {l.status === 'pending' ? t('requests.statusPending') : t(l.status === 'approved' ? 'timeoff.approved' : 'timeoff.declined')}
                                            </span>
                                        </div>
                                        <p className="mt-1 text-meta break-words text-ink tabular-nums dark:text-slate-200">
                                            {fmtRange(l.from, l.to, language)}
                                            <span className="text-ink-soft dark:text-slate-400"> · {fmtLeaveHours(l.hours)}</span>
                                            {l.note && <span className="text-ink-soft dark:text-slate-400"> · {l.note}</span>}
                                        </p>
                                        {l.status !== 'pending' && reviewText(l) && (
                                            <p className="mt-0.5 text-caption text-ink-soft dark:text-slate-400">
                                                {t('requests.reason')}: {reviewText(l)}
                                            </p>
                                        )}
                                        {l.status !== 'pending' && l.reviewer && <p className="text-caption text-ink-soft dark:text-slate-400">{t('mreq.decidedBy', { name: l.reviewer })}</p>}
                                    </div>
                                    {l.status === 'pending' && (
                                        <button
                                            type="button"
                                            onClick={() => withdraw(l.id)}
                                            aria-label={t('timeoff.withdraw')}
                                            title={t('timeoff.withdraw')}
                                            className={`grid size-9 shrink-0 place-items-center rounded-lg text-ink-soft hover:bg-rose-500/10 hover:text-rose-600 dark:text-slate-400 ${FOCUS}`}
                                        >
                                            <TrashIcon weight="bold" className="size-4" />
                                        </button>
                                    )}
                                </div>
                                {l.status === 'pending' && (
                                    <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-dashed border-ink/10 pt-2 dark:border-white/10">
                                        <span className="text-caption text-ink-soft dark:text-slate-400">{c.managerSide}</span>
                                        <button
                                            type="button"
                                            onClick={() => decide(l, true)}
                                            className={`inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2.5 py-1 text-caption font-semibold text-emerald-800 hover:bg-emerald-500/15 dark:text-emerald-200 ${FOCUS}`}
                                        >
                                            <CheckIcon weight="bold" aria-hidden="true" className="size-3.5" />
                                            {c.simApprove}
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => decide(l, false)}
                                            className={`inline-flex items-center gap-1 rounded-full bg-rose-500/10 px-2.5 py-1 text-caption font-semibold text-rose-700 hover:bg-rose-500/15 dark:text-rose-300 ${FOCUS}`}
                                        >
                                            <XIcon weight="bold" aria-hidden="true" className="size-3.5" />
                                            {c.simDecline}
                                        </button>
                                    </div>
                                )}
                            </li>
                        ))}
                    </ul>
                    {mine.length === 0 && <p className="text-caption text-ink-soft dark:text-slate-400">{t('requests.mineEmpty')}</p>}
                </Panel>
            </div>
        </div>
    );
}
