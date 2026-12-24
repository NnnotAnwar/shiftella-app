import { alertText, checkTarget, duration, targetsFor } from './monitor.ts';

function eq(a: unknown, b: unknown) {
    if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`);
}

const PAGE = '<div id="root"></div><script src="/assets/index-Ab12.js"></script>';
const js = (type = 'text/javascript', status = 200) => new Response('x', { status, headers: { 'content-type': type } });
/** fetch that answers from a list, one per call. */
function answers(...list: (Response | Error)[]) {
    let i = 0;
    return (() => {
        const a = list[i++];
        return a instanceof Error ? Promise.reject(a) : Promise.resolve(a);
    }) as unknown as typeof fetch;
}
const site = targetsFor('https://dcqvipzjqxpbaymaxhxu.supabase.co')[0];
const run = (f: typeof fetch) => checkTarget(site, { fetchImpl: f, pauseMs: 0 });

Deno.test('targets: production watches the site, preprod the production backend', () => {
    eq(targetsFor('https://dcqvipzjqxpbaymaxhxu.supabase.co').map((t) => t.target), ['website', 'backend']);
    eq(targetsFor('https://other.supabase.co').map((t) => t.target), ['dev website', 'backend']);
});

Deno.test('up: page and script load', async () => eq((await run(answers(new Response(PAGE), js()))).ok, true));

Deno.test('a blip is not an outage', async () => {
    eq((await run(answers(new Error('reset'), new Response(PAGE), js()))).ok, true);
});

Deno.test('down after three tries', async () => {
    const r = await run(answers(new Response('', { status: 502 }), new Response('', { status: 502 }), new Response('', { status: 502 })));
    eq([r.ok, r.status, r.error], [false, 502, 'HTTP 502, expected 200']);
});

Deno.test('script answered by the HTML fallback is down', async () => {
    const bad = () => [new Response(PAGE), js('text/html')];
    eq((await run(answers(...bad(), ...bad(), ...bad()))).ok, false);
});

Deno.test('messages', () => {
    eq(duration(20_000), '1 min');
    eq(duration(185 * 60_000), '3 h 5 min');
    const a = { id: 1, target: 'website', error: 'HTTP <502>', started_at: '2026-12-24T10:00:00Z', ended_at: null };
    eq(alertText({ ...a, kind: 'down' }), '🔴 <b>Shiftella: website is down</b>\nHTTP &lt;502&gt;');
    eq(alertText({ ...a, kind: 'up', ended_at: '2026-12-24T10:10:00Z' }), '✅ <b>Shiftella: website is back</b>\nDown for about 10 min.');
});
