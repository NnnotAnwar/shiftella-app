// =============================================================================
// EDGE FUNCTION: delete-account  (GDPR — right to erasure, self-service)
// -----------------------------------------------------------------------------
// Lets a signed-in user delete their OWN account. Deletes the auth.users row
// with the service_role key, which CASCADES to public.profiles and everything
// that references it (shifts, scheduled_shifts, time_off, device_tokens,
// notification_preferences, audit rows) via ON DELETE CASCADE.
//
// Guardrails (so a deletion can't orphan an organization), see _shared/leaveGuard.ts:
//   * Superadmin cannot self-delete (they administer the whole system).
//   * The Head Admin (rank 40) of an org that still has other members cannot
//     self-delete until another member is Head Admin too.
//   * The last remaining admin (rank >= 30) of an org that still has other
//     members cannot self-delete — they must promote another admin first.
//
// Billing: when the caller is the LAST person in their organization, its paid
// Stripe subscription is cancelled first (immediately, no refund) — otherwise
// nobody would be left to stop it and the card would keep being charged. If
// Stripe can't be reached the account is NOT deleted (500), so we never leave
// a subscription billing an empty organization. Once the account is gone, the
// empty organization itself is deleted (delete_empty_organization).
//
// Every error carries a machine `code` the app translates (admin/deleteErrors.ts).
// Authorization is derived from the CALLER's JWT — the body carries nothing.
// =============================================================================

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { cancelOrgSubscription, syncSeats } from '../_shared/billing.ts';
import { avatarPaths, memberDocumentPaths, removeAvatarFiles, removeDocumentFiles } from '../_shared/documents.ts';
import { leaveBlock, rankOfPerson } from '../_shared/leaveGuard.ts';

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

/** An error the app shows in the person's language, by `code` (English `error` for logs). */
const fail = (code: string, error: string, status: number) => json({ error, code }, status);

Deno.serve(async (req) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
    if (req.method !== 'POST') return fail('METHOD_NOT_ALLOWED', 'Method not allowed.', 405);

    try {
        const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
        const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')!;
        const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

        const authHeader = req.headers.get('Authorization');
        if (!authHeader) return fail('SESSION_EXPIRED', 'Missing Authorization header.', 401);

        // 1. Identify the caller from their JWT.
        const callerClient = createClient(SUPABASE_URL, ANON_KEY, {
            global: { headers: { Authorization: authHeader } },
        });
        const {
            data: { user: caller },
            error: callerError,
        } = await callerClient.auth.getUser();
        if (callerError || !caller) return fail('SESSION_EXPIRED', 'Invalid or expired session.', 401);

        // 2. Service-role client — bypasses RLS for the trusted checks + delete.
        const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
            auth: { autoRefreshToken: false, persistSession: false },
        });

        // 3. Load the caller's profile.
        const { data: profile, error: pErr } = await admin
            .from('profiles')
            .select('organization_id, role, org_role_id')
            .eq('id', caller.id)
            .single();
        if (pErr || !profile) return fail('PROFILE_NOT_FOUND', 'Profile not found.', 404);

        if (profile.role === 'Superadmin') {
            return fail('SUPERADMIN_SELF_DELETE', 'Superadmins cannot delete their own account. Contact support.', 403);
        }

        // 4. Orphan guard: the Head Admin / the last admin of an org with other
        //    members must hand over first. Ranks follow the organization's role
        //    positions (like profile_rank()), not only the legacy level.
        //    Demo people (sample data, profiles.demo_batch) are not members: they
        //    neither block the owner nor keep the organization alive —
        //    delete_empty_organization removes them with the organization.
        const [peersRes, orgRolesRes, levelsRes] = await Promise.all([
            admin
                .from('profiles')
                .select('role, org_role_id')
                .eq('organization_id', profile.organization_id)
                .neq('id', caller.id)
                // Same rule as delete_empty_organization: demo = a demo batch AND the
                // demo e-mail domain. Anyone else counts (so the two never disagree).
                .or('demo_batch.is.null,email.is.null,email.not.ilike.*@demo.shiftella.invalid'),
            admin.from('org_roles').select('id, sort').eq('organization_id', profile.organization_id),
            admin.from('roles').select('name, rank'),
        ]);
        if (peersRes.error || orgRolesRes.error || levelsRes.error) {
            return fail('ORG_CHECK_FAILED', 'Could not check your organization. Try again.', 500);
        }
        const orgRoleSort = new Map((orgRolesRes.data ?? []).map((r) => [String(r.id), Number(r.sort)]));
        const levelRank = new Map((levelsRes.data ?? []).map((r) => [String(r.name), Number(r.rank)]));
        const others = (peersRes.data ?? []).map((o) => ({
            rank: rankOfPerson(o, orgRoleSort, levelRank),
            superadmin: o.role === 'Superadmin',
        }));
        const blocked = leaveBlock(rankOfPerson(profile, orgRoleSort, levelRank), others);
        if (blocked === 'LAST_OWNER') {
            return fail(
                'LAST_OWNER',
                'You are the Head Admin of your organization. Make another member Head Admin before deleting your account.',
                409,
            );
        }
        if (blocked === 'LAST_ADMIN') {
            return fail('LAST_ADMIN', 'You are the last admin of your organization. Promote another admin before deleting your account.', 409);
        }

        // 4b. Last person out: stop the organization's paid subscription first.
        const lastOut = others.length === 0;
        if (lastOut) {
            try {
                await cancelOrgSubscription(admin, profile.organization_id);
            } catch (err) {
                console.error('[delete-account] could not cancel the subscription', profile.organization_id, err instanceof Error ? err.message : err);
                return fail(
                    'SUBSCRIPTION_CANCEL_FAILED',
                    'Your subscription could not be cancelled, so the account was not deleted. Try again or contact support@shiftella.app.',
                    500,
                );
            }
        }

        // 5. Log the departure (the org keeps the record), then delete the auth
        //    user — cascades to all their data. A failed delete takes it back.
        //    Their documents' files are listed first (the rows cascade away).
        const docPaths = await memberDocumentPaths(admin, caller.id, profile.organization_id);
        const photoPaths = await avatarPaths(admin, caller.id, profile.organization_id);
        const { data: logId } = await admin.rpc('log_member_event', {
            p_org: profile.organization_id,
            p_action: 'member_left',
            p_actor: caller.id,
            p_subject: caller.id,
        });
        const { error: delErr } = await admin.auth.admin.deleteUser(caller.id);
        if (delErr) {
            if (logId) await admin.from('shift_audit_log').delete().eq('id', logId);
            console.error('[delete-account] deleteUser failed', delErr.message);
            return fail('DELETE_FAILED', 'Could not delete the account. Try again.', 400);
        }

        // GDPR: their contracts / certificates and profile photo go with them.
        await removeDocumentFiles(admin, docPaths);
        await removeAvatarFiles(admin, photoPaths);

        if (lastOut) {
            // 6. Nobody left: remove the empty organization (locations, rota,
            //    settings, subscription row, demo people — like
            //    delete_organization). The SQL function re-checks that no real
            //    profile is left (someone may have joined meanwhile); a failure
            //    here doesn't undo the deletion.
            const { error: orgErr } = await admin.rpc('delete_empty_organization', { p_org: profile.organization_id });
            if (orgErr) console.error('[delete-account] could not delete the empty organization', profile.organization_id, orgErr.message);
        } else {
            // Business bills per member — keep the Stripe quantity in step (best effort).
            await syncSeats(admin, profile.organization_id);
        }

        return json({ success: true }, 200);
    } catch (err) {
        console.error('[delete-account] unexpected error', err);
        return fail('UNEXPECTED', 'Unexpected error.', 500);
    }
});
