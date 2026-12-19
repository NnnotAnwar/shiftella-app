// Pure helpers for kiosk-avatars (tested in avatars_test.ts).

/** A stored profile photo of this organization: <org>/<user>/<file>.(webp|jpg|png). */
const PATH_RE = /^([0-9a-f-]{36})\/[0-9a-f-]{36}\/[A-Za-z0-9_-]{1,64}\.(webp|jpg|png)$/;

/** At most this many links per call (a big team's name grid). */
export const MAX_PATHS = 300;

/** Keep only well-formed photo paths inside `orgId`, de-duplicated, capped. */
export function pickAvatarPaths(orgId: string, input: unknown): string[] {
    if (!Array.isArray(input)) return [];
    const out = new Set<string>();
    for (const p of input) {
        if (typeof p !== 'string') continue;
        const m = PATH_RE.exec(p);
        if (m && m[1] === orgId) out.add(p);
        if (out.size >= MAX_PATHS) break;
    }
    return [...out];
}

/** sha256 hex — the same as public._kiosk_token_hash(). */
export async function tokenHash(token: string): Promise<string> {
    const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
    return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
