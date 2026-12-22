// Deno tests for the invite-employee helpers. Run from a copy outside the repo
// (the root package.json confuses Deno's npm resolution):
//   cp -R supabase/functions /tmp/fn && cd /tmp/fn && deno test _shared/invite_test.ts
import { deepStrictEqual, strictEqual } from 'node:assert';
import { escapeLike, inviteAuthErrorCode, memberLimitRefusal, pendingInviteRow, safeInviteRedirect } from './invite.ts';

Deno.test('memberLimitRefusal: under / at the limit, unlimited, Superadmin', () => {
    strictEqual(memberLimitRefusal(false, 5, 4), null);
    deepStrictEqual(memberLimitRefusal(false, 5, 5), {
        error: 'Your plan allows up to 5 members. Upgrade in Billing to add more.',
        code: 'PLAN_LIMIT_MEMBERS',
        limit: 5,
    });
    strictEqual(memberLimitRefusal(false, 15, 23)?.code, 'PLAN_LIMIT_MEMBERS');
    strictEqual(memberLimitRefusal(false, null, 400), null);
    strictEqual(memberLimitRefusal(false, 5, null), null);
    strictEqual(memberLimitRefusal(true, 5, 5), null);
    strictEqual(memberLimitRefusal(true, 5, 50), null);
});

Deno.test('pendingInviteRow: bypass_limits only for a Superadmin', () => {
    const base = { email: 'a@b.cz', organizationId: 'org', role: 'Employee', orgRoleId: '', createdBy: 'me' };
    deepStrictEqual(pendingInviteRow({ ...base, isSuperadmin: false }), {
        email: 'a@b.cz',
        organization_id: 'org',
        role: 'Employee',
        org_role_id: null,
        created_by: 'me',
        bypass_limits: false,
    });
    strictEqual(pendingInviteRow({ ...base, orgRoleId: 'r1', isSuperadmin: true }).bypass_limits, true);
    strictEqual(pendingInviteRow({ ...base, orgRoleId: 'r1', isSuperadmin: true }).org_role_id, 'r1');
});

Deno.test('safeInviteRedirect: own origins pass, anything else falls back to the app', () => {
    const app = 'https://shiftella.app';
    strictEqual(safeInviteRedirect('https://shiftella.app/accept-invite', app), 'https://shiftella.app/accept-invite');
    strictEqual(safeInviteRedirect('https://dev.shiftella.app/accept-invite', app), 'https://dev.shiftella.app/accept-invite');
    strictEqual(safeInviteRedirect('http://localhost:5173/accept-invite', app), 'http://localhost:5173/accept-invite');
    // The Android app's WebView origin (Capacitor) and iOS's are no use in an email.
    strictEqual(safeInviteRedirect('https://localhost/accept-invite', app), 'https://shiftella.app/accept-invite');
    strictEqual(safeInviteRedirect('capacitor://localhost/accept-invite', app), 'https://shiftella.app/accept-invite');
    strictEqual(safeInviteRedirect('https://evil.example/accept-invite', app), 'https://shiftella.app/accept-invite');
    strictEqual(safeInviteRedirect('https://shiftella.app.evil.example/accept-invite', app), 'https://shiftella.app/accept-invite');
    strictEqual(safeInviteRedirect('https://shiftella.app/somewhere', app), 'https://shiftella.app/accept-invite');
    strictEqual(safeInviteRedirect('https://shiftella.app/accept-invite?next=//evil', app), 'https://shiftella.app/accept-invite');
    strictEqual(safeInviteRedirect('javascript:alert(1)', app), 'https://shiftella.app/accept-invite');
    strictEqual(safeInviteRedirect('', undefined), '');
});

Deno.test('inviteAuthErrorCode: known Auth codes kept, the rest generic', () => {
    strictEqual(inviteAuthErrorCode('email_exists'), 'email_exists');
    strictEqual(inviteAuthErrorCode('user_already_exists'), 'email_exists');
    strictEqual(inviteAuthErrorCode('over_request_rate_limit'), 'over_email_send_rate_limit');
    strictEqual(inviteAuthErrorCode('unexpected_failure'), 'INVITE_FAILED');
    strictEqual(inviteAuthErrorCode(undefined), 'INVITE_FAILED');
});

Deno.test('escapeLike: wildcards are literal', () => {
    strictEqual(escapeLike('jan_novak%x@a.cz'), 'jan\\_novak\\%x@a.cz');
});
