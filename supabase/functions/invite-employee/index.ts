// =============================================================================
// EDGE FUNCTION: invite-employee
// -----------------------------------------------------------------------------
// Invites a new user by email and provisions them into an organization with a
// role. Runs server-side with the service_role key (never exposed to clients).
//
// Authorization is derived from the CALLER's JWT, not the request body:
//   * Superadmin      -> may invite into ANY organization, with ANY role.
//   * Org admin       -> forced into their OWN organization; cannot assign
//     (is_admin role)    the Superadmin role.
//   * Everyone else   -> rejected.
//
// The chosen organization + role travel as user metadata and are applied
// atomically by the handle_new_user trigger (see the companion migration).
// Plan member limit: org admins are refused at it (PLAN_LIMIT_MEMBERS); a
// Superadmin may invite past it — the pending invite is marked bypass_limits
// and the database's member-limit trigger honours that. Every refusal carries
// a `code` the client translates (see _shared/invite.ts).
// Custom roles (#124): the client sends an organization role (`org_role_id`);
// its LEVEL must sit below the caller's, and the caller needs the Team
// (members) write permission.
// =============================================================================

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { syncSeats } from '../_shared/billing.ts';
import { INVITE_LIMIT, escapeLike, inviteAuthErrorCode, memberLimitRefusal, pendingInviteRow, safeInviteRedirect } from '../_shared/invite.ts';

const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function json(body: unknown, status = 200) {
    return new Response(JSON.stringify(body), {
        status,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
}

Deno.serve(async (req) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
    if (req.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);

    try {
        const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
        const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')!;
        const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

        const authHeader = req.headers.get('Authorization');
        if (!authHeader) return json({ error: 'Missing Authorization header.' }, 401);

        // 1. Identify the caller from their JWT.
        const callerClient = createClient(SUPABASE_URL, ANON_KEY, {
            global: { headers: { Authorization: authHeader } },
        });
        const {
            data: { user: caller },
            error: callerError,
        } = await callerClient.auth.getUser();
        if (callerError || !caller) return json({ error: 'Invalid or expired session.' }, 401);

        // 2. Admin (service_role) client — bypasses RLS for trusted operations.
        const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
            auth: { autoRefreshToken: false, persistSession: false },
        });

        // 3. Load the caller's profile + their role rank.
        const { data: callerProfile, error: profileError } = await admin
            .from('profiles')
            .select('organization_id, role')
            .eq('id', caller.id)
            .single();
        if (profileError || !callerProfile) return json({ error: 'Caller profile not found.' }, 403);

        const { data: callerRole } = await admin
            .from('roles')
            .select('rank')
            .eq('name', callerProfile.role)
            .single();

        const isSuperadmin = callerProfile.role === 'Superadmin';
        // Hierarchy rank = the position of the caller's organization role.
        const { data: callerPos } = await admin.rpc('profile_rank', { p_user: caller.id });
        const callerRank = isSuperadmin ? 1000 : Number(callerPos ?? callerRole?.rank ?? 0);
        // Inviting needs the Team (members) write permission of the caller's role.
        const { data: mayInvite } = await admin.rpc('profile_has_permission', { p_user: caller.id, p_area: 'members', p_action: 'write' });
        if (!isSuperadmin && !mayInvite) return json({ error: 'You are not allowed to invite users.', code: 'NOT_ALLOWED' }, 403);

        // 4. Parse + validate the request body.
        const body = await req.json().catch(() => ({}));
        const email = String(body.email ?? '').trim().toLowerCase();
        const firstName = body.first_name ? String(body.first_name).trim() : null;
        const lastName = body.last_name ? String(body.last_name).trim() : null;
        let organizationId = body.organization_id ? String(body.organization_id) : '';
        let role = body.role ? String(body.role) : 'Employee';
        const orgRoleId = body.org_role_id ? String(body.org_role_id) : '';
        const redirectTo = body.redirect_to ? String(body.redirect_to) : '';
        const language = body.language === 'cs' ? 'cs' : 'en';

        if (!email || !email.includes('@')) return json({ error: 'A valid email is required.', code: 'EMAIL_INVALID' }, 400);

        // 4b. Invite rate limit per admin (stops invite → delete → invite loops
        //     used to spam or phish through our domain). Every attempt counts.
        if (!isSuperadmin) {
            const key = `inv:${caller.id}`;
            const { data: locked } = await admin.rpc('login_locked', { p_keys: [key] });
            if (locked) return json({ error: 'Too many invitations. Try again in 15 minutes.', code: 'TOO_MANY' }, 429);
            await admin.rpc('login_failed', { p_keys: [key], p_limits: [INVITE_LIMIT] });
        }

        // 5. Apply scoping (server is the source of truth).
        if (!isSuperadmin) {
            organizationId = callerProfile.organization_id; // org admins can only invite into their own org
        }
        if (!organizationId) return json({ error: 'An organization is required.', code: 'ORG_REQUIRED' }, 400);

        // 6. An organization role decides the level (and must belong to the org).
        let targetRank: number | null = null;
        if (orgRoleId) {
            const { data: orgRole } = await admin.from('org_roles').select('id, organization_id, base_role, sort').eq('id', orgRoleId).single();
            if (!orgRole || orgRole.organization_id !== organizationId) return json({ error: 'Unknown role.', code: 'UNKNOWN_ROLE' }, 400);
            role = orgRole.base_role;
            targetRank = Number(orgRole.sort);
        }
        //    Validate the organization, and that the level exists and is ranked
        //    strictly below the caller (you can't invite a peer or superior).
        const [{ data: roleRow }, { data: orgRow }] = await Promise.all([
            admin.from('roles').select('name, rank').eq('name', role).single(),
            admin.from('organizations').select('id, name').eq('id', organizationId).single(),
        ]);
        if (!roleRow) return json({ error: `Unknown role "${role}".`, code: 'UNKNOWN_ROLE' }, 400);
        if (!orgRow) return json({ error: 'Unknown organization.', code: 'UNKNOWN_ORG' }, 400);
        if ((targetRank ?? Number(roleRow.rank)) >= callerRank) {
            return json({ error: 'You cannot invite someone at or above your own role level.', code: 'ROLE_TOO_HIGH' }, 403);
        }

        // Someone who already has an account can't be invited: refuse before
        // writing anything (no stale pending invite, no cross-org user id).
        // Exception: an invitation to THIS organization that was never accepted
        // (the link expired or got lost) — send it again. Checked before the
        // member limit: that person is already counted.
        const { data: existing } = await admin
            .from('profiles')
            .select('id, organization_id, role')
            .ilike('email', escapeLike(email))
            .limit(1);
        if (existing && existing.length > 0) {
            const person = existing[0];
            const { data: authUser } = await admin.auth.admin.getUserById(person.id);
            const u = authUser?.user;
            const pending = !!u?.invited_at && !u?.last_sign_in_at && !u?.email_confirmed_at;
            if (!pending || person.organization_id !== organizationId) {
                return json({ error: 'This address already has a Shiftella account.', code: 'email_exists' }, 409);
            }
            // The caller must outrank the person, as for a new invite.
            const { data: personRole } = await admin.from('roles').select('rank').eq('name', person.role).single();
            if (Number(personRole?.rank ?? 0) >= callerRank) {
                return json({ error: 'You cannot invite someone at or above your own role level.', code: 'ROLE_TOO_HIGH' }, 403);
            }
            // Auth re-sends the invitation e-mail to a user who never confirmed.
            // The profile already exists: its organization and role stay as invited.
            const resendTarget = safeInviteRedirect(redirectTo, Deno.env.get('APP_URL') || Deno.env.get('SITE_URL'));
            const { error: resendError } = await admin.auth.admin.inviteUserByEmail(email, {
                ...(resendTarget ? { redirectTo: resendTarget } : {}),
            });
            if (resendError) {
                const e = resendError as { message?: string; status?: number; code?: string };
                console.error('invite-employee: re-send failed', e.status, e.code, e.message);
                return json({ error: 'Could not send the invitation.', code: inviteAuthErrorCode(e.code) }, 400);
            }
            await admin.rpc('log_member_event', {
                p_org: organizationId,
                p_action: 'member_invited',
                p_actor: caller.id,
                p_subject: person.id,
                p_details: { email, resent: true },
            });
            return json({ success: true, user_id: person.id, resent: true }, 200);
        }

        //    Plan member limit (Free 5; Team and Business have none). The database refuses the
        //    profile too (plan_member_limit trigger); this gives a clear message.
        //    A Superadmin may invite past it (the invite is marked bypass_limits).
        if (!isSuperadmin) {
            const [{ data: planName }, { data: memberCount }] = await Promise.all([
                admin.rpc('org_plan', { p_org: organizationId }),
                admin.rpc('org_member_count', { p_org: organizationId }),
            ]);
            const { data: memberLimit } = await admin.rpc('plan_member_limit', { p_plan: planName ?? 'free' });
            const refusal = memberLimitRefusal(isSuperadmin, memberLimit, memberCount);
            if (refusal) return json(refusal, 402);
        }

        // 7. Send the invitation. The trigger reads this metadata to provision
        //    the profile into the right org + role. The invitee lands on the
        //    app's /accept-invite page (must be allowlisted in Auth settings).
        //    The email template also shows the role's name, who invited them
        //    and is written in `language`.
        const roleName = orgRoleId
            ? (await admin.from('org_roles').select('name').eq('id', orgRoleId).single()).data?.name ?? role
            : role;
        const { data: inviter } = await admin.from('profiles').select('first_name, last_name, username').eq('id', caller.id).single();
        const inviterName = [inviter?.first_name, inviter?.last_name].filter(Boolean).join(' ') || inviter?.username || '';
        // Only our own /accept-invite page — never a URL the caller picked.
        const target = safeInviteRedirect(redirectTo, Deno.env.get('APP_URL') || Deno.env.get('SITE_URL'));

        // The provisioning trigger trusts only this server-written record for
        // the organization and role (auth sets invited_at only after the
        // insert, and user metadata can't be trusted).
        const { error: pendingError } = await admin
            .from('pending_invites')
            .upsert(pendingInviteRow({ email, organizationId, role, orgRoleId, createdBy: caller.id, isSuperadmin }));
        if (pendingError) return json({ error: 'Could not prepare the invitation.', code: 'INVITE_FAILED' }, 500);
        const { data: invited, error: inviteError } = await admin.auth.admin.inviteUserByEmail(email, {
            data: {
                organization_id: organizationId,
                organization_name: orgRow.name, // surfaced in the invite email template
                role,
                ...(orgRoleId ? { org_role_id: orgRoleId } : {}),
                role_name: roleName,
                inviter_name: inviterName,
                language,
                first_name: firstName,
                last_name: lastName,
            },
            ...(target ? { redirectTo: target } : {}),
        });

        if (inviteError) {
            await admin.from('pending_invites').delete().eq('email', email);
            // Log Auth's details for us; the caller only gets a code.
            const e = inviteError as { message?: string; status?: number; code?: string };
            console.error('invite-employee: inviteUserByEmail failed', e.status, e.code, e.message);
            const code = inviteAuthErrorCode(e.code);
            return json({ error: 'Could not send the invitation.', code }, 400);
        }

        // 8. Activity log: who invited whom, with which role.
        if (invited?.user?.id) {
            await admin.rpc('log_member_event', {
                p_org: organizationId,
                p_action: 'member_invited',
                p_actor: caller.id,
                p_subject: invited.user.id,
                p_details: { role_name: roleName, email },
            });
        }

        // 9. Business bills per member — keep the Stripe quantity in step (best effort).
        await syncSeats(admin, organizationId);

        return json({ success: true, user_id: invited?.user?.id ?? null }, 200);
    } catch (err) {
        console.error('invite-employee: unexpected error', err);
        return json({ error: 'Unexpected error.', code: 'INVITE_FAILED' }, 500);
    }
});
