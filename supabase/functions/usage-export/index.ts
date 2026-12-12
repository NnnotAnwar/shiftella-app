// =============================================================================
// EDGE FUNCTION: usage-export   (verify_jwt = false — the bearer token is the auth)
// -----------------------------------------------------------------------------
// GET /functions/v1/usage-export?from=YYYY-MM-DD&to=YYYY-MM-DD
//   Authorization: Bearer <USAGE_EXPORT_TOKEN>
//   → { generated_at, from, to, rows: [{ day, platform, app_version, os,
//       country, signed_in, devices, opens }] }
//
// Feeds the owner's own dashboard (anwar-os) with the anonymous app-open count
// (public.app_open_daily, migration 20261212120000_app_opens.sql). Only
// aggregates leave: `visitor`, first_at and last_at are never read.
//   • Token: secret USAGE_EXPORT_TOKEN (the owner sets it; unset → every call
//     is 401), compared in constant time. Wrong / missing → 401, empty body.
//   • `to` defaults to today (Europe/Prague), `from` to 30 days before `to`,
//     clamped to today − 400 days (retention). Bad dates → 400 {"error"}.
//   • GET only; Cache-Control: no-store.
// =============================================================================

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { timingSafeEqual } from '../_shared/telegram.ts';
import { aggregate, parseRange, type RawRow } from './usage.ts';

const PAGE = 1000;

function json(status: number, body: unknown) {
    return new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
    });
}

function empty(status: number, extra: Record<string, string> = {}) {
    return new Response(null, { status, headers: { 'Cache-Control': 'no-store', ...extra } });
}

Deno.serve(async (req) => {
    if (req.method !== 'GET') return empty(405, { Allow: 'GET' });

    const secret = Deno.env.get('USAGE_EXPORT_TOKEN') ?? '';
    const auth = req.headers.get('authorization') ?? '';
    const given = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
    if (secret.length < 32 || !given || !timingSafeEqual(given, secret)) return empty(401);

    const range = parseRange(new URL(req.url).searchParams, new Date());
    if ('error' in range) return json(400, { error: range.error });

    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
        auth: { persistSession: false },
    });

    const rows: RawRow[] = [];
    for (let offset = 0; ; offset += PAGE) {
        const { data, error } = await admin
            .from('app_open_daily')
            .select('day, platform, app_version, os, country, signed_in, opens')
            .gte('day', range.from)
            .lte('day', range.to)
            .order('day', { ascending: true })
            .order('platform', { ascending: true })
            .order('visitor', { ascending: true })
            .range(offset, offset + PAGE - 1);
        if (error) {
            console.error('usage-export read failed', error.message);
            return json(500, { error: 'read failed' });
        }
        rows.push(...((data ?? []) as RawRow[]));
        if (!data || data.length < PAGE) break;
    }

    return json(200, { generated_at: new Date().toISOString(), from: range.from, to: range.to, rows: aggregate(rows) });
});
