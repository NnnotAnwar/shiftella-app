// =============================================================================
// EDGE FUNCTION: delete-employee
// -----------------------------------------------------------------------------
// Fully deprovisions a member: deletes the auth.users row with the service_role
// key, which CASCADES to public.profiles and public.shifts (FKs are ON DELETE
// CASCADE). The old client-side path deleted only the profiles row, leaving an
// orphaned auth user who could still authenticate — a security/lifecycle gap.
//
// Authorization is derived from the CALLER's JWT (never the body):
//   * Superadmin            -> may delete anyone (except self).
//   * Admin/Head Admin (>=30)-> may delete a strictly lower-ranked member in
//                               their OWN organization.
//   * Everyone else         -> rejected.
// Every error carries a machine `code` the app translates (admin/deleteErrors.ts).
// =============================================================================

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { syncSeats } from '../_shared/billing.ts';
import { avatarPaths, memberDocumentPaths, removeAvatarFiles, removeDocumentFiles } from '../_shared/documents.ts';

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

/** An error the app shows in the admin's language, by `code` (English `error` for logs). */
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

        // 2. Admin (service_role) client — bypasses RLS for trusted operations.
        const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
            auth: { autoRefreshToken: false, persistSession: false },
        });

        // 3. Parse + validate input.
        const body = await req.json().catch(() => ({}));
        const targetId = body.user_id ? String(body.user_id) : '';
        if (!targetId) return fail('USER_ID_REQUIRED', 'A user_id is required.', 400);
        if (targetId === caller.id) return fail('CANNOT_DELETE_SELF', 'You cannot delete your own account.', 400);

        // 4. Load caller + target profiles and their ranks.
        const { data: callerProfile, error: cpErr } = await admin
            .from('profiles')
            .select('organization_id, role')
            .eq('id', caller.id)
            .single();
        if (cpErr || !callerProfile) return fail('PROFILE_NOT_FOUND', 'Caller profile not found.', 403);

        const { data: targetProfile, error: tpErr } = await admin
            .from('profiles')
            .select('organization_id, role')
            .eq('id', targetId)
            .single();
        if (tpErr || !targetProfile) return fail('TARGET_NOT_FOUND', 'Target user not found.', 404);

        // Hierarchy rank = position of each person's organization role (#124).
        const [{ data: callerRank }, { data: targetRank }, { data: mayDelete }] = await Promise.all([
            admin.rpc('profile_rank', { p_user: caller.id }),
            admin.rpc('profile_rank', { p_user: targetId }),
            admin.rpc('profile_has_permission', { p_user: caller.id, p_area: 'members', p_action: 'delete' }),
        ]);
        const isSuperadmin = callerProfile.role === 'Superadmin';

        // 5. Authorize (mirrors RLS + canManageMember): Team delete permission,
        //    same organization, strictly above the target in the hierarchy.
        const allowed =
            isSuperadmin ||
            (!!mayDelete &&
                callerProfile.organization_id === targetProfile.organization_id &&
                Number(targetRank ?? 0) < Number(callerRank ?? 0));
        if (!allowed) return fail('NOT_ALLOWED', 'You are not allowed to remove this member.', 403);

        // 6. Log it while the name still resolves, then delete the auth user —
        //    cascades to profiles + shifts. A failed delete takes the entry back.
        //    Their documents' files are listed first (the rows cascade away).
        const docPaths = await memberDocumentPaths(admin, targetId, targetProfile.organization_id);
        const photoPaths = await avatarPaths(admin, targetId, targetProfile.organization_id);
        const { data: logId } = await admin.rpc('log_member_event', {
            p_org: targetProfile.organization_id,
            p_action: 'member_removed',
            p_actor: caller.id,
            p_subject: targetId,
        });
        const { error: delErr } = await admin.auth.admin.deleteUser(targetId);
        if (delErr) {
            if (logId) await admin.from('shift_audit_log').delete().eq('id', logId);
            console.error('[delete-employee] deleteUser failed', delErr.message);
            return fail('DELETE_FAILED', 'Could not delete the account. Try again.', 400);
        }

        // GDPR: their contracts / certificates and profile photo go with them.
        await removeDocumentFiles(admin, docPaths);
        await removeAvatarFiles(admin, photoPaths);

        // Business bills per member — keep the Stripe quantity in step (best effort).
        await syncSeats(admin, targetProfile.organization_id);

        return json({ success: true }, 200);
    } catch (err) {
        console.error('[delete-employee] unexpected error', err);
        return fail('UNEXPECTED', 'Unexpected error.', 500);
    }
});
