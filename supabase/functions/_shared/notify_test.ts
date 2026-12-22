// Deno tests for the reminder + digest copy (send-push / Telegram).
//   cp -R supabase/functions /tmp/fn && cd /tmp/fn && deno test _shared/notify_test.ts
import { deepStrictEqual, ok, strictEqual } from 'node:assert';
import { digestBody, feedbackCopy, messagesFromWebhook, pragueClock, render, shiftDay } from './notify.ts';

Deno.test('pragueClock: Prague time, both languages (winter UTC+1)', () => {
    strictEqual(pragueClock('2026-11-25T07:00:00Z', 'cs'), '8:00');
    strictEqual(pragueClock('2026-11-25T07:00:00Z', 'en'), '08:00');
});

Deno.test('shift_reminder: time + location, localized', () => {
    const msg = { userId: 'u', key: 'shift_reminder', vars: { start: '2026-11-25T07:00:00Z', loc: 'U Mostu' } };
    deepStrictEqual(render(msg, 'cs'), { title: 'Směna za hodinu', body: 'Vaše směna začíná v 8:00 · U Mostu.' });
    deepStrictEqual(render(msg, 'en'), { title: 'Shift in an hour', body: 'Your shift starts at 08:00 · U Mostu.' });
    deepStrictEqual(render({ userId: 'u', key: 'shift_reminder', vars: {} }, 'en'), { title: 'Shift in an hour', body: 'Your shift starts soon.' });
});

Deno.test('digestBody: counts with Czech plurals; only what matters', () => {
    strictEqual(digestBody({ shifts: 5, people: 4, open: 1, requests: 2 }, 'cs'), '5 směn · 4 lidé · 1 volná směna · 2 žádosti čekají');
    strictEqual(digestBody({ shifts: 1, people: 1, open: 0, requests: 0 }, 'en'), '1 shift · 1 person');
    strictEqual(digestBody({ shifts: 0, people: 0, open: 3, requests: 5 }, 'cs'), 'dnes žádné směny · 3 volné směny · 5 žádostí čeká');
    strictEqual(digestBody({ shifts: 0, people: 0, open: 0, requests: 1 }, 'en'), 'no shifts today · 1 request waiting');
});

Deno.test('webhook rows → messages for the targeted person', async () => {
    const reminder = await messagesFromWebhook({} as never, 'shift_audit_log', {
        target_user_id: 'u1',
        action: 'shift_reminder',
        details: { scheduled_start: '2026-11-25T07:00:00Z', location_name: 'Bar' },
    });
    deepStrictEqual(reminder, [{ userId: 'u1', key: 'shift_reminder', vars: { start: '2026-11-25T07:00:00Z', loc: 'Bar' }, route: '/', category: 'shifts' }]);
    const digest = await messagesFromWebhook({} as never, 'shift_audit_log', {
        target_user_id: 'a1',
        action: 'daily_digest',
        details: { shifts: 3, people: 3, open: 0, requests: 1 },
    });
    deepStrictEqual(digest, [{ userId: 'a1', key: 'daily_digest', vars: { shifts: 3, people: 3, open: 0, requests: 1 }, route: '/', category: 'shifts' }]);
});

Deno.test('shift + swap dates: Prague day (not UTC), in the recipient\'s language', async () => {
    // 23:30 UTC on 24 Dec = 00:30 on 25 Dec in Prague.
    const late = '2026-12-24T23:30:00Z';
    strictEqual(shiftDay(late, 'en'), '25 Dec');
    strictEqual(shiftDay(late, 'cs'), '25. 12.');
    strictEqual(shiftDay(late, 'sk'), '25. 12.');
    ok(shiftDay(late, 'uk').startsWith('25'));
    strictEqual(shiftDay('nonsense', 'en'), '');

    const created = await messagesFromWebhook({} as never, 'shift_audit_log', {
        target_user_id: 'u1',
        action: 'create',
        details: { actor_name: 'Jana', new: { started_at: late, location_name: 'Bar' } },
    });
    deepStrictEqual(created[0].vars, { actor: 'Jana', when_at: late, when_loc: 'Bar' });
    strictEqual(render(created[0], 'cs').body, 'Jana vám přidal(a) směnu: 25. 12. · Bar.');
    strictEqual(render(created[0], 'en').body, 'Jana added a shift: 25 Dec · Bar.');
    ok(render(created[0], 'sk').body.includes('25. 12. · Bar'));
    ok(!/Dec/.test(render(created[0], 'uk').body));

    const swap = await messagesFromWebhook({} as never, 'shift_audit_log', {
        target_user_id: 'u2',
        action: 'swap_approved',
        details: { scheduled_start: late, location_name: 'Bar' },
    });
    strictEqual(render(swap[0], 'cs').body, 'Výměna směny (25. 12. · Bar) byla schválena.');
    strictEqual(render(swap[0], 'en').body, 'The shift swap (25 Dec · Bar) was approved.');

    // No date, no place: no "when" at all.
    const bare = await messagesFromWebhook({} as never, 'shift_audit_log', { target_user_id: 'u1', action: 'delete', details: {} });
    strictEqual(render(bare[0], 'en').body, 'Someone removed your shift.');
});

Deno.test('rota_ack_reminder: month name in both languages, routed to the schedule', async () => {
    const [msg] = await messagesFromWebhook({} as never, 'shift_audit_log', {
        target_user_id: 'm1',
        action: 'rota_ack_reminder',
        details: { actor_name: 'Petra', month_start: '2027-01-01' },
    });
    deepStrictEqual({ userId: msg.userId, route: msg.route, category: msg.category }, { userId: 'm1', route: '/schedule', category: 'shifts' });
    deepStrictEqual(render(msg, 'cs'), { title: 'Potvrďte rozpis', body: 'Petra vás prosí o potvrzení, že jste přečetl(a) rozpis na leden.' });
    deepStrictEqual(render(msg, 'en'), { title: 'Confirm your rota', body: 'Petra asks you to confirm you have read the January rota.' });
});

Deno.test('announcements: only the audience the database returns, never the author', async () => {
    const admin = {
        rpc: (fn: string, args: { p_id: string }) => {
            strictEqual(fn, 'announcement_audience_ids');
            strictEqual(args.p_id, 'a1');
            return Promise.resolve({ data: ['u1', 'author', 'u2'], error: null });
        },
    };
    const msgs = await messagesFromWebhook(admin as never, 'announcements', {
        id: 'a1', organization_id: 'o1', author_id: 'author', title: 'Inventura', body: 'Zítra v 8:00', location_id: 'loc1',
    });
    deepStrictEqual(msgs.map((m) => m.userId), ['u1', 'u2']);
    strictEqual(msgs[0].title, '📣 Inventura');
});

Deno.test('announcements: audience lookup failed → a targeted notice goes to nobody (never too wide)', async () => {
    const admin = { rpc: () => Promise.resolve({ data: null, error: { message: 'x' } }), from: () => { throw new Error('must not widen'); } };
    const msgs = await messagesFromWebhook(admin as never, 'announcements', {
        id: 'a2', organization_id: 'o1', author_id: null, title: 'T', body: 'B', org_role_id: 'r1',
    });
    deepStrictEqual(msgs, []);
});

Deno.test('name change: notifies whoever may decide requests (custom roles included), never the requester', async () => {
    const may = new Set(['custom-reviewer', 'head', 'me']);
    const admin = {
        from: (table: string) => {
            strictEqual(table, 'profiles');
            return {
                select: () => ({
                    eq: (col: string, org: string) => {
                        strictEqual(col, 'organization_id');
                        strictEqual(org, 'o1');
                        return Promise.resolve({ data: [{ id: 'me' }, { id: 'custom-reviewer' }, { id: 'old-admin-no-right' }, { id: 'head' }], error: null });
                    },
                }),
            };
        },
        rpc: (fn: string, args: { p_user: string; p_area: string; p_action: string }) => {
            strictEqual(fn, 'profile_has_permission');
            deepStrictEqual([args.p_area, args.p_action], ['requests', 'write']);
            return Promise.resolve({ data: may.has(args.p_user), error: null });
        },
    };
    const msgs = await messagesFromWebhook(admin as never, 'name_change_requests', { id: 'n1', organization_id: 'o1', user_id: 'me', status: 'pending' });
    deepStrictEqual(msgs.map((m) => m.userId), ['custom-reviewer', 'head']);
    ok(msgs.every((m) => m.key === 'name_request_new' && m.route === '/requests'));
});

Deno.test('time off: every kind reads right in Czech ("žádost o …") and English', () => {
    const msg = (key: string, kind: string): Parameters<typeof render>[0] => ({ userId: 'u', key, vars: { who: 'Eva', kind, range: '29. 12.' } });
    deepStrictEqual(render(msg('timeoff_requested', 'comp_time'), 'cs'), { title: 'Žádost o volno', body: 'Eva žádá o náhradní volno: 29. 12..' });
    strictEqual(render(msg('timeoff_approved', 'doctor'), 'cs').body, 'Vaše žádost o návštěvu lékaře (29. 12.) byla schválena.');
    strictEqual(render(msg('timeoff_declined', 'vacation'), 'cs').body, 'Vaše žádost o dovolenou (29. 12.) byla zamítnuta.');
    strictEqual(render(msg('timeoff_approved', 'comp_time'), 'en').body, 'Your time off in lieu (29. 12.) was approved.');
    strictEqual(render(msg('timeoff_requested', 'something_new'), 'en').body, 'Eva requested leave: 29. 12..');
});

Deno.test('feedback_new: the Superadmin gets type, sender, organization and an excerpt', async () => {
    const msgs = await messagesFromWebhook({} as never, 'shift_audit_log', {
        target_user_id: 'sa',
        action: 'feedback_new',
        details: { kind: 'bug', target_name: 'Jana Nová', subject_name: 'Café U Mostu', note: 'Export crashes' },
    });
    deepStrictEqual(msgs, [{
        userId: 'sa',
        key: 'feedback_new',
        vars: { kind: 'bug', who: 'Jana Nová', org: 'Café U Mostu', text: 'Export crashes' },
        route: '/feedback',
    }]);
    deepStrictEqual(render(msgs[0], 'cs'), { title: '💬 Zpětná vazba · Chyba', body: 'Jana Nová (Café U Mostu) — Export crashes' });
    deepStrictEqual(render(msgs[0], 'en'), { title: '💬 Feedback · Bug', body: 'Jana Nová (Café U Mostu) — Export crashes' });
    deepStrictEqual(feedbackCopy({ kind: 'nope' }, 'en'), { title: '💬 Feedback', body: 'A user' });
});

Deno.test('feedback_new from a Business organization: marked as priority', async () => {
    const msgs = await messagesFromWebhook({} as never, 'shift_audit_log', {
        target_user_id: 'sa',
        action: 'feedback_new',
        details: { kind: 'question', priority: true, target_name: 'Jana Nová', subject_name: 'Síť kaváren', note: 'Setup call?' },
    });
    strictEqual(msgs[0].vars?.priority, 1);
    deepStrictEqual(render(msgs[0], 'cs'), { title: '⚡ Business · Zpětná vazba · Dotaz', body: 'Jana Nová (Síť kaváren) — Setup call?' });
    deepStrictEqual(render(msgs[0], 'en'), { title: '⚡ Business · Feedback · Question', body: 'Jana Nová (Síť kaváren) — Setup call?' });
});

Deno.test('render: Slovak and Ukrainian copy, cs / en fallback for owner-only keys', () => {
    const msg = (key: string, vars: Record<string, string | number> = {}) => ({ userId: 'u', key, vars });
    deepStrictEqual(render(msg('schedule_published', { actor: 'Petra', count: 5 }), 'uk'), {
        title: 'Графік опубліковано',
        body: 'Petra опублікував(ла) ваш графік — 5 змін. Підтвердьте в застосунку, що ви його прочитали.',
    });
    deepStrictEqual(render(msg('schedule_published', { actor: 'Petra', count: 3 }), 'sk'), {
        title: 'Rozpis zverejnený',
        body: 'Petra zverejnil(a) váš rozpis — 3 zmeny. Potvrďte v aplikácii, že ste ho prečítali.',
    });
    strictEqual(render(msg('timeoff_requested', { who: 'Jana', kind: 'vacation', range: '2026-12-24' }), 'sk').body, 'Jana žiada o dovolenku: 2026-12-24.');
    strictEqual(render(msg('timeoff_requested', { who: 'Jana', kind: 'comp_time', range: '2026-12-24' }), 'uk').body, 'Jana просить відгул: 2026-12-24.');
    strictEqual(render(msg('shift_reminder', { start: '2026-12-01T07:00:00Z', loc: 'Karlín' }), 'uk').body, 'Ваша зміна починається о 08:00 · Karlín.');
    strictEqual(render(msg('daily_digest', { shifts: 22, people: 21, open: 1, requests: 2 }), 'uk').body, '22 зміни · 21 людина · 1 вільна зміна · 2 запити чекають');
    strictEqual(render(msg('daily_digest', { shifts: 0, requests: 5 }), 'sk').body, 'dnes žiadne zmeny · 5 žiadostí čaká');
    // Owner-only feedback alerts fall back: sk → cs, uk → en.
    strictEqual(render(msg('feedback_new', { kind: 'bug', who: 'A' }), 'sk').title, '💬 Zpětná vazba · Chyba');
    strictEqual(render(msg('feedback_new', { kind: 'bug', who: 'A' }), 'uk').title, '💬 Feedback · Bug');
    // Every keyed message has sk + uk copy (nothing silently falls back to cs / en).
    for (const key of ['create', 'update', 'delete', 'late', 'schedule_updated', 'schedule_removed', 'swap_taken', 'swap_requested',
        'swap_approved', 'swap_declined', 'request_submitted', 'request_approved', 'request_declined', 'name_request_new',
        'timeoff_approved', 'timeoff_declined', 'rota_ack_reminder', 'document_expiring', 'profile_updated']) {
        for (const lang of ['sk', 'uk'] as const) {
            const r = render(msg(key), lang);
            const base = render(msg(key), lang === 'sk' ? 'cs' : 'en');
            ok(r.title && `${r.title}|${r.body}` !== `${base.title}|${base.body}`, `${key} ${lang}`);
        }
    }
});

Deno.test('open shifts: posted → member with a Take it id; claimed → the poster', async () => {
    const det = { open_shift_id: '0f8fad5b-d9cb-469f-a165-70867728950e', starts_at: '2026-12-25T08:00:00Z', ends_at: '2026-12-25T14:00:00Z', location_name: 'Vinohrady', shift_role: 'Barista', taker_name: 'Klára' };
    const posted = await messagesFromWebhook(null as never, 'shift_audit_log', { target_user_id: 'm1', action: 'open_shift_posted', details: det });
    strictEqual(posted.length, 1);
    deepStrictEqual(posted[0].claim, { id: det.open_shift_id });
    strictEqual(posted[0].category, 'shifts');
    deepStrictEqual(render(posted[0], 'cs'), { title: 'Volná směna', body: 'pá 25. 12. 9:00–15:00 · Vinohrady · Barista. Vezmete si ji?' });
    deepStrictEqual(render(posted[0], 'en'), { title: 'Open shift', body: 'Fri 25 Dec 09:00–15:00 · Vinohrady · Barista. Want it?' });
    strictEqual(render(posted[0], 'uk').title, 'Вільна зміна');
    strictEqual(render(posted[0], 'sk').body, 'pi 25. 12. 9:00–15:00 · Vinohrady · Barista. Vezmete si ju?');
    const claimed = await messagesFromWebhook(null as never, 'shift_audit_log', { target_user_id: 'boss', action: 'open_shift_claimed', details: det });
    strictEqual(claimed[0].claim, undefined);
    strictEqual(render(claimed[0], 'cs').body, 'Klára si vzal(a) směnu pá 25. 12. 9:00–15:00 · Vinohrady. Přidejte ji do rozpisu.');
    // The audit trigger's own org-wide row (no target) notifies nobody.
    deepStrictEqual(await messagesFromWebhook(null as never, 'shift_audit_log', { target_user_id: null, action: 'open_shift_posted', details: det }), []);
});
