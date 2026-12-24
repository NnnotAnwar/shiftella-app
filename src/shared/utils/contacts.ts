/**
 * --- CONTACTS ---
 * Phone number and Telegram username on a profile. People type them in any
 * shape; the database keeps one (migration 20261224170000_profile_contacts.sql
 * has the same two patterns as CHECK constraints).
 */
const PHONE_RE = /^\+[1-9][0-9]{6,14}$/;
const TELEGRAM_RE = /^[A-Za-z][A-Za-z0-9_]{3,31}$/;

/**
 * "601 234 567" / "00420 601-234-567" → "+420601234567"; null when it isn't a
 * usable number. Nine digits without a prefix are Czech; every other country
 * needs its code (a leading 0 means different things in SK and UA).
 */
export function normalizePhone(input: string): string | null {
    let s = input.trim().replace(/\(0\)/g, '').replace(/[\s().\-/\u2010-\u2015]/g, '');
    if (s.startsWith('00')) s = `+${s.slice(2)}`;
    if (/^[1-9][0-9]{8}$/.test(s)) s = `+420${s}`;
    return PHONE_RE.test(s) ? s : null;
}

/** "+420601234567" → "+420 601 234 567" (CZ, SK, UA); other countries stay as stored. */
export function formatPhone(phone: string): string {
    return phone
        .replace(/^(\+42[01])(\d{3})(\d{3})(\d{3})$/, '$1 $2 $3 $4')
        .replace(/^(\+380)(\d{2})(\d{3})(\d{2})(\d{2})$/, '$1 $2 $3 $4 $5');
}

/** "@eva_d", "eva_d" or a t.me link → "eva_d"; null when it can't be a username. */
export function normalizeTelegram(input: string): string | null {
    const s = input
        .trim()
        .replace(/^(?:https?:\/\/)?(?:www\.)?(?:t|telegram)\.me\//i, '')
        .replace(/^@/, '')
        .replace(/[/?#].*$/, '');
    return TELEGRAM_RE.test(s) ? s : null;
}

export const phoneUrl = (phone: string) => `tel:${phone}`;
export const telegramUrl = (username: string) => `https://t.me/${encodeURIComponent(username)}`;
