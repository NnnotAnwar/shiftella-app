import { useState } from 'react';
import { CheckIcon, ClockIcon, PaperPlaneTiltIcon, PencilSimpleIcon, PlusIcon, SunIcon, TrashIcon } from '@phosphor-icons/react';
import type { Language, TranslationKey } from '@shared/i18n/translations';
import { usePreferences } from '@shared/preferences/PreferencesContext';
import { DatePicker } from '@shared/components/DatePicker';
import { Input } from '@shared/components/Input';
import { fmtLeaveHours } from '@features/schedule/timeOffShared';
import { agreementNotYetShort, isAgreementRow, vacationNotYet, vacationOnlyThreshold, vacationTotal } from '@features/leave/vacationText';
import { agreementVacationHours, AGREEMENT_VACATION_MIN_WORKED_HOURS, AGREEMENT_VACATION_WEEKLY_HOURS, isAgreement } from '@shared/labourLaw';
import type { LeaveBalance } from '@features/leave/leaveService';
import { calculateNetHours } from '@features/shifts/shiftStats';
import { Action, Choice, FOCUS, Outcome, Panel, Switch, type Tone } from './kit';
import {
    ORG,
    PEOPLE,
    SAMPLE_LEAVES,
    balanceOf,
    clampSample,
    leaveDays,
    leaveHours,
    overlaps,
    weeklyHoursOf,
    type OrgLeave,
    type PersonId,
    type SampleLeave,
    type SamplePerson,
} from './timeOffSample';

/**
 * --- PLAYGROUND: leave balances (article leave-balances) ---
 * Time off → Balances as someone who decides requests (Jakub Marek): the
 * organization's settings (hours per week, vacation weeks, whether holiday
 * work earns náhradní volno), everyone's balance for 2026 and one person's
 * editor (own weekly hours / yearly vacation, +/− adjustments) — the app's
 * LeaveBalancesModal. Balances are computed like leave_balances, a request's
 * hours like _leave_hours, DPP vacation with the app's agreementVacationHours
 * (all mirrored in ./timeOffSample.ts or imported). Extra buttons stand in for
 * time passing: clock 20 more hours, work a public holiday, send a request.
 * Nobody edits their own balance (Jakub's row has no pencil, as in the app).
 */

const ME: PersonId = 'jakub';
const YEAR = 2026;
/** Sat 26 Dec 2026 (2. svátek vánoční), 08:00–16:30 gross. */
const HOLIDAY_SHIFT_GROSS = 8.5;

type Bucket = 'vacation' | 'comp_time';
interface Adjustment {
    id: string;
    person: PersonId;
    bucket: Bucket;
    hours: number;
    note: string;
}

interface Copy {
    settingsSaved: string;
    entWhy: string;
    entChange: string;
    compOn: string;
    compOff: string;
    compWhy: string;
    saved: string;
    savedWhy: string;
    savedWhyAgreement: string;
    adjAdded: string;
    adjWhyVacation: string;
    adjWhyComp: string;
    adjRemoved: string;
    needHours: string;
    worked: string;
    workedTitle: string;
    workedWhy: string;
    holiday: string;
    holidayTitle: string;
    holidayWhy: string;
    holidayOffTitle: string;
    holidayOffWhy: string;
    tryTitle: string;
    kind: string;
    counts: string;
    leftNow: string;
    sentTitle: string;
    sentWhy: string;
    approvedTitle: string;
    approvedWhy: string;
    overWhy: string;
    notSent: string;
    overlapWhy: string;
    carry: string;
}

const COPY: Record<Language, Copy> = {
    cs: {
        settingsSaved: 'Nastavení organizace změněno',
        entWhy: 'Nárok = hodiny týdně × týdny dovolené pro každého bez vlastní hodnoty. DPP / DPČ se počítá z odpracovaných hodin.',
        entChange: '{name}: {before} → {after}',
        compOn: 'Práce ve svátek zase dává náhradní volno',
        compOff: 'Práce ve svátek už náhradní volno nedává',
        compWhy: 'Hodiny odpracované ve svátek se do banky nepočítají, čerpání zůstává. Hodí se, když místo volna proplácíte příplatek.',
        saved: 'Uloženo: nárok {before} → {after}',
        savedWhy: 'Vlastní hodnota má přednost před výpočtem z nastavení organizace. Prázdné pole vrátí výchozí.',
        savedWhyAgreement: 'U DPP / DPČ vlastní hodnota nahradí výpočet z odpracovaných hodin.',
        adjAdded: '{bucket}: {before} → {after}',
        adjWhyVacation: 'Úprava dovolené platí pro rok {year}, typicky převod z loňska nebo oprava.',
        adjWhyComp: 'Úprava náhradního volna platí natrvalo, banka se nepočítá po letech.',
        adjRemoved: 'Úprava odebrána',
        needHours: 'Zadejte hodiny, např. +8 nebo −4.',
        worked: '+20 h odpracováno',
        workedTitle: 'Odpracováno {n}: dovolená {ent}',
        workedWhy: 'Nárok vzniká po 80 h v roce, pak za každých celých 20 h přibude 1/52 roční dovolené, zaokrouhleno nahoru.',
        holiday: 'Práce 26. 12. (svátek)',
        holidayTitle: '+{h} do náhradního volna',
        holidayWhy: 'Směna 8:00–16:30 ve státní svátek: čisté hodiny (bez přestávky) jdou do banky náhradního volna: {before} → {after}.',
        holidayOffTitle: 'Odpracováno, ale bez náhradního volna',
        holidayOffWhy: 'Nastavení organizace je vypnuté, takže se hodiny ve svátek do banky nepočítají.',
        tryTitle: 'Vyzkoušejte žádost',
        kind: 'Čerpá',
        counts: 'Započítá se {h}',
        leftNow: 'Teď zbývá {left}, po schválení {after}.',
        sentTitle: 'Žádost čeká: {h}',
        sentWhy: 'Čekající hodiny se od zůstatku ještě neodečítají, v tabulce jsou vidět jako „čeká“.',
        approvedTitle: 'Schváleno: zbývá {after}',
        approvedWhy: 'Teprve schválené hodiny se odečtou ze zůstatku.',
        overWhy: 'Zůstatek půjde do minusu. Shiftella jen upozorní, nic neblokuje.',
        notSent: 'Neodesláno',
        overlapWhy: 'Na tyto dny už má čekající nebo schválené volno.',
        carry: 'převod z loňska',
    },
    en: {
        settingsSaved: 'Organization settings changed',
        entWhy: 'Entitlement = hours per week × vacation weeks for everyone without their own value. DPP / DPČ comes from hours worked.',
        entChange: '{name}: {before} → {after}',
        compOn: 'Holiday work earns time off in lieu again',
        compOff: 'Holiday work no longer earns time off in lieu',
        compWhy: 'Hours worked on public holidays no longer go into the bank; what was taken stays. Use it if you pay the holiday bonus instead.',
        saved: 'Saved: entitlement {before} → {after}',
        savedWhy: 'A person’s own value wins over the organization’s calculation. An empty field goes back to the default.',
        savedWhyAgreement: 'For DPP / DPČ an own value replaces the calculation from hours worked.',
        adjAdded: '{bucket}: {before} → {after}',
        adjWhyVacation: 'A vacation adjustment counts for {year}, typically a carry-over or a correction.',
        adjWhyComp: 'A time-off-in-lieu adjustment counts for good; the bank is not per year.',
        adjRemoved: 'Adjustment removed',
        needHours: 'Enter hours, e.g. +8 or −4.',
        worked: '+20 h worked',
        workedTitle: 'Worked {n}: vacation {ent}',
        workedWhy: 'Vacation arises after 80 h in the year, then every whole 20 h adds 1/52 of the yearly vacation, rounded up.',
        holiday: 'Work 26 Dec (holiday)',
        holidayTitle: '+{h} time off in lieu',
        holidayWhy: 'A shift 8:00–16:30 on a public holiday: the net hours (after the break) go into the time-off-in-lieu bank: {before} → {after}.',
        holidayOffTitle: 'Worked, but no time off in lieu',
        holidayOffWhy: 'The organization setting is off, so holiday hours do not go into the bank.',
        tryTitle: 'Try a request',
        kind: 'Draws on',
        counts: 'Counts {h}',
        leftNow: '{left} left now, {after} after approval.',
        sentTitle: 'Request waiting: {h}',
        sentWhy: 'Waiting hours are not taken off yet; the table shows them as “waiting”.',
        approvedTitle: 'Approved: {after} left',
        approvedWhy: 'Only approved hours come off the balance.',
        overWhy: 'The balance will go negative. Shiftella only warns, nothing is blocked.',
        notSent: 'Not sent',
        overlapWhy: 'There is already pending or approved leave on these days.',
        carry: 'carried over from last year',
    },
    sk: {
        settingsSaved: 'Nastavenie organizácie zmenené',
        entWhy: 'Nárok = hodiny týždenne × týždne dovolenky pre každého bez vlastnej hodnoty. DPP / DPČ sa počíta z odpracovaných hodín.',
        entChange: '{name}: {before} → {after}',
        compOn: 'Práca vo sviatok zase dáva náhradné voľno',
        compOff: 'Práca vo sviatok už náhradné voľno nedáva',
        compWhy: 'Hodiny odpracované vo sviatok sa do banky nepočítajú, čerpanie zostáva. Hodí sa, keď namiesto voľna preplácate príplatok.',
        saved: 'Uložené: nárok {before} → {after}',
        savedWhy: 'Vlastná hodnota má prednosť pred výpočtom z nastavenia organizácie. Prázdne pole vráti predvolenú.',
        savedWhyAgreement: 'Pri DPP / DPČ vlastná hodnota nahradí výpočet z odpracovaných hodín.',
        adjAdded: '{bucket}: {before} → {after}',
        adjWhyVacation: 'Úprava dovolenky platí pre rok {year}, typicky prenos z minulého roka alebo oprava.',
        adjWhyComp: 'Úprava náhradného voľna platí natrvalo, banka sa nepočíta po rokoch.',
        adjRemoved: 'Úprava odobratá',
        needHours: 'Zadajte hodiny, napr. +8 alebo −4.',
        worked: '+20 h odpracované',
        workedTitle: 'Odpracované {n}: dovolenka {ent}',
        workedWhy: 'Nárok vzniká po 80 h v roku, potom za každých celých 20 h pribudne 1/52 ročnej dovolenky, zaokrúhlené nahor.',
        holiday: 'Práca 26. 12. (sviatok)',
        holidayTitle: '+{h} do náhradného voľna',
        holidayWhy: 'Zmena 8:00–16:30 v štátny sviatok: čisté hodiny (bez prestávky) idú do banky náhradného voľna: {before} → {after}.',
        holidayOffTitle: 'Odpracované, ale bez náhradného voľna',
        holidayOffWhy: 'Nastavenie organizácie je vypnuté, takže sa hodiny vo sviatok do banky nepočítajú.',
        tryTitle: 'Vyskúšajte žiadosť',
        kind: 'Čerpá',
        counts: 'Započíta sa {h}',
        leftNow: 'Teraz zostáva {left}, po schválení {after}.',
        sentTitle: 'Žiadosť čaká: {h}',
        sentWhy: 'Čakajúce hodiny sa od zostatku ešte neodpočítavajú, v tabuľke sú vidieť ako „čaká“.',
        approvedTitle: 'Schválené: zostáva {after}',
        approvedWhy: 'Až schválené hodiny sa odpočítajú zo zostatku.',
        overWhy: 'Zostatok pôjde do mínusu. Shiftella len upozorní, nič neblokuje.',
        notSent: 'Neodoslané',
        overlapWhy: 'Na tieto dni už má čakajúce alebo schválené voľno.',
        carry: 'prenos z minulého roka',
    },
    uk: {
        settingsSaved: 'Налаштування організації змінено',
        entWhy: 'Право = години на тиждень × тижні відпустки для всіх без власного значення. DPP / DPČ рахується з відпрацьованих годин.',
        entChange: '{name}: {before} → {after}',
        compOn: 'Робота у свято знову дає відгули',
        compOff: 'Робота у свято більше не дає відгулів',
        compWhy: 'Години, відпрацьовані у свята, більше не йдуть у банк; використане лишається. Підходить, якщо замість відгулу ви доплачуєте.',
        saved: 'Збережено: право {before} → {after}',
        savedWhy: 'Власне значення людини має перевагу над розрахунком з налаштувань організації. Порожнє поле повертає типове.',
        savedWhyAgreement: 'Для DPP / DPČ власне значення замінює розрахунок з відпрацьованих годин.',
        adjAdded: '{bucket}: {before} → {after}',
        adjWhyVacation: 'Коригування відпустки діє для {year} року, зазвичай це перенесення або виправлення.',
        adjWhyComp: 'Коригування відгулів діє назавжди, банк не рахується по роках.',
        adjRemoved: 'Коригування видалено',
        needHours: 'Введіть години, напр. +8 або −4.',
        worked: '+20 год відпрацьовано',
        workedTitle: 'Відпрацьовано {n}: відпустка {ent}',
        workedWhy: 'Право виникає після 80 год за рік, далі кожні повні 20 год додають 1/52 річної відпустки, з округленням угору.',
        holiday: 'Робота 26. 12. (свято)',
        holidayTitle: '+{h} до відгулів',
        holidayWhy: 'Зміна 8:00–16:30 у державне свято: чисті години (без перерви) йдуть у банк відгулів: {before} → {after}.',
        holidayOffTitle: 'Відпрацьовано, але без відгулу',
        holidayOffWhy: 'Налаштування організації вимкнене, тож години у свято не йдуть у банк.',
        tryTitle: 'Спробуйте запит',
        kind: 'Списується з',
        counts: 'Зарахується {h}',
        leftNow: 'Зараз лишається {left}, після схвалення {after}.',
        sentTitle: 'Запит чекає: {h}',
        sentWhy: 'Години, що чекають, ще не списуються, у таблиці вони позначені «чекає».',
        approvedTitle: 'Схвалено: лишається {after}',
        approvedWhy: 'Із залишку списуються лише схвалені години.',
        overWhy: 'Залишок піде в мінус. Shiftella лише попереджає, нічого не блокує.',
        notSent: 'Не надіслано',
        overlapWhy: 'На ці дні вже є вихідний, що чекає або схвалений.',
        carry: 'перенесено з минулого року',
    },
};

const fill = (s: string, v: Record<string, string>) => s.replace(/\{(\w+)\}/g, (_, k: string) => v[k] ?? '');
const numOrNull = (v: string): number | null => {
    const n = Number(v.replace(',', '.').replace('−', '-'));
    return v.trim() === '' || !Number.isFinite(n) ? null : n;
};

const LABEL = 'text-caption font-semibold text-ink-soft dark:text-slate-400';
const GRID = 'grid grid-cols-[minmax(4.5rem,1fr)_auto_auto] gap-x-2 px-2.5';

interface Edits {
    weekly: number | null;
    custom: number | null;
    worked: number;
    holiday: number;
}
const INITIAL_EDITS = Object.fromEntries(
    PEOPLE.map((p) => [p.id, { weekly: p.weekly, custom: p.customVacation, worked: p.worked[YEAR] ?? 0, holiday: p.holidayHours }]),
) as Record<PersonId, Edits>;
const INITIAL_ADJ: Adjustment[] = [{ id: 'a0', person: 'eva', bucket: 'vacation', hours: 8, note: '' }];

interface Result {
    tone: Tone;
    title: string;
    why?: string;
    at: 'settings' | 'editor' | 'try';
}

export default function LeaveBalancesPlayground() {
    const { language, t } = usePreferences();
    const c = COPY[language];
    const [org, setOrg] = useState<OrgLeave>(ORG);
    const [edits, setEdits] = useState(INITIAL_EDITS);
    const [adjs, setAdjs] = useState<Adjustment[]>(INITIAL_ADJ);
    const [leaves, setLeaves] = useState<SampleLeave[]>(SAMPLE_LEAVES);
    const [sel, setSel] = useState<PersonId>('eva');
    const [weekly, setWeekly] = useState('');
    const [vacation, setVacation] = useState('');
    const [bucket, setBucket] = useState<Bucket>('vacation');
    const [hours, setHours] = useState('');
    const [note, setNote] = useState('');
    const [kind, setKind] = useState<Bucket>('vacation');
    const [from, setFrom] = useState('2026-12-28');
    const [to, setTo] = useState('2026-12-31');
    const [waiting, setWaiting] = useState<string | null>(null);
    const [result, setResult] = useState<Result | null>(null);

    /** A sample person with this playground's edits and adjustments applied. */
    const personWith = (id: PersonId, e = edits, a = adjs): SamplePerson => {
        const base = PEOPLE.find((p) => p.id === id)!;
        const sum = (b: Bucket) => a.filter((x) => x.person === id && x.bucket === b).reduce((s, x) => s + x.hours, 0);
        return {
            ...base,
            weekly: e[id].weekly,
            customVacation: e[id].custom,
            worked: { [YEAR]: e[id].worked },
            holidayHours: e[id].holiday,
            adjust: { vacation: { [YEAR]: sum('vacation') }, comp: sum('comp_time') },
        };
    };
    const bal = (id: PersonId, o = org, e = edits, a = adjs, l = leaves): LeaveBalance => balanceOf(personWith(id, e, a), l, YEAR, o);

    const selPerson = personWith(sel);
    const b = bal(sel);
    const agreement = isAgreement(selPerson.contract);
    const orgWeekly = agreement ? AGREEMENT_VACATION_WEEKLY_HOURS : org.weeklyHours;
    const defaultVacation = agreement ? agreementVacationHours(edits[sel].worked, org.vacationWeeks) : (numOrNull(weekly) ?? orgWeekly) * org.vacationWeeks;

    const select = (id: PersonId) => {
        setSel(id);
        setWeekly(edits[id].weekly != null ? String(edits[id].weekly) : '');
        setVacation(edits[id].custom != null ? String(edits[id].custom) : '');
        setWaiting(null);
        setResult(null);
    };

    // --- Settings ---
    const changeOrg = (next: OrgLeave) => {
        const changed = PEOPLE.filter((p) => bal(p.id).vacation_entitlement !== bal(p.id, next).vacation_entitlement).map((p) =>
            fill(c.entChange, { name: p.name, before: fmtLeaveHours(bal(p.id).vacation_entitlement), after: fmtLeaveHours(bal(p.id, next).vacation_entitlement) }),
        );
        setOrg(next);
        setResult({ tone: 'info', title: c.settingsSaved, why: [c.entWhy, ...changed].join(' · '), at: 'settings' });
    };
    const toggleComp = (on: boolean) => {
        const next = { ...org, holidayComp: on };
        const changes = PEOPLE.filter((p) => bal(p.id).comp_left !== bal(p.id, next).comp_left).map((p) =>
            fill(c.entChange, { name: p.name, before: fmtLeaveHours(bal(p.id).comp_left), after: fmtLeaveHours(bal(p.id, next).comp_left) }),
        );
        setOrg(next);
        setResult({ tone: on ? 'ok' : 'warn', title: on ? c.compOn : c.compOff, why: [c.compWhy, ...changes].join(' · '), at: 'settings' });
    };

    // --- Person editor ---
    const save = () => {
        const next = { ...edits, [sel]: { ...edits[sel], weekly: numOrNull(weekly), custom: numOrNull(vacation) } };
        const before = vacationTotal(b);
        const after = vacationTotal(bal(sel, org, next));
        setEdits(next);
        setResult({ tone: 'ok', title: fill(c.saved, { before: fmtLeaveHours(before), after: fmtLeaveHours(after) }), why: agreement ? c.savedWhyAgreement : c.savedWhy, at: 'editor' });
    };
    const addAdj = () => {
        const h = numOrNull(hours);
        if (!h) return setResult({ tone: 'error', title: c.needHours, at: 'editor' });
        const next = [...adjs, { id: `a${adjs.length}-${sel}`, person: sel, bucket, hours: h, note: note.trim() }];
        const pick = (x: LeaveBalance) => (bucket === 'vacation' ? x.vacation_left : x.comp_left);
        setAdjs(next);
        setHours('');
        setNote('');
        setResult({
            tone: 'ok',
            title: fill(c.adjAdded, { bucket: t(`leave.bucket.${bucket}` as TranslationKey), before: fmtLeaveHours(pick(b)), after: fmtLeaveHours(pick(bal(sel, org, edits, next))) }),
            why: bucket === 'vacation' ? fill(c.adjWhyVacation, { year: String(YEAR) }) : c.adjWhyComp,
            at: 'editor',
        });
    };
    const removeAdj = (id: string) => {
        setAdjs((list) => list.filter((a) => a.id !== id));
        setResult({ tone: 'info', title: c.adjRemoved, at: 'editor' });
    };
    const work20 = () => {
        const next = { ...edits, [sel]: { ...edits[sel], worked: edits[sel].worked + 20 } };
        const nb = bal(sel, org, next);
        setEdits(next);
        setResult({
            tone: vacationNotYet(nb) ? 'info' : 'ok',
            title: fill(c.workedTitle, { n: fmtLeaveHours(next[sel].worked), ent: vacationNotYet(nb) ? agreementNotYetShort(nb, t) : fmtLeaveHours(nb.vacation_entitlement) }),
            why: c.workedWhy,
            at: 'editor',
        });
    };
    const workHoliday = () => {
        const h = calculateNetHours(HOLIDAY_SHIFT_GROSS);
        const next = { ...edits, [sel]: { ...edits[sel], holiday: edits[sel].holiday + h } };
        const after = bal(sel, org, next).comp_left;
        setEdits(next);
        setResult(
            org.holidayComp
                ? { tone: 'ok', title: fill(c.holidayTitle, { h: fmtLeaveHours(h) }), why: fill(c.holidayWhy, { before: fmtLeaveHours(b.comp_left), after: fmtLeaveHours(after) }), at: 'editor' }
                : { tone: 'warn', title: c.holidayOffTitle, why: c.holidayOffWhy, at: 'editor' },
        );
    };

    // --- Try a request ---
    const days = to >= from ? leaveDays(selPerson, from, to, undefined, org) : [];
    const counted = leaveHours(days);
    const leftOf = (x: LeaveBalance) => (kind === 'vacation' ? x.vacation_left : x.comp_left);
    const send = () => {
        if (to < from) return setResult({ tone: 'error', title: `${c.notSent}: ${t('timeoff.badRange')}`, at: 'try' });
        if (overlaps(leaves, sel, from, to)) return setResult({ tone: 'error', title: `${c.notSent}: ${t('timeoff.overlap')}`, why: c.overlapWhy, at: 'try' });
        const id = `try-${leaves.length}`;
        setLeaves((list) => [...list, { id, person: sel, kind, from, to, hours: counted, hoursAuto: true, status: 'pending', submitted: '2026-12-14' }]);
        setWaiting(id);
        setResult({ tone: 'info', title: fill(c.sentTitle, { h: fmtLeaveHours(counted) }), why: c.sentWhy, at: 'try' });
    };
    const approve = () => {
        const next = leaves.map((l) => (l.id === waiting ? { ...l, status: 'approved' as const } : l));
        const after = leftOf(bal(sel, org, edits, adjs, next));
        setLeaves(next);
        setWaiting(null);
        setResult({ tone: after < 0 ? 'warn' : 'ok', title: fill(c.approvedTitle, { after: fmtLeaveHours(after) }), why: after < 0 ? `${c.approvedWhy} ${c.overWhy}` : c.approvedWhy, at: 'try' });
    };

    const outcome = (at: Result['at']) => result?.at === at && <Outcome tone={result.tone} title={result.title} why={result.why} />;
    const mineAdj = adjs.filter((a) => a.person === sel);

    return (
        <div className="grid gap-3 @2xl:grid-cols-2">
            <div className="min-w-0 space-y-3">
                {/* THE APP'S SETTINGS TAB */}
                <Panel title={`${t('leave.title')} · ${t('leave.tabSettings')}`}>
                    <Choice
                        label={t('leave.weeklyDefault')}
                        value={String(org.weeklyHours)}
                        onChange={(v) => changeOrg({ ...org, weeklyHours: Number(v) })}
                        options={['40', '37.5', '30'].map((v) => ({ value: v, label: fmtLeaveHours(Number(v)) }))}
                    />
                    <Choice
                        label={t('leave.vacationWeeks')}
                        value={String(org.vacationWeeks)}
                        onChange={(v) => changeOrg({ ...org, vacationWeeks: Number(v) })}
                        options={['4', '5', '6'].map((v) => ({ value: v, label: v }))}
                    />
                    <Switch label={t('leave.holidayComp')} hint={t('leave.holidayCompHint')} on={org.holidayComp} onChange={toggleComp} />
                    {outcome('settings')}
                </Panel>

                {/* THE APP'S BALANCES TABLE */}
                <Panel title={`${t('leave.tabBalances')} · ${YEAR}`}>
                    <p className="text-caption text-pretty text-ink-soft dark:text-slate-400">{t('leave.howCounted')}</p>
                    <div className="overflow-hidden rounded-lg ring-1 ring-ink/5 dark:ring-white/8">
                        <div className={`${GRID} items-end bg-ink/3 py-1.5 text-micro leading-tight font-semibold text-ink-soft uppercase dark:bg-white/4 dark:text-slate-400`}>
                            <span>{t('leave.colPerson')}</span>
                            <span className="text-right">{t('leave.colVacation')}</span>
                            <span className="text-right">{t('leave.colComp')}</span>
                        </div>
                        <ul className="divide-y divide-ink/5 dark:divide-white/6">
                            {PEOPLE.map((p) => {
                                const r = bal(p.id);
                                const only = vacationOnlyThreshold(r);
                                return (
                                    <li key={p.id} className={`${GRID} items-center py-1.5 text-meta ${p.id === sel ? 'bg-emerald-500/6' : ''}`}>
                                        {/* The name opens the person (no extra pencil column, so the table fits a 320 px phone). */}
                                        <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5">
                                            {p.id !== ME ? (
                                                <button
                                                    type="button"
                                                    onClick={() => select(p.id)}
                                                    aria-label={`${t('leave.edit')}: ${p.name}`}
                                                    aria-pressed={p.id === sel}
                                                    className={`-mx-1 inline-block min-h-9 rounded-lg px-1 py-2 text-left font-semibold text-ink hover:bg-ink/5 dark:text-white dark:hover:bg-white/6 ${FOCUS}`}
                                                >
                                                    <span>{p.name}</span>{' '}
                                                    <PencilSimpleIcon weight="bold" aria-hidden="true" className="inline size-3.5 align-[-2px] text-ink-soft dark:text-slate-400" />
                                                </button>
                                            ) : (
                                                <span className="py-2 font-semibold text-ink dark:text-white">{p.name}</span>
                                            )}
                                            {isAgreementRow(r) && (
                                                <span className="rounded bg-sky-100 px-1.5 py-0.5 text-micro text-sky-700 dark:bg-sky-900/40 dark:text-sky-300">{t(`contract.short.${p.contract}` as TranslationKey)}</span>
                                            )}
                                        </span>
                                        <span className="text-right tabular-nums">
                                            {only ? (
                                                <span className="block max-w-[8.5rem] text-caption text-ink-soft dark:text-slate-400">{agreementNotYetShort(r, t)}</span>
                                            ) : (
                                                <span className={`whitespace-nowrap ${r.vacation_left < 0 ? 'font-semibold text-rose-600 dark:text-rose-400' : 'text-ink dark:text-white'}`}>
                                                    {t('leave.ofTotal', { left: fmtLeaveHours(r.vacation_left), total: fmtLeaveHours(vacationTotal(r)) })}
                                                </span>
                                            )}
                                            {!only && vacationNotYet(r) && <span className="block max-w-[8.5rem] text-caption text-ink-soft dark:text-slate-400">{agreementNotYetShort(r, t)}</span>}
                                            {r.vacation_pending > 0 && <span className="block text-caption text-amber-600 dark:text-amber-400">{t('leave.pending', { n: fmtLeaveHours(r.vacation_pending) })}</span>}
                                        </span>
                                        <span className="text-right tabular-nums">
                                            <span className={`whitespace-nowrap ${r.comp_left < 0 ? 'font-semibold text-rose-600 dark:text-rose-400' : 'text-ink dark:text-white'}`}>{fmtLeaveHours(r.comp_left)}</span>
                                            {r.comp_pending > 0 && <span className="block text-caption text-amber-600 dark:text-amber-400">{t('leave.pending', { n: fmtLeaveHours(r.comp_pending) })}</span>}
                                        </span>
                                    </li>
                                );
                            })}
                        </ul>
                    </div>
                    <p className="text-caption text-ink-soft dark:text-slate-400">
                        {personWith(ME).name}: {t('leave.selfNote')}
                    </p>
                </Panel>
            </div>

            <div className="min-w-0 space-y-3">
                {/* THE APP'S PERSON EDITOR */}
                <Panel title={`${t('leave.edit')} · ${selPerson.name}`}>
                    <dl className="grid grid-cols-1 gap-2 text-meta @md:grid-cols-2">
                        <div className="rounded-lg bg-ink/3 px-2.5 py-2 dark:bg-white/4">
                            <dt className="text-caption text-ink-soft dark:text-slate-400">
                                {t('leave.bucket.vacation')} · {YEAR}
                            </dt>
                            <dd className="font-semibold text-ink tabular-nums dark:text-white">
                                {vacationOnlyThreshold(b) ? agreementNotYetShort(b, t) : t('leave.ofTotal', { left: fmtLeaveHours(b.vacation_left), total: fmtLeaveHours(vacationTotal(b)) })}
                            </dd>
                            <dd className="text-caption text-ink-soft dark:text-slate-400">
                                {t('leave.used', { n: fmtLeaveHours(b.vacation_used) })} · {t('leave.adjusted', { n: fmtLeaveHours(b.vacation_adjust) })}
                            </dd>
                            {agreement && <dd className="text-caption text-ink-soft dark:text-slate-400">{t('leave.workedYear', { n: fmtLeaveHours(b.worked_hours_ytd) })}</dd>}
                        </div>
                        <div className="rounded-lg bg-ink/3 px-2.5 py-2 dark:bg-white/4">
                            <dt className="text-caption text-ink-soft dark:text-slate-400">{t('leave.bucket.comp_time')}</dt>
                            <dd className="font-semibold text-ink tabular-nums dark:text-white">{fmtLeaveHours(b.comp_left)}</dd>
                            <dd className="text-caption text-ink-soft dark:text-slate-400">
                                {t('leave.earned', { n: fmtLeaveHours(b.comp_earned) })} · {t('leave.used', { n: fmtLeaveHours(b.comp_used) })}
                            </dd>
                        </div>
                    </dl>
                    {agreement && (
                        <p className="rounded-lg bg-sky-50 px-2.5 py-2 text-caption text-pretty text-sky-800 dark:bg-sky-900/20 dark:text-sky-200">
                            {t('leave.agreementHint', { week: fmtLeaveHours(AGREEMENT_VACATION_WEEKLY_HOURS), min: fmtLeaveHours(AGREEMENT_VACATION_MIN_WORKED_HOURS) })}
                        </p>
                    )}
                    <div className="grid grid-cols-1 gap-2 @md:grid-cols-2">
                        <label className="min-w-0 space-y-1">
                            <span className={LABEL}>{t('leave.weeklyHours')}</span>
                            <Input inputMode="decimal" value={weekly} onChange={(e) => setWeekly(e.target.value)} placeholder={String(orgWeekly)} className="h-9" />
                            <span className="block text-caption text-ink-soft dark:text-slate-400">
                                {agreement ? t('leave.agreementWeekDefault', { n: orgWeekly }) : t('leave.orgDefault', { n: orgWeekly })}
                            </span>
                        </label>
                        <label className="min-w-0 space-y-1">
                            <span className={LABEL}>{t('leave.vacationHours')}</span>
                            <Input inputMode="decimal" value={vacation} onChange={(e) => setVacation(e.target.value)} placeholder={String(defaultVacation)} className="h-9" />
                            <span className="block text-caption text-ink-soft dark:text-slate-400">
                                {agreement ? t('leave.agreementFromWorked', { n: defaultVacation }) : t('leave.orgDefault', { n: defaultVacation })}
                            </span>
                        </label>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <Action quiet onClick={save}>
                            {t('common.save')}
                        </Action>
                        {agreement && (
                            <Action quiet icon={ClockIcon} onClick={work20}>
                                {c.worked}
                            </Action>
                        )}
                        <Action quiet icon={SunIcon} onClick={workHoliday}>
                            {c.holiday}
                        </Action>
                    </div>

                    <div className="space-y-2 border-t border-ink/5 pt-2.5 dark:border-white/6">
                        <p className="text-meta font-semibold text-ink dark:text-white">{t('leave.adjust')}</p>
                        <Choice
                            label={t('timeoff.kind')}
                            value={bucket}
                            onChange={setBucket}
                            options={(['vacation', 'comp_time'] as const).map((v) => ({ value: v, label: t(`leave.bucket.${v}` as TranslationKey) }))}
                        />
                        <div className="grid grid-cols-[5.5rem_minmax(0,1fr)] gap-2">
                            <Input inputMode="decimal" value={hours} onChange={(e) => setHours(e.target.value)} placeholder="+8" aria-label={t('leave.adjustHours')} className="h-9" />
                            <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('leave.adjustNote')} aria-label={t('leave.adjustNote')} maxLength={200} className="h-9" />
                        </div>
                        <Action quiet icon={PlusIcon} onClick={addAdj}>
                            {t('leave.adjustAdd')}
                        </Action>
                        <p className={LABEL}>{t('leave.adjustments')}</p>
                        {mineAdj.length === 0 ? (
                            <p className="text-caption text-ink-soft dark:text-slate-400">{t('leave.noAdjustments')}</p>
                        ) : (
                            <ul className="space-y-1">
                                {mineAdj.map((a) => (
                                    <li key={a.id} className="flex items-center gap-2 text-meta">
                                        <span className={`w-14 shrink-0 font-semibold tabular-nums ${a.hours > 0 ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-600 dark:text-rose-400'}`}>
                                            {a.hours > 0 ? '+' : '−'}
                                            {fmtLeaveHours(Math.abs(a.hours))}
                                        </span>
                                        <span className="min-w-0 flex-1 break-words text-ink dark:text-slate-200">
                                            {t(`leave.bucket.${a.bucket}` as TranslationKey)}
                                            {(a.note || a.id === 'a0') && <span className="text-ink-soft dark:text-slate-400"> · {a.id === 'a0' ? c.carry : a.note}</span>}
                                        </span>
                                        <button
                                            type="button"
                                            onClick={() => removeAdj(a.id)}
                                            aria-label={t('timeoff.withdraw')}
                                            title={t('timeoff.withdraw')}
                                            className={`grid size-9 shrink-0 place-items-center rounded-lg text-ink-soft hover:bg-rose-500/10 hover:text-rose-600 dark:text-slate-400 ${FOCUS}`}
                                        >
                                            <TrashIcon weight="bold" className="size-4" />
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>
                    {outcome('editor')}
                </Panel>

                {/* HOW A NEW REQUEST CHANGES IT */}
                <Panel title={`${c.tryTitle} · ${selPerson.name}`}>
                    <Choice
                        label={c.kind}
                        value={kind}
                        onChange={(v) => {
                            setKind(v);
                            setResult(null);
                        }}
                        options={(['vacation', 'comp_time'] as const).map((v) => ({ value: v, label: t(`leave.bucket.${v}` as TranslationKey) }))}
                    />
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
                    {to >= from && (
                        <p className="rounded-lg bg-ink/3 px-2.5 py-2 text-caption text-pretty text-ink-soft tabular-nums dark:bg-white/4 dark:text-slate-300">
                            <span className="font-semibold text-ink dark:text-white">{fill(c.counts, { h: fmtLeaveHours(counted) })}</span> ({fmtLeaveHours(weeklyHoursOf(selPerson, org))} ÷ 5 ={' '}
                            {fmtLeaveHours(weeklyHoursOf(selPerson, org) / 5)}) · {fill(c.leftNow, { left: fmtLeaveHours(leftOf(b)), after: fmtLeaveHours(leftOf(b) - counted) })}
                        </p>
                    )}
                    <div className="flex flex-wrap gap-2">
                        <Action icon={PaperPlaneTiltIcon} onClick={send} disabled={waiting !== null}>
                            {t('timeoff.send')}
                        </Action>
                        {waiting && (
                            <Action quiet icon={CheckIcon} onClick={approve}>
                                {t('requests.approve')}
                            </Action>
                        )}
                    </div>
                    {outcome('try')}
                </Panel>
            </div>
        </div>
    );
}
