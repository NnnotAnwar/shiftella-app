import { useMemo, useState, type ReactNode } from 'react';
import { FileCodeIcon, FileCsvIcon, FileXlsIcon, WarningIcon } from '@phosphor-icons/react';
import { czechHolidays } from '@/seo/law';
import { INTL_LOCALE, type Language } from '@shared/i18n/translations';
import { usePreferences } from '@shared/preferences/PreferencesContext';
import type { ContractType } from '@shared/labourLaw';
import { KIND_KEYS } from '@features/schedule/timeOffShared';
import { buildShiftDates } from '@features/timesheets/shiftTimes';
import { buildPayrollReport, type PayrollShift, type PayrollTimeOff } from '@features/timesheets/payroll/payrollAggregate';
import { absenceTable, payrollCsv, rowNotes, summaryTable, type PayrollFormat } from '@features/timesheets/payroll/payrollExport';
import { buildMoneyS3Xml } from '@features/timesheets/payroll/moneyS3Xml';
import { Action, Outcome, Panel, Switch, type Tone } from './kit';
import { ORG, fill } from './attendanceKit';
import { NAMES, type PersonId } from './scheduleKit';
import { fmtRange } from './timeOffSample';

/**
 * --- PLAYGROUND: payroll data for the accountant (article payroll-export) ---
 * The "Podklady pro mzdy" dialog for December 2026 at Karlín (public holidays
 * 24–26 Dec): personal numbers, the checks before sending, and a preview of
 * what the accountant gets — the Excel's two sheets, the CSV text and the
 * Money S3 XML — all built by the app's own pure code (payrollAggregate.ts,
 * payrollExport.ts, moneyS3Xml.ts) from a month of sample shifts and
 * absences. Two switches show the rules at work: only approved absences
 * count, and DPP hours over 300 a year are flagged, never blocked. The
 * personal-number uniqueness mirrors set_member_personal_number (migration
 * 20261125120000). Nothing is downloaded.
 */

const MONTH = '2026-12';
const PEOPLE: PersonId[] = ['eva', 'tomas', 'klara', 'jakub'];
const VIEWER: PersonId = 'jakub'; // Admin: may set numbers of people below him, not his own
const CONTRACTS: ReadonlyMap<string, ContractType> = new Map([['klara', 'dpp']]);
const WEEKLY: Record<PersonId, number> = { eva: 40, tomas: 30, klara: 40, jakub: 40 };
const HOLIDAYS: ReadonlySet<string> = new Set([...czechHolidays(2026), ...czechHolidays(2027)].map((h) => h.date));
const START_NUMBERS: Record<PersonId, string> = { eva: '1001', tomas: '1002', klara: '', jakub: '1004' };

/** A clocked shift (local time; an end at or before the start runs past midnight). */
const shift = (user: PersonId, date: string, from: string, to: string | null): PayrollShift => {
    const { startDate, endDate } = buildShiftDates(date, from, to ?? from);
    return { user_id: user, started_at: startDate.toISOString(), ended_at: to === null ? null : endDate.toISOString() };
};
const days = (user: PersonId, list: number[], from: string, to: string, month = MONTH) =>
    list.map((d) => shift(user, `${month}-${String(d).padStart(2, '0')}`, from, to));

const SHIFTS: PayrollShift[] = [
    // Eva (HPP): days, two Saturdays, and the public holidays on 24 and 26 Dec.
    ...days('eva', [1, 2, 8, 9, 10, 15, 16, 17, 22, 23, 29], '07:00', '15:30'),
    shift('eva', '2026-12-05', '08:00', '20:30'),
    shift('eva', '2026-12-19', '09:00', '18:00'),
    shift('eva', '2026-12-24', '07:00', '13:00'),
    shift('eva', '2026-12-26', '10:00', '16:00'),
    // Tomáš (HPP, 30 h a week): afternoons, Friday / Saturday nights until 02:00, Christmas Day.
    ...days('tomas', [1, 2, 14, 15, 16, 28, 29], '14:00', '20:00'),
    ...days('tomas', [4, 11, 12, 18], '18:00', '02:00'),
    shift('tomas', '2026-12-25', '10:00', '16:00'),
    shift('tomas', '2026-12-30', '14:00', null), // forgot to clock out
    // Klára (DPP): weekends; 264 h from January to November.
    ...Array.from({ length: 11 }, (_, i) => days('klara', [3, 10, 17, 24], '10:00', '16:00', `2026-${String(i + 1).padStart(2, '0')}`)).flat(),
    ...days('klara', [5, 6, 12, 13], '10:00', '16:00'),
    // Jakub (HPP): a long week 14–18 Dec.
    ...days('jakub', [1, 2, 3, 4, 7, 8, 9, 10, 11, 21, 22, 23], '07:00', '15:30'),
    ...days('jakub', [14, 15, 16, 17, 18], '07:00', '16:30'),
];
const KLARA_EXTRA: PayrollShift[] = days('klara', [19, 20, 27], '10:00', '16:00');

type Status = PayrollTimeOff['status'];
const leave = (user: PersonId, kind: PayrollTimeOff['kind'], from: string, to: string, hours: number, status: Status): PayrollTimeOff => ({
    user_id: user,
    kind,
    starts_on: from,
    ends_on: to,
    hours,
    status,
});
const ABSENCES = (jakubApproved: boolean): PayrollTimeOff[] => [
    leave('eva', 'comp_time', '2026-12-04', '2026-12-04', 6, 'approved'),
    leave('eva', 'vacation', '2026-12-24', '2026-12-31', 32, 'declined'),
    leave('tomas', 'sick', '2026-12-07', '2026-12-09', 18, 'approved'),
    leave('jakub', 'vacation', '2026-12-28', '2026-12-31', 32, jakubApproved ? 'approved' : 'pending'),
];

interface Copy {
    sample: string;
    absences: string;
    pending: string;
    approveJakub: string;
    approveHint: string;
    klaraExtra: string;
    klaraHint: string;
    files: string;
    preview: string;
    previewHint: string;
    openHint: string;
    ownNumber: string;
    vacOnTitle: string;
    vacOnWhy: string;
    vacOffTitle: string;
    vacOffWhy: string;
    extraWhy: string;
    extraOffTitle: string;
    extraOffWhy: string;
    pnSaved: string;
    pnSavedWhy: string;
    pnCleared: string;
    pnClearedWhy: string;
    pnTakenWhy: string;
    excelWhy: string;
    csvWhy: string;
    moneyWhy: string;
    moneyNoneWhy: string;
    noDownload: string;
}

const COPY: Record<Language, Copy> = {
    cs: {
        sample: 'Ukázka: {org} · Karlín · prosinec 2026, svátky 24.–26. 12.',
        absences: 'Nepřítomnosti v prosinci',
        pending: 'Čeká',
        approveJakub: 'Schválit Jakubovu dovolenou 28.–31. 12.',
        approveHint: 'Do podkladů jdou jen schválené nepřítomnosti.',
        klaraExtra: 'Klára vezme ještě 19., 20. a 27. 12.',
        klaraHint: 'Dohoda o provedení práce: nejvýš 300 hodin za rok u jednoho zaměstnavatele.',
        files: 'Soubor pro účetní',
        preview: 'Co dostane účetní (náhled)',
        previewHint: 'Jeden řádek na člověka; tabulka se posouvá do strany.',
        openHint: '{names}: nedokončená směna se do hodin nepočítá — nejdřív ji opravte ve Výkazech.',
        ownNumber: 'Své vlastní číslo může změnit jen hlavní admin.',
        vacOnTitle: 'Dovolená se započítala: Jakub Marek',
        vacOnWhy: 'Schválená nepřítomnost je teď ve sloupci „{kind}“: {hours} h (4 pracovní dny po 8 h). Dokud čekala na schválení, v podkladech nebyla.',
        vacOffTitle: 'Dovolená zase čeká na schválení',
        vacOffWhy: 'Z podkladů zmizela. Stejně tak se nepočítá Evina zamítnutá dovolená 24.–31. 12. — účetní dostává jen schválené nepřítomnosti.',
        extraWhy: 'Shiftella jen upozorní, v náhledu i v souboru (sloupec „Poznámky“). Export proběhne normálně; jak dál, rozhodnete vy s účetní.',
        extraOffTitle: 'Zpět na {hours} h za rok',
        extraOffWhy: 'Pořád pod 300 h, ale od 90 % limitu (270 h) Shiftella upozorňuje, že se limit blíží.',
        pnSaved: 'Osobní číslo uloženo: {name} → {number}',
        pnSavedWhy: 'Money S3 podle něj spáruje člověka s jeho kartou v Mzdách. Nejvýš 10 znaků, v organizaci jedinečné. Ukládá se k profilu, jakmile pole opustíte.',
        pnCleared: 'Osobní číslo smazáno: {name}',
        pnClearedWhy: 'V Excelu a CSV zůstane, do souboru pro Money S3 se ale nedostane.',
        pnTakenWhy: 'Číslo se neuložilo a pole se vrátilo na původní hodnotu.',
        excelWhy: 'Sešit má dva listy: „{sheet1}“ s jedním řádkem na člověka (tabulka výše, nahoře s vysvětlivkou výpočtu) a „{sheet2}“ se všemi nepřítomnostmi a jejich daty:',
        csvWhy: 'Stejná tabulka jako první list Excelu. Oddělená středníkem a s desetinnou čárkou, aby ji český Excel rovnou otevřel:',
        moneyWhy:
            'XML pro Money S3 (import dat z docházkového systému): odpracované dny a hodiny, odpracované svátky, příplatkové hodiny (svátek, So/Ne, noc) a nepřítomnosti s kódy Money. Lidi páruje podle osobního čísla. Přesčas je jen odhad, proto je v souboru jen jako poznámka k potvrzení:',
        moneyNoneWhy: 'Nikdo nemá osobní číslo, takže by soubor byl prázdný — aplikace ho nevytvoří. Vyplňte čísla níže.',
        noDownload: 'V ukázce se nic nestahuje.',
    },
    en: {
        sample: 'Sample: {org} · Karlín · December 2026, public holidays 24–26 Dec.',
        absences: 'Absences in December',
        pending: 'Pending',
        approveJakub: 'Approve Jakub’s vacation 28–31 Dec',
        approveHint: 'Only approved absences go into the payroll data.',
        klaraExtra: 'Klára also covers 19, 20 and 27 Dec',
        klaraHint: 'DPP (agreement to complete a job): at most 300 hours a year with one employer.',
        files: 'File for the accountant',
        preview: 'What the accountant gets (preview)',
        previewHint: 'One row per person; the table scrolls sideways.',
        openHint: '{names}: an unfinished shift doesn’t count towards the hours — fix it in Timesheets first.',
        ownNumber: 'Only a Head Admin can change their own number.',
        vacOnTitle: 'Vacation counted: Jakub Marek',
        vacOnWhy: 'The approved absence is now in the “{kind}” column: {hours} h (4 working days of 8 h). While it was waiting for approval it wasn’t in the data.',
        vacOffTitle: 'The vacation is waiting for approval again',
        vacOffWhy: 'It’s gone from the data. Eva’s declined vacation 24–31 Dec doesn’t count either — the accountant only gets approved absences.',
        extraWhy: 'Shiftella only flags it, in the preview and in the file (the “Notes” column). The export goes ahead as usual; what happens next is up to you and the accountant.',
        extraOffTitle: 'Back to {hours} h this year',
        extraOffWhy: 'Still under 300 h, but from 90 % of the limit (270 h) Shiftella warns that it’s getting close.',
        pnSaved: 'Personal number saved: {name} → {number}',
        pnSavedWhy: 'Money S3 uses it to pair the person with their card in Payroll. At most 10 characters, unique in the organization. It’s saved to the profile as soon as you leave the field.',
        pnCleared: 'Personal number removed: {name}',
        pnClearedWhy: 'They stay in the Excel and CSV, but are left out of the Money S3 file.',
        pnTakenWhy: 'The number wasn’t saved and the field went back to what it was.',
        excelWhy: 'The workbook has two sheets: “{sheet1}” with one row per person (the table above, with a note on how it’s counted at the top) and “{sheet2}” with every absence and its dates:',
        csvWhy: 'The same table as the Excel’s first sheet, separated by commas with a decimal point (Czech, Slovak and Ukrainian use semicolons and a decimal comma for Czech Excel):',
        moneyWhy:
            'XML for Money S3 (attendance import): days and hours worked, public holidays worked, surcharge hours (holiday, Sat/Sun, night) and absences with Money’s codes. People are paired by personal number. Overtime is only an estimate, so it’s just a comment in the file for the accountant to confirm:',
        moneyNoneWhy: 'No one has a personal number, so the file would be empty — the app doesn’t create it. Fill in the numbers below.',
        noDownload: 'Nothing is downloaded in this sample.',
    },
    sk: {
        sample: 'Ukážka: {org} · Karlín · december 2026, sviatky 24. – 26. 12.',
        absences: 'Neprítomnosti v decembri',
        pending: 'Čaká',
        approveJakub: 'Schváliť Jakubovu dovolenku 28. – 31. 12.',
        approveHint: 'Do podkladov idú len schválené neprítomnosti.',
        klaraExtra: 'Klára vezme ešte 19., 20. a 27. 12.',
        klaraHint: 'Česká DPP (dohoda o provedení práce): najviac 300 hodín za rok u jedného zamestnávateľa.',
        files: 'Súbor pre účtovníka',
        preview: 'Čo dostane účtovník (náhľad)',
        previewHint: 'Jeden riadok na človeka; tabuľka sa posúva do strany.',
        openHint: '{names}: nedokončená zmena sa do hodín nepočíta — najprv ju opravte vo Výkazoch.',
        ownNumber: 'Svoje vlastné číslo môže zmeniť len hlavný admin.',
        vacOnTitle: 'Dovolenka sa započítala: Jakub Marek',
        vacOnWhy: 'Schválená neprítomnosť je teraz v stĺpci „{kind}“: {hours} h (4 pracovné dni po 8 h). Kým čakala na schválenie, v podkladoch nebola.',
        vacOffTitle: 'Dovolenka znova čaká na schválenie',
        vacOffWhy: 'Z podkladov zmizla. Rovnako sa nepočíta Evina zamietnutá dovolenka 24. – 31. 12. — účtovník dostáva len schválené neprítomnosti.',
        extraWhy: 'Shiftella len upozorní, v náhľade aj v súbore (stĺpec „Poznámky“). Export prebehne normálne; ako ďalej, rozhodnete vy s účtovníkom.',
        extraOffTitle: 'Späť na {hours} h za rok',
        extraOffWhy: 'Stále pod 300 h, ale od 90 % limitu (270 h) Shiftella upozorňuje, že sa limit blíži.',
        pnSaved: 'Osobné číslo uložené: {name} → {number}',
        pnSavedWhy: 'Money S3 podľa neho spáruje človeka s jeho kartou v Mzdách. Najviac 10 znakov, v organizácii jedinečné. Ukladá sa k profilu, hneď ako pole opustíte.',
        pnCleared: 'Osobné číslo zmazané: {name}',
        pnClearedWhy: 'V Exceli a CSV zostane, do súboru pre Money S3 sa však nedostane.',
        pnTakenWhy: 'Číslo sa neuložilo a pole sa vrátilo na pôvodnú hodnotu.',
        excelWhy: 'Zošit má dva hárky: „{sheet1}“ s jedným riadkom na človeka (tabuľka vyššie, hore s vysvetlivkou výpočtu) a „{sheet2}“ so všetkými neprítomnosťami a ich dátumami:',
        csvWhy: 'Rovnaká tabuľka ako prvý hárok Excelu. Oddelená bodkočiarkou a s desatinnou čiarkou, aby ju český Excel hneď otvoril:',
        moneyWhy:
            'XML pre Money S3 (import dát z dochádzkového systému): odpracované dni a hodiny, odpracované sviatky, príplatkové hodiny (sviatok, So/Ne, noc) a neprítomnosti s kódmi Money. Ľudí páruje podľa osobného čísla. Nadčas je len odhad, preto je v súbore len ako poznámka na potvrdenie:',
        moneyNoneWhy: 'Nikto nemá osobné číslo, takže by súbor bol prázdny — aplikácia ho nevytvorí. Vyplňte čísla nižšie.',
        noDownload: 'V ukážke sa nič nesťahuje.',
    },
    uk: {
        sample: 'Приклад: {org} · Karlín · грудень 2026, свята 24–26 грудня.',
        absences: 'Відсутності в грудні',
        pending: 'Очікує',
        approveJakub: 'Погодити відпустку Jakub 28–31 грудня',
        approveHint: 'До даних для зарплати потрапляють лише погоджені відсутності.',
        klaraExtra: 'Klára візьме ще 19, 20 і 27 грудня',
        klaraHint: 'DPP (договір про виконання роботи): не більше 300 годин на рік в одного роботодавця.',
        files: 'Файл для бухгалтера',
        preview: 'Що отримає бухгалтер (попередній перегляд)',
        previewHint: 'Один рядок на людину; таблиця гортається вбік.',
        openHint: '{names}: незавершена зміна не входить у години — спершу виправте її в Табелях.',
        ownNumber: 'Свій власний номер може змінити лише головний адміністратор.',
        vacOnTitle: 'Відпустку враховано: Jakub Marek',
        vacOnWhy: 'Погоджена відсутність тепер у стовпці «{kind}»: {hours} год (4 робочі дні по 8 год). Поки вона чекала погодження, у даних її не було.',
        vacOffTitle: 'Відпустка знову чекає погодження',
        vacOffWhy: 'Її прибрано з даних. Так само не рахується відхилена відпустка Eva 24–31 грудня — бухгалтер отримує лише погоджені відсутності.',
        extraWhy: 'Shiftella лише попереджає — у перегляді та у файлі (стовпець «Примітки»). Експорт відбудеться як завжди; що робити далі, вирішуєте ви з бухгалтером.',
        extraOffTitle: 'Знову {hours} год за рік',
        extraOffWhy: 'Усе ще менше 300 год, але від 90 % ліміту (270 год) Shiftella попереджає, що ліміт близько.',
        pnSaved: 'Табельний номер збережено: {name} → {number}',
        pnSavedWhy: 'За ним Money S3 пов’язує людину з її карткою в модулі зарплати. Не більше 10 символів, унікальний в організації. Зберігається в профілі, щойно ви вийдете з поля.',
        pnCleared: 'Табельний номер видалено: {name}',
        pnClearedWhy: 'В Excel і CSV людина лишиться, але до файлу для Money S3 не потрапить.',
        pnTakenWhy: 'Номер не збережено, у полі знову попереднє значення.',
        excelWhy: 'Книга має два аркуші: «{sheet1}» з одним рядком на людину (таблиця вище, зверху пояснення розрахунку) і «{sheet2}» з усіма відсутностями та їхніми датами:',
        csvWhy: 'Та сама таблиця, що й перший аркуш Excel. Розділена крапкою з комою, з десятковою комою — так, як її відкриває чеський Excel:',
        moneyWhy:
            'XML для Money S3 (імпорт даних обліку робочого часу): відпрацьовані дні й години, відпрацьовані свята, години з доплатами (свято, сб/нд, ніч) і відсутності з кодами Money. Людей пов’язує за табельним номером. Понаднормові — лише оцінка, тож у файлі вони тільки коментарем для перевірки:',
        moneyNoneWhy: 'Ні в кого немає табельного номера, тож файл був би порожній — застосунок його не створить. Заповніть номери нижче.',
        noDownload: 'У прикладі нічого не завантажується.',
    },
};

type Result = { at: 'files' | 'numbers' | 'month'; tone: Tone; title: string; why?: string; extra?: ReactNode };

export default function PayrollExportPlayground() {
    const { language, t } = usePreferences();
    const c = COPY[language];
    const [numbers, setNumbers] = useState<Record<PersonId, string>>(START_NUMBERS);
    const [drafts, setDrafts] = useState<Partial<Record<PersonId, string>>>({});
    const [jakubApproved, setJakubApproved] = useState(false);
    const [klaraExtra, setKlaraExtra] = useState(false);
    const [result, setResult] = useState<Result | null>(null);

    const fmt = (n: number) => n.toLocaleString(INTL_LOCALE[language], { maximumFractionDigits: 2 });
    const timeOff = useMemo(() => ABSENCES(jakubApproved), [jakubApproved]);

    // The dialog's report: drafts count right away, like in the app.
    const report = useMemo(
        () =>
            buildPayrollReport({
                month: MONTH,
                people: PEOPLE.map((id) => ({ id, name: NAMES[id], personalNumber: (drafts[id] ?? numbers[id]).trim() || null })),
                shifts: klaraExtra ? [...SHIFTS, ...KLARA_EXTRA] : SHIFTS,
                timeOff,
                holidays: HOLIDAYS,
                contracts: CONTRACTS,
                weeklyHours: (id) => WEEKLY[id as PersonId] ?? 40,
            }),
        [drafts, numbers, klaraExtra, timeOff],
    );
    const table = summaryTable(report, t, false, fmt);

    // Checks before sending (PayrollChecks in the app).
    const day = (isoDay: string) => {
        const [y, m, d] = isoDay.split('-').map(Number);
        return new Date(y, m - 1, d).toLocaleDateString(INTL_LOCALE[language], { day: 'numeric', month: 'numeric' });
    };
    const flagged = report.rows
        .map((r) => {
            const notes = rowNotes(r, t, fmt, day);
            if (r.overtimeHours) notes.unshift(t('payroll.flagOvertime', { hours: fmt(r.overtimeHours) }));
            return { r, notes };
        })
        .filter((x) => x.notes.length > 0);
    const worked = report.rows.reduce((a, r) => a + r.workedHours, 0);
    const agreements = report.rows.filter((r) => r.contractType !== 'hpp').length;
    const open = report.rows.filter((r) => r.openShifts > 0).map((r) => r.name);

    // ---- interactions --------------------------------------------------------
    const toggleVacation = (on: boolean) => {
        setJakubApproved(on);
        if (!on) return setResult({ at: 'month', tone: 'info', title: c.vacOffTitle, why: c.vacOffWhy });
        setResult({ at: 'month', tone: 'ok', title: c.vacOnTitle, why: fill(c.vacOnWhy, { kind: t(KIND_KEYS.vacation), hours: fmt(32) }) });
    };

    const toggleExtra = (on: boolean) => {
        setKlaraExtra(on);
        const next = buildPayrollReport({
            month: MONTH,
            people: [{ id: 'klara', name: NAMES.klara }],
            shifts: on ? [...SHIFTS, ...KLARA_EXTRA] : SHIFTS,
            timeOff: [],
            holidays: HOLIDAYS,
            contracts: CONTRACTS,
        }).rows[0];
        if (on) return setResult({ at: 'month', tone: 'warn', title: rowNotes(next, t, fmt)[0] ?? '', why: c.extraWhy });
        setResult({ at: 'month', tone: 'warn', title: fill(c.extraOffTitle, { hours: fmt(next.ytdHours ?? 0) }), why: `${rowNotes(next, t, fmt)[0] ?? ''}. ${c.extraOffWhy}` });
    };

    // Saved when the field loses focus (or Enter), like the app.
    const commit = (id: PersonId) => {
        const value = drafts[id];
        if (value === undefined) return;
        const drop = () =>
            setDrafts((d) => {
                const next = { ...d };
                delete next[id];
                return next;
            });
        const v = value.trim();
        if (v === numbers[id]) return drop();
        // set_member_personal_number: unique per organization.
        if (v && PEOPLE.some((p) => p !== id && numbers[p] === v)) {
            drop();
            return setResult({ at: 'numbers', tone: 'error', title: t('payroll.numberTaken', { number: v }), why: c.pnTakenWhy });
        }
        setNumbers((n) => ({ ...n, [id]: v }));
        drop();
        setResult(v ? { at: 'numbers', tone: 'ok', title: fill(c.pnSaved, { name: NAMES[id], number: v }), why: c.pnSavedWhy } : { at: 'numbers', tone: 'info', title: fill(c.pnCleared, { name: NAMES[id] }), why: c.pnClearedWhy });
    };

    const fileName = (ext: string) => `${`${t('payroll.fileStem')}_${MONTH}`.replace(/[^\w-]+/g, '_')}${ext}`;
    const pre = (text: string) => (
        <pre className="emerald-scrollbar mt-1.5 max-h-56 overflow-auto rounded-lg bg-white/70 p-2 font-mono text-caption font-normal normal-case tracking-normal whitespace-pre text-ink ring-1 ring-ink/5 dark:bg-black/30 dark:text-slate-200 dark:ring-white/6">
            {text}
        </pre>
    );

    const run = (format: PayrollFormat) => {
        if (format === 'excel') {
            const a = absenceTable(report, t);
            return setResult({
                at: 'files',
                tone: 'ok',
                title: `${t('payroll.excel')}: ${fileName('.xlsx')}`,
                why: `${fill(c.excelWhy, { sheet1: t('payroll.sheetSummary'), sheet2: t('payroll.sheetAbsences') })}`,
                extra: (
                    <>
                        <SheetTable header={a.header} rows={a.rows} fmt={fmt} label={t('payroll.sheetAbsences')} />
                        <p className="text-caption text-ink-soft dark:text-slate-400">{c.noDownload}</p>
                    </>
                ),
            });
        }
        if (format === 'csv') {
            const czech = language !== 'en';
            return setResult({
                at: 'files',
                tone: 'ok',
                title: `${t('payroll.csv')}: ${fileName('.csv')}`,
                why: c.csvWhy,
                extra: (
                    <>
                        {pre(payrollCsv(report, t, false, czech).replace(/^\uFEFF/, ''))}
                        <p className="text-caption text-ink-soft dark:text-slate-400">{c.noDownload}</p>
                    </>
                ),
            });
        }
        const { xml, missing } = buildMoneyS3Xml(report);
        const names = missing.map((r) => r.name).join(', ');
        if (missing.length === report.rows.length) return setResult({ at: 'files', tone: 'error', title: t('payroll.missingNumbers', { names }), why: c.moneyNoneWhy });
        setResult({
            at: 'files',
            tone: missing.length ? 'warn' : 'ok',
            title: missing.length ? t('payroll.missingNumbers', { names }) : `${t('payroll.money')}: ${fileName('_MoneyS3.xml')}`,
            why: c.moneyWhy,
            extra: (
                <>
                    {pre(xml)}
                    <p className="text-caption text-ink-soft dark:text-slate-400">{c.noDownload}</p>
                </>
            ),
        });
    };

    const outcome = (at: Result['at']) =>
        result?.at === at && (
            <Outcome tone={result.tone} title={result.title} why={result.why}>
                {result.extra}
            </Outcome>
        );

    const status = (s: Status) =>
        s === 'approved'
            ? { label: t('timeoff.approved'), cls: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300' }
            : s === 'declined'
              ? { label: t('timeoff.declined'), cls: 'bg-rose-500/12 text-rose-700 dark:text-rose-300' }
              : { label: c.pending, cls: 'bg-amber-500/12 text-amber-700 dark:text-amber-300' };

    return (
        <div className="space-y-3">
            <p className="text-caption text-ink-soft dark:text-slate-400">{fill(c.sample, { org: ORG[language] })}</p>
            <div className="grid gap-3 @2xl:grid-cols-2">
                {/* THE DIALOG: files, checks, personal numbers */}
                <Panel title={`${t('payroll.title')} · ${t('payroll.subtitle', { month: MONTH })}`}>
                    <p className="text-meta font-semibold text-ink dark:text-white">{c.files}</p>
                    <div className="grid gap-2">
                        <Action icon={FileXlsIcon} onClick={() => run('excel')}>
                            {t('payroll.excel')}
                        </Action>
                        <div className="grid grid-cols-1 gap-2 @xs:grid-cols-2">
                            <Action quiet icon={FileCsvIcon} onClick={() => run('csv')}>
                                {t('payroll.csv')}
                            </Action>
                            <Action quiet icon={FileCodeIcon} onClick={() => run('money')}>
                                {t('payroll.money')}
                            </Action>
                        </div>
                    </div>
                    <p className="text-caption text-pretty text-ink-soft dark:text-slate-400">{t('payroll.pohodaHint')}</p>
                    {outcome('files')}

                    {/* Checks before sending */}
                    <div className="space-y-2 border-t border-ink/5 pt-2.5 dark:border-white/6">
                        <div>
                            <p className="text-meta font-semibold text-ink dark:text-white">{t('payroll.checks')}</p>
                            <p className="text-caption text-ink-soft dark:text-slate-400">
                                {t('payroll.checksSummary', { people: report.rows.length, hours: fmt(Math.round(worked * 100) / 100), agreements })}
                            </p>
                        </div>
                        {flagged.length === 0 ? (
                            <p className="text-caption text-ink-soft dark:text-slate-400">{t('payroll.checksNone')}</p>
                        ) : (
                            <ul className="space-y-1.5 rounded-xl bg-amber-500/10 px-3 py-2.5 ring-1 ring-amber-500/25">
                                {flagged.map(({ r, notes }) => (
                                    <li key={r.personId} className="flex items-start gap-2">
                                        <WarningIcon weight="bold" aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-amber-600 dark:text-amber-300" />
                                        <div className="min-w-0">
                                            <p className="text-meta text-ink dark:text-white">
                                                <span className="font-semibold">{r.name}</span>{' '}
                                                <span className="rounded-full bg-amber-500/12 px-1.5 text-caption font-semibold text-amber-700 dark:text-amber-300">
                                                    {t(`contract.short.${r.contractType}`)}
                                                </span>
                                            </p>
                                            <p className="text-caption text-pretty text-amber-800 dark:text-amber-200">{notes.join(' · ')}</p>
                                        </div>
                                    </li>
                                ))}
                            </ul>
                        )}
                        <p className="text-caption text-pretty text-ink-soft dark:text-slate-400">{t('payroll.noteOvertime')}</p>
                    </div>

                    {/* Personal numbers */}
                    <div className="space-y-1.5 border-t border-ink/5 pt-2.5 dark:border-white/6">
                        <div>
                            <p className="text-meta font-semibold text-ink dark:text-white">{t('payroll.personalNumbers')}</p>
                            <p className="text-caption text-pretty text-ink-soft dark:text-slate-400">{t('payroll.moneyHint')}</p>
                        </div>
                        <ul className="divide-y divide-ink/5 dark:divide-white/6">
                            {PEOPLE.map((id) => (
                                <li key={id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-1.5">
                                    <label htmlFor={`pg-pn-${id}`} className="min-w-0 flex-1 basis-32 text-meta text-ink dark:text-slate-200">
                                        {NAMES[id]}
                                        {id === VIEWER && <span className="block text-caption text-ink-soft dark:text-slate-400">{c.ownNumber}</span>}
                                    </label>
                                    {id === VIEWER ? (
                                        <span className="w-24 text-right text-meta text-ink-soft tabular-nums dark:text-slate-400">{numbers[id] || '—'}</span>
                                    ) : (
                                        <input
                                            id={`pg-pn-${id}`}
                                            value={drafts[id] ?? numbers[id]}
                                            maxLength={10}
                                            autoComplete="off"
                                            placeholder="—"
                                            onChange={(e) => setDrafts((d) => ({ ...d, [id]: e.target.value }))}
                                            onBlur={() => commit(id)}
                                            onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                                            className="h-9 w-24 rounded-xl border border-ink/10 bg-white/70 px-2.5 text-right text-meta text-ink tabular-nums outline-none placeholder:text-ink-soft/70 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 dark:border-white/10 dark:bg-white/5 dark:text-white"
                                        />
                                    )}
                                </li>
                            ))}
                        </ul>
                        {outcome('numbers')}
                    </div>
                </Panel>

                {/* THE MONTH: absences + what-ifs */}
                <Panel title={c.absences}>
                    <ul className="space-y-1.5">
                        {timeOff.map((a) => {
                            const s = status(a.status);
                            return (
                                <li
                                    key={`${a.user_id}-${a.starts_on}`}
                                    className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg bg-white/70 px-2.5 py-1.5 ring-1 ring-ink/5 dark:bg-white/5 dark:ring-white/6"
                                >
                                    <span className="min-w-0 flex-1 basis-40">
                                        <span className="block text-meta font-semibold text-ink dark:text-white">{NAMES[a.user_id as PersonId]}</span>
                                        <span className="block text-caption text-ink-soft tabular-nums dark:text-slate-400">
                                            {t(KIND_KEYS[a.kind])} · {fmtRange(a.starts_on, a.ends_on, language)} · {fmt(Number(a.hours ?? 0))} h
                                        </span>
                                    </span>
                                    <span className={`rounded-full px-2 py-0.5 text-caption font-semibold ${s.cls}`}>{s.label}</span>
                                </li>
                            );
                        })}
                    </ul>
                    <Switch label={c.approveJakub} hint={c.approveHint} on={jakubApproved} onChange={toggleVacation} />
                    <Switch
                        label={c.klaraExtra}
                        hint={c.klaraHint}
                        on={klaraExtra}
                        onChange={toggleExtra}
                    />
                    {outcome('month')}
                </Panel>
            </div>

            {/* PREVIEW: sheet 1 as the accountant opens it */}
            <Panel title={c.preview}>
                <p className="text-caption text-ink-soft dark:text-slate-400">{c.previewHint}</p>
                <SheetTable header={table.header} rows={table.rows} total={table.total} fmt={fmt} label={t('payroll.sheetSummary')} />
                <p className="text-caption text-pretty text-ink-soft dark:text-slate-400">{t('payroll.legend')}</p>
                {open.length > 0 && <p className="text-caption text-pretty text-amber-700 dark:text-amber-300">{fill(c.openHint, { names: open.join(', ') })}</p>}
            </Panel>
        </div>
    );
}

/** A sheet of the export as a small scrollable table (names never break). */
function SheetTable({ header, rows, total, fmt, label }: { header: string[]; rows: (string | number)[][]; total?: (string | number)[]; fmt: (n: number) => string; label: string }) {
    const cell = (v: string | number) => (typeof v === 'number' ? fmt(v) : v);
    return (
        <div className="emerald-scrollbar overflow-x-auto rounded-xl bg-white/70 ring-1 ring-ink/5 dark:bg-white/3 dark:ring-white/6">
            <table aria-label={label} className="w-max min-w-full border-collapse text-left text-caption">
                <thead>
                    <tr className="border-b border-ink/5 text-micro text-ink-soft dark:border-white/6 dark:text-slate-400">
                        {header.map((h, i) => (
                            <th
                                key={i}
                                scope="col"
                                className={`max-w-40 px-2 py-1.5 align-bottom font-semibold ${i === 1 ? 'sticky left-0 z-10 bg-white/95 backdrop-blur-sm dark:bg-slate-900/95' : ''}`}
                            >
                                {h}
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody className="divide-y divide-ink/5 dark:divide-white/6">
                    {rows.map((r, ri) => (
                        <tr key={ri}>
                            {r.map((v, i) => (
                                <td
                                    key={i}
                                    className={`px-2 py-1.5 align-top tabular-nums ${typeof v === 'number' ? 'text-right' : ''} ${
                                        i === 1
                                            ? 'sticky left-0 z-10 bg-white/95 font-semibold whitespace-nowrap text-ink backdrop-blur-sm dark:bg-slate-900/95 dark:text-white'
                                            : 'text-ink dark:text-slate-200'
                                    } ${typeof v === 'string' && v.length > 24 ? 'min-w-48' : 'whitespace-nowrap'}`}
                                >
                                    {cell(v)}
                                </td>
                            ))}
                        </tr>
                    ))}
                </tbody>
                {total && (
                    <tfoot>
                        <tr className="border-t border-ink/10 font-semibold dark:border-white/10">
                            {total.map((v, i) => (
                                <td
                                    key={i}
                                    className={`px-2 py-1.5 whitespace-nowrap tabular-nums ${typeof v === 'number' ? 'text-right' : ''} ${
                                        i === 1 ? 'sticky left-0 z-10 bg-white/95 text-ink backdrop-blur-sm dark:bg-slate-900/95 dark:text-white' : 'text-ink dark:text-slate-200'
                                    }`}
                                >
                                    {cell(v)}
                                </td>
                            ))}
                        </tr>
                    </tfoot>
                )}
            </table>
        </div>
    );
}
