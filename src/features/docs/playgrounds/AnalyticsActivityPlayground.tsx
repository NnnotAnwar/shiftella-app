import { useMemo, useState, type ReactNode } from 'react';
import {
    CheckCircleIcon,
    ClockCounterClockwiseIcon,
    ClockIcon,
    CoinsIcon,
    MegaphoneIcon,
    PaperPlaneTiltIcon,
    PencilSimpleIcon,
    SignInIcon,
    SunHorizonIcon,
    SwapIcon,
    TimerIcon,
    UmbrellaIcon,
    WifiHighIcon,
    type Icon,
} from '@phosphor-icons/react';
import { INTL_LOCALE, type Language, type TranslationKey } from '@shared/i18n/translations';
import { usePreferences } from '@shared/preferences/PreferencesContext';
import { formatDateTime, monthShort } from '@shared/utils/date';
import { fmtHours } from '@features/shifts/shiftStats';
import { bucketDays, isoDow, locationShares, punctuality, topLate, topOvertime, variance } from '@features/analytics/analyticsLogic';
import type { Analytics, AnalyticsMember } from '@features/analytics/types';
import { HoursChart, PLANNED_SWATCH, WORKED_SWATCH } from '@features/analytics/components/HoursChart';
import { BarList } from '@features/analytics/components/BarList';
import { LatenessBar } from '@features/analytics/components/LatenessBar';
import { AUDIT_GROUPS, AUDIT_GROUP_KEYS, dedupeFanout, groupLabel, type AuditGroup } from '@features/timesheets/auditCatalog';
import { LOCATIONS, ORG, fill, type LocId } from './attendanceKit';
import { Choice, Outcome, Panel, Switch, type Tone } from './kit';

/**
 * --- PLAYGROUND: analytics and the activity log (article analytics-activity) ---
 * Two tabs, like the two menu items. Analytics: December 2026 for the sample
 * café, built from prepared shifts the way `org_analytics` builds it
 * (20261125200000_analytics_business_plan.sql: worked = timesheets, planned =
 * the published rota, lateness buckets 15 / 60 min, cost = worked × hourly
 * rate, only with permission to see wages), then shaped by the page's own
 * functions (analyticsLogic.ts) and drawn by its own chart components.
 * Activity log: sample entries filtered by person, group (auditCatalog.ts)
 * and order, fan-out rows folded by `dedupeFanout` like the real page.
 */

type PersonId = 'eva' | 'tomas' | 'klara' | 'jakub';
interface Person {
    id: PersonId;
    name: string;
    loc: LocId;
    /** ISO weekdays the person works (1 = Monday). */
    dows: number[];
    start: number;
    hours: number;
    /** Hourly rate in CZK; null = no wage set. */
    rate: number | null;
}
const PEOPLE: Person[] = [
    {
        id: 'eva',
        name: 'Eva Dvořáková',
        loc: 'karlin',
        dows: [1, 2, 3, 5],
        start: 7,
        hours: 8,
        rate: 190,
    },
    {
        id: 'tomas',
        name: 'Tomáš Král',
        loc: 'karlin',
        dows: [4, 5, 6, 7],
        start: 9,
        hours: 8,
        rate: 175,
    },
    {
        id: 'klara',
        name: 'Klára Horáková',
        loc: 'vinohrady',
        dows: [1, 3, 4, 6],
        start: 8,
        hours: 7.5,
        rate: 180,
    },
    {
        id: 'jakub',
        name: 'Jakub Marek',
        loc: 'vinohrady',
        dows: [2, 4, 6, 7],
        start: 11,
        hours: 6,
        rate: null,
    },
];
const nameOf = (id: PersonId) => PEOPLE.find((p) => p.id === id)!.name;

const FROM = '2026-12-01';
const TO = '2026-12-31';
const DAYS = Array.from({ length: 31 }, (_, i) => `2026-12-${String(i + 1).padStart(2, '0')}`);
/** Christmas Day: the café is closed, nothing planned. */
const CLOSED = new Set(['2026-12-25']);

/** Approved absences (no shift is planned on their days). */
const ABSENCES: {
    person: PersonId;
    kind: 'vacation' | 'sick';
    from: string;
    to: string;
    hours: number;
}[] = [
    {
        person: 'tomas',
        kind: 'sick',
        from: '2026-12-10',
        to: '2026-12-11',
        hours: 16,
    },
    {
        person: 'klara',
        kind: 'vacation',
        from: '2026-12-21',
        to: '2026-12-24',
        hours: 22.5,
    },
];
const absentOn = (person: PersonId, day: string) => ABSENCES.some((a) => a.person === person && a.from <= day && day <= a.to);

/** How the timesheet differs from the rota: minutes late, a missing clock-in, hours over / under. */
const TWEAKS: Record<string, { late?: number; noShow?: true; extra?: number }> = {
    'eva|2026-12-04': { extra: 0.5 },
    'eva|2026-12-11': { extra: 0.5 },
    'eva|2026-12-18': { extra: 1.5 },
    'eva|2026-12-23': { late: 15, extra: -0.25 },
    'tomas|2026-12-05': { late: 20, extra: -0.25 },
    'tomas|2026-12-12': { late: 70, extra: -1 },
    'tomas|2026-12-19': { late: 25, extra: -0.5 },
    'tomas|2026-12-27': { noShow: true },
    'klara|2026-12-09': { late: 5 },
    'klara|2026-12-30': { extra: 1 },
    'jakub|2026-12-20': { extra: 1 },
    'jakub|2026-12-31': { extra: 2 },
};

interface SampleShift {
    person: Person;
    day: string;
    planned: number;
    worked: number;
    /** Minutes after the planned start; null = never clocked in. */
    late: number | null;
}
const SHIFTS: SampleShift[] = PEOPLE.flatMap((person) =>
    DAYS.filter((day) => person.dows.includes(isoDow(day)) && !CLOSED.has(day) && !absentOn(person.id, day)).map((day) => {
        const tw = TWEAKS[`${person.id}|${day}`] ?? {};
        return {
            person,
            day,
            planned: person.hours,
            worked: tw.noShow ? 0 : person.hours + (tw.extra ?? 0),
            late: tw.noShow ? null : (tw.late ?? 0),
        };
    }),
);

const sum = (xs: number[]) => xs.reduce((s, x) => s + x, 0);
const round2 = (n: number) => Math.round(n * 100) / 100;
const lateBucket = (m: number | null) => (m === null ? 'no_show' : m >= 60 ? 'late_60' : m >= 15 ? 'late_15' : 'on_time');

/**
 * The `org_analytics` payload for the sample month (same rules as the SQL in
 * 20261125200000_analytics_business_plan.sql, without breaks or night shifts).
 */
function sampleAnalytics(loc: LocId | null, canCost: boolean): Analytics {
    const shifts = SHIFTS.filter((s) => !loc || s.person.loc === loc);
    // Absences count for the people the location filter covers (their roster).
    const scope = PEOPLE.filter((p) => !loc || p.loc === loc);
    const absences = ABSENCES.filter((a) => scope.some((p) => p.id === a.person));
    const costOf = (s: SampleShift) => (s.person.rate === null ? 0 : s.worked * s.person.rate);
    const late = (list: SampleShift[], b: string) => list.filter((s) => lateBucket(s.late) === b).length;
    const avgLate = (list: SampleShift[]) => {
        const mins = list.map((s) => s.late).filter((m): m is number => m !== null && m >= 15);
        return mins.length ? Math.round(sum(mins) / mins.length) : null;
    };
    const members: AnalyticsMember[] = scope.map((p) => {
        const own = shifts.filter((s) => s.person.id === p.id);
        return {
            user_id: p.id,
            name: p.name,
            worked: round2(sum(own.map((s) => s.worked))),
            planned: round2(sum(own.map((s) => s.planned))),
            absence_hours: sum(absences.filter((a) => a.person === p.id).map((a) => a.hours)),
            on_time: late(own, 'on_time'),
            late_15: late(own, 'late_15'),
            late_60: late(own, 'late_60'),
            no_show: late(own, 'no_show'),
            avg_late_min: avgLate(own),
            cost: canCost && p.rate !== null ? round2(sum(own.map((s) => s.worked)) * p.rate) : null,
        };
    });
    const kinds = [...new Set(absences.map((a) => a.kind))];
    return {
        from: FROM,
        to: TO,
        location_id: loc,
        can_cost: canCost,
        currency: 'CZK',
        totals: {
            worked: round2(sum(shifts.map((s) => s.worked))),
            planned: round2(sum(shifts.map((s) => s.planned))),
            absence_hours: sum(absences.map((a) => a.hours)),
            cost: canCost ? round2(sum(shifts.map(costOf))) : null,
            planned_cost: canCost ? round2(sum(shifts.map((s) => (s.person.rate === null ? 0 : s.planned * s.person.rate)))) : null,
            uncosted_hours: canCost ? round2(sum(shifts.filter((s) => s.person.rate === null).map((s) => s.worked))) : null,
        },
        days: DAYS.map((day) => {
            const on = shifts.filter((s) => s.day === day);
            return {
                day,
                worked: round2(sum(on.map((s) => s.worked))),
                planned: round2(sum(on.map((s) => s.planned))),
            };
        }),
        locations: LOCATIONS.filter((l) => !loc || l.id === loc).map((l) => {
            const at = shifts.filter((s) => s.person.loc === l.id);
            return {
                location_id: l.id,
                name: l.name,
                worked: round2(sum(at.map((s) => s.worked))),
                planned: round2(sum(at.map((s) => s.planned))),
                cost: canCost ? round2(sum(at.map(costOf))) : null,
            };
        }),
        members,
        absences: kinds.map((kind) => {
            const rows = absences.filter((a) => a.kind === kind);
            const days = sum(rows.map((a) => Math.round((Date.parse(a.to) - Date.parse(a.from)) / 86_400_000) + 1));
            return {
                kind,
                people: new Set(rows.map((a) => a.person)).size,
                days,
                hours: sum(rows.map((a) => a.hours)),
            };
        }),
        lateness: {
            on_time: late(shifts, 'on_time'),
            late_15: late(shifts, 'late_15'),
            late_60: late(shifts, 'late_60'),
            no_show: late(shifts, 'no_show'),
            avg_late_min: avgLate(shifts),
        },
        heatmap: [],
    };
}

// --- Activity log sample ---------------------------------------------------

type AuditAction =
    | 'schedule_published'
    | 'clock_in'
    | 'update'
    | 'timeoff_requested'
    | 'timeoff_approved'
    | 'swap_offered'
    | 'swap_approved'
    | 'wage_changed'
    | 'announcement_posted'
    | 'venue_check_on'
    | 'location_hours';

/** Label, icon and badge per action — the same as the activity log page (AuditLogPage.tsx). */
const ACTION: Record<AuditAction, { labelKey: TranslationKey; Icon: Icon; badge: string }> = {
    schedule_published: {
        labelKey: 'audit.actionSchedPublished',
        Icon: PaperPlaneTiltIcon,
        badge: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-400',
    },
    clock_in: {
        labelKey: 'audit.a.clock_in',
        Icon: SignInIcon,
        badge: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-400',
    },
    update: {
        labelKey: 'audit.actionEdited',
        Icon: PencilSimpleIcon,
        badge: 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-400',
    },
    timeoff_requested: {
        labelKey: 'audit.actionTimeoffRequested',
        Icon: SunHorizonIcon,
        badge: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-400',
    },
    timeoff_approved: {
        labelKey: 'audit.actionTimeoffApproved',
        Icon: CheckCircleIcon,
        badge: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-400',
    },
    swap_offered: {
        labelKey: 'audit.a.swap_offered',
        Icon: SwapIcon,
        badge: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-400',
    },
    swap_approved: {
        labelKey: 'audit.a.swap_approved',
        Icon: CheckCircleIcon,
        badge: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-400',
    },
    wage_changed: {
        labelKey: 'audit.a.wage_changed',
        Icon: CoinsIcon,
        badge: 'bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-400',
    },
    announcement_posted: {
        labelKey: 'audit.a.announcement_posted',
        Icon: MegaphoneIcon,
        badge: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-400',
    },
    venue_check_on: {
        labelKey: 'audit.a.venue_check_on',
        Icon: WifiHighIcon,
        badge: 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-400',
    },
    location_hours: {
        labelKey: 'audit.a.location_hours',
        Icon: ClockIcon,
        badge: 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-400',
    },
};

type Detail =
    | {
          kind: 'text';
          parts: ('shifts52' | 'pinned' | { day: string; time?: string } | { range: [string, string] } | { from: string } | { leave: 'vacation' } | string)[];
      }
    | {
          kind: 'diff';
          label?: 'hours';
          before: string;
          after: string;
          shiftDay?: string;
      };

interface Entry {
    id: string;
    action: AuditAction;
    created_at: string;
    actor_id: PersonId;
    /** Who the entry is about (the person filter matches this). */
    subject_id: PersonId | null;
    /** A place or a post the entry is about, instead of a person. */
    thing?: 'karlin' | 'vinohrady' | 'post';
    detail?: Detail;
}

/** Newest first. The time-off request is logged once per reviewer (fan-out), like the database does. */
const ENTRIES: Entry[] = [
    {
        id: 'e1',
        action: 'schedule_published',
        created_at: '2026-12-28T17:40:00',
        actor_id: 'jakub',
        subject_id: null,
        detail: {
            kind: 'text',
            parts: ['shifts52', { day: '2027-01-01' }, 'Karlín'],
        },
    },
    {
        id: 'e2',
        action: 'location_hours',
        created_at: '2026-12-20T16:45:00',
        actor_id: 'jakub',
        subject_id: null,
        thing: 'vinohrady',
        detail: {
            kind: 'diff',
            label: 'hours',
            before: '07:00–19:00',
            after: '08:00–20:00',
        },
    },
    {
        id: 'e3',
        action: 'clock_in',
        created_at: '2026-12-18T06:58:00',
        actor_id: 'eva',
        subject_id: 'eva',
        detail: { kind: 'text', parts: ['Karlín'] },
    },
    {
        id: 'e4',
        action: 'announcement_posted',
        created_at: '2026-12-17T08:30:00',
        actor_id: 'jakub',
        subject_id: null,
        thing: 'post',
        detail: { kind: 'text', parts: ['pinned'] },
    },
    {
        id: 'e5',
        action: 'wage_changed',
        created_at: '2026-12-16T14:00:00',
        actor_id: 'jakub',
        subject_id: 'tomas',
        detail: { kind: 'text', parts: [{ from: '2027-01-01' }] },
    },
    {
        id: 'e6',
        action: 'swap_approved',
        created_at: '2026-12-15T09:05:00',
        actor_id: 'jakub',
        subject_id: 'tomas',
        detail: {
            kind: 'text',
            parts: [{ day: '2026-12-30', time: '07:00–15:00' }],
        },
    },
    {
        id: 'e7',
        action: 'swap_offered',
        created_at: '2026-12-14T19:20:00',
        actor_id: 'eva',
        subject_id: 'eva',
        detail: {
            kind: 'text',
            parts: [{ day: '2026-12-30', time: '07:00–15:00' }],
        },
    },
    {
        id: 'e8',
        action: 'update',
        created_at: '2026-12-12T21:05:00',
        actor_id: 'jakub',
        subject_id: 'tomas',
        detail: {
            kind: 'diff',
            before: '10:10–23:59 · Karlín',
            after: '10:10–17:10 · Karlín',
            shiftDay: '2026-12-12',
        },
    },
    {
        id: 'e9',
        action: 'venue_check_on',
        created_at: '2026-12-08T11:00:00',
        actor_id: 'jakub',
        subject_id: null,
        thing: 'karlin',
    },
    {
        id: 'e10',
        action: 'timeoff_approved',
        created_at: '2026-12-02T12:30:00',
        actor_id: 'jakub',
        subject_id: 'klara',
        detail: {
            kind: 'text',
            parts: [{ leave: 'vacation' }, { range: ['2026-12-21', '2026-12-24'] }],
        },
    },
    {
        id: 'e11',
        action: 'timeoff_requested',
        created_at: '2026-12-02T10:15:00',
        actor_id: 'klara',
        subject_id: 'klara',
        detail: {
            kind: 'text',
            parts: [{ leave: 'vacation' }, { range: ['2026-12-21', '2026-12-24'] }],
        },
    },
    {
        id: 'e12',
        action: 'timeoff_requested',
        created_at: '2026-12-02T10:15:00',
        actor_id: 'klara',
        subject_id: 'klara',
        detail: {
            kind: 'text',
            parts: [{ leave: 'vacation' }, { range: ['2026-12-21', '2026-12-24'] }],
        },
    },
];

// --- Copy ------------------------------------------------------------------

type View = 'analytics' | 'activity';

interface Copy {
    show: string;
    sample: string;
    wages: string;
    wagesHint: string;
    post: string;
    who: string;
    what: string;
    order: string;
    out: {
        all: string;
        loc: string;
        allWhy: string;
        locWhy: string;
        costOn: string;
        costOnWhy: string;
        costNoRate: string;
        costOff: string;
        costOffWhy: string;
        person: string;
        personWhy: string;
        personJakub: string;
        group: string;
        groupWhy: string;
        requestsWhy: string;
        everything: string;
        everythingWhy: string;
        newest: string;
        oldest: string;
        orderWhy: string;
        none: string;
        noneWhy: string;
    };
}

const COPY: Record<Language, Copy> = {
    cs: {
        show: 'Zobrazit',
        sample: 'Ukázková data: prosinec 2026',
        wages: 'Vidí mzdy',
        wagesHint: 'Náklady se ukážou jen s oprávněním vidět mzdy.',
        post: 'Otevírací doba o Vánocích',
        who: 'Osoba',
        what: 'Akce',
        order: 'Řazení',
        out: {
            all: 'Všechny pobočky: odpracováno {worked} z {planned} plánovaných ({pct})',
            loc: '{loc}: odpracováno {worked} z {planned} plánovaných ({pct})',
            allWhy: 'Odpracované hodiny jsou z výkazů, plánované ze zveřejněného rozpisu. Pozdní příchod je od 15 minut po začátku směny.',
            locWhy: 'Počítají se jen směny na pobočce {loc}. Nepřítomnosti se počítají lidem, kteří tam pracují.',
            costOn: 'Mzdové náklady: {amount}',
            costOnWhy: 'Odpracované hodiny × hodinová sazba každého člověka.',
            costNoRate: 'Jakub Marek sazbu nemá, proto jsou jeho hodiny ({hours}) vedené bez mzdy.',
            costOff: 'Náklady jsou skryté',
            costOffWhy: 'Bez oprávnění vidět mzdy zmizí částky všude a karta poboček porovnává hodiny místo peněz.',
            person: 'Záznamy o osobě {name}: {n}',
            personWhy: 'Filtr osoby ukáže záznamy o ní (její směny, žádosti, mzdu), ne změny, které udělala ostatním.',
            personJakub: 'Jakub udělal většinu změn, ale skoro žádná není o něm, proto je seznam prázdný.',
            group: '{group} · záznamů: {n}',
            groupWhy: 'Skupina sdružuje související akce, aby se v protokolu dalo rychle hledat.',
            requestsWhy: 'Klářina žádost o dovolenou upozornila dva schvalovatele, ale v protokolu je jednou.',
            everything: 'Veškerá aktivita · záznamů: {n}',
            everythingWhy: 'Každá změna v organizaci: kdo ji udělal, kdy a čeho se týkala.',
            newest: 'Od nejnovějších',
            oldest: 'Od nejstarších',
            orderWhy: 'Řazení mění jen pořadí, záznamy zůstávají stejné.',
            none: 'Nic neodpovídá',
            noneWhy: 'Zkuste jinou osobu nebo jinou skupinu akcí.',
        },
    },
    en: {
        show: 'Show',
        sample: 'Sample data: December 2026',
        wages: 'Can see wages',
        wagesHint: 'Cost shows only with permission to see wages.',
        post: 'Christmas opening hours',
        who: 'Person',
        what: 'Action',
        order: 'Order',
        out: {
            all: 'All locations: {worked} worked of {planned} planned ({pct})',
            loc: '{loc}: {worked} worked of {planned} planned ({pct})',
            allWhy: 'Worked hours come from timesheets, planned hours from the published rota. Late means 15 minutes or more after the shift start.',
            locWhy: 'Only shifts at {loc} count. Absences count for the people who work there.',
            costOn: 'Labour cost: {amount}',
            costOnWhy: 'Worked hours × each person’s hourly rate.',
            costNoRate: 'Jakub Marek has no rate, so his hours ({hours}) are listed as without a wage.',
            costOff: 'Cost is hidden',
            costOffWhy: 'Without permission to see wages, amounts disappear everywhere and the locations card compares hours instead of money.',
            person: 'Entries about {name}: {n}',
            personWhy: 'The person filter shows entries about them (their shifts, requests, wage), not the changes they made for others.',
            personJakub: 'Jakub made most of the changes, but almost none are about him, so the list is empty.',
            group: '{group} · entries: {n}',
            groupWhy: 'A group gathers related actions so the log is quick to search.',
            requestsWhy: 'Klára’s time-off request notified two reviewers, but the log shows it once.',
            everything: 'All activity · entries: {n}',
            everythingWhy: 'Every change in the organization: who made it, when and what it was about.',
            newest: 'Newest first',
            oldest: 'Oldest first',
            orderWhy: 'The order changes only the sequence; the entries stay the same.',
            none: 'Nothing matches',
            noneWhy: 'Try another person or another group of actions.',
        },
    },
    sk: {
        show: 'Zobraziť',
        sample: 'Ukážkové dáta: december 2026',
        wages: 'Vidí mzdy',
        wagesHint: 'Náklady sa ukážu len s oprávnením vidieť mzdy.',
        post: 'Otváracie hodiny cez Vianoce',
        who: 'Osoba',
        what: 'Akcia',
        order: 'Radenie',
        out: {
            all: 'Všetky pobočky: odpracované {worked} z {planned} plánovaných ({pct})',
            loc: '{loc}: odpracované {worked} z {planned} plánovaných ({pct})',
            allWhy: 'Odpracované hodiny sú z výkazov, plánované zo zverejneného rozpisu. Neskorý príchod je od 15 minút po začiatku zmeny.',
            locWhy: 'Rátajú sa len zmeny na pobočke {loc}. Neprítomnosti sa rátajú ľuďom, ktorí tam pracujú.',
            costOn: 'Mzdové náklady: {amount}',
            costOnWhy: 'Odpracované hodiny × hodinová sadzba každého človeka.',
            costNoRate: 'Jakub Marek sadzbu nemá, preto sú jeho hodiny ({hours}) vedené bez mzdy.',
            costOff: 'Náklady sú skryté',
            costOffWhy: 'Bez oprávnenia vidieť mzdy zmiznú sumy všade a karta pobočiek porovnáva hodiny namiesto peňazí.',
            person: 'Záznamy o osobe {name}: {n}',
            personWhy: 'Filter osoby ukáže záznamy o nej (jej zmeny, žiadosti, mzdu), nie zmeny, ktoré urobila ostatným.',
            personJakub: 'Jakub urobil väčšinu zmien, ale takmer žiadna nie je o ňom, preto je zoznam prázdny.',
            group: '{group} · záznamov: {n}',
            groupWhy: 'Skupina združuje súvisiace akcie, aby sa v protokole dalo rýchlo hľadať.',
            requestsWhy: 'Klárina žiadosť o dovolenku upozornila dvoch schvaľovateľov, ale v protokole je raz.',
            everything: 'Všetka aktivita · záznamov: {n}',
            everythingWhy: 'Každá zmena v organizácii: kto ju urobil, kedy a čoho sa týkala.',
            newest: 'Od najnovších',
            oldest: 'Od najstarších',
            orderWhy: 'Radenie mení len poradie, záznamy zostávajú rovnaké.',
            none: 'Nič nezodpovedá',
            noneWhy: 'Skúste inú osobu alebo inú skupinu akcií.',
        },
    },
    uk: {
        show: 'Показати',
        sample: 'Зразкові дані: грудень 2026',
        wages: 'Бачить зарплати',
        wagesHint: 'Витрати видно лише з дозволом бачити зарплати.',
        post: 'Різдвяний графік роботи',
        who: 'Особа',
        what: 'Дія',
        order: 'Порядок',
        out: {
            all: 'Усі локації: відпрацьовано {worked} із {planned} запланованих ({pct})',
            loc: '{loc}: відпрацьовано {worked} із {planned} запланованих ({pct})',
            allWhy: 'Відпрацьовані години беруться з табелів, заплановані — з опублікованого графіка. Запізнення — це 15 хвилин і більше після початку зміни.',
            locWhy: 'Рахуються лише зміни в локації {loc}. Відсутності рахуються людям, які там працюють.',
            costOn: 'Витрати на оплату праці: {amount}',
            costOnWhy: 'Відпрацьовані години × погодинна ставка кожної людини.',
            costNoRate: 'Якуб Марек не має ставки, тож його години ({hours}) позначено як години без зарплати.',
            costOff: 'Витрати приховано',
            costOffWhy: 'Без дозволу бачити зарплати суми зникають скрізь, а картка локацій порівнює години замість грошей.',
            person: 'Записи щодо: {name} ({n})',
            personWhy: 'Фільтр особи показує записи про неї (її зміни, запити, зарплату), а не зміни, які вона зробила для інших.',
            personJakub: 'Якуб зробив більшість змін, але майже жодна не стосується його, тож список порожній.',
            group: '{group} · записів: {n}',
            groupWhy: 'Група об’єднує пов’язані дії, щоб у журналі було легко шукати.',
            requestsWhy: 'Запит Клари на відпустку отримали два погоджувачі, але в журналі він один раз.',
            everything: 'Уся активність · записів: {n}',
            everythingWhy: 'Кожна зміна в організації: хто її зробив, коли і чого вона стосувалася.',
            newest: 'Спочатку нові',
            oldest: 'Спочатку старі',
            orderWhy: 'Порядок змінює лише послідовність, записи ті самі.',
            none: 'Нічого не знайдено',
            noneWhy: 'Спробуйте іншу особу або іншу групу дій.',
        },
    },
};

const localeOf = (lang: Language) => INTL_LOCALE[lang];
const fmtMoney = (v: number, lang: Language) =>
    new Intl.NumberFormat(localeOf(lang), {
        style: 'currency',
        currency: 'CZK',
        maximumFractionDigits: 0,
    }).format(v);
const fmtPct = (v: number, lang: Language, signed = false) =>
    new Intl.NumberFormat(localeOf(lang), {
        style: 'percent',
        maximumFractionDigits: 0,
        signDisplay: signed ? 'exceptZero' : 'auto',
    }).format(v);
const fmtDayNum = (day: string, lang: Language) => {
    const [y, m, d] = day.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString(localeOf(lang), {
        day: 'numeric',
        month: 'numeric',
    });
};
/** "12 Dec" like the activity log (day + the app's short month). */
const dayMonth = (day: string) => {
    const d = new Date(`${day}T00:00`);
    return `${d.getDate()} ${monthShort(d)}`;
};

function Card({ title, hint, legend, children }: { title: string; hint?: string; legend?: ReactNode; children: ReactNode }) {
    return (
        <section aria-label={title} className="ring-ink/5 min-w-0 space-y-2 rounded-xl bg-white/70 p-2.5 ring-1 dark:bg-white/5 dark:ring-white/6">
            <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
                <div className="min-w-0">
                    <h3 className="text-heading text-ink dark:text-white">{title}</h3>
                    {hint && <p className="text-caption text-ink-soft dark:text-slate-400">{hint}</p>}
                </div>
                {legend}
            </div>
            {children}
        </section>
    );
}

function Tile({ icon: I, label, value, sub }: { icon: Icon; label: string; value: ReactNode; sub?: ReactNode }) {
    return (
        <div className="ring-ink/5 min-w-0 rounded-xl bg-white/70 p-2.5 ring-1 dark:bg-white/5 dark:ring-white/6">
            <p className="text-label text-ink-soft flex items-center gap-1.5 dark:text-slate-400">
                <I weight="bold" aria-hidden="true" className="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <span className="min-w-0 break-words">{label}</span>
            </p>
            <p className="text-metric text-ink mt-1 break-words dark:text-white">{value}</p>
            {sub && <p className="text-caption text-ink-soft mt-0.5 break-words dark:text-slate-400">{sub}</p>}
        </div>
    );
}

function Legend({ swatch, label }: { swatch: string; label: string }) {
    return (
        <span className="text-caption text-ink-soft inline-flex items-center gap-1.5 dark:text-slate-400">
            <span aria-hidden="true" className={`size-2.5 rounded-sm ${swatch}`} />
            {label}
        </span>
    );
}

export default function AnalyticsActivityPlayground() {
    const { language, t } = usePreferences();
    const [view, setView] = useState<View>('analytics');
    return (
        <div className="space-y-3">
            <Choice
                label={COPY[language].show}
                value={view}
                onChange={setView}
                options={[
                    { value: 'analytics', label: t('nav.analytics') },
                    { value: 'activity', label: t('nav.activity') },
                ]}
            />
            {view === 'analytics' ? <AnalyticsView /> : <ActivityView />}
        </div>
    );
}

// --- Analytics -------------------------------------------------------------

function AnalyticsView() {
    const { language, t } = usePreferences();
    const c = COPY[language];
    const [loc, setLoc] = useState<LocId | 'all'>('all');
    const [canCost, setCanCost] = useState(true);
    const [result, setResult] = useState<{
        tone: Tone;
        title: string;
        why: string;
    } | null>(null);

    const data = useMemo(() => sampleAnalytics(loc === 'all' ? null : loc, canCost), [loc, canCost]);
    const { totals } = data;
    const hours = bucketDays(data.days);
    const punct = punctuality(data.lateness);
    const varPct = variance(totals.worked, totals.planned);
    const late = topLate(data.members);
    const overtime = topOvertime(data.members);
    const shares = locationShares(data.locations, data.can_cost);
    const money = (v: number) => fmtMoney(v, language);
    const locLabel = (id: LocId | 'all') => (id === 'all' ? t('analytics.allLocations') : LOCATIONS.find((l) => l.id === id)!.name);

    const pickLoc = (next: LocId | 'all') => {
        setLoc(next);
        const d = sampleAnalytics(next === 'all' ? null : next, canCost);
        const v = variance(d.totals.worked, d.totals.planned) ?? 0;
        const vars = {
            loc: locLabel(next),
            worked: fmtHours(d.totals.worked),
            planned: fmtHours(d.totals.planned),
            pct: fmtPct(v, language, true),
        };
        setResult({
            tone: 'info',
            title: fill(next === 'all' ? c.out.all : c.out.loc, vars),
            why: next === 'all' ? c.out.allWhy : fill(c.out.locWhy, vars),
        });
    };
    const pickCost = (on: boolean) => {
        setCanCost(on);
        const d = sampleAnalytics(loc === 'all' ? null : loc, on);
        if (!on)
            return setResult({
                tone: 'info',
                title: c.out.costOff,
                why: c.out.costOffWhy,
            });
        const why = d.totals.uncosted_hours ? c.out.costOnWhy + ' ' + fill(c.out.costNoRate, { hours: fmtHours(d.totals.uncosted_hours) }) : c.out.costOnWhy;
        setResult({
            tone: 'ok',
            title: fill(c.out.costOn, { amount: money(d.totals.cost ?? 0) }),
            why,
        });
    };

    return (
        <Panel title={`${t('analytics.title')} · ${ORG[language]} · ${c.sample}`}>
            <div className="grid gap-2.5 @md:grid-cols-[1fr_auto] @md:items-start">
                <Choice
                    label={t('analytics.locationLabel')}
                    value={loc}
                    onChange={pickLoc}
                    options={[{ value: 'all' as const, label: t('analytics.allLocations') }, ...LOCATIONS.map((l) => ({ value: l.id, label: l.name }))]}
                />
                <div className="@md:w-56">
                    <Switch label={c.wages} hint={c.wagesHint} on={canCost} onChange={pickCost} />
                </div>
            </div>
            {result && <Outcome tone={result.tone} title={result.title} why={result.why} />}

            <div className="grid grid-cols-2 gap-2 @2xl:grid-cols-4">
                <Tile
                    icon={ClockIcon}
                    label={t('analytics.worked')}
                    value={fmtHours(totals.worked)}
                    sub={`${t('analytics.ofPlan', { planned: fmtHours(totals.planned) })}${varPct !== null ? ` · ${fmtPct(varPct, language, true)}` : ''}`}
                />
                <Tile
                    icon={CoinsIcon}
                    label={t('analytics.labourCost')}
                    value={data.can_cost && totals.cost !== null ? money(totals.cost) : '—'}
                    sub={
                        !data.can_cost
                            ? t('analytics.costHidden')
                            : totals.uncosted_hours
                              ? t('analytics.uncosted', {
                                    hours: fmtHours(totals.uncosted_hours),
                                })
                              : t('analytics.plannedCost', {
                                    amount: money(totals.planned_cost ?? 0),
                                })
                    }
                />
                <Tile icon={UmbrellaIcon} label={t('analytics.absenceHours')} value={fmtHours(totals.absence_hours)} sub={t('analytics.absenceSub', { n: data.absences.length })} />
                <Tile
                    icon={TimerIcon}
                    label={t('analytics.punctuality')}
                    value={
                        punct.onTimeShare === null
                            ? '—'
                            : t('analytics.onTimeShare', {
                                  pct: fmtPct(punct.onTimeShare, language),
                              })
                    }
                    sub={punct.checked ? t('analytics.shiftsChecked', { n: punct.checked }) : t('analytics.noTimedShifts')}
                />
            </div>

            <Card
                title={t('analytics.hoursChart')}
                hint={hours.unit === 'day' ? t('analytics.perDay') : t('analytics.perWeek')}
                legend={
                    <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <Legend swatch={PLANNED_SWATCH} label={t('analytics.planned')} />
                        <Legend swatch={WORKED_SWATCH} label={t('analytics.worked')} />
                    </span>
                }
            >
                <HoursChart buckets={hours.buckets} label={(b) => fmtDayNum(b.key, language)} />
            </Card>

            <div className="grid gap-2 @2xl:grid-cols-2">
                <Card
                    title={t('analytics.lateness')}
                    hint={data.lateness.avg_late_min !== null ? t('analytics.avgLate', { n: data.lateness.avg_late_min }) : t('analytics.lateHint')}
                >
                    <LatenessBar lateness={data.lateness} />
                    {late.length > 0 ? (
                        <div>
                            <p className="text-label text-ink-soft mb-1 dark:text-slate-400">{t('analytics.mostLate')}</p>
                            <ul className="divide-ink/5 divide-y dark:divide-white/6">
                                {late.map((m) => (
                                    <li key={m.user_id} className="text-small flex flex-wrap items-center gap-x-2 py-1.5">
                                        <span className="text-ink min-w-0 flex-1 dark:text-slate-200">{m.name}</span>
                                        <span className="text-ink-soft tabular-nums dark:text-slate-400">
                                            {[
                                                m.late ? `${m.late}× ${t('analytics.colLate').toLowerCase()}` : '',
                                                m.noShow ? `${m.noShow}× ${t('analytics.noShow').toLowerCase()}` : '',
                                            ]
                                                .filter(Boolean)
                                                .join(' · ')}
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    ) : (
                        <p className="text-small text-ink-soft dark:text-slate-400">{t('analytics.noLate')}</p>
                    )}
                </Card>

                <Card title={data.can_cost ? t('analytics.costByLocation') : t('analytics.hoursByLocation')}>
                    <BarList
                        ariaLabel={data.can_cost ? t('analytics.costByLocation') : t('analytics.hoursByLocation')}
                        rows={shares.map((l) => ({
                            key: l.location_id ?? 'none',
                            label: l.name ?? t('analytics.noLocation'),
                            sub: `${fmtPct(l.share, language)} · ${fmtHours(l.worked)} / ${fmtHours(l.planned)}`,
                            value: data.can_cost ? (l.cost ?? 0) : l.worked,
                            // Narrow frame: the share moves to the second line so the bar keeps its room.
                            display: data.can_cost ? money(l.cost ?? 0) : fmtHours(l.worked),
                        }))}
                    />
                </Card>

                <Card title={t('analytics.absenceByType')} hint={t('analytics.absenceHint')}>
                    {data.absences.length === 0 ? (
                        <p className="text-small text-ink-soft dark:text-slate-400">{t('analytics.noAbsences')}</p>
                    ) : (
                        <BarList
                            ariaLabel={t('analytics.absenceByType')}
                            rows={data.absences.map((a) => ({
                                key: a.kind,
                                label: t(`timeoff.${a.kind}` as TranslationKey),
                                sub: `${a.days} ${t('analytics.colDays').toLowerCase()}`,
                                value: a.hours,
                                display: fmtHours(a.hours),
                            }))}
                        />
                    )}
                </Card>

                <Card title={t('analytics.overtime')} hint={t('analytics.overtimeHint')}>
                    {overtime.length === 0 ? (
                        <p className="text-small text-ink-soft dark:text-slate-400">{t('analytics.noOvertime')}</p>
                    ) : (
                        <ul className="divide-ink/5 divide-y dark:divide-white/6">
                            {overtime.map((o) => (
                                <li key={o.user_id} className="text-small flex flex-wrap items-center gap-x-2 py-1.5">
                                    <span className="text-ink min-w-0 flex-1 dark:text-slate-200">{o.name}</span>
                                    <span className="text-ink-soft tabular-nums dark:text-slate-400">
                                        {fmtHours(o.worked)} / {fmtHours(o.planned)} · <span className="text-ink font-semibold dark:text-white">+{fmtHours(o.over)}</span>
                                    </span>
                                </li>
                            ))}
                        </ul>
                    )}
                </Card>
            </div>
        </Panel>
    );
}

// --- Activity log ----------------------------------------------------------

function DetailLine({ detail }: { detail: Detail }) {
    const { t } = usePreferences();
    if (detail.kind === 'diff') {
        const pre = detail.shiftDay ? `${dayMonth(detail.shiftDay)} · ` : '';
        return (
            <div className="text-caption flex flex-wrap items-baseline gap-x-1.5 tabular-nums">
                {detail.label && <span className="text-ink-soft dark:text-slate-400">{t('audit.field.hours')}:</span>}
                <span className="text-ink-soft line-through dark:text-slate-500">{pre + detail.before}</span>
                <span aria-hidden="true" className="text-ink-soft dark:text-slate-500">
                    →
                </span>
                <span className="text-ink dark:text-slate-200">{pre + detail.after}</span>
            </div>
        );
    }
    const parts = detail.parts.map((p) => {
        if (p === 'shifts52') return `52 ${t('schedule.shiftsCount')}`;
        if (p === 'pinned') return t('audit.pinned');
        if (typeof p === 'string') return p;
        if ('leave' in p) return t(`timeoff.${p.leave}`);
        if ('range' in p) return `${dayMonth(p.range[0])} – ${dayMonth(p.range[1])}`;
        if ('from' in p) return t('audit.fromDate', { date: dayMonth(p.from) });
        return p.time ? `${dayMonth(p.day)} · ${p.time}` : dayMonth(p.day);
    });
    return <p className="text-caption text-ink tabular-nums dark:text-slate-200">{parts.join(' · ')}</p>;
}

function ActivityView() {
    const { language, t } = usePreferences();
    const c = COPY[language];
    const [person, setPerson] = useState<PersonId | 'all'>('all');
    const [group, setGroup] = useState<AuditGroup | 'all'>('all');
    const [sort, setSort] = useState<'desc' | 'asc'>('desc');
    const [result, setResult] = useState<{
        tone: Tone;
        title: string;
        why: string;
    } | null>(null);

    const listFor = (p: PersonId | 'all', g: AuditGroup | 'all', s: 'desc' | 'asc') => {
        const rows = ENTRIES.filter((e) => (p === 'all' || e.subject_id === p) && (g === 'all' || (AUDIT_GROUPS[g] as readonly string[]).includes(e.action))).sort((a, b) =>
            s === 'desc' ? b.created_at.localeCompare(a.created_at) : a.created_at.localeCompare(b.created_at),
        );
        return dedupeFanout(rows);
    };
    const entries = listFor(person, group, sort);

    const explain = (p: PersonId | 'all', g: AuditGroup | 'all', s: 'desc' | 'asc', changed: 'person' | 'group' | 'sort') => {
        const n = listFor(p, g, s).length;
        if (n === 0) {
            return setResult({
                tone: 'warn',
                title: c.out.none,
                why: p === 'jakub' ? c.out.personJakub : c.out.noneWhy,
            });
        }
        if (changed === 'sort')
            return setResult({
                tone: 'info',
                title: s === 'desc' ? c.out.newest : c.out.oldest,
                why: c.out.orderWhy,
            });
        if (changed === 'person' && p !== 'all') {
            return setResult({
                tone: 'info',
                title: fill(c.out.person, { n, name: nameOf(p) }),
                why: c.out.personWhy,
            });
        }
        if (g !== 'all') {
            return setResult({
                tone: 'info',
                title: fill(c.out.group, { n, group: t(groupLabel(g)) }),
                why: g === 'requests' ? c.out.requestsWhy : c.out.groupWhy,
            });
        }
        setResult({
            tone: 'info',
            title: fill(c.out.everything, { n }),
            why: c.out.everythingWhy,
        });
    };

    const target = (e: Entry) => (e.subject_id ? nameOf(e.subject_id) : e.thing === 'post' ? c.post : e.thing ? LOCATIONS.find((l) => l.id === e.thing)!.name : null);

    return (
        <Panel title={`${t('nav.activity')} · ${ORG[language]}`}>
            <Choice
                label={c.who}
                value={person}
                onChange={(p) => {
                    setPerson(p);
                    explain(p, group, sort, 'person');
                }}
                options={[{ value: 'all' as const, label: t('audit.allEmployees') }, ...PEOPLE.map((p) => ({ value: p.id, label: p.name }))]}
            />
            <Choice
                label={c.what}
                value={group}
                onChange={(g) => {
                    setGroup(g);
                    explain(person, g, sort, 'group');
                }}
                options={[
                    { value: 'all' as const, label: t('audit.allActions') },
                    ...AUDIT_GROUP_KEYS.map((g) => ({
                        value: g,
                        label: t(groupLabel(g)),
                    })),
                ]}
            />
            <Choice
                label={c.order}
                value={sort}
                onChange={(s) => {
                    setSort(s);
                    explain(person, group, s, 'sort');
                }}
                options={[
                    { value: 'desc', label: t('audit.newest') },
                    { value: 'asc', label: t('audit.oldest') },
                ]}
            />
            {result && <Outcome tone={result.tone} title={result.title} why={result.why} />}

            <div className="border-ink/5 space-y-2 border-t pt-2.5 dark:border-white/6">
                <p className="text-label text-ink-soft flex items-center gap-1.5 dark:text-slate-400">
                    <ClockCounterClockwiseIcon weight="bold" aria-hidden="true" className="size-3.5 text-emerald-600 dark:text-emerald-400" />
                    {t(group === 'all' ? 'audit.everything' : groupLabel(group))}
                </p>
                {entries.length === 0 ? (
                    <p className="text-label text-ink-soft py-6 text-center dark:text-slate-400">{t(group === 'all' ? 'audit.empty' : 'audit.noMatch')}</p>
                ) : (
                    <ul className="space-y-1.5">
                        {entries.map((e) => {
                            const meta = ACTION[e.action];
                            const about = target(e);
                            return (
                                <li key={e.id} className="ring-ink/5 flex gap-2.5 rounded-xl bg-white/70 p-2.5 ring-1 dark:bg-white/5 dark:ring-white/6">
                                    <span className={`grid size-8 shrink-0 place-items-center rounded-lg ${meta.badge}`}>
                                        <meta.Icon weight="bold" aria-hidden="true" className="size-4" />
                                    </span>
                                    <div className="min-w-0 flex-1 space-y-0.5">
                                        <p className="text-meta text-ink dark:text-white">
                                            <span className="font-semibold">
                                                {t(meta.labelKey)}
                                                {about ? ' · ' : ''}
                                            </span>
                                            {about && <span className="font-semibold text-emerald-700 dark:text-emerald-300">{about}</span>}
                                        </p>
                                        <p className="text-caption text-ink-soft dark:text-slate-400">
                                            {t('audit.by')} <span className="font-semibold">{nameOf(e.actor_id)}</span> · {formatDateTime(e.created_at)}
                                        </p>
                                        {e.detail && <DetailLine detail={e.detail} />}
                                    </div>
                                </li>
                            );
                        })}
                    </ul>
                )}
            </div>
        </Panel>
    );
}
