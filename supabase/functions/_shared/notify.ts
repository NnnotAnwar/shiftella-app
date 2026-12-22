// =============================================================================
// SHARED: notification events → localized messages (push + Telegram)
// -----------------------------------------------------------------------------
// Moved out of send-push unchanged so the Telegram sender renders exactly the
// same events and copy. `messagesFromWebhook` maps a Database Webhook row
// (shift_audit_log / name_change_requests / announcements) to recipients;
// `render` localizes one message for a recipient's language.
// =============================================================================

import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { pragueDate, pragueMidnight } from './prague.ts';
import { clockExtra, digestBodyExtra, docDateExtra, documentExpiringExtra, KIND_NOM_EXTRA, monthNameExtra, renderExtra } from './notify_sk_uk.ts';

export type PrefCategory = 'shifts' | 'account' | 'requests';
/** The languages server copy is written in (sk + uk live in notify_sk_uk.ts). */
export type Lang = 'en' | 'cs' | 'sk' | 'uk';
/** The two languages every message has; sk falls back to cs, uk to en. */
export type BaseLang = 'en' | 'cs';

/** A stored / client language code → the copy language (anything unknown → English). */
export function normalizeLang(code: string | null | undefined): Lang {
    const c = (code ?? '').toLowerCase();
    if (/^cs\b/.test(c)) return 'cs';
    if (/^sk\b/.test(c)) return 'sk';
    if (/^(uk|ua)\b/.test(c)) return 'uk';
    return 'en';
}

/** sk → cs, uk → en: the fallback for copy that exists in cs + en only. */
export function baseLang(lang: Lang): BaseLang {
    return lang === 'cs' || lang === 'sk' ? 'cs' : 'en';
}

const isExtra = (lang: Lang): lang is 'sk' | 'uk' => lang === 'sk' || lang === 'uk';

/**
 * A notification to deliver. `key` + `vars` are localized per recipient at send
 * time (the recipient's language lives on their notification_preferences row).
 * Direct invocations may instead pass a ready `title`/`body`.
 */
export interface PushMessage {
    userId: string;
    route?: string;
    category?: PrefCategory;
    // Localized form:
    key?: string;
    vars?: Record<string, string | number | undefined>;
    // Pre-rendered form (direct `{ userId, title, body }` invocations):
    title?: string;
    body?: string;
    // Telegram only (FCM ignores these):
    /** A new announcement, untruncated — Telegram's "announcements" switch gates it. */
    announcement?: { title: string; body: string };
    /** Offer "Confirm" for the recipient's published shifts starting in [from, to) (ISO). */
    confirm?: { from: string; to: string };
    /** Offer "Take it" for this open shift (open_shift_posted). */
    claim?: { id: string };
}

// --- Push string localization (mirrors the client's notif.* keys) -------------

const MONTHS: Record<BaseLang, string[]> = {
    en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
    // Nominative = accusative for months ("rozpis na leden").
    cs: ['leden', 'únor', 'březen', 'duben', 'květen', 'červen', 'červenec', 'srpen', 'září', 'říjen', 'listopad', 'prosinec'],
};

/** "2027-01-01" → "January" / "leden" ('' when unreadable). */
export function monthName(day: string, lang: Lang): string {
    if (isExtra(lang)) return monthNameExtra(day, lang);
    const m = /^\d{4}-(\d{2})/.exec(day);
    const i = m ? Number(m[1]) - 1 : -1;
    return MONTHS[lang][i] ?? '';
}

/** Czech plural pick: (1) one, (2–4) few, (else) many. */
function csPlural(n: number, one: string, few: string, many: string): string {
    if (n === 1) return one;
    if (n >= 2 && n <= 4) return few;
    return many;
}

/** Localized "N shifts". */
function shiftsCount(n: number, lang: BaseLang): string {
    return lang === 'cs' ? `${n} ${csPlural(n, 'směna', 'směny', 'směn')}` : `${n} shift${n === 1 ? '' : 's'}`;
}

// Absence types (mirror KIND_KEYS in src/features/schedule/timeOffShared.ts).
const KIND_ACC: Record<BaseLang, Record<string, string>> = {
    en: {
        vacation: 'vacation', sick: 'sick leave', other: 'leave', ocr: 'family care leave (OČR)', comp_time: 'time off in lieu',
        unpaid: 'unpaid leave', doctor: 'a doctor\'s visit', sick_day: 'a sick day', business_trip: 'a business trip',
        home_office: 'home office', parental: 'parental leave', obstacle: 'an employer-side obstacle',
    },
    cs: {
        vacation: 'dovolenou', sick: 'nemocenskou', other: 'volno', ocr: 'OČR', comp_time: 'náhradní volno',
        unpaid: 'neplacené volno', doctor: 'návštěvu lékaře', sick_day: 'sick day', business_trip: 'služební cestu',
        home_office: 'home office', parental: 'mateřskou / rodičovskou', obstacle: 'překážku na straně zaměstnavatele',
    },
};
const KIND_NOM: Record<BaseLang, Record<string, string>> = {
    en: {
        vacation: 'vacation', sick: 'sick leave', other: 'leave', ocr: 'family care leave (OČR)', comp_time: 'time off in lieu',
        unpaid: 'unpaid leave', doctor: 'doctor\'s visit', sick_day: 'sick day', business_trip: 'business trip',
        home_office: 'home office', parental: 'parental leave', obstacle: 'employer-side obstacle',
    },
    cs: {
        vacation: 'dovolená', sick: 'nemocenská', other: 'volno', ocr: 'OČR', comp_time: 'náhradní volno',
        unpaid: 'neplacené volno', doctor: 'lékař', sick_day: 'sick day', business_trip: 'služební cesta',
        home_office: 'home office', parental: 'mateřská / rodičovská', obstacle: 'překážka na straně zaměstnavatele',
    },
};

/** A leave kind in the nominative ("dovolená", "відпустка"); unknown → the generic word. */
export function leaveKindName(kind: string, lang: Lang): string {
    if (isExtra(lang)) return KIND_NOM_EXTRA[lang][kind] ?? KIND_NOM_EXTRA[lang].other;
    return KIND_NOM[lang][kind] ?? KIND_NOM[lang].other;
}

/** "8:00" / "08:00" — a time of day in Prague (the app's business time zone). */
export function pragueClock(iso: string, lang: Lang): string {
    if (isExtra(lang)) return clockExtra(iso, lang);
    try {
        return new Intl.DateTimeFormat(lang === 'cs' ? 'cs-CZ' : 'en-GB', {
            timeZone: 'Europe/Prague',
            hour: lang === 'cs' ? 'numeric' : '2-digit',
            minute: '2-digit',
            hourCycle: 'h23',
        }).format(new Date(iso));
    } catch {
        return '';
    }
}

/** "pá 25. 12. 9:00–15:00" / "Fri 25 Dec 09:00–15:00" in Prague; '' when unreadable. */
export function shiftWhen(start: string | undefined, end: string | undefined, lang: Lang): string {
    if (!start) return '';
    const d = new Date(start);
    if (Number.isNaN(d.getTime())) return '';
    const locale = { cs: 'cs-CZ', en: 'en-GB', sk: 'sk-SK', uk: 'uk-UA' }[lang];
    const day = new Intl.DateTimeFormat(locale, {
        timeZone: 'Europe/Prague',
        weekday: 'short',
        day: 'numeric',
        month: lang === 'en' ? 'short' : 'numeric',
    }).format(d).replace(/,/g, '');
    const times = end ? `${pragueClock(start, lang)}–${pragueClock(end, lang)}` : pragueClock(start, lang);
    return `${day} ${times}`;
}

/** "25. 12." / "25 Dec" / "25.12" — the Prague calendar day of an instant; '' when unreadable. */
export function shiftDay(iso: string | undefined, lang: Lang): string {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const locale = { cs: 'cs-CZ', en: 'en-GB', sk: 'sk-SK', uk: 'uk-UA' }[lang];
    return new Intl.DateTimeFormat(locale, {
        timeZone: 'Europe/Prague',
        day: 'numeric',
        month: lang === 'en' ? 'short' : 'numeric',
    }).format(d);
}

/**
 * Shift / swap messages carry the shift's start instant (`when_at`) and place
 * (`when_loc`); `when` ("25. 12. · Bar") is built here, at render time, in the
 * recipient's language and in Prague time (the server runs in UTC).
 */
function withWhen(v: Record<string, string | number | undefined>, lang: Lang): Record<string, string | number | undefined> {
    if (v.when_at === undefined && v.when_loc === undefined) return v;
    const when = [shiftDay(v.when_at ? String(v.when_at) : undefined, lang), v.when_loc ? String(v.when_loc) : ''].filter(Boolean).join(' · ');
    return { ...v, when };
}

/** The morning digest's body: "5 shifts · 4 people · 1 open shift · 2 requests waiting". */
export function digestBody(v: { shifts?: number; people?: number; open?: number; requests?: number }, lang: Lang): string {
    if (isExtra(lang)) return digestBodyExtra(v, lang);
    const cs = lang === 'cs';
    const n = (k: unknown) => Math.max(0, Number(k) || 0);
    const parts: string[] = [];
    const shifts = n(v.shifts);
    const people = n(v.people);
    const open = n(v.open);
    const req = n(v.requests);
    if (shifts > 0) {
        parts.push(shiftsCount(shifts, lang));
        parts.push(cs ? `${people} ${csPlural(people, 'člověk', 'lidé', 'lidí')}` : `${people} ${people === 1 ? 'person' : 'people'}`);
    } else {
        parts.push(cs ? 'dnes žádné směny' : 'no shifts today');
    }
    if (open > 0) parts.push(cs ? `${open} ${csPlural(open, 'volná směna', 'volné směny', 'volných směn')}` : `${open} open shift${open === 1 ? '' : 's'}`);
    if (req > 0) parts.push(cs ? `${req} ${csPlural(req, 'žádost čeká', 'žádosti čekají', 'žádostí čeká')}` : `${req} request${req === 1 ? '' : 's'} waiting`);
    return parts.join(' · ');
}

// Employee document types (mirror DOC_TYPES in src/features/documents/documentTypes.ts).
const DOC_TYPE: Record<BaseLang, Record<string, string>> = {
    en: {
        contract: 'Employment contract', agreement: 'DPP / DPČ agreement', health_card: 'Health certificate',
        food_card: 'Food handler card', safety_training: 'Safety training (BOZP)', other: 'Document',
    },
    cs: {
        contract: 'Pracovní smlouva', agreement: 'Dohoda DPP / DPČ', health_card: 'Zdravotní průkaz',
        food_card: 'Potravinářský průkaz', safety_training: 'Školení BOZP', other: 'Dokument',
    },
};

/** "3. 2. 2027" / "3 Feb 2027" from a date-only "2027-02-03". */
export function docDate(isoDay: string, lang: Lang): string {
    if (isExtra(lang)) return docDateExtra(isoDay, lang);
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDay);
    if (!m) return isoDay;
    const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
    if (lang === 'cs') return `${d}. ${mo}. ${y}`;
    return `${d} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][mo - 1]} ${y}`;
}

/** A document reminder: who it's about (empty = the recipient), what, until when, days left. */
export function documentExpiringCopy(
    v: { who?: string; type?: string; name?: string; date?: string; days?: number },
    lang: Lang,
): { title: string; body: string } {
    if (isExtra(lang)) return documentExpiringExtra(v, lang);
    const cs = lang === 'cs';
    const days = Number(v.days ?? 0);
    const type = String(v.type ?? 'other');
    // "Other" documents read better by their own name.
    const what = type === 'other' && v.name ? String(v.name) : (DOC_TYPE[lang][type] ?? DOC_TYPE[lang].other);
    const date = v.date ? docDate(String(v.date), lang) : '';
    const lead = v.who ? `${v.who} — ${what}` : what;
    if (days < 0)
        return cs
            ? { title: 'Dokument vypršel', body: `${lead}: platnost skončila ${date}.` }
            : { title: 'Document expired', body: `${lead}: expired on ${date}.` };
    if (days === 0)
        return cs
            ? { title: 'Dokument dnes vyprší', body: `${lead}: platí jen do dnes (${date}).` }
            : { title: 'Document expires today', body: `${lead}: valid only until today (${date}).` };
    const left = cs
        ? `${csPlural(days, 'zbývá', 'zbývají', 'zbývá')} ${days} ${csPlural(days, 'den', 'dny', 'dní')}`
        : `${days} day${days === 1 ? '' : 's'} left`;
    return cs
        ? { title: 'Dokument brzy vyprší', body: `${lead}: platí do ${date} (${left}).` }
        : { title: 'Document expiring soon', body: `${lead}: valid until ${date} (${left}).` };
}

// In-app feedback types (mirror FEEDBACK_KINDS in src/features/feedback/feedbackLogic.ts).
const FEEDBACK_KIND: Record<BaseLang, Record<string, string>> = {
    en: { idea: 'Idea', bug: 'Bug', question: 'Question', praise: 'Praise' },
    cs: { idea: 'Nápad', bug: 'Chyba', question: 'Dotaz', praise: 'Pochvala' },
};

/**
 * The owner's alert for new in-app feedback: "💬 Feedback · Bug" / "Jana (Café) — It crashes…".
 * From a Business organization (priority support, reply within 1 working day):
 * "⚡ Business · Feedback · Bug".
 */
export function feedbackCopy(
    v: { kind?: string; who?: string; org?: string; text?: string; priority?: boolean },
    lang: Lang,
): { title: string; body: string } {
    const cs = baseLang(lang) === 'cs';
    const kind = FEEDBACK_KIND[baseLang(lang)][String(v.kind ?? '')];
    const who = [v.who || (cs ? 'Uživatel' : 'A user'), v.org ? `(${v.org})` : ''].filter(Boolean).join(' ');
    return {
        title: `${v.priority ? '⚡ Business · ' : '💬 '}${cs ? 'Zpětná vazba' : 'Feedback'}${kind ? ` · ${kind}` : ''}`,
        body: v.text ? `${who} — ${v.text}` : who,
    };
}

/** Render a notification's title + body for a recipient's language. */
export function render(msg: PushMessage, language: Lang): { title: string; body: string } {
    if (msg.title !== undefined || msg.body !== undefined) {
        return { title: msg.title ?? '', body: msg.body ?? '' };
    }
    const v = withWhen(msg.vars ?? {}, language);
    if (isExtra(language)) {
        const extra = renderExtra(msg.key, v, language);
        if (extra) return extra;
    }
    const lang = baseLang(language);
    const cs = lang === 'cs';
    const actor = String(v.actor ?? (cs ? 'Někdo' : 'Someone'));
    const who = String(v.who ?? (cs ? 'Člen týmu' : 'A team member'));
    const loc = v.loc ? String(v.loc) : '';
    const atLoc = loc ? (cs ? ` v ${loc}` : ` at ${loc}`) : '';
    const n = Number(v.count ?? 1);
    const kind = String(v.kind ?? 'other');
    // Czech: "žádost o <accusative>" agrees with every kind (dovolenou, náhradní volno, návštěvu lékaře …).
    const kindAcc = (l: BaseLang) => KIND_ACC[l][kind] ?? KIND_ACC[l].other;
    const kindNom = (l: BaseLang) => KIND_NOM[l][kind] ?? KIND_NOM[l].other;
    const range = String(v.range ?? '');

    switch (msg.key) {
        case 'create':
            return cs
                ? { title: 'Nová směna', body: `${actor} vám přidal(a) směnu${v.when ? `: ${v.when}` : ' do rozpisu'}.` }
                : { title: 'New shift', body: `${actor} added a shift${v.when ? `: ${v.when}` : ' to your schedule'}.` };
        case 'update':
            return cs
                ? { title: 'Změna směny', body: `${actor} upravil(a) vaši směnu${v.when ? `: ${v.when}` : ''}.` }
                : { title: 'Shift changed', body: `${actor} updated your shift${v.when ? `: ${v.when}` : ''}.` };
        case 'delete':
            return cs
                ? { title: 'Směna odebrána', body: `${actor} odebral(a) vaši směnu${v.when ? `: ${v.when}` : ''}.` }
                : { title: 'Shift removed', body: `${actor} removed your shift${v.when ? `: ${v.when}` : ''}.` };
        case 'name_request_approved':
            return cs
                ? { title: 'Změna jména schválena', body: 'Vaše žádost o změnu jména byla schválena.' }
                : { title: 'Name change approved', body: 'Your name change request was approved.' };
        case 'name_request_rejected':
            return cs
                ? { title: 'Změna jména zamítnuta', body: 'Vaše žádost o změnu jména byla zamítnuta.' }
                : { title: 'Name change declined', body: 'Your name change request was declined.' };
        case 'late': {
            const mins = v.bucket === '60' ? (cs ? '1+ hodinu' : '1+ hour') : (cs ? '15+ min' : '15+ min');
            return cs
                ? { title: 'Směna nezahájena', body: `${who} se nepřihlásil(a)${atLoc} — ${mins} zpoždění.` }
                : { title: 'Shift not started', body: `${who} hasn't clocked in${atLoc} — ${mins} late.` };
        }
        case 'shift_reminder': {
            const at = v.start ? pragueClock(String(v.start), lang) : '';
            return cs
                ? { title: 'Směna za hodinu', body: `Vaše směna začíná${at ? ` v ${at}` : ' brzy'}${loc ? ` · ${loc}` : ''}.` }
                : { title: 'Shift in an hour', body: `Your shift starts${at ? ` at ${at}` : ' soon'}${loc ? ` · ${loc}` : ''}.` };
        }
        case 'daily_digest':
            return {
                title: cs ? 'Dnešní přehled' : 'Today at a glance',
                body: digestBody({ shifts: Number(v.shifts), people: Number(v.people), open: Number(v.open), requests: Number(v.requests) }, lang),
            };
        case 'feedback_new':
            return feedbackCopy(
                { kind: String(v.kind ?? ''), who: String(v.who ?? ''), org: String(v.org ?? ''), text: String(v.text ?? ''), priority: Number(v.priority) === 1 },
                lang,
            );
        case 'document_expiring':
            return documentExpiringCopy(
                { who: v.who ? String(v.who) : '', type: String(v.type ?? 'other'), name: String(v.name ?? ''), date: String(v.date ?? ''), days: Number(v.days ?? 0) },
                lang,
            );
        case 'schedule_published':
            // The app then asks the member to confirm reading it (rota read log, § 84 ZP).
            return cs
                ? { title: 'Rozpis zveřejněn', body: `${actor} zveřejnil(a) váš rozpis — ${shiftsCount(n, 'cs')}. Potvrďte v aplikaci, že jste ho přečetl(a).` }
                : { title: 'Schedule published', body: `${actor} published your schedule — ${shiftsCount(n, 'en')}. Please confirm in the app that you have read it.` };
        case 'rota_ack_reminder': {
            const month = monthName(String(v.month ?? ''), lang);
            return cs
                ? { title: 'Potvrďte rozpis', body: `${actor} vás prosí o potvrzení, že jste přečetl(a) rozpis${month ? ` na ${month}` : ''}.` }
                : { title: 'Confirm your rota', body: `${actor} asks you to confirm you have read ${month ? `the ${month} rota` : 'your rota'}.` };
        }
        case 'schedule_updated': {
            const what = cs ? (n === 1 ? 'jednu vaši směnu' : `${n} vašich směn`) : (n === 1 ? 'a shift of yours' : `${n} of your shifts`);
            return cs
                ? { title: 'Změna rozpisu', body: `${actor} změnil(a) ${what}${atLoc}.` }
                : { title: 'Schedule changed', body: `${actor} changed ${what}${atLoc}.` };
        }
        case 'schedule_removed': {
            const what = cs ? (n === 1 ? 'jednu vaši směnu' : `${n} vašich směn`) : (n === 1 ? 'a shift of yours' : `${n} of your shifts`);
            return cs
                ? { title: 'Směny odebrány', body: `${actor} odebral(a) ${what}${atLoc}.` }
                : { title: 'Shifts removed', body: `${actor} removed ${what}${atLoc}.` };
        }
        case 'timeoff_requested':
            return cs
                ? { title: 'Žádost o volno', body: `${who} žádá o ${kindAcc('cs')}: ${range}.` }
                : { title: 'Time-off request', body: `${who} requested ${kindAcc('en')}: ${range}.` };
        case 'timeoff_approved':
            return cs
                ? { title: 'Volno schváleno', body: `Vaše žádost o ${kindAcc('cs')} (${range}) byla schválena.` }
                : { title: 'Time off approved', body: `Your ${kindNom('en')} (${range}) was approved.` };
        case 'timeoff_declined':
            return cs
                ? { title: 'Volno zamítnuto', body: `Vaše žádost o ${kindAcc('cs')} (${range}) byla zamítnuta.` }
                : { title: 'Time off declined', body: `Your ${kindNom('en')} (${range}) was declined.` };
        case 'profile_updated': {
            const fields = String(v.fields ?? (cs ? 'profil' : 'profile'));
            return cs
                ? { title: 'Profil upraven', body: `${actor} upravil(a) váš ${fields}.` }
                : { title: 'Profile updated', body: `${actor} updated your ${fields}.` };
        }
        case 'swap_taken':
            return cs
                ? { title: 'Někdo bere vaši směnu', body: `${v.taker || 'Kolega'} bere vaši směnu${v.when ? ` (${v.when})` : ''}. Čeká na schválení.` }
                : { title: 'Your shift was taken', body: `${v.taker || 'A colleague'} took your shift${v.when ? ` (${v.when})` : ''}. Waiting for approval.` };
        case 'swap_requested':
            return cs
                ? { title: 'Výměna ke schválení', body: `${v.from || '—'} → ${v.taker || '—'}${v.when ? ` · ${v.when}` : ''}` }
                : { title: 'Swap to approve', body: `${v.from || '—'} → ${v.taker || '—'}${v.when ? ` · ${v.when}` : ''}` };
        case 'swap_approved':
            return cs
                ? { title: 'Výměna schválena', body: `Výměna směny${v.when ? ` (${v.when})` : ''} byla schválena.` }
                : { title: 'Swap approved', body: `The shift swap${v.when ? ` (${v.when})` : ''} was approved.` };
        case 'swap_declined':
            return cs
                ? { title: 'Výměna zamítnuta', body: `Výměna směny${v.when ? ` (${v.when})` : ''} byla zamítnuta.` }
                : { title: 'Swap declined', body: `The shift swap${v.when ? ` (${v.when})` : ''} was declined.` };
        case 'request_submitted': {
            // Complaints never put their text on a lock screen.
            if (v.kind === 'complaint')
                return cs
                    ? { title: 'Nová stížnost', body: v.anonymous ? 'Byla podána anonymní stížnost.' : `${who} podal(a) stížnost.` }
                    : { title: 'New complaint', body: v.anonymous ? 'An anonymous complaint was filed.' : `${who} filed a complaint.` };
            if (v.kind === 'role')
                return cs
                    ? { title: 'Žádost o roli', body: `${who} žádá o roli ${v.role || '—'}.` }
                    : { title: 'Role request', body: `${who} asks for the ${v.role || '—'} role.` };
            return cs
                ? { title: 'Nová žádost', body: `${who}: ${v.subject || 'žádost'}` }
                : { title: 'New request', body: `${who}: ${v.subject || 'request'}` };
        }
        case 'request_approved':
        case 'request_declined': {
            const ok = msg.key === 'request_approved';
            const what = v.kind === 'role' ? (v.role ? (cs ? `o roli ${v.role}` : `for the ${v.role} role`) : '') : String(v.subject || '');
            return cs
                ? { title: ok ? 'Žádost schválena' : 'Žádost zamítnuta', body: `Vaše žádost${what ? ` ${v.kind === 'role' ? what : `„${what}“`}` : ''} byla ${ok ? 'schválena' : 'zamítnuta'}.` }
                : { title: ok ? 'Request approved' : 'Request declined', body: `Your request${what ? ` ${v.kind === 'role' ? what : `“${what}”`}` : ''} was ${ok ? 'approved' : 'declined'}.` };
        }
        case 'open_shift_posted': {
            const when = shiftWhen(v.start as string | undefined, v.end as string | undefined, lang);
            const what = [when, loc, v.role ? String(v.role) : ''].filter(Boolean).join(' · ');
            return cs
                ? { title: 'Volná směna', body: `${what}. Vezmete si ji?` }
                : { title: 'Open shift', body: `${what}. Want it?` };
        }
        case 'open_shift_claimed': {
            const when = shiftWhen(v.start as string | undefined, v.end as string | undefined, lang);
            const what = [when, loc].filter(Boolean).join(' · ');
            return cs
                ? { title: 'Volná směna obsazena', body: `${v.taker || 'Kolega'} si vzal(a) směnu ${what}. Přidejte ji do rozpisu.` }
                : { title: 'Open shift taken', body: `${v.taker || 'A colleague'} took the shift ${what}. Add it to the rota.` };
        }
        case 'name_request_new':
            return cs
                ? { title: 'Nová žádost o změnu jména', body: 'Člen týmu požádal o změnu jména.' }
                : { title: 'New name-change request', body: 'A team member requested a name change.' };
        default:
            return { title: '', body: '' };
    }
}
// --- Map DB events -> push messages -------------------------------------------

function displayName(rec: Record<string, unknown>, details: Record<string, unknown> | undefined): string {
    return (details?.actor_name as string) || (rec.actor_name as string) || 'Someone';
}

/** Prague midnight one calendar month after the Prague day of `iso` (a month start → the next one). */
function nextMonthIso(iso: string): string | null {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return null;
    const { y, m, d: day } = pragueDate(d);
    return pragueMidnight(y, m + 1, day).toISOString();
}

/** Telegram's "Confirm" window for a schedule notification (null = no button). */
export function confirmWindow(action: string, details: Record<string, unknown>): { from: string; to: string } | null {
    if (action === 'schedule_published' && typeof details.month_start === 'string') {
        const to = nextMonthIso(details.month_start);
        return to ? { from: new Date(details.month_start).toISOString(), to } : null;
    }
    if (action === 'schedule_updated' && typeof details.scheduled_start === 'string') {
        const from = new Date(details.scheduled_start);
        if (Number.isNaN(from.getTime())) return null;
        return { from: from.toISOString(), to: new Date(from.getTime() + 31 * 86_400_000).toISOString() };
    }
    return null;
}

export async function messagesFromWebhook(admin: SupabaseClient, table: string, record: Record<string, unknown>): Promise<PushMessage[]> {
    // New announcement → notify every member of the org except the author.
    if (table === 'announcements') {
        const orgId = record.organization_id as string;
        const authorId = (record.author_id as string | null) ?? null;
        const titleText = (record.title as string) || 'Announcement';
        const bodyText = (record.body as string) || '';
        const shortBody = bodyText.length > 140 ? `${bodyText.slice(0, 139)}…` : bodyText;

        // Only the announcement's audience (its location's roster / its role / everyone).
        let ids: string[] = [];
        const { data: audience, error: audienceErr } = await admin.rpc('announcement_audience_ids', { p_id: record.id });
        if (!audienceErr) {
            ids = ((audience ?? []) as (string | { announcement_audience_ids?: string })[]).map((r) =>
                typeof r === 'string' ? r : String(r.announcement_audience_ids ?? ''),
            );
        } else if (!record.location_id && !record.org_role_id) {
            // Audience function unavailable: a whole-organization notice can still go to everyone.
            const { data: members } = await admin.from('profiles').select('id').eq('organization_id', orgId);
            ids = (members ?? []).map((m: { id: string }) => m.id);
        }

        return ids
            .filter((id) => id && id !== authorId)
            .map((id) => ({
                userId: id,
                // User-authored content — passed pre-rendered (no localization).
                title: `📣 ${titleText}`,
                body: shortBody,
                route: '/announcements',
                // No category: gated only by the recipient's push_enabled toggle.
                announcement: { title: (record.title as string) || '', body: bodyText },
            }));
    }

    if (table === 'shift_audit_log') {
        const target = record.target_user_id as string | null;
        const action = record.action as string;
        const details = (record.details as Record<string, unknown>) ?? {};
        const actor = displayName(record, details);
        if (!target) return [];

        // A shift snapshot's start + place; render() turns them into "5 Jul · Bar"
        // in the recipient's language, in Prague time (withWhen).
        const whenOf = (snap: Record<string, unknown> | undefined | null): { when_at: string; when_loc: string } => ({
            when_at: snap && typeof snap.started_at === 'string' ? snap.started_at : '',
            when_loc: snap && typeof snap.location_name === 'string' ? snap.location_name : '',
        });
        const nu = details.new as Record<string, unknown> | undefined;
        const ol = details.old as Record<string, unknown> | undefined;
        const dateRange = (): string =>
            details.starts_on === details.ends_on ? String(details.starts_on ?? '') : `${details.starts_on}–${details.ends_on}`;

        switch (action) {
            case 'create':
                return [{ userId: target, key: 'create', vars: { actor, ...whenOf(nu) }, route: '/overview', category: 'shifts' }];
            case 'update':
                return [{ userId: target, key: 'update', vars: { actor, ...whenOf(nu) }, route: '/overview', category: 'shifts' }];
            case 'delete':
                return [{ userId: target, key: 'delete', vars: { actor, ...whenOf(ol) }, route: '/overview', category: 'shifts' }];
            case 'name_request_approved':
                return [{ userId: target, key: 'name_request_approved', route: '/profile', category: 'account' }];
            case 'name_request_rejected':
                return [{ userId: target, key: 'name_request_rejected', route: '/profile', category: 'account' }];
            case 'late_15':
            case 'late_60':
                // Sent to BOTH the late member and their manager; neutral copy works for either.
                return [{
                    userId: target,
                    key: 'late',
                    vars: { who: (details.target_name as string) || '', loc: (details.location_name as string) || '', bucket: action === 'late_60' ? '60' : '15' },
                    route: '/?openNotifications=1',
                    category: 'shifts',
                }];
            case 'shift_reminder':
                return [{
                    userId: target,
                    key: 'shift_reminder',
                    vars: { start: (details.scheduled_start as string) || '', loc: (details.location_name as string) || '' },
                    route: '/',
                    category: 'shifts',
                }];
            case 'daily_digest':
                return [{
                    userId: target,
                    key: 'daily_digest',
                    vars: {
                        shifts: Number(details.shifts ?? 0),
                        people: Number(details.people ?? 0),
                        open: Number(details.open ?? 0),
                        requests: Number(details.requests ?? 0),
                    },
                    route: '/',
                    category: 'shifts',
                }];
            case 'document_expiring': {
                // The member gets "your …"; their managers get the name in front.
                const self = !record.subject_id || record.subject_id === target;
                return [{
                    userId: target,
                    key: 'document_expiring',
                    vars: {
                        who: self ? '' : (details.target_name as string) || '',
                        type: (details.doc_type as string) || 'other',
                        name: (details.subject_name as string) || '',
                        date: (details.valid_until as string) || '',
                        days: Number(details.days_left ?? 0),
                    },
                    route: self ? '/profile' : `/profile/${record.subject_id}`,
                    category: 'account',
                }];
            }
            case 'schedule_published':
                return [{
                    userId: target,
                    key: 'schedule_published',
                    vars: { actor, count: (details.count as number) || 0 },
                    route: '/schedule',
                    category: 'shifts',
                    confirm: confirmWindow(action, details) ?? undefined,
                }];
            case 'rota_ack_reminder':
                // A manager's "please confirm you've read the rota" (remind_rota_ack).
                return [{
                    userId: target,
                    key: 'rota_ack_reminder',
                    vars: { actor, month: (details.month_start as string) || '' },
                    route: '/schedule',
                    category: 'shifts',
                }];
            case 'schedule_updated':
            case 'schedule_removed':
                return [{
                    userId: target,
                    key: action,
                    vars: { actor, count: (details.count as number) || 1, loc: (details.location_name as string) || '' },
                    route: '/schedule',
                    category: 'shifts',
                    confirm: confirmWindow(action, details) ?? undefined,
                }];
            case 'timeoff_requested':
                return [{
                    userId: target,
                    key: 'timeoff_requested',
                    vars: { who: (details.target_name as string) || '', kind: (details.kind as string) || 'other', range: dateRange() },
                    route: '/requests',
                    category: 'requests',
                }];
            case 'timeoff_approved':
            case 'timeoff_declined':
                return [{
                    userId: target,
                    key: action,
                    vars: { kind: (details.kind as string) || 'other', range: dateRange() },
                    route: '/requests',
                    category: 'requests',
                }];
            case 'swap_taken':
            case 'swap_requested':
            case 'swap_approved':
            case 'swap_declined': {
                // Date + place are formatted per recipient at render time (withWhen).
                return [{
                    userId: target,
                    key: action,
                    vars: {
                        from: (details.from_name as string) || '',
                        taker: (details.taker_name as string) || '',
                        when_at: typeof details.scheduled_start === 'string' ? details.scheduled_start : '',
                        when_loc: typeof details.location_name === 'string' ? details.location_name : '',
                    },
                    route: action === 'swap_taken' ? '/schedule' : '/requests',
                    category: 'requests',
                }];
            }
            case 'open_shift_posted':
                return [{
                    userId: target,
                    key: 'open_shift_posted',
                    vars: {
                        start: (details.starts_at as string) || '',
                        end: (details.ends_at as string) || '',
                        loc: (details.location_name as string) || '',
                        role: (details.shift_role as string) || '',
                    },
                    route: '/schedule',
                    category: 'shifts',
                    claim: typeof details.open_shift_id === 'string' ? { id: details.open_shift_id } : undefined,
                }];
            case 'open_shift_claimed':
                return [{
                    userId: target,
                    key: 'open_shift_claimed',
                    vars: {
                        taker: (details.taker_name as string) || '',
                        start: (details.starts_at as string) || '',
                        end: (details.ends_at as string) || '',
                        loc: (details.location_name as string) || '',
                    },
                    route: '/schedule',
                    category: 'shifts',
                }];
            case 'request_submitted':
            case 'request_approved':
            case 'request_declined':
                return [{
                    userId: target,
                    key: action,
                    vars: {
                        who: (details.target_name as string) || '',
                        kind: (details.kind as string) || 'other',
                        role: (details.role_name as string) || '',
                        subject: (details.subject_name as string) || '',
                        anonymous: details.anonymous ? 1 : 0,
                    },
                    route: '/requests',
                    category: 'requests',
                }];
            case 'feedback_new':
                // In-app feedback → the platform Superadmin (rate-limited in the database).
                return [{
                    userId: target,
                    key: 'feedback_new',
                    vars: {
                        kind: (details.kind as string) || '',
                        who: (details.target_name as string) || '',
                        org: (details.subject_name as string) || '',
                        text: (details.note as string) || '',
                        ...(details.priority === true ? { priority: 1 } : {}),
                    },
                    route: '/feedback',
                }];
            case 'profile_updated': {
                const changes = (details.changes as { field: string }[] | undefined) ?? [];
                // Regular users have no admin screen for this — open the app on the
                // in-app notifications feed (client reads ?openNotifications=1).
                return [{ userId: target, key: 'profile_updated', vars: { actor, fields: changes.map((c) => c.field).join(', ') }, route: '/?openNotifications=1', category: 'account' }];
            }
            default:
                return [];
        }
    }

    if (table === 'name_change_requests' && record.status === 'pending') {
        // Notify the people who decide requests, excluding the requester — the same
        // rule as every other request type: a role with Requests change permission
        // (profile_has_permission(…, 'requests', 'write'); custom roles included),
        // not the old fixed rank >= 30.
        const orgId = record.organization_id as string;
        const requester = record.user_id as string;
        const { data: members } = await admin.from('profiles').select('id').eq('organization_id', orgId);
        const candidates = ((members ?? []) as { id: string }[]).map((m) => m.id).filter((id) => id && id !== requester);
        const allowed = await Promise.all(
            candidates.map(async (id) => {
                const { data, error } = await admin.rpc('profile_has_permission', { p_user: id, p_area: 'requests', p_action: 'write' });
                return !error && data === true;
            }),
        );
        const reviewers = candidates.filter((_, i) => allowed[i]);
        return reviewers.map((id) => ({
            userId: id,
            key: 'name_request_new',
            route: '/requests',
            category: 'requests' as const,
        }));
    }

    return [];
}
