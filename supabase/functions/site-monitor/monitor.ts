// =============================================================================
// site-monitor — the checks themselves (no database, no Telegram). See index.ts.
// =============================================================================

export interface CheckResult {
    target: string;
    ok: boolean;
    status: number | null;
    ms: number;
    error: string | null;
}

export interface Target {
    target: string;
    url: string;
    /** HTTP status that means "up". */
    expect: number;
    /** The page must be the app: contain its root element and a script that loads. */
    app?: boolean;
}

export const PROD_REF = 'dcqvipzjqxpbaymaxhxu';

/**
 * Production watches the public site and its own backend. Preprod runs on another
 * Supabase project, so it watches the one thing production can't report itself:
 * production's backend being down (plus its own site, behind basic auth: 401 = up).
 */
export function targetsFor(supabaseUrl: string): Target[] {
    const backend = { target: 'backend', url: `https://${PROD_REF}.supabase.co/functions/v1/site-monitor`, expect: 200 };
    return supabaseUrl.includes(PROD_REF)
        ? [{ target: 'website', url: 'https://shiftella.app/', expect: 200, app: true }, backend]
        : [{ target: 'dev website', url: 'https://dev.shiftella.app/', expect: 401 }, backend];
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

interface Options {
    fetchImpl?: typeof fetch;
    attempts?: number;
    pauseMs?: number;
    timeoutMs?: number;
}

async function once(t: Target, doFetch: typeof fetch, timeoutMs: number): Promise<CheckResult> {
    const started = Date.now();
    const done = (ok: boolean, status: number | null, error: string | null): CheckResult => ({
        target: t.target, ok, status, ms: Date.now() - started, error,
    });
    const get = (url: string) => doFetch(url, { signal: AbortSignal.timeout(timeoutMs), headers: { 'User-Agent': 'shiftella-site-monitor' } });
    let status: number | null = null;
    try {
        const res = await get(t.url);
        status = res.status;
        const body = await res.text();
        if (status !== t.expect) return done(false, status, `HTTP ${status}, expected ${t.expect}`);
        if (!t.app) return done(true, status, null);

        if (!body.includes('id="root"')) return done(false, status, 'The page is not the app');
        const script = body.match(/\/assets\/[^"']+\.js/)?.[0];
        if (!script) return done(false, status, 'The page has no app script');
        const js = await get(new URL(script, t.url).href);
        await js.body?.cancel();
        // A missing file falls back to index.html with 200, so the type matters too.
        if (!js.ok || !(js.headers.get('content-type') ?? '').includes('javascript')) {
            return done(false, js.status, `The app script does not load (HTTP ${js.status})`);
        }
        return done(true, status, null);
    } catch (e) {
        const timeout = e instanceof DOMException && e.name === 'TimeoutError';
        return done(false, status, timeout ? `No answer in ${timeoutMs / 1000} s` : 'Could not connect');
    }
}

/** One target, retried: a single blip is not an outage. */
export async function checkTarget(t: Target, opts: Options = {}): Promise<CheckResult> {
    const { fetchImpl = fetch, attempts = 3, pauseMs = 10_000, timeoutMs = 15_000 } = opts;
    let last = await once(t, fetchImpl, timeoutMs);
    for (let i = 1; i < attempts && !last.ok; i++) {
        await sleep(pauseMs);
        last = await once(t, fetchImpl, timeoutMs);
    }
    return last;
}

export interface Alert {
    id: number;
    target: string;
    kind: 'down' | 'up';
    error: string | null;
    started_at: string;
    ended_at: string | null;
}

/** "40 min", "3 h 5 min". */
export function duration(ms: number): string {
    const min = Math.max(1, Math.round(ms / 60_000));
    return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${min % 60} min`;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Telegram text (HTML) for one alert. */
export function alertText(a: Alert): string {
    if (a.kind === 'down') return `🔴 <b>Shiftella: ${esc(a.target)} is down</b>\n${esc(a.error ?? 'No details')}`;
    const lasted = duration(new Date(a.ended_at ?? a.started_at).getTime() - new Date(a.started_at).getTime());
    return `✅ <b>Shiftella: ${esc(a.target)} is back</b>\nDown for about ${lasted}.`;
}
