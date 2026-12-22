// Deno tests for the bot's pure helpers. Run from a copy outside the repo:
//   cp -R supabase/functions /tmp/fn && cd /tmp/fn && deno test
import { deepStrictEqual, ok, strictEqual } from 'node:assert';
import {
    calculateNetHours,
    confirmFrom,
    copy,
    formatOpenShift,
    daysWindow,
    fmtDateRange,
    fmtHours,
    fmtTime,
    formatHours,
    formatNews,
    formatRequest,
    formatShifts,
    isLinkCode,
    mainMenu,
    monthWindow,
    parseCommand,
    parseLanguageArg,
    parseLanguageButton,
    parseMenuButton,
    weekWindow,
    pragueDate,
    pragueMidnight,
    workedNetHours,
} from './bot.ts';

Deno.test('parseCommand: English commands only, @bot suffix, args, other bots, plain text', () => {
    deepStrictEqual(parseCommand('/shifts', 'ShiftellaBot'), { cmd: 'shifts', arg: '' });
    deepStrictEqual(parseCommand('/TODAY', 'ShiftellaBot'), { cmd: 'today', arg: '' });
    deepStrictEqual(parseCommand('/hours@shiftellabot', 'ShiftellaBot'), { cmd: 'hours', arg: '' });
    deepStrictEqual(parseCommand('/news', 'x'), { cmd: 'news', arg: '' });
    deepStrictEqual(parseCommand('/requests', 'x'), { cmd: 'requests', arg: '' });
    deepStrictEqual(parseCommand('/menu', 'x'), { cmd: 'help', arg: '' });
    deepStrictEqual(parseCommand('/start abc123', 'x'), { cmd: 'start', arg: 'abc123' });
    deepStrictEqual(parseCommand('  /help  ', 'x'), { cmd: 'help', arg: '' });
    deepStrictEqual(parseCommand('/stop', '@x'), { cmd: 'stop', arg: '' });
    // The old Czech aliases are gone.
    deepStrictEqual(parseCommand('/smeny', 'x'), { cmd: 'unknown', arg: '' });
    deepStrictEqual(parseCommand('/zadosti', 'x'), { cmd: 'unknown', arg: '' });
    deepStrictEqual(parseCommand('/whatever', 'x'), { cmd: 'unknown', arg: '' });
    strictEqual(parseCommand('/shifts@OtherBot', 'ShiftellaBot'), null);
    strictEqual(parseCommand('hello', 'x'), null);
    strictEqual(parseCommand('', 'x'), null);
    strictEqual(parseCommand(undefined, 'x'), null);
});

Deno.test('mainMenu: persistent, localized, Requests only for reviewers, 🌐 language picker', () => {
    const en = mainMenu('en', true);
    strictEqual(en.is_persistent, true);
    strictEqual(en.resize_keyboard, true);
    deepStrictEqual(en.keyboard.map((r) => r.map((b) => b.text)), [
        ['📅 Shifts', '📍 Today'],
        ['⏱ Hours', '📣 News'],
        ['🙋 Open shifts', '📥 Requests'],
        ['❓ Help', '🌐 Language'],
    ]);
    deepStrictEqual(mainMenu('cs', false).keyboard.map((r) => r.map((b) => b.text)), [
        ['📅 Směny', '📍 Dnes'],
        ['⏱ Hodiny', '📣 Oznámení'],
        ['🙋 Volné směny'],
        ['❓ Nápověda', '🌐 Jazyk'],
    ]);
    deepStrictEqual(mainMenu('uk', false).keyboard.map((r) => r.map((b) => b.text)), [
        ['📅 Зміни', '📍 Сьогодні'],
        ['⏱ Години', '📣 Оголошення'],
        ['🙋 Вільні зміни'],
        ['❓ Довідка', '🌐 Мова'],
    ]);
});

Deno.test('parseMenuButton: every label in every language, nothing else', () => {
    for (const lang of ['en', 'cs', 'sk', 'uk'] as const) {
        const labels = mainMenu(lang, true).keyboard.flat().map((b) => b.text).filter((t) => !t.startsWith('🌐'));
        deepStrictEqual(labels.map(parseMenuButton), ['shifts', 'today', 'hours', 'news', 'open', 'requests', 'help']);
    }
    strictEqual(parseMenuButton(' 📅 Shifts '), 'shifts');
    strictEqual(parseMenuButton('Shifts'), null);
    strictEqual(parseMenuButton('🌐 English'), null);
    strictEqual(parseMenuButton('hello'), null);
    strictEqual(parseMenuButton(undefined), null);
});

Deno.test('language: the 🌐 button opens the picker; old toggles still switch; /language args', () => {
    // Keyboards sent before the picker still carry the one-tap toggle.
    strictEqual(parseLanguageButton('🌐 English'), 'en');
    strictEqual(parseLanguageButton(' 🌐 Čeština '), 'cs');
    strictEqual(parseLanguageButton('English'), null);
    strictEqual(parseLanguageButton(undefined), null);
    // The button in every menu opens the picker.
    for (const lang of ['en', 'cs', 'sk', 'uk'] as const) {
        strictEqual(parseLanguageButton(mainMenu(lang, false).keyboard.flat().at(-1)!.text), 'picker');
    }
    strictEqual(parseLanguageArg('sk'), 'sk');
    strictEqual(parseLanguageArg('Slovenčina'), 'sk');
    strictEqual(parseLanguageArg('UA'), 'uk');
    strictEqual(parseLanguageArg('українська'), 'uk');
    deepStrictEqual(parseCommand('/language', 'x'), { cmd: 'language', arg: '' });
    deepStrictEqual(parseCommand('/lang cs', 'x'), { cmd: 'language', arg: 'cs' });
    strictEqual(parseLanguageArg('CS'), 'cs');
    strictEqual(parseLanguageArg('čeština'), 'cs');
    strictEqual(parseLanguageArg('english'), 'en');
    strictEqual(parseLanguageArg('de'), null);
    strictEqual(parseLanguageArg(''), null);
});

Deno.test('weekWindow / monthWindow: paging offsets in Prague time', () => {
    const now = new Date('2026-11-24T10:00:00Z');
    deepStrictEqual(weekWindow(now, 0), daysWindow(now, 7));
    const w2 = weekWindow(now, 2);
    deepStrictEqual(pragueDate(w2.from), { y: 2026, m: 12, d: 8 });
    deepStrictEqual(pragueDate(w2.to), { y: 2026, m: 12, d: 15 });
    const back = monthWindow(now, -11); // December 2025
    deepStrictEqual(pragueDate(back.from), { y: 2025, m: 12, d: 1 });
    deepStrictEqual(pragueDate(back.to), { y: 2026, m: 1, d: 1 });
    deepStrictEqual(monthWindow(now, 0), monthWindow(now));
});

Deno.test('confirmFrom: an overnight shift already in progress stays inside the Confirm window', () => {
    const winFrom = new Date('2026-12-21T23:00:00Z'); // Prague midnight, 22 Dec
    // Started 22:00 the evening before (Prague), still running: listed, so it must be confirmable.
    strictEqual(confirmFrom(winFrom, [{ starts_at: '2026-12-21T21:00:00.500Z' }, { starts_at: '2026-12-22T08:00:00Z' }]).toISOString(), '2026-12-21T21:00:00.000Z');
    // Everything inside the window: the window's own start.
    strictEqual(confirmFrom(winFrom, [{ starts_at: '2026-12-22T08:00:00Z' }]).toISOString(), winFrom.toISOString());
    strictEqual(confirmFrom(winFrom, []).toISOString(), winFrom.toISOString());
    strictEqual(confirmFrom(winFrom, [{ starts_at: 'garbage' }]).toISOString(), winFrom.toISOString());
});

Deno.test('isLinkCode: exactly 40 lowercase hex', () => {
    ok(isLinkCode('a'.repeat(40)));
    ok(isLinkCode('0123456789abcdef0123456789abcdef01234567'));
    ok(!isLinkCode('A'.repeat(40)));
    ok(!isLinkCode('a'.repeat(39)));
    ok(!isLinkCode('a'.repeat(40) + ' x'));
});

Deno.test('Prague time: midnight across DST, day/month windows', () => {
    // CET (+1) in winter, CEST (+2) in summer.
    strictEqual(pragueMidnight(2026, 11, 24).toISOString(), '2026-11-23T23:00:00.000Z');
    strictEqual(pragueMidnight(2026, 7, 1).toISOString(), '2026-06-30T22:00:00.000Z');
    // The DST switch days themselves.
    strictEqual(pragueMidnight(2026, 3, 29).toISOString(), '2026-03-28T23:00:00.000Z');
    strictEqual(pragueMidnight(2026, 10, 25).toISOString(), '2026-10-24T22:00:00.000Z');
    // Month overflow → next year.
    strictEqual(pragueMidnight(2026, 13, 1).toISOString(), '2026-12-31T23:00:00.000Z');

    // 23:30 UTC on Nov 24 is already Nov 25 in Prague.
    deepStrictEqual(pragueDate(new Date('2026-11-24T23:30:00Z')), { y: 2026, m: 11, d: 25 });
    const w = daysWindow(new Date('2026-11-24T23:30:00Z'), 7);
    strictEqual(w.from.toISOString(), '2026-11-24T23:00:00.000Z');
    strictEqual(w.to.toISOString(), '2026-12-01T23:00:00.000Z');
    const m = monthWindow(new Date('2026-12-15T12:00:00Z'));
    strictEqual(m.from.toISOString(), '2026-11-30T23:00:00.000Z');
    strictEqual(m.to.toISOString(), '2026-12-31T23:00:00.000Z');
});

Deno.test('hours: the My hours break rule', () => {
    strictEqual(calculateNetHours(0), 0);
    strictEqual(calculateNetHours(6), 6); // exactly 6h — no break yet
    strictEqual(calculateNetHours(6.1), 5.6);
    strictEqual(calculateNetHours(8), 7.5);
    strictEqual(calculateNetHours(12.5), 11.5);
    const now = Date.parse('2026-11-24T12:00:00Z');
    const total = workedNetHours(
        [
            { started_at: '2026-11-02T06:00:00Z', ended_at: '2026-11-02T14:00:00Z' }, // 8h → 7.5
            { started_at: '2026-11-24T08:00:00Z', ended_at: null }, // open, 4h so far
        ],
        now,
    );
    strictEqual(total, 11.5);
    strictEqual(fmtHours(11.5, 'cs'), '11,5 h');
    strictEqual(fmtHours(11.54, 'en'), '11.5 h');
});

Deno.test('formatShifts: empty + lines with confirmation marks, escaped location', () => {
    strictEqual(formatShifts([], 'cs'), '<b>Vaše směny · příštích 7 dní</b>\nNa příštích 7 dní nemáte žádnou směnu.');
    // A later week (from the arrows): the title names the days.
    const range = { from: new Date('2026-11-30T23:00:00Z'), to: new Date('2026-12-07T23:00:00Z') };
    strictEqual(formatShifts([], 'en', range), '<b>Your shifts · Tue 1 Dec – Mon 7 Dec</b>\nNo shifts in this week.');
    const text = formatShifts(
        [
            { starts_at: '2026-11-25T07:00:00Z', ends_at: '2026-11-25T15:00:00Z', all_day: false, location: 'Café <Old Town>', confirmed: true },
            { starts_at: '2026-11-26T07:00:00Z', ends_at: '2026-11-26T15:00:00Z', all_day: true, location: null, confirmed: false },
        ],
        'cs',
    );
    const lines = text.split('\n');
    strictEqual(lines[0], '<b>Vaše směny · příštích 7 dní</b>');
    ok(lines[1].startsWith('✓ <b>'), lines[1]);
    ok(lines[1].includes('8:00–16:00'), lines[1]);
    ok(lines[1].endsWith('Café &lt;Old Town&gt;'), lines[1]);
    ok(lines[2].startsWith('○ '), lines[2]);
    ok(lines[2].includes('celý den'), lines[2]);
});

Deno.test('formatHours: both languages', () => {
    const at = new Date('2026-11-15T12:00:00Z');
    const cs = formatHours({ hours: 82.5, shifts: 11 }, { hours: 120, shifts: 15 }, at, 'cs');
    ok(cs.startsWith('<b>Hodiny · listopad 2026</b>'), cs);
    ok(cs.includes('Odpracováno: <b>82,5 h</b> · 11 směn'), cs);
    ok(cs.includes('Naplánováno: 120 h · 15 směn'), cs);
    const en = formatHours({ hours: 1, shifts: 1 }, { hours: 0, shifts: 0 }, at, 'en');
    ok(en.includes('Worked: <b>1 h</b> · 1 shift'), en);
    ok(en.includes('Planned: 0 h · 0 shifts'), en);
});

Deno.test('formatNews: empty, pinned, escaped + truncated body', () => {
    strictEqual(formatNews([], 'en'), 'No announcements yet.');
    const text = formatNews([{ title: 'A & B', body: '<script>'.repeat(200), pinned: true, created_at: '2026-11-20T10:00:00Z' }], 'cs');
    ok(text.includes('📌 <b>A &amp; B</b>'), text);
    ok(!text.includes('<script>'), 'body must be escaped');
    ok(text.endsWith('…'), 'long body is truncated');
});

Deno.test('formatRequest: kinds, anonymity, no complaint text', () => {
    strictEqual(
        formatRequest({ kind: 'timeoff', id: 'x', who: 'Jana', type: 'vacation', starts_on: '2026-12-22', ends_on: '2026-12-31' }, 'cs'),
        '<b>Dovolená</b> · Jana\n22. 12. – 31. 12.',
    );
    strictEqual(fmtDateRange('2026-12-22', '2026-12-22', 'en'), '22 Dec');
    strictEqual(
        formatRequest({ kind: 'name', id: 'x', who: 'Jana N', from: 'Jana Nová', to: 'Jana <Stará>' }, 'en'),
        '<b>Name change</b> · Jana N\nJana Nová → Jana &lt;Stará&gt;',
    );
    strictEqual(formatRequest({ kind: 'member', id: 'x', who: null, type: 'complaint', subject: null }, 'cs'), '<b>Stížnost</b> · Anonymně');
    strictEqual(formatRequest({ kind: 'member', id: 'x', who: 'Petr', type: 'role', role: 'Shift lead' }, 'en'), '<b>Role request</b> · Petr\nShift lead');
    strictEqual(formatRequest({ kind: 'member', id: 'x', who: 'Petr', type: 'other', subject: 'New apron' }, 'cs'), '<b>Žádost</b> · Petr\nNew apron');
    const swap = formatRequest(
        { kind: 'swap', id: 'x', who: 'Ana', taker: 'Bo', starts_at: '2026-12-01T07:00:00Z', ends_at: '2026-12-01T15:00:00Z', all_day: false, location: 'Bar' },
        'en',
    );
    ok(swap.startsWith('<b>Shift swap</b> · Ana → Bo\n'), swap);
    ok(swap.endsWith('08:00–16:00 · Bar'), swap);
});

Deno.test('sk / uk: every copy key exists, plurals and number formats', () => {
    const keys = (o: object) => Object.keys(o).sort();
    for (const lang of ['sk', 'uk'] as const) {
        deepStrictEqual(keys(copy(lang)), keys(copy('en')));
        deepStrictEqual(keys(copy(lang).decided), keys(copy('en').decided));
        deepStrictEqual(keys(copy(lang).kind), keys(copy('en').kind));
    }
    strictEqual(copy('uk').confirmed(1), 'Підтверджено 1 зміну.');
    strictEqual(copy('uk').confirmed(3), 'Підтверджено 3 зміни.');
    strictEqual(copy('uk').confirmed(11), 'Підтверджено 11 змін.');
    strictEqual(copy('uk').confirmed(21), 'Підтверджено 21 зміну.');
    strictEqual(copy('sk').confirmed(2), 'Potvrdené 2 zmeny.');
    strictEqual(copy('sk').requestsTitle(5), 'Na vaše rozhodnutie čaká 5 žiadostí');
    strictEqual(fmtHours(82.5, 'uk'), '82,5 год');
    strictEqual(fmtHours(82.5, 'sk'), '82,5 h');
    strictEqual(fmtTime('2026-12-01T07:05:00Z', 'sk'), '8:05');
    strictEqual(fmtTime('2026-12-01T07:05:00Z', 'uk'), '08:05');
    strictEqual(fmtDateRange('2026-12-24', '2026-12-26', 'uk').includes('12'), true);
});

Deno.test('open shifts: /open command, card text, busy note, every language has the copy', () => {
    deepStrictEqual(parseCommand('/open', 'x'), { cmd: 'open', arg: '' });
    deepStrictEqual(parseCommand('/openshifts', 'x'), { cmd: 'open', arg: '' });
    const card = formatOpenShift(
        { id: 'x', starts_at: '2026-12-25T08:00:00Z', ends_at: '2026-12-25T14:00:00Z', location: 'Vinohrady', role: 'Barista', note: 'Bring <keys>' },
        'cs',
    );
    strictEqual(card, '🙋 <b>pá 25. 12. · 9:00–15:00</b> · Vinohrady · Barista\n<i>Bring &lt;keys&gt;</i>');
    ok(formatOpenShift({ id: 'x', starts_at: '2026-12-25T08:00:00Z', ends_at: '2026-12-25T14:00:00Z', busy: true }, 'uk').includes('⚠️ у цей час у вас зміна'));
    for (const lang of ['en', 'cs', 'sk', 'uk'] as const) {
        deepStrictEqual(Object.keys(copy(lang).claim).sort(), ['busy', 'error', 'not_allowed', 'not_found', 'ok', 'past', 'taken']);
        ok(copy(lang).help.includes('/open'));
    }
});

Deno.test('brief: /brief and its Czech/Slovak aliases, copy in every language', () => {
    for (const c of ['/brief', '/prehled', '/prehlad']) deepStrictEqual(parseCommand(c, 'x'), { cmd: 'brief', arg: '' });
    for (const lang of ['en', 'cs', 'sk', 'uk'] as const) {
        ok(copy(lang).briefOnly.length > 0);
        ok(copy(lang).help.includes('/brief'));
    }
});
