// =============================================================================
// EDGE FUNCTION: site-monitor   (verify_jwt = false)
// -----------------------------------------------------------------------------
// GET  → 200 {"ok":true} when edge functions and the database answer, else 503.
//        Public health check; reads one public setting, reveals nothing.
// POST → one round of uptime checks, called by pg_cron every 5 minutes through
//        public.site_monitor_tick() (pg_net, service-role bearer from Vault).
//        Stores it with record_uptime() and tells the platform Superadmin's
//        linked Telegram once when a target goes down and once when it is back.
//
// Runs on Supabase, not on the web server it watches. See docs/ops-monitoring.md.
// Deploy: supabase functions deploy site-monitor --no-verify-jwt
// =============================================================================

import { isTrustedCaller } from '../_shared/callerAuth.ts';
import { json, serviceClient } from '../_shared/billing.ts';
import { sendMessage } from '../_shared/telegram.ts';
import { type Alert, alertText, checkTarget, targetsFor } from './monitor.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SERVICE_ROLE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

async function operatorChats(admin: ReturnType<typeof serviceClient>): Promise<number[]> {
    const { data: people, error } = await admin.from('profiles').select('id').eq('role', 'Superadmin');
    if (error) throw new Error(error.message);
    const { data: links, error: linkError } = await admin.from('telegram_links').select('chat_id')
        .in('user_id', (people ?? []).map((p: { id: string }) => p.id));
    if (linkError) throw new Error(linkError.message);
    return (links ?? []).map((l: { chat_id: number }) => l.chat_id);
}

Deno.serve(async (req) => {
    if (req.method === 'GET') {
        const { error } = await serviceClient().rpc('billing_free_beta');
        if (error) console.error('[site-monitor] health', error.message);
        return json({ ok: !error }, error ? 503 : 200);
    }
    if (req.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);
    if (!(await isTrustedCaller(req, { serviceKey: SERVICE_ROLE, supabaseUrl: SUPABASE_URL }))) {
        return json({ error: 'unauthorized' }, 401);
    }
    try {
        const admin = serviceClient();
        const results = await Promise.all(targetsFor(SUPABASE_URL).map((t) => checkTarget(t)));
        const { data, error } = await admin.rpc('record_uptime', { p_results: results });
        if (error) throw new Error(error.message);

        const alerts = (data ?? []) as Alert[];
        const chats = alerts.length ? await operatorChats(admin) : [];
        for (const a of alerts) {
            const sent = await Promise.all(chats.map((chat) => sendMessage(chat, alertText(a))));
            // Nobody reached: stays unsent, so the next round tries again.
            if (sent.some((r) => r.ok)) await admin.rpc('mark_uptime_alerted', { p_id: a.id, p_kind: a.kind });
        }
        return json({ ok: true, results, alerts: alerts.length });
    } catch (err) {
        console.error('[site-monitor]', err instanceof Error ? err.message : String(err));
        return json({ error: 'Unexpected error.' }, 500);
    }
});
