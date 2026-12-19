import { deepStrictEqual, ok, strictEqual } from 'node:assert';
import { briefDay, formatBrief, type Brief } from './brief.ts';
import { decodeCallback } from './telegram.ts';

const base: Brief = { day: '2026-12-21', shifts: [], away: [], open: [], forgot: [], requests: null };

Deno.test('brief: full day in Czech — on shift, away, open, forgotten clock-out, requests', () => {
    const text = formatBrief(
        {
            day: '2026-12-21',
            shifts: [
                { name: 'Klára N.', starts_at: '2026-12-21T07:00:00Z', ends_at: '2026-12-21T13:00:00Z', location: 'Vinohrady' },
                { name: 'Petr <S>', starts_at: '2026-12-21T13:00:00Z', ends_at: '2026-12-21T19:00:00Z', location: null },
            ],
            away: [{ name: 'Jana K.', kind: 'vacation', until: '2026-12-23' }, { name: 'Tomáš B.', kind: 'sick', until: '2026-12-21' }],
            open: [{ starts_at: '2026-12-21T13:00:00Z', ends_at: '2026-12-21T19:00:00Z', location: 'Karlín', role: 'Barista' }],
            forgot: [{ name: 'Eva M.', started_at: '2026-12-20T07:02:00Z' }],
            requests: 3,
        },
        'cs',
    );
    strictEqual(
        text,
        [
            '☀️ <b>Ranní přehled · po 21. 12.</b>',
            '',
            '👥 <b>Dnes ve směně (2)</b>',
            '8:00–14:00 Klára N. · Vinohrady',
            '14:00–20:00 Petr &lt;S&gt;',
            '',
            '🌴 <b>Nepřítomní (2)</b>',
            'Jana K. — dovolená, do 23. 12.',
            'Tomáš B. — nemocenská',
            '',
            '🙋 <b>Neobsazené volné směny (1)</b>',
            '14:00–20:00 · Karlín · Barista',
            '',
            '⚠️ <b>Zapomenutý odchod (1)</b>',
            'Eva M. — od ne 20. 12. 8:02',
            '',
            '📥 <b>Žádosti čekají na vás: 3</b>',
        ].join('\n'),
    );
});

Deno.test('brief: quiet day, all-day shifts, long lists cut, every language', () => {
    strictEqual(formatBrief(base, 'en'), '☀️ <b>Morning brief · Mon 21 Dec</b>\n\nNobody is on shift today.\n\nNothing else needs you this morning.');
    const many = Array.from({ length: 18 }, (_, i) => ({ name: `P${i}`, starts_at: '2026-12-21T07:00:00Z', ends_at: '2026-12-21T15:00:00Z', all_day: i === 0 }));
    const uk = formatBrief({ ...base, shifts: many }, 'uk');
    ok(uk.includes('👥 <b>Сьогодні на зміні (18)</b>'));
    ok(uk.includes('весь день P0'));
    ok(uk.includes('<i>+3</i>'));
    ok(!uk.includes('P15'));
    for (const lang of ['en', 'cs', 'sk', 'uk'] as const) {
        ok(formatBrief({ ...base, away: [{ name: 'X', kind: 'comp_time' }] }, lang).includes('X — '));
    }
    strictEqual(briefDay('2026-12-21', 'sk'), 'po 21. 12.');
});

Deno.test('brief: the requests button pages to the requests view', () => {
    deepStrictEqual(decodeCallback('v:r:0'), { type: 'nav', view: 'requests', offset: 0 });
    strictEqual(decodeCallback('v:r:1'), null);
});
