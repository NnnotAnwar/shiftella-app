import { useState } from 'react';
import { ArrowRightIcon } from '@phosphor-icons/react';
import type { Language, TranslationKey } from '@shared/i18n/translations';
import { usePreferences } from '@shared/preferences/PreferencesContext';
import { BALANCE_KINDS, DEFAULT_ENABLED_KINDS, KIND_KEYS, LEAVE_KINDS, clearsRota, fmtLeaveHours, type LeaveKind } from '@features/schedule/timeOffShared';
import { Choice, FOCUS, Outcome, Panel } from './kit';
import { ROTA, SAMPLE_LEAVES, balanceOf, fmtDayWd, leaveDays, leaveHours, personOf, plannedOn } from './timeOffSample';

/**
 * --- PLAYGROUND: absence types (article absence-types) ---
 * The organization's "Absence types people can request" setting next to the
 * type picker of the request form, as a member or as someone who decides
 * requests (they may enter any type). Picking a type shows what it means,
 * whether it draws on a balance (the app's BALANCE_KINDS: vacation and
 * náhradní volno), how its hours are counted and its code in the rota grid —
 * all from the app's own lists (timeOffShared). Pay notes are the usual Czech
 * rules, kept short; the app itself only records the absence and its hours.
 */

type Group = 'balance' | 'health' | 'elsewhere' | 'other';
const GROUP: Record<LeaveKind, Group> = {
    vacation: 'balance',
    comp_time: 'balance',
    sick: 'health',
    sick_day: 'health',
    doctor: 'health',
    ocr: 'health',
    business_trip: 'elsewhere',
    home_office: 'elsewhere',
    unpaid: 'other',
    parental: 'other',
    obstacle: 'other',
    other: 'other',
};
const GROUPS: Group[] = ['balance', 'health', 'elsewhere', 'other'];

type View = 'member' | 'decider';

// Eva's request for Mon 21 – Wed 23 Dec 2026 (three planned shifts) is the example.
const EVA = personOf('eva');
const EX_FROM = '2026-12-21';
const EX_TO = '2026-12-23';

interface Copy {
    viewAs: string;
    views: Record<View, string>;
    groups: Record<Group, string>;
    pickHint: string;
    what: string;
    pay: string;
    inApp: string;
    meaning: Record<LeaveKind, { what: string; pay: string }>;
    drawsVacation: string;
    drawsComp: string;
    noBalance: string;
    hours: string;
    rota: string;
    /** Work elsewhere (home office, business trip): the shifts stay. */
    rotaKept: string;
    rotaCode: string;
    disabledWhy: string;
    deciderWhy: string;
    toggledOn: string;
    toggledOff: string;
    toggledWhy: string;
}

const COPY: Record<Language, Copy> = {
    cs: {
        viewAs: 'Zobrazit jako',
        views: { member: 'Zaměstnanec', decider: 'Kdo rozhoduje žádosti' },
        groups: { balance: 'Čerpá zůstatek', health: 'Zdraví', elsewhere: 'Práce jinde', other: 'Ostatní' },
        pickHint: 'Klepněte na typ a uvidíte, co znamená a jak se počítá.',
        what: 'Co to je',
        pay: 'Placení (obvykle)',
        inApp: 'Ve Shiftelle',
        meaning: {
            vacation: { what: 'Placená dovolená na zotavenou.', pay: 'Placená: náhrada mzdy ve výši průměrného výdělku.' },
            sick: { what: 'Pracovní neschopnost potvrzená lékařem (eNeschopenka).', pay: 'Prvních 14 dní náhrada mzdy od zaměstnavatele, pak nemocenská od ČSSZ.' },
            ocr: { what: 'Ošetřování člena rodiny nebo péče o dítě do 10 let, když je zavřená škola či školka.', pay: 'Zaměstnavatel neplatí: ošetřovné vyplácí ČSSZ.' },
            comp_time: { what: 'Volno za hodiny odpracované ve státní svátek (§ 115).', pay: 'Placené: náhrada mzdy ve výši průměrného výdělku.' },
            doctor: { what: 'Návštěva lékaře v pracovní době.', pay: 'Obvykle placená na nezbytnou dobu, pokud návštěva nešla mimo pracovní dobu.' },
            unpaid: { what: 'Volno na vlastní žádost, dohodnuté se zaměstnavatelem.', pay: 'Neplacené.' },
            sick_day: { what: 'Den volna při lehké nemoci bez neschopenky. Benefit zaměstnavatele, zákoník práce ho nezná.', pay: 'Podle pravidel zaměstnavatele.' },
            business_trip: { what: 'Práce mimo provozovnu.', pay: 'Pracovní doba: placená jako práce (plus cestovní náhrady).' },
            home_office: { what: 'Práce z domova.', pay: 'Pracovní doba: placená jako práce.' },
            parental: { what: 'Mateřská nebo rodičovská dovolená.', pay: 'Zaměstnavatel neplatí: peněžitá pomoc v mateřství od ČSSZ, rodičovský příspěvek od úřadu práce.' },
            obstacle: { what: 'Zaměstnavatel nemůže přidělit práci (např. zavřeno, výpadek).', pay: 'Placená: náhrada mzdy (§ 207–210), obvykle průměrný výdělek.' },
            other: { what: 'Cokoli dalšího, např. svatba, pohřeb, stěhování.', pay: 'Podle důvodu; některé osobní překážky platí zákon.' },
        },
        drawsVacation: 'Čerpá zůstatek dovolené na rok. Formulář ukáže, kolik zbývá (Eva: {left}).',
        drawsComp: 'Čerpá banku náhradního volna (hodiny odpracované ve svátek). Formulář ukáže, kolik zbývá (Eva: {left}).',
        noBalance: 'Nečerpá žádný zůstatek. Hodiny se zapíšou jen do podkladů pro mzdy.',
        hours: 'Hodiny se počítají jako u každého volna: Eva {range} = {h} (naplánované směny).',
        rota: 'Po schválení zmizí Evě směny v těch dnech a v tabulce rozpisu bude zkratka:',
        rotaKept: 'Eva pracuje jinde, takže její směny v těch dnech v rozpisu zůstanou:',
        rotaCode: 'zkratka v rozpisu',
        disabledWhy: 'Vaše organizace tento typ nenabízí, proto je zašedlý. Kdo rozhoduje žádosti, ho za vás zadat může. Zapnete ho v nastavení výše.',
        deciderWhy: 'Kdo rozhoduje žádosti, může zadat jakýkoli typ, i ten, který zaměstnancům nabízený není.',
        toggledOn: '{kind}: zaměstnanci o něj teď mohou žádat',
        toggledOff: '{kind}: zaměstnancům se už nenabízí',
        toggledWhy: 'Nastavení platí pro celou organizaci. Už podané žádosti zůstávají.',
    },
    en: {
        viewAs: 'View as',
        views: { member: 'Employee', decider: 'Someone who decides requests' },
        groups: { balance: 'Draws on a balance', health: 'Health', elsewhere: 'Work elsewhere', other: 'Other' },
        pickHint: 'Tap a type to see what it means and how it counts.',
        what: 'What it is',
        pay: 'Pay (as a rule)',
        inApp: 'In Shiftella',
        meaning: {
            vacation: { what: 'Paid annual leave.', pay: 'Paid: wage compensation at average earnings.' },
            sick: { what: 'Incapacity for work confirmed by a doctor (eNeschopenka).', pay: 'Wage compensation from the employer for the first 14 days, then sickness benefit from ČSSZ.' },
            ocr: { what: 'Caring for a sick family member, or a child under 10 when school or nursery is closed.', pay: 'Not paid by the employer: care allowance from ČSSZ.' },
            comp_time: { what: 'Time off for hours worked on a public holiday (§ 115).', pay: 'Paid: wage compensation at average earnings.' },
            doctor: { what: 'A doctor’s visit during working time.', pay: 'Usually paid for the time needed, if the visit could not be outside working hours.' },
            unpaid: { what: 'Time off the person asked for, agreed with the employer.', pay: 'Not paid.' },
            sick_day: { what: 'A day off for a minor illness without a doctor’s note. An employer benefit, not in the Labour Code.', pay: 'As the employer’s own rules say.' },
            business_trip: { what: 'Working away from the venue.', pay: 'Working time: paid as work (plus travel allowances).' },
            home_office: { what: 'Working from home.', pay: 'Working time: paid as work.' },
            parental: { what: 'Maternity or parental leave.', pay: 'Not paid by the employer: maternity benefit from ČSSZ, parental allowance from the Labour Office.' },
            obstacle: { what: 'The employer cannot give work (e.g. closed, an outage).', pay: 'Paid: wage compensation (§ 207–210), usually average earnings.' },
            other: { what: 'Anything else, e.g. a wedding, a funeral, a move.', pay: 'Depends on the reason; the law pays some personal obstacles.' },
        },
        drawsVacation: 'Draws on the year’s vacation balance. The form shows what is left (Eva: {left}).',
        drawsComp: 'Draws on the time-off-in-lieu bank (hours worked on public holidays). The form shows what is left (Eva: {left}).',
        noBalance: 'Draws on no balance. The hours only go into the payroll records.',
        hours: 'Hours are counted like any leave: Eva {range} = {h} (planned shifts).',
        rota: 'Once approved, Eva’s shifts on those days are removed and the rota grid shows the code:',
        rotaKept: 'Eva works elsewhere, so her shifts on those days stay in the rota:',
        rotaCode: 'code in the rota',
        disabledWhy: 'Your organization does not offer this type, so it is greyed out. Someone who decides requests can still enter it for you. Turn it on in the setting above.',
        deciderWhy: 'People who decide requests can enter any type, even one employees are not offered.',
        toggledOn: '{kind}: employees can now request it',
        toggledOff: '{kind}: no longer offered to employees',
        toggledWhy: 'The setting is for the whole organization. Requests already made stay.',
    },
    sk: {
        viewAs: 'Zobraziť ako',
        views: { member: 'Zamestnanec', decider: 'Kto rozhoduje žiadosti' },
        groups: { balance: 'Čerpá zostatok', health: 'Zdravie', elsewhere: 'Práca inde', other: 'Ostatné' },
        pickHint: 'Ťuknite na typ a uvidíte, čo znamená a ako sa počíta.',
        what: 'Čo to je',
        pay: 'Platenie (zvyčajne)',
        inApp: 'V Shiftelle',
        meaning: {
            vacation: { what: 'Platená dovolenka na zotavenie.', pay: 'Platená: náhrada mzdy vo výške priemerného zárobku.' },
            sick: { what: 'Pracovná neschopnosť potvrdená lekárom (eNeschopenka).', pay: 'Prvých 14 dní náhrada mzdy od zamestnávateľa, potom nemocenské od ČSSZ.' },
            ocr: { what: 'Ošetrovanie člena rodiny alebo starostlivosť o dieťa do 10 rokov, keď je zatvorená škola či škôlka.', pay: 'Zamestnávateľ neplatí: ošetrovné vypláca ČSSZ.' },
            comp_time: { what: 'Voľno za hodiny odpracované v štátny sviatok (§ 115).', pay: 'Platené: náhrada mzdy vo výške priemerného zárobku.' },
            doctor: { what: 'Návšteva lekára v pracovnom čase.', pay: 'Zvyčajne platená na nevyhnutný čas, ak návšteva nešla mimo pracovného času.' },
            unpaid: { what: 'Voľno na vlastnú žiadosť, dohodnuté so zamestnávateľom.', pay: 'Neplatené.' },
            sick_day: { what: 'Deň voľna pri ľahkej chorobe bez PN. Benefit zamestnávateľa, zákonník práce ho nepozná.', pay: 'Podľa pravidiel zamestnávateľa.' },
            business_trip: { what: 'Práca mimo prevádzky.', pay: 'Pracovný čas: platený ako práca (plus cestovné náhrady).' },
            home_office: { what: 'Práca z domu.', pay: 'Pracovný čas: platený ako práca.' },
            parental: { what: 'Materská alebo rodičovská dovolenka.', pay: 'Zamestnávateľ neplatí: peňažná pomoc v materstve od ČSSZ, rodičovský príspevok od úradu práce.' },
            obstacle: { what: 'Zamestnávateľ nemôže prideliť prácu (napr. zatvorené, výpadok).', pay: 'Platená: náhrada mzdy (§ 207–210), zvyčajne priemerný zárobok.' },
            other: { what: 'Čokoľvek ďalšie, napr. svadba, pohreb, sťahovanie.', pay: 'Podľa dôvodu; niektoré osobné prekážky platí zákon.' },
        },
        drawsVacation: 'Čerpá zostatok dovolenky na rok. Formulár ukáže, koľko zostáva (Eva: {left}).',
        drawsComp: 'Čerpá banku náhradného voľna (hodiny odpracované vo sviatok). Formulár ukáže, koľko zostáva (Eva: {left}).',
        noBalance: 'Nečerpá žiadny zostatok. Hodiny sa zapíšu len do podkladov pre mzdy.',
        hours: 'Hodiny sa počítajú ako pri každom voľne: Eva {range} = {h} (naplánované zmeny).',
        rota: 'Po schválení zmiznú Eve zmeny v tých dňoch a v tabuľke rozpisu bude skratka:',
        rotaKept: 'Eva pracuje inde, takže jej zmeny v tých dňoch v rozpise zostanú:',
        rotaCode: 'skratka v rozpise',
        disabledWhy: 'Vaša organizácia tento typ neponúka, preto je sivý. Kto rozhoduje žiadosti, ho za vás zadať môže. Zapnete ho v nastavení vyššie.',
        deciderWhy: 'Kto rozhoduje žiadosti, môže zadať akýkoľvek typ, aj ten, ktorý zamestnancom ponúkaný nie je.',
        toggledOn: '{kind}: zamestnanci oň teraz môžu žiadať',
        toggledOff: '{kind}: zamestnancom sa už neponúka',
        toggledWhy: 'Nastavenie platí pre celú organizáciu. Už podané žiadosti zostávajú.',
    },
    uk: {
        viewAs: 'Показати як',
        views: { member: 'Працівник', decider: 'Хто вирішує запити' },
        groups: { balance: 'Списується із залишку', health: 'Здоров’я', elsewhere: 'Робота деінде', other: 'Інше' },
        pickHint: 'Натисніть на тип, щоб побачити, що він означає і як рахується.',
        what: 'Що це',
        pay: 'Оплата (зазвичай)',
        inApp: 'У Shiftella',
        meaning: {
            vacation: { what: 'Оплачувана щорічна відпустка.', pay: 'Оплачується: компенсація в розмірі середнього заробітку.' },
            sick: { what: 'Непрацездатність, підтверджена лікарем (eNeschopenka).', pay: 'Перші 14 днів компенсацію платить роботодавець, далі лікарняні від ČSSZ.' },
            ocr: { what: 'Догляд за хворим членом родини або за дитиною до 10 років, коли закрита школа чи садок.', pay: 'Роботодавець не платить: допомогу по догляду виплачує ČSSZ.' },
            comp_time: { what: 'Відгул за години, відпрацьовані в державне свято (§ 115).', pay: 'Оплачується: компенсація в розмірі середнього заробітку.' },
            doctor: { what: 'Візит до лікаря в робочий час.', pay: 'Зазвичай оплачується на потрібний час, якщо візит не вдалося перенести на неробочий час.' },
            unpaid: { what: 'Відпустка на власне прохання, погоджена з роботодавцем.', pay: 'Не оплачується.' },
            sick_day: { what: 'Вихідний при легкій хворобі без лікарняного. Бонус роботодавця, Трудовий кодекс його не знає.', pay: 'За правилами роботодавця.' },
            business_trip: { what: 'Робота поза закладом.', pay: 'Робочий час: оплачується як робота (плюс відрядні).' },
            home_office: { what: 'Робота з дому.', pay: 'Робочий час: оплачується як робота.' },
            parental: { what: 'Декретна або відпустка по догляду за дитиною.', pay: 'Роботодавець не платить: декретні від ČSSZ, батьківську допомогу — від úřad práce.' },
            obstacle: { what: 'Роботодавець не може дати роботу (напр. зачинено, збій).', pay: 'Оплачується: компенсація (§ 207–210), зазвичай середній заробіток.' },
            other: { what: 'Будь-що інше, напр. весілля, похорон, переїзд.', pay: 'Залежить від причини; деякі особисті перешкоди оплачуються за законом.' },
        },
        drawsVacation: 'Списується з річного залишку відпустки. Форма показує, скільки лишилося (Ева: {left}).',
        drawsComp: 'Списується з банку відгулів (години, відпрацьовані у свята). Форма показує, скільки лишилося (Ева: {left}).',
        noBalance: 'Не списується з жодного залишку. Години лише потрапляють у дані для зарплати.',
        hours: 'Години рахуються, як для будь-якої відсутності: Ева {range} = {h} (заплановані зміни).',
        rota: 'Після схвалення зміни Еви в ці дні зникнуть, а в таблиці графіка буде скорочення:',
        rotaKept: 'Ева працює деінде, тож її зміни в ці дні залишаться в графіку:',
        rotaCode: 'скорочення в графіку',
        disabledWhy: 'Ваша організація не пропонує цей тип, тому він сірий. Той, хто вирішує запити, може внести його за вас. Увімкніть його в налаштуванні вище.',
        deciderWhy: 'Ті, хто вирішує запити, можуть внести будь-який тип, навіть той, що працівникам недоступний.',
        toggledOn: '{kind}: працівники тепер можуть його просити',
        toggledOff: '{kind}: працівникам більше не пропонується',
        toggledWhy: 'Налаштування діє для всієї організації. Уже подані запити лишаються.',
    },
};

const fill = (s: string, v: Record<string, string>) => s.replace(/\{(\w+)\}/g, (_, k: string) => v[k] ?? '');
const shortKey = (k: LeaveKind) => `timeoff.short_${k}` as TranslationKey;

export default function AbsenceTypesPlayground() {
    const { language, t } = usePreferences();
    const c = COPY[language];
    const [view, setView] = useState<View>('member');
    const [enabled, setEnabled] = useState<LeaveKind[]>([...DEFAULT_ENABLED_KINDS]);
    const [kind, setKind] = useState<LeaveKind>('vacation');
    const [note, setNote] = useState<{ tone: 'ok' | 'info' | 'error'; title: string; why: string } | null>(null);

    const offered = (k: LeaveKind) => view === 'decider' || enabled.includes(k);

    const toggle = (k: LeaveKind) => {
        const on = !enabled.includes(k);
        setEnabled((list) => (on ? [...list, k] : list.filter((x) => x !== k)));
        setNote({ tone: 'info', title: fill(on ? c.toggledOn : c.toggledOff, { kind: t(KIND_KEYS[k]) }), why: c.toggledWhy });
    };

    const pick = (k: LeaveKind) => {
        if (!offered(k)) return setNote({ tone: 'error', title: t('timeoff.kindDisabled'), why: c.disabledWhy });
        setKind(k);
        setNote(view === 'decider' && !enabled.includes(k) ? { tone: 'ok', title: t(KIND_KEYS[k]), why: c.deciderWhy } : null);
    };

    const balance = balanceOf(EVA, SAMPLE_LEAVES, 2026);
    const days = leaveDays(EVA, EX_FROM, EX_TO);
    const exShifts = plannedOn('eva', EX_FROM, EX_TO, ROTA);
    // Mirrors clear_shifts_for_time_off: work elsewhere keeps the rota.
    const keepsShifts = !clearsRota(kind, false);
    const m = c.meaning[kind];
    const draws = BALANCE_KINDS.has(kind)
        ? fill(kind === 'vacation' ? c.drawsVacation : c.drawsComp, { left: fmtLeaveHours(kind === 'vacation' ? balance.vacation_left : balance.comp_left) })
        : c.noBalance;

    return (
        <div className="grid gap-3 @2xl:grid-cols-2">
            <div className="min-w-0 space-y-3">
                {/* THE APP'S SETTING: Balances → Settings → absence types */}
                <Panel title={`${t('leave.tabSettings')} · ${t('leave.kinds')}`}>
                    <p className="text-caption text-pretty text-ink-soft dark:text-slate-400">{t('leave.kindsHint')}</p>
                    <div className="flex flex-wrap gap-1.5">
                        {LEAVE_KINDS.map((k) => {
                            const on = enabled.includes(k);
                            return (
                                <button
                                    key={k}
                                    type="button"
                                    aria-pressed={on}
                                    onClick={() => toggle(k)}
                                    className={`rounded-full px-2.5 py-1 text-caption font-semibold transition-colors ${FOCUS} ${
                                        on ? 'bg-emerald-500/15 text-emerald-800 ring-1 ring-emerald-500/40 dark:text-emerald-200' : 'bg-ink/4 text-ink-soft hover:bg-ink/8 dark:bg-white/6 dark:text-slate-300'
                                    }`}
                                >
                                    {t(KIND_KEYS[k])}
                                </button>
                            );
                        })}
                    </div>
                </Panel>

                {/* THE APP'S FORM: Type */}
                <Panel title={`${t('timeoff.request')} · ${t('timeoff.kind')}`}>
                    <Choice label={c.viewAs} value={view} onChange={(v) => { setView(v); setNote(null); }} options={(['member', 'decider'] as const).map((v) => ({ value: v, label: c.views[v] }))} />
                    <p className="text-caption text-ink-soft dark:text-slate-400">{c.pickHint}</p>
                    <div role="radiogroup" aria-label={t('timeoff.kind')} className="space-y-2">
                        {GROUPS.map((g) => (
                            <div key={g} className="space-y-1">
                                <p className="text-caption font-semibold text-ink-soft dark:text-slate-400">{c.groups[g]}</p>
                                <div className="flex flex-wrap gap-1.5">
                                    {LEAVE_KINDS.filter((k) => GROUP[k] === g).map((k) => {
                                        const on = k === kind;
                                        const off = !offered(k);
                                        return (
                                            <button
                                                key={k}
                                                type="button"
                                                role="radio"
                                                aria-checked={on}
                                                aria-disabled={off || undefined}
                                                title={off ? t('timeoff.kindDisabled') : undefined}
                                                onClick={() => pick(k)}
                                                className={`inline-flex max-w-full items-center gap-1.5 rounded-full py-1 pr-3 pl-1 text-left text-caption font-semibold transition-colors ${FOCUS} ${
                                                    on
                                                        ? 'bg-emerald-600 text-white shadow-sm shadow-emerald-600/25'
                                                        : off
                                                          ? 'bg-ink/4 text-ink-soft/60 line-through decoration-ink/20 dark:bg-white/4 dark:text-slate-500'
                                                          : 'bg-white/70 text-ink ring-1 ring-ink/10 hover:bg-emerald-500/10 dark:bg-white/6 dark:text-white dark:ring-white/10'
                                                }`}
                                            >
                                                <span className={`min-w-6 rounded-full px-1.5 py-0.5 text-center text-micro font-bold normal-case tracking-normal ${on ? 'bg-white/20' : 'bg-ink/6 dark:bg-white/10'}`}>
                                                    {t(shortKey(k))}
                                                </span>
                                                {t(KIND_KEYS[k])}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        ))}
                    </div>
                    {note && <Outcome tone={note.tone} title={note.title} why={note.why} />}
                </Panel>
            </div>

            {/* WHAT THE PICKED TYPE MEANS */}
            <Panel title={t(KIND_KEYS[kind])}>
                <Outcome tone="info" title={`${c.groups[GROUP[kind]]} · ${t(shortKey(kind))}`} why={draws} />
                <dl className="space-y-2 text-caption text-pretty">
                    <div>
                        <dt className="font-semibold text-ink dark:text-white">{c.what}</dt>
                        <dd className="text-ink-soft dark:text-slate-300">{m.what}</dd>
                    </div>
                    <div>
                        <dt className="font-semibold text-ink dark:text-white">{c.pay}</dt>
                        <dd className="text-ink-soft dark:text-slate-300">{m.pay}</dd>
                    </div>
                    <div>
                        <dt className="font-semibold text-ink dark:text-white">{c.inApp}</dt>
                        <dd className="space-y-1.5 text-ink-soft dark:text-slate-300">
                            <p>
                                {fill(c.hours, {
                                    range: `${fmtDayWd(EX_FROM, language)} – ${fmtDayWd(EX_TO, language)}`,
                                    h: fmtLeaveHours(leaveHours(days)),
                                })}
                            </p>
                            <p>{keepsShifts ? c.rotaKept : c.rota}</p>
                        </dd>
                    </div>
                </dl>
                {/* Mini rota row: Eva's planned shifts → the approved absence code. */}
                <ul className="grid grid-cols-3 gap-1.5">
                    {exShifts.map((s) => (
                        <li key={s.id} className="min-w-0 rounded-lg bg-white/70 px-1.5 py-1.5 text-center ring-1 ring-ink/5 dark:bg-white/5 dark:ring-white/6">
                            <p className="truncate text-micro text-ink-soft normal-case tracking-normal dark:text-slate-400">{fmtDayWd(s.date, language)}</p>
                            <p className="flex flex-wrap items-center justify-center gap-x-1 text-caption tabular-nums">
                                {keepsShifts ? (
                                    <span className="text-ink dark:text-white">
                                        {s.start}–{s.end}
                                    </span>
                                ) : (
                                    <>
                                        <span className="text-ink-soft line-through dark:text-slate-500">{s.start}</span>
                                        <ArrowRightIcon weight="bold" aria-hidden="true" className="size-3 text-ink-soft" />
                                        <span className="rounded bg-amber-500/15 px-1 font-bold text-amber-800 dark:text-amber-200" title={c.rotaCode}>
                                            {t(shortKey(kind))}
                                        </span>
                                    </>
                                )}
                            </p>
                        </li>
                    ))}
                </ul>
            </Panel>
        </div>
    );
}
