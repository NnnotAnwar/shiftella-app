// Deno tests for the billing email stages and copy. Run from a copy outside
// the repo (the root package.json confuses Deno's npm resolution):
//   cp -R supabase/functions /tmp/fn && cd /tmp/fn && deno test _shared/billingEmails_test.ts
import { deepStrictEqual, ok, strictEqual } from 'node:assert';
import {
    type BillingEmailKind,
    daysLeft,
    daysText,
    dueTrialStage,
    type EmailLang,
    emailLang,
    escapeHtml,
    formatAmount,
    renderBillingEmail,
} from './billingEmails.ts';

const DAY = 24 * 60 * 60 * 1000;
const START = Date.parse('2026-12-01T09:30:00Z');
const END = new Date(START + 30 * DAY).toISOString();
/** "Trial day N" (day 1 = the first 24 h). */
const day = (n: number) => START + (n - 1) * DAY + 60 * 60 * 1000;

Deno.test('dueTrialStage: each stage on its day, nothing in between', () => {
    deepStrictEqual(dueTrialStage(END, day(1), []), { send: 'trial_day1', skip: [] });
    deepStrictEqual(dueTrialStage(END, day(5), ['trial_day1']), { send: null, skip: [] });
    // Day 20 starts 19 days in = 11 days left: not yet.
    deepStrictEqual(dueTrialStage(END, START + 19 * DAY + 60_000, ['trial_day1']), { send: null, skip: [] });
    deepStrictEqual(dueTrialStage(END, START + 20 * DAY, ['trial_day1']), { send: 'trial_day20', skip: [] });
    deepStrictEqual(dueTrialStage(END, day(22), ['trial_day1', 'trial_day20']), { send: null, skip: [] });
    deepStrictEqual(dueTrialStage(END, START + 27 * DAY, ['trial_day1', 'trial_day20']), { send: 'trial_day27', skip: [] });
    deepStrictEqual(dueTrialStage(END, START + 30 * DAY - 1, ['trial_day1', 'trial_day20', 'trial_day27']), { send: null, skip: [] });
    deepStrictEqual(dueTrialStage(END, START + 30 * DAY, ['trial_day1', 'trial_day20', 'trial_day27']), { send: 'trial_ended', skip: [] });
    deepStrictEqual(dueTrialStage(END, START + 31 * DAY, ['trial_day1', 'trial_day20', 'trial_day27', 'trial_ended']), { send: null, skip: [] });
});

Deno.test('dueTrialStage: catch-up sends only the latest due stage, earlier ones are skipped', () => {
    // An org created 3 days ago that never got anything: day 1 once.
    deepStrictEqual(dueTrialStage(END, day(4), []), { send: 'trial_day1', skip: [] });
    // Nothing sent until day 25: the 10-days-left email, day 1 skipped.
    deepStrictEqual(dueTrialStage(END, day(25), []), { send: 'trial_day20', skip: ['trial_day1'] });
    // Day 28 with only day 1 sent: the 3-days-left email, day 20 skipped.
    deepStrictEqual(dueTrialStage(END, day(28), ['trial_day1']), { send: 'trial_day27', skip: ['trial_day20'] });
    // After the end with nothing sent: only "trial ended".
    deepStrictEqual(dueTrialStage(END, START + 31 * DAY, []), { send: 'trial_ended', skip: ['trial_day1', 'trial_day20', 'trial_day27'] });
});

Deno.test('dueTrialStage: never goes back to an earlier stage once a later one is logged', () => {
    deepStrictEqual(dueTrialStage(END, day(21), ['trial_day27']), { send: null, skip: [] });
    deepStrictEqual(dueTrialStage(END, day(28), ['trial_ended']), { send: null, skip: [] });
    deepStrictEqual(dueTrialStage('not a date', day(1), []), { send: null, skip: [] });
});

Deno.test('daysLeft rounds up', () => {
    strictEqual(daysLeft(END, START + 20 * DAY), 10);
    strictEqual(daysLeft(END, START + 20 * DAY + 60 * 60 * 1000), 10);
    strictEqual(daysLeft(END, START + 27 * DAY + 5 * 60 * 60 * 1000), 3);
    strictEqual(daysLeft(END, START + 31 * DAY), 0);
});

Deno.test('emailLang: cs/en/sk/uk, fallback cs', () => {
    strictEqual(emailLang('en'), 'en');
    strictEqual(emailLang('sk'), 'sk');
    strictEqual(emailLang('uk'), 'uk');
    strictEqual(emailLang('cs-CZ'), 'cs');
    strictEqual(emailLang('EN'), 'en');
    strictEqual(emailLang('de'), 'cs');
    strictEqual(emailLang(null), 'cs');
    strictEqual(emailLang(''), 'cs');
});

Deno.test('daysText plurals', () => {
    deepStrictEqual([1, 3, 10].map((n) => daysText(n, 'en')), ['1 day', '3 days', '10 days']);
    deepStrictEqual([1, 3, 10].map((n) => daysText(n, 'cs')), ['1 den', '3 dny', '10 dní']);
    deepStrictEqual([1, 3, 10].map((n) => daysText(n, 'sk')), ['1 deň', '3 dni', '10 dní']);
    deepStrictEqual([1, 3, 10, 11, 21, 22].map((n) => daysText(n, 'uk')), ['1 день', '3 дні', '10 днів', '11 днів', '21 день', '22 дні']);
});

Deno.test('formatAmount: minor units, unknown → null', () => {
    ok(formatAmount(44900, 'czk', 'cs')?.includes('449'));
    ok(formatAmount(44900, 'czk', 'cs')?.includes('Kč'));
    ok(formatAmount(1790, 'eur', 'en')?.includes('17.90'));
    strictEqual(formatAmount(null, 'czk', 'cs'), null);
    strictEqual(formatAmount(0, 'czk', 'cs'), null);
    strictEqual(formatAmount(100, null, 'cs'), null);
});

const KINDS: BillingEmailKind[] = ['trial_day1', 'trial_day20', 'trial_day27', 'trial_ended', 'payment_failed'];
const LANGS: EmailLang[] = ['cs', 'en', 'sk', 'uk'];
const URL_ = 'https://shiftella.app/billing';

Deno.test('every kind renders in every language: subject, html, text, link', () => {
    const subjects = new Set<string>();
    for (const lang of LANGS) {
        for (const kind of KINDS) {
            const e = renderBillingEmail(kind, lang, { orgName: 'Kavárna', billingUrl: URL_, trialEndsAt: END, daysLeft: 3, amount: '449,00 Kč' });
            ok(e.subject.length > 5 && e.subject.length < 90, `${lang}/${kind} subject`);
            ok(e.subject.includes('Shiftella'), `${lang}/${kind} subject names the product`);
            ok(e.html.startsWith('<!DOCTYPE html>'), `${lang}/${kind} html`);
            ok(e.html.includes(`lang="${lang}"`));
            ok(e.html.includes(`href="${URL_}"`), `${lang}/${kind} html link`);
            ok(e.text.includes(URL_), `${lang}/${kind} text link`);
            ok(e.text.includes('Kavárna'), `${lang}/${kind} org name`);
            ok(!e.html.includes('undefined') && !e.text.includes('undefined'), `${lang}/${kind} no undefined`);
            ok(!/<[a-z]/i.test(e.text), `${lang}/${kind} text has no tags`);
            subjects.add(e.subject);
        }
    }
    strictEqual(subjects.size, KINDS.length * LANGS.length - LANGS.length); // day20 and day27 share a template (same days → same subject)
});

Deno.test('trial copy: end date and days left', () => {
    const cs = renderBillingEmail('trial_day20', 'cs', { orgName: 'Kavárna', billingUrl: URL_, trialEndsAt: END, daysLeft: 10 });
    strictEqual(cs.subject, 'Zkušební období Shiftella končí za 10 dní');
    ok(cs.text.includes('2026'));
    const en = renderBillingEmail('trial_day27', 'en', { orgName: 'Cafe', billingUrl: URL_, trialEndsAt: END, daysLeft: 3 });
    strictEqual(en.subject, '3 days left in your Shiftella trial');
    ok(en.text.includes('31 December 2026'));
    const day1 = renderBillingEmail('trial_day1', 'en', { orgName: 'Cafe', billingUrl: URL_, trialEndsAt: END });
    ok(day1.html.includes('<ul'));
    ok(day1.text.includes('- Push notifications'));
    ok(day1.text.includes('up to 5 people and 1 location'));
});

Deno.test('payment_failed: with and without an amount', () => {
    const withAmount = renderBillingEmail('payment_failed', 'en', { orgName: 'Cafe', billingUrl: URL_, amount: '€17.90' });
    ok(withAmount.text.includes('€17.90'));
    const without = renderBillingEmail('payment_failed', 'cs', { orgName: 'Kavárna', billingUrl: URL_, amount: null });
    ok(without.text.includes('Poslední platba'));
    ok(without.text.includes('Aktualizovat kartu: ' + URL_));
});

Deno.test('greeting uses the first name in English only; HTML is escaped', () => {
    const en = renderBillingEmail('trial_ended', 'en', { orgName: 'A & <B>', billingUrl: URL_, firstName: 'Jana' });
    ok(en.text.includes('Hi Jana,'));
    ok(en.html.includes('A &amp; &lt;B&gt;'));
    ok(!en.html.includes('<B>'));
    ok(en.text.includes('A & <B>'));
    const cs = renderBillingEmail('trial_ended', 'cs', { orgName: 'X', billingUrl: URL_, firstName: 'Jana' });
    ok(cs.text.includes('Dobrý den,'));
    strictEqual(escapeHtml(`"'`), '&quot;&#39;');
});

Deno.test('no seller line in the footer until the živnost is registered', () => {
    const e = renderBillingEmail('trial_day1', 'cs', { orgName: 'Kavárna', billingUrl: URL_, trialEndsAt: END });
    ok(!e.text.includes('IČO'));
    ok(!e.html.includes('IČO'));
});
