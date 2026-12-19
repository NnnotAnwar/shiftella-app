// =============================================================================
// EDGE FUNCTION: kiosk-avatars   (verify_jwt = false — the kiosk token is the auth)
// -----------------------------------------------------------------------------
// POST { token, paths: string[] } → { urls: { [path]: signedUrl } }
//
// The kiosk tablet has no session, so it can't read the private `avatars`
// bucket. kiosk_info (venue-network checked) gives it each member's photo
// path; this signs short-lived (1 h) links for those paths — only paths inside
// the paired tablet's own organization, only for a live (not revoked) pairing.
// The tablet downloads them into blob: URLs (CSP img-src allows blob:).
// =============================================================================

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { pickAvatarPaths, tokenHash } from './avatars.ts';

const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function json(body: unknown, status = 200) {
    return new Response(JSON.stringify(body), {
        status,
        headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    });
}

Deno.serve(async (req) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
    if (req.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);

    let body: { token?: unknown; paths?: unknown };
    try {
        body = await req.json();
    } catch {
        return json({ error: 'Bad request.' }, 400);
    }
    const token = typeof body.token === 'string' ? body.token : '';
    if (token.length < 20 || token.length > 200) return json({ error: 'unpaired' }, 401);

    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
        auth: { persistSession: false },
    });
    const { data: dev } = await admin
        .from('kiosk_devices')
        .select('organization_id')
        .eq('token_hash', await tokenHash(token))
        .is('revoked_at', null)
        .maybeSingle();
    if (!dev?.organization_id) return json({ error: 'unpaired' }, 401);

    const paths = pickAvatarPaths(dev.organization_id as string, body.paths);
    if (paths.length === 0) return json({ urls: {} });
    const { data, error } = await admin.storage.from('avatars').createSignedUrls(paths, 3600);
    if (error) {
        console.error('[kiosk-avatars] sign failed', error.message);
        return json({ urls: {} });
    }
    const urls: Record<string, string> = {};
    for (const r of data ?? []) if (r.path && r.signedUrl && !r.error) urls[r.path] = r.signedUrl;
    return json({ urls });
});
