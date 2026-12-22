// Pure helpers for the invite-employee Edge Function (tested by invite_test.ts).
// Every refusal carries a machine-readable `code` the client translates
// (src/features/admin/inviteErrors.ts); `error` is the English fallback.

export type InviteErrorCode =
    | 'NOT_ALLOWED'
    | 'EMAIL_INVALID'
    | 'ORG_REQUIRED'
    | 'UNKNOWN_ROLE'
    | 'UNKNOWN_ORG'
    | 'ROLE_TOO_HIGH'
    | 'PLAN_LIMIT_MEMBERS'
    | 'TOO_MANY'
    | 'INVITE_FAILED';

export interface InviteRefusal {
    error: string;
    code: InviteErrorCode;
    limit?: number;
}

/**
 * The plan's member limit (Free 5, Team 15; null = unlimited). A Superadmin
 * may invite past it — their invite is recorded with `bypass_limits`, which the
 * database's member-limit trigger honours.
 */
export function memberLimitRefusal(isSuperadmin: boolean, limit: number | null | undefined, count: number | null | undefined): InviteRefusal | null {
    if (isSuperadmin || limit == null) return null;
    if (Number(count ?? 0) < Number(limit)) return null;
    return { error: `Your plan allows up to ${limit} members. Upgrade in Billing to add more.`, code: 'PLAN_LIMIT_MEMBERS', limit: Number(limit) };
}

/**
 * The pending_invites record the provisioning trigger trusts. `bypass_limits`
 * only for a Superadmin's invite (clients can't write this table at all).
 */
export function pendingInviteRow(p: {
    email: string;
    organizationId: string;
    role: string;
    orgRoleId: string | null;
    createdBy: string;
    isSuperadmin: boolean;
}) {
    return {
        email: p.email,
        organization_id: p.organizationId,
        role: p.role,
        org_role_id: p.orgRoleId || null,
        created_by: p.createdBy,
        bypass_limits: p.isSuperadmin,
    };
}

/** Invites one admin may send per 15 minutes (a Superadmin is exempt). */
export const INVITE_LIMIT = 60;

/**
 * Where the invite link may land. The client sends its own origin +
 * /accept-invite; anything else (another site, another path) falls back to
 * the app URL, so an invite can never deliver someone's sign-in to a page an
 * attacker controls — even if the Auth redirect allowlist were too broad.
 */
export function safeInviteRedirect(requested: string, appUrl: string | undefined): string {
    const fallbackOrigin = originOf(appUrl);
    const fallback = fallbackOrigin ? `${fallbackOrigin}/accept-invite` : '';
    let url: URL;
    try {
        url = new URL(requested);
    } catch {
        return fallback;
    }
    if (url.pathname !== '/accept-invite' || url.search || url.hash || url.username || url.password) return fallback;
    const allowed = new Set(['https://shiftella.app', 'https://www.shiftella.app', 'https://dev.shiftella.app']);
    if (fallbackOrigin) allowed.add(fallbackOrigin);
    // A local dev server (http + a port). Not https://localhost: that is the
    // Android app's own WebView origin, which an invitee's browser can't open —
    // those invites fall back to the app URL.
    const local = url.protocol === 'http:' && url.port !== '' && (url.hostname === 'localhost' || url.hostname === '127.0.0.1');
    return allowed.has(url.origin) || local ? `${url.origin}/accept-invite` : fallback;
}

function originOf(u: string | undefined): string | null {
    if (!u) return null;
    try {
        return new URL(u).origin;
    } catch {
        return null;
    }
}

/**
 * Supabase Auth's error for inviteUserByEmail, reduced to a code the client
 * translates. Raw Auth messages are never sent back (they expose internals).
 */
export function inviteAuthErrorCode(code: string | undefined | null): string {
    switch (code) {
        case 'email_exists':
        case 'user_already_exists':
            return 'email_exists';
        case 'email_address_invalid':
            return 'email_address_invalid';
        case 'over_email_send_rate_limit':
        case 'over_request_rate_limit':
            return 'over_email_send_rate_limit';
        default:
            return 'INVITE_FAILED';
    }
}

/** For a PostgREST `ilike` match that means "equals, ignoring case". */
export function escapeLike(s: string): string {
    return s.replace(/[\\%_]/g, (c) => `\\${c}`);
}
