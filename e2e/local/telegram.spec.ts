import { test, expect, t, fakeCalls, signIn, E2E_OWNER } from './fixtures';

/**
 * The Telegram Mini App (/tg). Telegram appends signed launch data to the URL
 * hash; the fake backend accepts any (the real check is in the telegram-app
 * function, see initData.test.ts) and answers as the signed-in demo profile —
 * "whose Telegram this is". No clock-in anywhere (product rule).
 */

// David (Supervisor, Karlín) — a member who may take open shifts.
const DAVID = '00000000-0000-4000-8001-000000000012';

function launchHash(theme: Record<string, string> = { bg_color: '#ffffff' }, lang = 'en') {
    const initData = new URLSearchParams({
        query_id: 'AAH-e2e',
        user: JSON.stringify({ id: 4242, first_name: 'Test', language_code: lang }),
        auth_date: String(Math.floor(Date.now() / 1000)),
        hash: 'a'.repeat(64),
    }).toString();
    return '#' + new URLSearchParams({ tgWebAppData: initData, tgWebAppVersion: '8.0', tgWebAppPlatform: 'android', tgWebAppThemeParams: JSON.stringify(theme) }).toString();
}

const shots = process.env.TG_SHOTS;

test.describe('Telegram Mini App', () => {
    // A phone inside Telegram (TG_WIDTH=320 checks the narrowest).
    test.use({ viewport: { width: Number(process.env.TG_WIDTH ?? 390), height: 844 } });

    test('outside Telegram it says where to open it', async ({ page }) => {
        await page.goto('/tg');
        await expect(page.getByText(t('tgApp.err.no_launch'))).toBeVisible();
        expect(await fakeCalls(page, 'functions.telegram-app')).toEqual([]);
    });

    test('a member sees shifts and hours, and takes an open shift', async ({ page }) => {
        await signIn(page, DAVID);
        await page.goto(`/tg${launchHash()}`);
        await expect(page.getByRole('heading', { name: t('tgApp.hi', { name: 'David' }) })).toBeVisible();
        await expect(page.getByText(t('tgApp.hours.worked'))).toBeVisible();
        await expect(page.getByText(t('tgApp.shifts.title'))).toBeVisible();
        // Members have no Requests tab; nobody gets a clock-in button.
        await expect(page.getByRole('tab', { name: new RegExp(t('tgApp.tab.requests')) })).toHaveCount(0);
        await expect(page.getByRole('button', { name: /clock|start shift|end shift/i })).toHaveCount(0);
        if (shots) await page.screenshot({ path: `${shots}/member-shifts.png`, fullPage: true });

        await page.getByRole('tab', { name: new RegExp(t('tgApp.tab.today')) }).click();
        await expect(page.getByText(t('tgApp.today.clockHint'))).toBeVisible();

        await page.getByRole('tab', { name: new RegExp(t('tgApp.tab.open')) }).click();
        const card = page.getByRole('listitem').filter({ hasText: 'Karlín' }).first();
        await expect(card).toBeVisible();
        // The demo rota moves with the calendar: on some days David already works then.
        if (await card.getByText(t('tgApp.open.busy')).isVisible()) {
            await expect(card.getByRole('button', { name: t('tgApp.open.take') })).toHaveCount(0);
        } else {
            await card.getByRole('button', { name: t('tgApp.open.take') }).click();
            await expect(card.getByText(t('tgApp.claim.ok'))).toBeVisible();
            expect((await fakeCalls(page, 'functions.telegram-app')).map((c) => (c.args as { op: string }).op)).toContain('claim');
        }
        if (shots) await page.screenshot({ path: `${shots}/member-open.png`, fullPage: true });
    });

    test('an owner sees the team brief and approves a request (dark Telegram theme)', async ({ page }) => {
        await signIn(page, E2E_OWNER.id);
        await page.goto(`/tg${launchHash({ bg_color: '#17212b' })}`);
        await expect(page.getByRole('heading', { name: t('tgApp.hi', { name: 'Petra' }) })).toBeVisible();
        await expect(page.locator('html')).toHaveClass(/dark/);

        await page.getByRole('tab', { name: new RegExp(t('tgApp.tab.today')) }).click();
        await expect(page.getByText(t('tgApp.brief.title'))).toBeVisible();
        if (shots) await page.screenshot({ path: `${shots}/owner-today.png`, fullPage: true });

        await page.getByRole('tab', { name: new RegExp(t('tgApp.tab.requests')) }).click();
        if (shots) await page.screenshot({ path: `${shots}/owner-requests.png`, fullPage: true });
        await page.getByRole('button', { name: t('tgApp.req.approve') }).first().click();
        await expect(page.getByText(t('tgApp.req.approved'), { exact: true })).toBeVisible();
        const decide = (await fakeCalls(page, 'functions.telegram-app')).filter((c) => (c.args as { op: string }).op === 'decide');
        expect(decide).toHaveLength(1);
        expect(decide[0].args).toMatchObject({ approve: true });
    });
});
