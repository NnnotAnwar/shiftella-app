// =============================================================================
// EDGE FUNCTION: telegram-app
// -----------------------------------------------------------------------------
// Backend of the Telegram Mini App (/tg in the web app, opened from the bot's
// menu button). No Supabase session: the caller proves who they are with the
// Mini App launch data Telegram signed with our bot token (header
// X-Telegram-Init-Data, see initData.ts). Its user id is the private chat id,
// so everything runs through the same act-as RPCs and rules as the bot.
//
//   POST { op: 'home' }                          everything the Mini App shows
//   POST { op: 'claim', id }                     take an open shift
//   POST { op: 'confirm', from, to }             confirm my published shifts in [from, to)
//   POST { op: 'decide', kind, id, approve }     approve / decline a request
//
// Deliberately NO clock-in / clock-out (product rule: never via Telegram).
// Errors carry a code, never personal data; nothing here logs ids or names.
//
// Deploy: supabase functions deploy telegram-app --no-verify-jwt
// Secrets: TELEGRAM_BOT_TOKEN (+ default SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY).
// =============================================================================

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { normalizeLang } from '../_shared/telegram.ts';
import { daysWindow, monthWindow, workedNetHours } from '../telegram-webhook/bot.ts';
import { validateInitData } from './initData.ts';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
});
const BOT_TOKEN = Deno.env.get('TELEGRAM_BOT_TOKEN') ?? '';

/** Days of my upcoming shifts the Mini App lists. */
const SHIFT_DAYS = 14;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const KINDS = new Set(['timeoff', 'name', 'swap', 'member']);

const CORS = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info, x-telegram-init-data',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

interface Ctx {
    user_id: string;
    organization_id: string | null;
    first_name: string | null;
    language: string;
    allowed: boolean;
    can_review: boolean;
}

const fullName = (p: { first_name?: string | null; last_name?: string | null } | null | undefined) =>
    [p?.first_name, p?.last_name].filter(Boolean).join(' ') || '—';
const locName = (l: unknown) => (l as { name?: string } | null)?.name ?? null;

async function home(chatId: number, ctx: Ctx) {
    const now = new Date();
    const upcoming = daysWindow(now, SHIFT_DAYS);
    const today = daysWindow(now, 1);
    const month = monthWindow(now, 0);

    const [mineQ, todayQ, workedQ, plannedQ, openQ, briefQ, reqQ] = await Promise.all([
        admin
            .from('scheduled_shifts')
            .select('id, starts_at, ends_at, all_day, locations(name), shift_confirmations(scheduled_shift_id)')
            .eq('user_id', ctx.user_id)
            .eq('organization_id', ctx.organization_id)
            .eq('published', true)
            .gt('ends_at', now.toISOString())
            .lt('starts_at', upcoming.to.toISOString())
            .order('starts_at')
            .limit(40),
        admin
            .from('scheduled_shifts')
            .select('user_id, location_id, starts_at, ends_at, all_day, locations(name), profiles:user_id(first_name, last_name)')
            .eq('organization_id', ctx.organization_id)
            .eq('published', true)
            .lt('starts_at', today.to.toISOString())
            .gt('ends_at', today.from.toISOString())
            .order('starts_at')
            .limit(200),
        admin
            .from('shifts')
            .select('started_at, ended_at')
            .eq('user_id', ctx.user_id)
            .eq('organization_id', ctx.organization_id)
            .gte('started_at', month.from.toISOString())
            .lt('started_at', month.to.toISOString())
            .limit(500),
        admin
            .from('scheduled_shifts')
            .select('starts_at, ends_at, all_day')
            .eq('user_id', ctx.user_id)
            .eq('organization_id', ctx.organization_id)
            .eq('published', true)
            .gte('starts_at', month.from.toISOString())
            .lt('starts_at', month.to.toISOString())
            .limit(500),
        admin.rpc('telegram_open_shifts', { p_chat_id: chatId }),
        admin.rpc('manager_brief', { p_user: ctx.user_id }),
        ctx.can_review ? admin.rpc('telegram_pending_requests', { p_chat_id: chatId }) : Promise.resolve({ data: [], error: null }),
    ]);
    if (mineQ.error || todayQ.error || workedQ.error || plannedQ.error || openQ.error) throw new Error('home: query');

    const shifts = (mineQ.data ?? []).map((s: Record<string, unknown>) => ({
        id: s.id as string,
        starts_at: s.starts_at as string,
        ends_at: s.ends_at as string,
        all_day: !!s.all_day,
        location: locName(s.locations),
        confirmed: Array.isArray(s.shift_confirmations) ? s.shift_confirmations.length > 0 : !!s.shift_confirmations,
    }));

    // Today: my shift(s) and colleagues at the same place(s) (the bot's /today rule).
    const all = (todayQ.data ?? []) as Record<string, unknown>[];
    const mine = all.filter((s) => s.user_id === ctx.user_id);
    const myLocs = new Set(mine.map((s) => s.location_id ?? null));
    const team = all
        .filter((s) => s.user_id !== ctx.user_id && myLocs.has(s.location_id ?? null))
        .slice(0, 40)
        .map((s) => ({
            name: fullName(s.profiles as { first_name?: string; last_name?: string }),
            starts_at: s.starts_at as string,
            ends_at: s.ends_at as string,
            all_day: !!s.all_day,
            location: locName(s.locations),
        }));

    const worked = (workedQ.data ?? []) as { started_at: string; ended_at: string | null }[];
    const planned = (plannedQ.data ?? []) as { starts_at: string; ends_at: string; all_day: boolean }[];

    return {
        me: { first_name: ctx.first_name, language: normalizeLang(ctx.language), can_review: ctx.can_review },
        shifts,
        today: { mine: mine.map((s) => ({ starts_at: s.starts_at, ends_at: s.ends_at, all_day: !!s.all_day, location: locName(s.locations) })), team },
        hours: {
            month: month.from.toISOString(),
            worked: workedNetHours(worked, now.getTime()),
            worked_shifts: worked.length,
            planned: workedNetHours(
                planned.filter((p) => !p.all_day).map((p) => ({ started_at: p.starts_at, ended_at: p.ends_at })),
                now.getTime(),
            ),
            planned_shifts: planned.length,
        },
        open: openQ.data ?? [],
        // Managers+ only (the RPC returns null for members); errors just hide it.
        brief: briefQ.error ? null : (briefQ.data ?? null),
        requests: reqQ.error ? [] : (reqQ.data ?? []),
    };
}

Deno.serve(async (req) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
    if (req.method !== 'POST') return json({ error: 'method' }, 405);

    const auth = await validateInitData(req.headers.get('x-telegram-init-data'), BOT_TOKEN);
    if (!auth.ok) return json({ error: auth.reason === 'expired' ? 'expired' : 'unauthorized' }, 401);
    const chatId = auth.user.id;

    let body: Record<string, unknown>;
    try {
        const raw = await req.text();
        if (raw.length > 10_000) return json({ error: 'bad_request' }, 400);
        body = raw ? JSON.parse(raw) : {};
    } catch {
        return json({ error: 'bad_request' }, 400);
    }

    try {
        const { data, error } = await admin.rpc('telegram_context', { p_chat_id: chatId });
        if (error) throw new Error(`context: ${error.code ?? 'rpc'}`);
        // Telegram account not linked to anyone in Shiftella yet.
        if (!data) return json({ error: 'not_linked', language: normalizeLang(auth.user.language_code) });
        const ctx = data as Ctx;
        // The bot (and so the Mini App) is a paid-plan feature, like in the bot.
        if (!ctx.allowed) return json({ error: 'plan', language: normalizeLang(ctx.language) });

        switch (body.op) {
            case 'home':
                return json(await home(chatId, ctx));
            case 'claim': {
                if (typeof body.id !== 'string' || !UUID.test(body.id)) return json({ error: 'bad_request' }, 400);
                const r = await admin.rpc('telegram_claim_open_shift', { p_chat_id: chatId, p_id: body.id });
                return json({ result: r.error ? 'error' : String(r.data) });
            }
            case 'confirm': {
                const from = new Date(String(body.from));
                const to = new Date(String(body.to));
                if (isNaN(from.getTime()) || isNaN(to.getTime()) || to <= from || to.getTime() - from.getTime() > 62 * 86_400_000) {
                    return json({ error: 'bad_request' }, 400);
                }
                const r = await admin.rpc('telegram_confirm_shifts', { p_chat_id: chatId, p_from: from.toISOString(), p_to: to.toISOString() });
                return json({ result: r.error || typeof r.data !== 'number' || r.data < 0 ? 'error' : 'ok', count: r.data ?? 0 });
            }
            case 'decide': {
                if (!ctx.can_review) return json({ result: 'not_allowed' });
                if (typeof body.id !== 'string' || !UUID.test(body.id) || !KINDS.has(String(body.kind)) || typeof body.approve !== 'boolean') {
                    return json({ error: 'bad_request' }, 400);
                }
                const r = await admin.rpc('telegram_decide', { p_chat_id: chatId, p_kind: body.kind, p_id: body.id, p_approve: body.approve });
                return json({ result: r.error ? 'error' : String(r.data) });
            }
            default:
                return json({ error: 'bad_request' }, 400);
        }
    } catch (err) {
        console.error('[telegram-app]', err instanceof Error ? err.message : 'unknown error');
        return json({ error: 'server' }, 500);
    }
});
