import { useState } from 'react';
import {
    CaretLeftIcon,
    CaretRightIcon,
    CheckCircleIcon,
    CircleIcon,
    DownloadSimpleIcon,
    FileCsvIcon,
    FilePdfIcon,
    FileXlsIcon,
    NotePencilIcon,
    PencilSimpleIcon,
    PlusIcon,
    UsersThreeIcon,
    WifiSlashIcon,
} from '@phosphor-icons/react';
import type { Language } from '@shared/i18n/translations';
import { usePreferences } from '@shared/preferences/PreferencesContext';
import { formatClock, formatDateTime, monthLong, monthShort, weekdayShort } from '@shared/utils/date';
import { MAX_SHIFT_HOURS } from '@shared/labourLaw';
import { fmtDuration, fmtHours, shiftBreakHours, shiftGrossHours, shiftHours } from '@features/shifts/shiftStats';
import { buildShiftDates } from '@features/timesheets/shiftTimes';
import { Action, FOCUS, Outcome, Panel, type Tone } from './kit';
import { MIN, at, fill, iso } from './attendanceKit';
import { NAMES, type PersonId } from './scheduleKit';
import { TimeField } from './rotaKit';

/**
 * --- PLAYGROUND: check and correct timesheets (article timesheets) ---
 * The Timesheets page for December 2026 at Karlín, seen by Jakub Marek
 * (Admin): the member list, one person's month with gross / break / net per
 * shift and the totals, the pencil / "Add" editor and the Activity Log entries
 * every correction writes. Numbers come from the app's own shiftStats (30 min
 * off per started 6 h; an unfinished shift counts up to "now"), the editor's
 * overnight rule from shiftTimes.ts. Server rules mirrored from SQL:
 *   - only people ranked below you can be corrected (_authorize_shift_admin,
 *     20260624120000; canEditTimesheetOf in the app);
 *   - a person's shifts may not overlap (tstzrange '[)', an open shift runs to
 *     infinity — 20260625120000_shift_overlap_guard.sql);
 *   - every admin create / update writes an audit row with the old and new
 *     times (shift_audit_log, 20260624120000).
 * The app's editor has no "reason" field and no approve / lock step — the PDF
 * carries signature lines instead. Exports are described, never downloaded.
 * "Now" is Saturday 19 December 2026, 09:30.
 */

const NOW = at(2026, 12, 19, 9, 30);
const VIEWER: PersonId = 'jakub';
const PEOPLE: PersonId[] = ['eva', 'tomas', 'klara', 'jakub'];
const LOCATION = 'Karlín';

interface Row {
    id: string;
    user: PersonId;
    start: number;
    end: number | null;
    offSiteOut?: boolean;
    note?: boolean;
}

const pad = (n: number) => String(n).padStart(2, '0');
const row = (user: PersonId, d: number, from: string, to: string | null, extra: Partial<Row> = {}): Row => {
    const [fh, fm] = from.split(':').map(Number);
    const start = at(2026, 12, d, fh, fm);
    let end: number | null = null;
    if (to) {
        const [th, tm] = to.split(':').map(Number);
        end = at(2026, 12, d, th, tm);
    }
    return { id: `${user}-${d}`, user, start, end, ...extra };
};

const SHIFTS: Row[] = [
    ...[1, 2, 3, 7, 8, 9, 10, 14, 15, 16, 17].map((d) => row('eva', d, '07:00', '15:30')),
    row('eva', 12, '08:00', '14:00'),
    row('eva', 18, '07:00', null), // forgot to clock out
    ...[1, 2, 3, 7, 9, 17].map((d) => row('tomas', d, '14:00', '20:00')),
    row('tomas', 10, '14:00', '20:30'),
    row('tomas', 14, '14:00', '20:00', { offSiteOut: true }),
    row('tomas', 16, '07:48', '15:30', { note: true }), // started at 07:00, phone was flat
    ...[5, 6, 12, 13].map((d) => row('klara', d, '10:00', '16:00')),
    ...[14, 15, 16, 17, 18].map((d) => row('jakub', d, '07:00', '15:30')),
];

interface Snap {
    start: number;
    end: number | null;
}
interface Entry {
    id: number;
    action: 'create' | 'update';
    user: PersonId;
    before?: Snap;
    after: Snap;
    at: number;
}
const LOG_START: Entry[] = [{ id: 0, action: 'update', user: 'tomas', before: { start: at(2026, 12, 10, 14, 0), end: at(2026, 12, 10, 20, 0) }, after: { start: at(2026, 12, 10, 14, 0), end: at(2026, 12, 10, 20, 30) }, at: at(2026, 12, 11, 8, 12) }];

const span = (r: Snap) => ({ started_at: iso(r.start), ended_at: r.end === null ? null : iso(r.end) });
const dateOf = (ms: number) => {
    const d = new Date(ms);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
const hmOf = (ms: number) => {
    const d = new Date(ms);
    return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
/** The Activity Log's snapshot line ("18 Dec · 07:00–15:30 · Karlín"). */
const snapshot = (s: Snap) => {
    const d = new Date(s.start);
    return `${d.getDate()} ${monthShort(d)} · ${formatClock(iso(s.start))}–${formatClock(s.end === null ? null : iso(s.end))} · ${LOCATION}`;
};
const dayLabel = (ms: number) => {
    const d = new Date(ms);
    return `${weekdayShort(d)} ${d.getDate()} ${monthShort(d)}`;
};
const overlaps = (a: Snap, b: Snap) => a.start < (b.end ?? Infinity) && b.start < (a.end ?? Infinity);
const initials = (id: PersonId) =>
    NAMES[id]
        .split(' ')
        .map((w) => w[0])
        .join('');

type Format = 'pdf' | 'excel' | 'csv';
const FORMATS: { fmt: Format; label: string; Icon: typeof FilePdfIcon }[] = [
    { fmt: 'pdf', label: 'PDF', Icon: FilePdfIcon },
    { fmt: 'excel', label: 'Excel', Icon: FileXlsIcon },
    { fmt: 'csv', label: 'CSV', Icon: FileCsvIcon },
];

interface Copy {
    viewer: string;
    todo: string;
    tasks: Record<'eva' | 'tomas' | 'klara', string>;
    tomasNote: string;
    lockedTitle: string;
    lockedWhy: string;
    openEdit: string;
    location: string;
    savedEdit: string;
    savedAdd: string;
    savedWhy: string;
    closedLive: string;
    longWarn: string;
    overlapTitle: string;
    overlapWhy: string;
    logEmpty: string;
    exportTitle: string;
    pdfWhy: string;
    excelWhy: string;
    csvWhy: string;
    allWhy: string;
    openWarn: string;
    noDownload: string;
}

const COPY: Record<Language, Copy> = {
    cs: {
        viewer: 'Přihlášen: Jakub Marek ({role})',
        todo: 'Co je potřeba opravit',
        tasks: {
            eva: 'Eva v pátek 18. 12. zapomněla zaznamenat odchod. Odešla v 15:30.',
            tomas: 'Tomáš ve středu 16. 12. začal v 7:00, příchod ale zapsal až v 7:48.',
            klara: 'Klára ve čtvrtek 17. 12. pracovala 10:00–16:00, příchod vůbec nezapsala.',
        },
        tomasNote: 'Vybil se mi telefon, začal jsem v 7:00.',
        lockedTitle: 'Vlastní výkaz jen prohlížíte',
        lockedWhy: 'Upravovat můžete jen lidi pod svou rolí. Jakub je {role}, takže u sebe tužku ani „Přidat“ nevidí; jeho výkaz opraví někdo s vyšší rolí.',
        openEdit: 'Směna pořád běží, takže konec je zatím stejný jako začátek. Nastavte skutečný čas odchodu.',
        location: 'Místo',
        savedEdit: 'Směna upravena · {name}',
        savedAdd: 'Směna přidána · {name}',
        savedWhy: 'Čisté hodiny za prosinec: {before} → {after}. Změna se zapsala do sekce {log}: kdo ji udělal, kdy a jaký byl původní a nový čas.',
        closedLive: 'Řádek už neukazuje „{live}“ a hodiny se přestaly přičítat.',
        longWarn: 'Čistě přes 12 h: tak dlouhou směnu zákoník práce (§ 83) nedovoluje. Uložila se, jen zkontrolujte, že časy sedí.',
        overlapTitle: 'Neuloženo: směny se překrývají',
        overlapWhy: '{name} už má v tu dobu směnu {other}. Dvě překrývající se směny jednoho člověka aplikace nedovolí, aby se hodiny nepočítaly dvakrát. Upravte datum nebo časy.',
        logEmpty: 'Zatím žádné opravy.',
        exportTitle: '{fmt} · {who} · prosinec 2026',
        pdfWhy: 'Výkaz s každou směnou (datum, místo, začátek, konec, hrubý čas, přestávka, čistý čas), součty a dole místo pro „{sign}“ a „{approved}“ — k vytištění a podpisu.',
        excelWhy: 'Tabulka se stejnými sloupci a součty; hodiny jsou čísla, takže se s nimi dá dál počítat.',
        csvWhy: 'Tytéž řádky jako prostý text oddělený čárkami, pro import kamkoli.',
        allWhy: 'Jeden dokument za celý tým: každý, kdo má v prosinci směny, má svůj oddíl se součty, seřazeno podle jména.',
        openWarn: 'Pozor: nedokončená směna ({who}) by v souboru měla konec „…“ a hodiny počítané do teď. Nejdřív ji opravte.',
        noDownload: 'V ukázce se nic nestahuje.',
    },
    en: {
        viewer: 'Signed in: Jakub Marek ({role})',
        todo: 'What needs fixing',
        tasks: {
            eva: 'Eva forgot to clock out on Friday 18 Dec. She left at 15:30.',
            tomas: 'Tomáš started at 7:00 on Wednesday 16 Dec but only clocked in at 7:48.',
            klara: 'Klára worked 10:00–16:00 on Thursday 17 Dec and never clocked in.',
        },
        tomasNote: 'My phone was flat, I started at 7:00.',
        lockedTitle: 'You can only view your own timesheet',
        lockedWhy: 'You can only edit people below your own role. Jakub is {role}, so he sees no pencil or “Add” on his own; someone with a higher role corrects his timesheet.',
        openEdit: 'The shift is still running, so the end equals the start for now. Set the real time they left.',
        location: 'Location',
        savedEdit: 'Shift changed · {name}',
        savedAdd: 'Shift added · {name}',
        savedWhy: 'Net hours for December: {before} → {after}. The change is recorded in the {log}: who made it, when, and the old and new times.',
        closedLive: 'The row no longer says “{live}” and the hours stopped adding up.',
        longWarn: 'Over 12 h net: the Czech Labour Code (§ 83) doesn’t allow a shift that long. It’s saved — just check the times are right.',
        overlapTitle: 'Not saved: the shifts overlap',
        overlapWhy: '{name} already has a shift at that time ({other}). The app doesn’t allow two overlapping shifts for one person, so hours are never counted twice. Change the date or the times.',
        logEmpty: 'No corrections yet.',
        exportTitle: '{fmt} · {who} · December 2026',
        pdfWhy: 'A timesheet with every shift (date, location, start, end, gross, break, net), the totals and, at the bottom, lines for “{sign}” and “{approved}” — to print and sign.',
        excelWhy: 'A sheet with the same columns and totals; the hours are numbers, so you can keep calculating with them.',
        csvWhy: 'The same rows as plain comma-separated text, to import anywhere.',
        allWhy: 'One document for the whole team: everyone with shifts in December gets their own section with totals, sorted by name.',
        openWarn: 'Careful: the unfinished shift ({who}) would show “…” as its end in the file, with hours counted up to now. Fix it first.',
        noDownload: 'Nothing is downloaded in this sample.',
    },
    sk: {
        viewer: 'Prihlásený: Jakub Marek ({role})',
        todo: 'Čo treba opraviť',
        tasks: {
            eva: 'Eva v piatok 18. 12. zabudla zaznamenať odchod. Odišla o 15:30.',
            tomas: 'Tomáš v stredu 16. 12. začal o 7:00, príchod však zapísal až o 7:48.',
            klara: 'Klára vo štvrtok 17. 12. pracovala 10:00–16:00, príchod vôbec nezapísala.',
        },
        tomasNote: 'Vybil sa mi telefón, začal som o 7:00.',
        lockedTitle: 'Vlastný výkaz len prezeráte',
        lockedWhy: 'Upravovať môžete len ľudí pod svojou rolou. Jakub je {role}, takže pri sebe ceruzku ani „Pridať“ nevidí; jeho výkaz opraví niekto s vyššou rolou.',
        openEdit: 'Zmena stále beží, takže koniec je zatiaľ rovnaký ako začiatok. Nastavte skutočný čas odchodu.',
        location: 'Miesto',
        savedEdit: 'Zmena upravená · {name}',
        savedAdd: 'Zmena pridaná · {name}',
        savedWhy: 'Čisté hodiny za december: {before} → {after}. Zmena sa zapísala do sekcie {log}: kto ju urobil, kedy a aký bol pôvodný a nový čas.',
        closedLive: 'Riadok už neukazuje „{live}“ a hodiny sa prestali pripočítavať.',
        longWarn: 'Čisto cez 12 h: takú dlhú zmenu český zákonník práce (§ 83) nedovoľuje. Uložila sa, len skontrolujte, či časy sedia.',
        overlapTitle: 'Neuložené: zmeny sa prekrývajú',
        overlapWhy: '{name} už má v tom čase zmenu {other}. Dve prekrývajúce sa zmeny jedného človeka aplikácia nedovolí, aby sa hodiny nepočítali dvakrát. Upravte dátum alebo časy.',
        logEmpty: 'Zatiaľ žiadne opravy.',
        exportTitle: '{fmt} · {who} · december 2026',
        pdfWhy: 'Výkaz s každou zmenou (dátum, miesto, začiatok, koniec, hrubý čas, prestávka, čistý čas), súčty a dole miesto pre „{sign}“ a „{approved}“ — na vytlačenie a podpis.',
        excelWhy: 'Tabuľka s rovnakými stĺpcami a súčtami; hodiny sú čísla, takže sa s nimi dá ďalej počítať.',
        csvWhy: 'Tie isté riadky ako obyčajný text oddelený čiarkami, na import kamkoľvek.',
        allWhy: 'Jeden dokument za celý tím: každý, kto má v decembri zmeny, má svoj oddiel so súčtami, zoradené podľa mena.',
        openWarn: 'Pozor: nedokončená zmena ({who}) by v súbore mala koniec „…“ a hodiny počítané do teraz. Najprv ju opravte.',
        noDownload: 'V ukážke sa nič nesťahuje.',
    },
    uk: {
        viewer: 'Увійшов: Jakub Marek ({role})',
        todo: 'Що треба виправити',
        tasks: {
            eva: 'Eva в пʼятницю 18 грудня забула відмітити відхід. Вона пішла о 15:30.',
            tomas: 'Tomáš у середу 16 грудня почав о 7:00, але відмітив прихід лише о 7:48.',
            klara: 'Klára в четвер 17 грудня працювала 10:00–16:00, але прихід узагалі не відмітила.',
        },
        tomasNote: 'Розрядився телефон, я почав о 7:00.',
        lockedTitle: 'Власний табель ви лише переглядаєте',
        lockedWhy: 'Редагувати можна лише людей нижче за вашою роллю. Jakub — {role}, тож у себе він не бачить ні олівця, ні «Додати»; його табель виправить хтось із вищою роллю.',
        openEdit: 'Зміна ще триває, тож кінець поки збігається з початком. Вкажіть справжній час відходу.',
        location: 'Місце',
        savedEdit: 'Зміну виправлено · {name}',
        savedAdd: 'Зміну додано · {name}',
        savedWhy: 'Чисті години за грудень: {before} → {after}. Зміну записано в розділ «{log}»: хто її зробив, коли, а також попередній і новий час.',
        closedLive: 'Рядок більше не показує «{live}», і години перестали додаватися.',
        longWarn: 'Понад 12 год чистого часу: чеський Трудовий кодекс (§ 83) не дозволяє такої довгої зміни. Її збережено — просто перевірте, чи час правильний.',
        overlapTitle: 'Не збережено: зміни перетинаються',
        overlapWhy: '{name} вже має зміну в цей час ({other}). Застосунок не дозволяє двох змін однієї людини, що перетинаються, щоб години не рахувалися двічі. Змініть дату або час.',
        logEmpty: 'Поки що жодних виправлень.',
        exportTitle: '{fmt} · {who} · грудень 2026',
        pdfWhy: 'Табель з кожною зміною (дата, місце, початок, кінець, загальний час, перерва, чистий час), підсумками і внизу місцем для «{sign}» та «{approved}» — щоб роздрукувати й підписати.',
        excelWhy: 'Таблиця з тими самими стовпцями й підсумками; години — це числа, тож з ними можна рахувати далі.',
        csvWhy: 'Ті самі рядки як звичайний текст, розділений комами, — для імпорту будь-куди.',
        allWhy: 'Один документ на всю команду: кожен, хто має зміни в грудні, отримує свій розділ із підсумками, за абеткою.',
        openWarn: 'Увага: незавершена зміна ({who}) мала б у файлі кінець «…» і години, пораховані до зараз. Спершу виправте її.',
        noDownload: 'У прикладі нічого не завантажується.',
    },
};

interface Editing {
    id: string | null; // null = add
    date: string;
    start: string;
    end: string;
    wasOpen: boolean;
}

export default function TimesheetsPlayground() {
    const { language, t } = usePreferences();
    const c = COPY[language];
    const [rows, setRows] = useState<Row[]>(SHIFTS);
    const [log, setLog] = useState<Entry[]>(LOG_START);
    const [now, setNow] = useState(NOW);
    const [selected, setSelected] = useState<PersonId | null>(null);
    const [editing, setEditing] = useState<Editing | null>(null);
    const [exportOpen, setExportOpen] = useState(false);
    const [result, setResult] = useState<{ tone: Tone; title: string; why?: string } | null>(null);

    const role = (id: PersonId) => t(id === VIEWER ? 'roles.levelName.Admin' : 'roles.levelName.Employee');
    const canEdit = (id: PersonId) => id !== VIEWER; // Admin out-ranks Employees, never themself
    const month = monthLong(new Date(2026, 11, 1));
    const monthTitle = `${month.charAt(0).toUpperCase()}${month.slice(1)} 2026`;

    const net = (r: Snap) => shiftHours(span(r), now);
    const gross = (r: Snap) => shiftGrossHours(span(r), now);
    const brk = (r: Snap) => shiftBreakHours(span(r), now);
    const mine = (id: PersonId, list = rows) => list.filter((r) => r.user === id).sort((a, b) => b.start - a.start);
    const totalNet = (id: PersonId, list = rows) => mine(id, list).reduce((a, r) => a + net(r), 0);

    const shifts = selected ? mine(selected) : [];
    const totalGross = shifts.reduce((a, s) => a + gross(s), 0);
    const totalNetSel = shifts.reduce((a, s) => a + net(s), 0);
    const totals = { gross: totalGross, net: totalNetSel, brk: totalGross - totalNetSel, count: shifts.length, offSite: shifts.filter((s) => s.offSiteOut).length };

    const done = {
        eva: rows.some((r) => r.id === 'eva-18' && r.end !== null),
        tomas: rows.some((r) => r.id === 'tomas-16' && hmOf(r.start) === '07:00'),
        klara: rows.some((r) => r.user === 'klara' && dateOf(r.start) === '2026-12-17'),
    };

    const pick = (id: PersonId | null) => {
        setSelected(id);
        setEditing(null);
        setExportOpen(false);
        setResult(id === VIEWER ? { tone: 'info', title: c.lockedTitle, why: fill(c.lockedWhy, { role: role(VIEWER) }) } : null);
    };

    const openEdit = (r: Row) => {
        setExportOpen(false);
        setResult(null);
        // The app's editor: the shift's own day stays fixed; an open shift's end starts at its start.
        setEditing({ id: r.id, date: dateOf(r.start), start: hmOf(r.start), end: hmOf(r.end ?? r.start), wasOpen: r.end === null });
    };
    const openAdd = () => {
        setExportOpen(false);
        setResult(null);
        setEditing({ id: null, date: dateOf(NOW), start: '08:00', end: '16:00', wasOpen: false });
    };

    const save = () => {
        if (!editing || !selected) return;
        const { startDate, endDate } = buildShiftDates(editing.date, editing.start, editing.end);
        const next: Snap = { start: startDate.getTime(), end: endDate.getTime() };
        const clash = rows.find((r) => r.user === selected && r.id !== editing.id && overlaps(r, next));
        if (clash) {
            return setResult({ tone: 'error', title: c.overlapTitle, why: fill(c.overlapWhy, { name: NAMES[selected], other: snapshot(clash) }) });
        }
        const before = totalNet(selected);
        const old = editing.id ? rows.find((r) => r.id === editing.id)! : null;
        const updated: Row[] = old
            ? rows.map((r) => (r.id === old.id ? { ...r, ...next } : r))
            : [...rows, { id: `${selected}-new-${log.length}`, user: selected, ...next }];
        const stamp = now + 3 * MIN;
        setRows(updated);
        setNow(stamp);
        setLog((l) => [{ id: l.length, action: old ? 'update' : 'create', user: selected, before: old ? { start: old.start, end: old.end } : undefined, after: next, at: stamp }, ...l]);
        setEditing(null);
        const long = shiftHours(span(next), stamp) > MAX_SHIFT_HOURS;
        setResult({
            tone: long ? 'warn' : 'ok',
            title: fill(old ? c.savedEdit : c.savedAdd, { name: NAMES[selected] }),
            why: [
                fill(c.savedWhy, { before: fmtHours(before), after: fmtHours(totalNet(selected, updated)), log: t('nav.activity') }),
                editing.wasOpen ? fill(c.closedLive, { live: t('overview.live') }) : '',
                long ? c.longWarn : '',
            ]
                .filter(Boolean)
                .join(' '),
        });
    };

    const doExport = (fmt: Format) => {
        setExportOpen(false);
        const label = FORMATS.find((f) => f.fmt === fmt)!.label;
        const who = selected ? NAMES[selected] : t('ts.exportAll');
        const scope = selected ? rows.filter((r) => r.user === selected) : rows;
        const open = scope.filter((r) => r.end === null).map((r) => `${NAMES[r.user]}, ${dayLabel(r.start)}`);
        const what = !selected ? c.allWhy : fmt === 'pdf' ? fill(c.pdfWhy, { sign: t('export.employeeSignature'), approved: t('export.approvedBy') }) : fmt === 'excel' ? c.excelWhy : c.csvWhy;
        setResult({
            tone: open.length ? 'warn' : 'info',
            title: fill(c.exportTitle, { fmt: label, who }),
            why: [what, open.length ? fill(c.openWarn, { who: open.join('; ') }) : '', c.noDownload].filter(Boolean).join(' '),
        });
    };

    const exportButton = (
        <button
                type="button"
                onClick={() => setExportOpen((o) => !o)}
                aria-expanded={exportOpen}
                title={selected ? t('ts.exportThis') : t('ts.exportAll')}
                aria-label={selected ? t('ts.exportThis') : t('ts.exportAll')}
                className={`grid size-9 place-items-center rounded-xl bg-white/70 text-emerald-600 ring-1 ring-ink/10 hover:bg-emerald-500/10 dark:bg-white/5 dark:text-emerald-400 dark:ring-white/10 ${FOCUS}`}
            >
                {selected ? <DownloadSimpleIcon weight="bold" className="size-4" /> : <UsersThreeIcon weight="bold" className="size-4" />}
        </button>
    );

    return (
        <div className="space-y-3">
            {/* What the sample asks you to fix */}
            <Panel title={c.todo}>
                <ul className="space-y-1.5">
                    {(['eva', 'tomas', 'klara'] as const).map((id) => (
                        <li key={id} className="flex items-start gap-2 text-caption text-pretty text-ink dark:text-slate-200">
                            {done[id] ? (
                                <CheckCircleIcon weight="fill" aria-hidden="true" className="mt-px size-4 shrink-0 text-emerald-600 dark:text-emerald-300" />
                            ) : (
                                <CircleIcon aria-hidden="true" className="mt-px size-4 shrink-0 text-ink-soft dark:text-slate-400" />
                            )}
                            <span className={done[id] ? 'text-ink-soft line-through dark:text-slate-400' : ''}>{c.tasks[id]}</span>
                        </li>
                    ))}
                </ul>
            </Panel>

            {/* THE PAGE: Timesheets */}
            <Panel title={`${t('nav.timesheets')} · ${monthTitle}`}>
                <p className="text-caption text-ink-soft dark:text-slate-400">{fill(c.viewer, { role: role(VIEWER) })}</p>
                {!selected ? (
                    <>
                        <div className="flex items-center justify-between gap-2">
                            <p className="text-meta font-semibold text-ink dark:text-white">{t('admin.colEmployee')}</p>
                            {exportButton}
                        </div>
                        {exportOpen && <ExportPicker onPick={doExport} />}
                        <ul className="divide-y divide-ink/5 overflow-hidden rounded-xl bg-white/70 ring-1 ring-ink/5 dark:divide-white/6 dark:bg-white/4 dark:ring-white/6">
                            {PEOPLE.map((id) => {
                                const live = rows.some((r) => r.user === id && r.end === null);
                                return (
                                    <li key={id}>
                                        <button
                                            type="button"
                                            onClick={() => pick(id)}
                                            className={`flex w-full items-center gap-2.5 px-2.5 py-2 text-left hover:bg-emerald-500/8 ${FOCUS}`}
                                        >
                                            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-emerald-100 text-micro font-bold text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
                                                {initials(id)}
                                            </span>
                                            <span className="min-w-0 flex-1">
                                                <span className="block text-meta font-semibold text-ink dark:text-white">{NAMES[id]}</span>
                                                <span className="block text-caption text-ink-soft dark:text-slate-400">{role(id)}</span>
                                            </span>
                                            <span className="shrink-0 text-right">
                                                <span className="block text-meta font-bold text-emerald-700 tabular-nums dark:text-emerald-300">{fmtHours(totalNet(id))}</span>
                                                {live && <span className="block text-micro text-amber-600 dark:text-amber-400">{t('overview.live')}</span>}
                                            </span>
                                            <CaretRightIcon weight="bold" aria-hidden="true" className="size-4 shrink-0 text-ink-soft/60" />
                                        </button>
                                    </li>
                                );
                            })}
                        </ul>
                    </>
                ) : (
                    <>
                        {/* Selected member header */}
                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                onClick={() => pick(null)}
                                aria-label={t('ts.backToEmployees')}
                                title={t('ts.backToEmployees')}
                                className={`grid size-9 shrink-0 place-items-center rounded-xl text-ink-soft hover:bg-emerald-500/10 hover:text-emerald-700 dark:text-slate-400 ${FOCUS}`}
                            >
                                <CaretLeftIcon weight="bold" className="size-4" />
                            </button>
                            <span className="min-w-0 flex-1">
                                <span className="block text-body-strong text-ink dark:text-white">{NAMES[selected]}</span>
                                <span className="block text-caption text-ink-soft dark:text-slate-400">{role(selected)}</span>
                            </span>
                            {exportButton}
                        </div>
                        {exportOpen && <ExportPicker onPick={doExport} />}

                        {/* Summary stats */}
                        <div className="grid grid-cols-3 gap-2">
                            {[
                                { label: t('ts.netHours'), value: fmtHours(totals.net) },
                                { label: t('overview.shifts'), value: String(totals.count) },
                                { label: t('ts.breaks'), value: fmtHours(totals.brk) },
                            ].map((s) => (
                                <div key={s.label} className="min-w-0 rounded-xl bg-white/70 p-2.5 ring-1 ring-ink/5 dark:bg-white/5 dark:ring-white/6">
                                    <p className="text-eyebrow break-words text-ink-soft dark:text-slate-400">{s.label}</p>
                                    <p className="mt-1 truncate text-metric text-emerald-700 dark:text-emerald-300">{s.value}</p>
                                </div>
                            ))}
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="min-w-0 flex-1 basis-48 text-caption text-pretty text-ink-soft dark:text-slate-400">{t('ts.netExplainFull')}</p>
                            {canEdit(selected) && (
                                <Action icon={PlusIcon} onClick={openAdd}>
                                    {t('ts.addShift')}
                                </Action>
                            )}
                        </div>

                        {/* Editor (the app's modal, inline here) */}
                        {editing && (
                            <div className="space-y-2.5 rounded-xl bg-emerald-500/6 p-2.5 ring-1 ring-emerald-500/25">
                                <p className="text-meta font-semibold text-ink dark:text-white">
                                    {t(editing.id ? 'shiftEditor.editTitle' : 'shiftEditor.addTitle')} · <span className="font-normal text-ink-soft dark:text-slate-400">{NAMES[selected]}</span>
                                </p>
                                {editing.wasOpen && <p className="text-caption text-pretty text-amber-700 dark:text-amber-300">{c.openEdit}</p>}
                                <div className="grid grid-cols-2 gap-2">
                                    <label className="col-span-2 block space-y-1 @md:col-span-1">
                                        <span className="block text-caption text-ink-soft dark:text-slate-400">{t('overview.colDate')}</span>
                                        <input
                                            type="date"
                                            value={editing.date}
                                            min="2026-12-01"
                                            max="2026-12-31"
                                            disabled={!!editing.id}
                                            onChange={(e) => e.target.value && setEditing({ ...editing, date: e.target.value })}
                                            aria-label={t('shiftEditor.shiftDate')}
                                            className="h-9 w-full min-w-0 rounded-xl border border-ink/10 bg-white/70 px-2 text-meta text-ink tabular-nums outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 disabled:opacity-60 dark:border-white/10 dark:bg-white/5 dark:text-white"
                                        />
                                    </label>
                                    <div className="col-span-2 space-y-1 @md:col-span-1">
                                        <span className="block text-caption text-ink-soft dark:text-slate-400">{c.location}</span>
                                        <span className="flex h-9 items-center rounded-xl bg-ink/4 px-2.5 text-meta text-ink dark:bg-white/5 dark:text-white">{LOCATION}</span>
                                    </div>
                                    <label className="block space-y-1">
                                        <span className="block text-caption text-ink-soft dark:text-slate-400">{t('shiftEditor.start')}</span>
                                        <TimeField value={editing.start} onChange={(v) => setEditing({ ...editing, start: v })} label={t('shiftEditor.startTime')} />
                                    </label>
                                    <label className="block space-y-1">
                                        <span className="block text-caption text-ink-soft dark:text-slate-400">{t('shiftEditor.end')}</span>
                                        <TimeField value={editing.end} onChange={(v) => setEditing({ ...editing, end: v })} label={t('shiftEditor.endTime')} />
                                        {editing.end <= editing.start && <span className="block text-micro text-amber-600 dark:text-amber-400">{t('shiftEditor.overnight')}</span>}
                                    </label>
                                </div>
                                <div className="flex flex-wrap gap-2">
                                    <Action quiet onClick={() => setEditing(null)}>
                                        {t('common.cancel')}
                                    </Action>
                                    <Action onClick={save}>{editing.id ? t('shiftEditor.saveChanges') : t('shiftEditor.addTitle')}</Action>
                                </div>
                            </div>
                        )}

                        {/* The shift table */}
                        <div className="overflow-hidden rounded-xl bg-white/70 ring-1 ring-ink/5 dark:bg-white/4 dark:ring-white/6">
                            <table className="w-full table-fixed text-left">
                                <thead className="text-micro text-ink-soft dark:text-slate-400">
                                    <tr className="border-b border-ink/5 dark:border-white/6">
                                        <th scope="col" className="w-14 px-2 py-2 @md:w-20">
                                            {t('overview.colDate')}
                                        </th>
                                        <th scope="col" className="px-2 py-2">
                                            {t('overview.colLocationTime')}
                                        </th>
                                        <th scope="col" className="hidden w-18 px-2 py-2 text-right @md:table-cell">
                                            {t('overview.colGross')}
                                        </th>
                                        <th scope="col" className="hidden w-18 px-2 py-2 text-right @md:table-cell">
                                            {t('overview.colBreak')}
                                        </th>
                                        <th scope="col" className="w-16 px-2 py-2 text-right @md:w-18">
                                            {t('overview.colNet')}
                                        </th>
                                        {canEdit(selected) && (
                                            <th scope="col" className="w-11 px-1 py-2">
                                                <span className="sr-only">{t('shiftEditor.editTitle')}</span>
                                            </th>
                                        )}
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-ink/5 dark:divide-white/6">
                                    {shifts.map((s) => {
                                        const d = new Date(s.start);
                                        const live = s.end === null;
                                        const on = editing?.id === s.id;
                                        return (
                                            <tr key={s.id} className={on ? 'bg-emerald-500/10' : undefined}>
                                                <td className="px-2 py-1.5 align-top whitespace-nowrap">
                                                    <span className="block text-meta font-semibold text-ink dark:text-white">
                                                        {d.getDate()} {monthShort(d)}
                                                    </span>
                                                    <span className="block text-micro text-ink-soft dark:text-slate-400">{weekdayShort(d)}</span>
                                                </td>
                                                <td className="px-2 py-1.5 align-top">
                                                    <span className="block text-meta font-semibold text-ink dark:text-white">{LOCATION}</span>
                                                    <span className="block text-caption text-ink-soft tabular-nums dark:text-slate-400">
                                                        {formatClock(iso(s.start))} – {formatClock(s.end === null ? null : iso(s.end))}
                                                    </span>
                                                    <span className="block text-caption text-ink-soft tabular-nums @md:hidden dark:text-slate-400">
                                                        {t('overview.colGross')} {fmtDuration(gross(s))}
                                                        {brk(s) > 0 && <span className="text-amber-600 dark:text-amber-400"> · −{fmtDuration(brk(s))}</span>}
                                                    </span>
                                                    {s.offSiteOut && (
                                                        <span
                                                            title={t('venueNet.offSiteTooltip')}
                                                            className="mt-0.5 inline-flex max-w-full items-start gap-1 rounded-md bg-amber-500/12 px-1.5 py-px text-caption text-amber-700 dark:text-amber-300"
                                                        >
                                                            <WifiSlashIcon weight="bold" aria-hidden="true" className="mt-px size-3 shrink-0" />
                                                            <span className="break-words">{t('venueNet.offSiteOut')}</span>
                                                        </span>
                                                    )}
                                                    {s.note && (
                                                        <span className="mt-0.5 flex items-start gap-1 text-caption text-ink-soft dark:text-slate-400">
                                                            <NotePencilIcon weight="bold" aria-label={t('notes.noteLabel')} className="mt-px size-3 shrink-0" />
                                                            <span className="break-words">{c.tomasNote}</span>
                                                        </span>
                                                    )}
                                                </td>
                                                <td className="hidden px-2 py-1.5 text-right align-top text-caption font-bold whitespace-nowrap text-ink-soft tabular-nums @md:table-cell dark:text-slate-300">
                                                    {fmtDuration(gross(s))}
                                                </td>
                                                <td className="hidden px-2 py-1.5 text-right align-top text-caption font-bold whitespace-nowrap text-amber-600 tabular-nums @md:table-cell dark:text-amber-400">
                                                    {brk(s) > 0 ? `−${fmtDuration(brk(s))}` : '—'}
                                                </td>
                                                <td className="px-2 py-1.5 text-right align-top">
                                                    <span className={`block text-caption font-bold whitespace-nowrap tabular-nums ${live ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-700 dark:text-emerald-300'}`}>
                                                        {fmtDuration(net(s))}
                                                    </span>
                                                    {live && <span className="block text-micro text-amber-600 dark:text-amber-400">{t('overview.live')}</span>}
                                                </td>
                                                {canEdit(selected) && (
                                                    <td className="px-1 py-1 text-right align-top">
                                                        <button
                                                            type="button"
                                                            onClick={() => openEdit(s)}
                                                            aria-label={`${t('shiftEditor.editTitle')}: ${dayLabel(s.start)}`}
                                                            title={t('shiftEditor.editTitle')}
                                                            className={`grid size-9 place-items-center rounded-lg text-ink-soft hover:bg-emerald-500/10 hover:text-emerald-700 dark:text-slate-400 dark:hover:text-emerald-300 ${FOCUS}`}
                                                        >
                                                            <PencilSimpleIcon weight="bold" className="size-4" />
                                                        </button>
                                                    </td>
                                                )}
                                            </tr>
                                        );
                                    })}
                                </tbody>
                                <tfoot>
                                    <tr className="border-t border-ink/10 dark:border-white/10">
                                        <td className="px-2 py-2 text-micro text-ink-soft dark:text-slate-400">{t('overview.total')}</td>
                                        <td className="px-2 py-2">
                                            <span className="block text-caption text-ink-soft tabular-nums @md:hidden dark:text-slate-400">
                                                {fmtHours(totals.gross)} · −{fmtHours(totals.brk)}
                                            </span>
                                            {totals.offSite > 0 && (
                                                <span className="flex items-center gap-1 text-caption text-amber-700 dark:text-amber-300">
                                                    <WifiSlashIcon weight="bold" aria-hidden="true" className="size-3 shrink-0" />
                                                    {t('venueNet.offSiteCount', { n: totals.offSite })}
                                                </span>
                                            )}
                                        </td>
                                        <td className="hidden px-2 py-2 text-right text-caption font-bold whitespace-nowrap text-ink tabular-nums @md:table-cell dark:text-white">{fmtHours(totals.gross)}</td>
                                        <td className="hidden px-2 py-2 text-right text-caption font-bold whitespace-nowrap text-amber-600 tabular-nums @md:table-cell dark:text-amber-400">
                                            −{fmtHours(totals.brk)}
                                        </td>
                                        <td className="px-2 py-2 text-right text-caption font-bold whitespace-nowrap text-emerald-700 tabular-nums dark:text-emerald-300">{fmtHours(totals.net)}</td>
                                        {canEdit(selected) && <td />}
                                    </tr>
                                </tfoot>
                            </table>
                        </div>
                    </>
                )}
                {result && <Outcome tone={result.tone} title={result.title} why={result.why} />}
            </Panel>

            {/* THE ACTIVITY LOG */}
            <Panel title={t('nav.activity')}>
                {log.length === 0 ? (
                    <p className="text-caption text-ink-soft dark:text-slate-400">{c.logEmpty}</p>
                ) : (
                    <ul className="space-y-2">
                        {log.map((e) => (
                            <li key={e.id} className="flex gap-2.5 rounded-xl bg-white/70 p-2.5 ring-1 ring-ink/5 dark:bg-white/5 dark:ring-white/6">
                                <span
                                    className={`grid size-9 shrink-0 place-items-center rounded-xl ${
                                        e.action === 'create' ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-400' : 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-400'
                                    }`}
                                >
                                    {e.action === 'create' ? <PlusIcon weight="bold" aria-hidden="true" className="size-4" /> : <PencilSimpleIcon weight="bold" aria-hidden="true" className="size-4" />}
                                </span>
                                <div className="min-w-0 flex-1 space-y-0.5">
                                    <p className="text-meta text-ink dark:text-white">
                                        <span className="font-semibold">{t(e.action === 'create' ? 'audit.actionAdded' : 'audit.actionEdited')} ·</span> {NAMES[e.user]}
                                    </p>
                                    <p className="text-micro text-ink-soft dark:text-slate-400">
                                        {t('audit.by')} {NAMES[VIEWER]} · {formatDateTime(iso(e.at))}
                                    </p>
                                    {e.before ? (
                                        <p className="flex flex-wrap items-center gap-x-1.5 text-caption tabular-nums">
                                            <span className="text-ink-soft line-through dark:text-slate-400">{snapshot(e.before)}</span>
                                            <span aria-hidden="true" className="text-ink-soft dark:text-slate-500">
                                                →
                                            </span>
                                            <span className="text-ink dark:text-slate-200">{snapshot(e.after)}</span>
                                        </p>
                                    ) : (
                                        <p className="text-caption text-ink tabular-nums dark:text-slate-200">{snapshot(e.after)}</p>
                                    )}
                                </div>
                            </li>
                        ))}
                    </ul>
                )}
            </Panel>
        </div>
    );
}

/** The export menu: PDF / Excel / CSV. */
function ExportPicker({ onPick }: { onPick: (fmt: Format) => void }) {
    return (
        <div className="flex flex-wrap gap-1.5">
            {FORMATS.map(({ fmt, label, Icon }) => (
                <button
                    key={fmt}
                    type="button"
                    onClick={() => onPick(fmt)}
                    className={`inline-flex h-9 items-center gap-1.5 rounded-xl bg-white/70 px-3 text-meta font-semibold text-ink ring-1 ring-ink/10 hover:bg-emerald-500/10 dark:bg-white/5 dark:text-white dark:ring-white/10 ${FOCUS}`}
                >
                    <Icon weight="bold" aria-hidden="true" className="size-4 text-emerald-600 dark:text-emerald-400" />
                    {label}
                </button>
            ))}
        </div>
    );
}
