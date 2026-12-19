// =============================================================================
// Telegram Mini App launch data (initData) — validation, pure and testable.
//
// Telegram opens the Mini App with a signed query string (`tgWebAppData`). It is
// genuine when `hash` equals
//   hex(HMAC_SHA256(key = HMAC_SHA256(key = "WebAppData", msg = bot token),
//                   msg = data-check-string))
// where the data-check-string is every other field as `key=value`, sorted by
// key, joined with "\n" (`signature`, if present, stays in — only `hash` goes).
// See https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app
//
// The user id inside is the id of the private chat with the bot, so it maps to
// telegram_links.chat_id like a message from that chat does.
// =============================================================================

/** How old the launch data may be: a Mini App left open over a shift still works. */
export const MAX_AGE_SECONDS = 24 * 60 * 60;
/** Clock skew allowed for an auth_date slightly in the future. */
const FUTURE_SKEW_SECONDS = 5 * 60;
/** initData is a few hundred bytes; anything far bigger is not from Telegram. */
const MAX_LENGTH = 8192;

export interface TgAppUser {
    id: number;
    first_name?: string;
    language_code?: string;
}

export type InitDataResult = { ok: true; user: TgAppUser; authDate: number } | { ok: false; reason: 'missing' | 'bad_hash' | 'expired' | 'no_user' };

const enc = new TextEncoder();

async function hmac(key: Uint8Array<ArrayBuffer>, msg: string): Promise<Uint8Array<ArrayBuffer>> {
    const k = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    return new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode(msg)));
}

const toHex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');

/** Constant-time comparison of two hex strings. */
function sameHex(a: string, b: string): boolean {
    if (a.length !== b.length) return false;
    let diff = 0;
    for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return diff === 0;
}

/** The data-check-string: every field but `hash`, sorted, `key=value`, newline-joined. */
export function dataCheckString(params: URLSearchParams): string {
    return [...params.entries()]
        .filter(([k]) => k !== 'hash')
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([k, v]) => `${k}=${v}`)
        .join('\n');
}

/** The hash Telegram would put on these fields for this bot (also used by tests). */
export async function signInitData(fields: Record<string, string>, botToken: string): Promise<string> {
    const params = new URLSearchParams(fields);
    const secret = await hmac(enc.encode('WebAppData'), botToken);
    return toHex(await hmac(secret, dataCheckString(params)));
}

/** Check the launch data and return the Telegram user it was issued to. */
export async function validateInitData(raw: string | null | undefined, botToken: string, nowSeconds = Math.floor(Date.now() / 1000)): Promise<InitDataResult> {
    if (!raw || !botToken || raw.length > MAX_LENGTH) return { ok: false, reason: 'missing' };
    const params = new URLSearchParams(raw);
    const hash = (params.get('hash') ?? '').toLowerCase();
    if (!/^[0-9a-f]{64}$/.test(hash)) return { ok: false, reason: 'bad_hash' };

    const secret = await hmac(enc.encode('WebAppData'), botToken);
    const expected = toHex(await hmac(secret, dataCheckString(params)));
    if (!sameHex(hash, expected)) return { ok: false, reason: 'bad_hash' };

    const authDate = Number(params.get('auth_date'));
    if (!Number.isFinite(authDate) || authDate <= 0) return { ok: false, reason: 'expired' };
    if (nowSeconds - authDate > MAX_AGE_SECONDS || authDate - nowSeconds > FUTURE_SKEW_SECONDS) return { ok: false, reason: 'expired' };

    let user: TgAppUser | null = null;
    try {
        user = JSON.parse(params.get('user') ?? 'null');
    } catch {
        user = null;
    }
    if (!user || typeof user.id !== 'number' || !Number.isSafeInteger(user.id) || user.id <= 0) return { ok: false, reason: 'no_user' };
    return { ok: true, user: { id: user.id, first_name: user.first_name, language_code: user.language_code }, authDate };
}
