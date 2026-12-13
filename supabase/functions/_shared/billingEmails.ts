// =============================================================================
// SHARED: billing emails — stage selection + localized copy (pure, no I/O).
// -----------------------------------------------------------------------------
// What is sent when (docs/billing-emails.md):
//   trial_day1     as soon as the no-card Business trial runs (welcome)
//   trial_day20    10 days before the trial ends
//   trial_day27    3 days before the trial ends
//   trial_ended    once trial_ends_at has passed and the org is on Free
//   payment_failed Stripe's invoice.payment_failed (once per invoice)
//
// Sending (Resend) and the database live in billingEmailSend.ts; this file is
// pure so `deno test` can cover it without network or secrets.
// =============================================================================

import { businessLine } from './business.ts';

/** The languages billing emails are written in (the app's UI languages). */
export type EmailLang = 'cs' | 'en' | 'sk' | 'uk';

export type TrialStage = 'trial_day1' | 'trial_day20' | 'trial_day27' | 'trial_ended';
export type BillingEmailKind = TrialStage | 'payment_failed';

/** In order: a later stage supersedes the earlier ones. */
export const TRIAL_STAGES: readonly TrialStage[] = ['trial_day1', 'trial_day20', 'trial_day27', 'trial_ended'];

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * A stage is due once this many days (or fewer) are left in the trial.
 * Trial day 20 of 30 = 10 days left, day 27 = 3 days left, ended = 0.
 */
const DUE_WHEN_DAYS_LEFT: Record<TrialStage, number> = {
    trial_day1: Number.POSITIVE_INFINITY,
    trial_day20: 10,
    trial_day27: 3,
    trial_ended: 0,
};

/** Free's limits (mirrors LIMITS.free in src/features/billing/plans.ts and plan_*_limit in SQL). */
export const FREE_MAX_MEMBERS = 5;
export const FREE_MAX_LOCATIONS = 1;

/**
 * Which trial email to send now. Catch-up safe: only the LATEST due stage is
 * sent; earlier due stages that were never sent come back in `skip` (logged as
 * skipped, never sent later). Nothing is sent when that stage — or a later
 * one — is already in the log.
 */
export function dueTrialStage(
    trialEndsAt: string | number | Date,
    now: number,
    logged: readonly string[],
): { send: TrialStage | null; skip: TrialStage[] } {
    const end = new Date(trialEndsAt).getTime();
    if (!Number.isFinite(end)) return { send: null, skip: [] };
    const left = end - now;
    const due = TRIAL_STAGES.filter((s) => left <= DUE_WHEN_DAYS_LEFT[s] * DAY_MS);
    const latest = due[due.length - 1];
    if (!latest) return { send: null, skip: [] };
    const latestIdx = TRIAL_STAGES.indexOf(latest);
    if (TRIAL_STAGES.slice(latestIdx).some((s) => logged.includes(s))) return { send: null, skip: [] };
    return { send: latest, skip: due.slice(0, -1).filter((s) => !logged.includes(s)) };
}

/** Whole days left in the trial, rounded up (10 at day 20, 3 at day 27). */
export function daysLeft(trialEndsAt: string | number | Date, now: number): number {
    const left = new Date(trialEndsAt).getTime() - now;
    return Number.isFinite(left) ? Math.max(0, Math.ceil(left / DAY_MS)) : 0;
}

/**
 * A stored UI language (notification_preferences.language) → the email
 * language. Unknown or missing → Czech (most customers are Czech).
 */
export function emailLang(code: string | null | undefined): EmailLang {
    const m = /^(cs|en|sk|uk)\b/i.exec((code ?? '').trim());
    return m ? (m[1].toLowerCase() as EmailLang) : 'cs';
}

const LOCALE: Record<EmailLang, string> = { cs: 'cs-CZ', en: 'en-GB', sk: 'sk-SK', uk: 'uk-UA' };

/** "25. prosince 2026" / "25 December 2026" — a date in Prague time. */
export function formatDate(iso: string | number | Date, lang: EmailLang): string {
    const d = new Date(iso);
    try {
        return new Intl.DateTimeFormat(LOCALE[lang], { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Prague' }).format(d);
    } catch {
        return d.toISOString().slice(0, 10);
    }
}

/** "449,00 Kč" / "€17.90" — Stripe amounts are in minor units (CZK and EUR have two decimals). */
export function formatAmount(minor: number | null | undefined, currency: string | null | undefined, lang: EmailLang): string | null {
    if (minor == null || !Number.isFinite(minor) || minor <= 0 || !currency) return null;
    try {
        return new Intl.NumberFormat(LOCALE[lang], { style: 'currency', currency: currency.toUpperCase() }).format(minor / 100);
    } catch {
        return `${(minor / 100).toFixed(2)} ${currency.toUpperCase()}`;
    }
}

/** "1 day" / "3 days"; Czech, Slovak and Ukrainian after "in" (za / o / через). */
export function daysText(n: number, lang: EmailLang): string {
    switch (lang) {
        case 'en':
            return `${n} ${n === 1 ? 'day' : 'days'}`;
        case 'cs':
            return `${n} ${n === 1 ? 'den' : n >= 2 && n <= 4 ? 'dny' : 'dní'}`;
        case 'sk':
            return `${n} ${n === 1 ? 'deň' : n >= 2 && n <= 4 ? 'dni' : 'dní'}`;
        case 'uk': {
            const d10 = n % 10;
            const d100 = n % 100;
            const word = d10 === 1 && d100 !== 11 ? 'день' : d10 >= 2 && d10 <= 4 && (d100 < 12 || d100 > 14) ? 'дні' : 'днів';
            return `${n} ${word}`;
        }
    }
}

// --- Copy -------------------------------------------------------------------------

export interface EmailVars {
    orgName: string;
    /** The Billing page (APP_URL/billing) — plans, and the Stripe portal for the card. */
    billingUrl: string;
    firstName?: string | null;
    /** Trial emails. */
    trialEndsAt?: string | null;
    daysLeft?: number;
    /** payment_failed: already formatted ("449,00 Kč"), or null when unknown. */
    amount?: string | null;
}

interface Parts {
    subject: string;
    heading: string;
    paragraphs: string[];
    list?: string[];
    after?: string[];
    button: string;
}

interface LangCopy {
    greeting: (firstName?: string | null) => string;
    footer: (org: string) => string;
    features: string[];
    trial_day1: (v: EmailVars, date: string) => Parts;
    trial_soon: (v: EmailVars, date: string, days: string) => Parts;
    trial_ended: (v: EmailVars) => Parts;
    payment_failed: (v: EmailVars) => Parts;
}

const M = FREE_MAX_MEMBERS;
const L = FREE_MAX_LOCATIONS;

// Feature names mirror billing.feature.* in src/shared/i18n (Team + Business highlights).
const COPY: Record<EmailLang, LangCopy> = {
    en: {
        greeting: (n) => (n ? `Hi ${n},` : 'Hi,'),
        footer: (org) => `You are getting this email because you manage billing for ${org} in Shiftella. It is a service message about your account.`,
        features: [
            'Timesheets, PDF & Excel exports',
            'Shift swaps and open shifts',
            'Shift templates & copy month',
            'Push notifications',
            'Hourly rates, custom roles',
            'Activity log, coverage requirements, rest-rule warnings',
        ],
        trial_day1: (v, date) => ({
            subject: 'Your Shiftella Business trial has started',
            heading: 'Your Business trial has started',
            paragraphs: [`${v.orgName} has every Shiftella Business feature until ${date}, free and without a card. Included:`],
            after: [`When the trial ends, ${v.orgName} moves to Free (up to ${M} people and ${L} location) unless you choose a plan. Nothing is deleted.`],
            button: 'See plans',
        }),
        trial_soon: (v, date, days) => ({
            subject: `${days} left in your Shiftella trial`,
            heading: `${days} left in your Business trial`,
            paragraphs: [
                `The Business trial for ${v.orgName} ends on ${date}.`,
                `To keep the Business features, choose a plan on the Billing page. Otherwise ${v.orgName} moves to Free: nothing is deleted, but anything above the Free limits (${M} people, ${L} location) becomes read-only.`,
            ],
            button: 'Choose a plan',
        }),
        trial_ended: (v) => ({
            subject: 'Your Shiftella trial has ended',
            heading: 'Your trial has ended',
            paragraphs: [
                `${v.orgName} is on Free now. Nothing was deleted.`,
                `Free includes up to ${M} people and ${L} location. Anything above that stays, but is read-only, and the Business features are paused.`,
                'Choose a plan any time to get everything back.',
            ],
            button: 'Choose a plan',
        }),
        payment_failed: (v) => ({
            subject: 'Payment failed for your Shiftella subscription',
            heading: 'Your payment did not go through',
            paragraphs: [
                v.amount
                    ? `The payment of ${v.amount} for the Shiftella subscription of ${v.orgName} failed.`
                    : `The latest payment for the Shiftella subscription of ${v.orgName} failed.`,
                'Your plan keeps working while the payment is retried. Please update your card on the Billing page (Manage billing) so it goes through.',
            ],
            button: 'Update card',
        }),
    },
    cs: {
        greeting: () => 'Dobrý den,',
        footer: (org) => `Tento e-mail dostáváte, protože v aplikaci Shiftella spravujete předplatné organizace ${org}. Jde o servisní zprávu k vašemu účtu.`,
        features: [
            'Výkazy, export do PDF a Excelu',
            'Výměny směn a volné směny',
            'Šablony směn a kopírování měsíce',
            'Push notifikace',
            'Hodinové sazby, vlastní role',
            'Historie aktivit, požadované obsazení, upozornění na odpočinek',
        ],
        trial_day1: (v, date) => ({
            subject: 'Zkušební období Shiftella Business začalo',
            heading: 'Zkušební období Business začalo',
            paragraphs: [`${v.orgName} má do ${date} všechny funkce tarifu Business – zdarma a bez karty. V ceně:`],
            after: [`Po skončení zkušebního období přejde ${v.orgName} na tarif Free (až ${M} lidí a ${L} pobočka), pokud si nevyberete tarif. Nic se nesmaže.`],
            button: 'Zobrazit tarify',
        }),
        trial_soon: (v, date, days) => ({
            subject: `Zkušební období Shiftella končí za ${days}`,
            heading: `Zkušební období Business končí za ${days}`,
            paragraphs: [
                `Zkušební období Business pro ${v.orgName} končí ${date}.`,
                `Pokud chcete funkce Business zachovat, vyberte si tarif na stránce Předplatné. Jinak ${v.orgName} přejde na tarif Free: nic se nesmaže, ale co je nad limity Free (${M} lidí, ${L} pobočka), bude jen ke čtení.`,
            ],
            button: 'Vybrat tarif',
        }),
        trial_ended: (v) => ({
            subject: 'Zkušební období Shiftella skončilo',
            heading: 'Zkušební období skončilo',
            paragraphs: [
                `${v.orgName} je teď na tarifu Free. Nic se nesmazalo.`,
                `Free zahrnuje až ${M} lidí a ${L} pobočku. Co je nad tento limit, zůstává, ale jen ke čtení, a funkce Business jsou pozastavené.`,
                'Tarif si můžete vybrat kdykoli a vše se vrátí.',
            ],
            button: 'Vybrat tarif',
        }),
        payment_failed: (v) => ({
            subject: 'Platba za předplatné Shiftella se nezdařila',
            heading: 'Platba se nezdařila',
            paragraphs: [
                v.amount
                    ? `Platba ${v.amount} za předplatné Shiftella pro ${v.orgName} se nezdařila.`
                    : `Poslední platba za předplatné Shiftella pro ${v.orgName} se nezdařila.`,
                'Tarif mezitím funguje dál a platba se zkusí znovu. Aktualizujte prosím kartu na stránce Předplatné (Spravovat platby), aby platba prošla.',
            ],
            button: 'Aktualizovat kartu',
        }),
    },
    sk: {
        greeting: () => 'Dobrý deň,',
        footer: (org) => `Tento e-mail dostávate, pretože v aplikácii Shiftella spravujete predplatné organizácie ${org}. Ide o servisnú správu k vášmu účtu.`,
        features: [
            'Výkazy, export do PDF a Excelu',
            'Výmeny zmien a voľné zmeny',
            'Šablóny zmien a kopírovanie mesiaca',
            'Push upozornenia',
            'Hodinové sadzby, vlastné roly',
            'História aktivít, požadované obsadenie, upozornenia na odpočinok',
        ],
        trial_day1: (v, date) => ({
            subject: 'Skúšobné obdobie Shiftella Business sa začalo',
            heading: 'Skúšobné obdobie Business sa začalo',
            paragraphs: [`${v.orgName} má do ${date} všetky funkcie tarifu Business – zadarmo a bez karty. V cene:`],
            after: [`Po skončení skúšobného obdobia prejde ${v.orgName} na tarif Free (až ${M} ľudí a ${L} pobočka), ak si nevyberiete tarif. Nič sa nezmaže.`],
            button: 'Zobraziť tarify',
        }),
        trial_soon: (v, date, days) => ({
            subject: `Skúšobné obdobie Shiftella končí o ${days}`,
            heading: `Skúšobné obdobie Business končí o ${days}`,
            paragraphs: [
                `Skúšobné obdobie Business pre ${v.orgName} končí ${date}.`,
                `Ak chcete funkcie Business zachovať, vyberte si tarif na stránke Predplatné. Inak ${v.orgName} prejde na tarif Free: nič sa nezmaže, ale čo je nad limitmi Free (${M} ľudí, ${L} pobočka), bude len na čítanie.`,
            ],
            button: 'Vybrať tarif',
        }),
        trial_ended: (v) => ({
            subject: 'Skúšobné obdobie Shiftella skončilo',
            heading: 'Skúšobné obdobie skončilo',
            paragraphs: [
                `${v.orgName} je teraz na tarife Free. Nič sa nezmazalo.`,
                `Free zahŕňa až ${M} ľudí a ${L} pobočku. Čo je nad tento limit, zostáva, ale len na čítanie, a funkcie Business sú pozastavené.`,
                'Tarif si môžete vybrať kedykoľvek a všetko sa vráti.',
            ],
            button: 'Vybrať tarif',
        }),
        payment_failed: (v) => ({
            subject: 'Platba za predplatné Shiftella zlyhala',
            heading: 'Platba zlyhala',
            paragraphs: [
                v.amount
                    ? `Platba ${v.amount} za predplatné Shiftella pre ${v.orgName} zlyhala.`
                    : `Posledná platba za predplatné Shiftella pre ${v.orgName} zlyhala.`,
                'Tarif medzitým funguje ďalej a platba sa skúsi znova. Aktualizujte, prosím, kartu na stránke Predplatné (Spravovať platby), aby platba prešla.',
            ],
            button: 'Aktualizovať kartu',
        }),
    },
    uk: {
        greeting: () => 'Добрий день!',
        footer: (org) => `Ви отримали цей лист, бо керуєте підпискою організації ${org} у Shiftella. Це службовий лист щодо вашого облікового запису.`,
        features: [
            'Табелі, експорт у PDF і Excel',
            'Обмін змінами та вільні зміни',
            'Шаблони змін і копіювання місяця',
            'Push-сповіщення',
            'Погодинні ставки, власні ролі',
            'Журнал дій, потрібне покриття змін, попередження про відпочинок',
        ],
        trial_day1: (v, date) => ({
            subject: 'Пробний період Shiftella Business розпочався',
            heading: 'Пробний період Business розпочався',
            paragraphs: [`До ${date} ${v.orgName} має всі функції тарифу Business — безкоштовно і без картки. Що входить:`],
            after: [`Після завершення пробного періоду ${v.orgName} перейде на тариф Free (до ${M} людей і ${L} локація), якщо ви не виберете тариф. Нічого не буде видалено.`],
            button: 'Переглянути тарифи',
        }),
        trial_soon: (v, date, days) => ({
            subject: `Пробний період Shiftella завершується через ${days}`,
            heading: `Пробний період Business завершується через ${days}`,
            paragraphs: [
                `Пробний період Business для ${v.orgName} завершується ${date}.`,
                `Щоб зберегти функції Business, виберіть тариф на сторінці «Підписка». Інакше ${v.orgName} перейде на тариф Free: нічого не буде видалено, але все понад ліміти Free (${M} людей, ${L} локація) буде лише для перегляду.`,
            ],
            button: 'Вибрати тариф',
        }),
        trial_ended: (v) => ({
            subject: 'Пробний період Shiftella завершився',
            heading: 'Пробний період завершився',
            paragraphs: [
                `${v.orgName} тепер на тарифі Free. Нічого не видалено.`,
                `Free включає до ${M} людей і ${L} локацію. Усе понад цей ліміт залишається, але лише для перегляду, а функції Business призупинено.`,
                'Ви можете вибрати тариф будь-коли, і все повернеться.',
            ],
            button: 'Вибрати тариф',
        }),
        payment_failed: (v) => ({
            subject: 'Не вдалося оплатити підписку Shiftella',
            heading: 'Платіж не пройшов',
            paragraphs: [
                v.amount
                    ? `Не вдалося списати ${v.amount} за підписку Shiftella для ${v.orgName}.`
                    : `Останній платіж за підписку Shiftella для ${v.orgName} не пройшов.`,
                'Тариф поки що працює, а платіж буде повторено. Будь ласка, оновіть картку на сторінці «Підписка» (Керувати оплатою), щоб платіж пройшов.',
            ],
            button: 'Оновити картку',
        }),
    },
};

function partsFor(kind: BillingEmailKind, lang: EmailLang, v: EmailVars): Parts {
    const c = COPY[lang];
    const date = v.trialEndsAt ? formatDate(v.trialEndsAt, lang) : '';
    switch (kind) {
        case 'trial_day1':
            return { ...c.trial_day1(v, date), list: c.features };
        case 'trial_day20':
        case 'trial_day27':
            return c.trial_soon(v, date, daysText(Math.max(1, v.daysLeft ?? (kind === 'trial_day20' ? 10 : 3)), lang));
        case 'trial_ended':
            return c.trial_ended(v);
        case 'payment_failed':
            return c.payment_failed(v);
    }
}

// --- Rendering ----------------------------------------------------------------------

export interface RenderedEmail {
    subject: string;
    html: string;
    text: string;
}

export function escapeHtml(s: string): string {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

const EMERALD = '#059669';
const INK = '#1f2937';
const MUTED = '#6b7280';
const P = `margin:0 0 14px;font-size:15px;line-height:1.55;color:${INK};`;

/** Subject + simple, mobile-friendly HTML (inline styles) + plain text for one recipient. */
export function renderBillingEmail(kind: BillingEmailKind, lang: EmailLang, vars: EmailVars): RenderedEmail {
    const c = COPY[lang];
    const parts = partsFor(kind, lang, vars);
    const greeting = c.greeting(vars.firstName?.trim() || null);
    const footer = c.footer(vars.orgName);
    // Seller identification (§ 435 OZ) once the živnost is registered; nothing during the beta.
    const operator = businessLine(lang);
    const url = vars.billingUrl;

    const para = (t: string) => `<p style="${P}">${escapeHtml(t)}</p>`;
    const list = parts.list?.length
        ? `<ul style="margin:0 0 14px;padding-left:20px;font-size:15px;line-height:1.55;color:${INK};">${parts.list
              .map((i) => `<li style="margin:0 0 4px;">${escapeHtml(i)}</li>`)
              .join('')}</ul>`
        : '';

    const html = `<!DOCTYPE html>
<html lang="${lang}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(parts.subject)}</title></head>
<body style="margin:0;padding:0;background:#f3f4f6;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f4f6;">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:12px;border-top:4px solid ${EMERALD};font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
<tr><td style="padding:24px 24px 8px;">
<p style="margin:0 0 16px;font-size:14px;font-weight:600;letter-spacing:.02em;color:${EMERALD};">Shiftella</p>
<h1 style="margin:0 0 16px;font-size:20px;line-height:1.3;font-weight:600;color:${INK};">${escapeHtml(parts.heading)}</h1>
${para(greeting)}
${parts.paragraphs.map(para).join('\n')}
${list}
${(parts.after ?? []).map(para).join('\n')}
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 20px;"><tr><td style="border-radius:8px;background:${EMERALD};">
<a href="${escapeHtml(url)}" style="display:inline-block;padding:10px 18px;font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:8px;">${escapeHtml(parts.button)}</a>
</td></tr></table>
</td></tr>
<tr><td style="padding:0 24px 24px;">
<p style="margin:0;font-size:12px;line-height:1.5;color:${MUTED};">${escapeHtml(footer)}</p>
${operator ? `<p style="margin:8px 0 0;font-size:12px;line-height:1.5;color:${MUTED};">${escapeHtml(operator)}</p>` : ''}
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;

    const text = [
        parts.heading,
        '',
        greeting,
        '',
        ...parts.paragraphs.flatMap((t) => [t, '']),
        ...(parts.list?.length ? [...parts.list.map((i) => `- ${i}`), ''] : []),
        ...(parts.after ?? []).flatMap((t) => [t, '']),
        `${parts.button}: ${url}`,
        '',
        '--',
        footer,
        ...(operator ? [operator] : []),
    ].join('\n');

    return { subject: parts.subject, html, text };
}
