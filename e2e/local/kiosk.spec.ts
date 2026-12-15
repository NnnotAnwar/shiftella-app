import { test, expect, t, fakeCalls, signIn } from './fixtures';

test.describe('kiosk entry', () => {
    test('the sign-in screen links to the kiosk; the web has no scan button; a typed code pairs', async ({ page }) => {
        await page.goto('/login');
        await page.getByRole('link', { name: t('kiosk.useTablet') }).click();
        await expect(page).toHaveURL(/\/kiosk$/);
        await expect(page.getByRole('heading', { name: t('kiosk.pairTitle') })).toBeVisible();
        // The camera scan is native-only; a browser tablet opens the QR link with its own camera.
        await expect(page.getByRole('button', { name: t('kiosk.scanQr') })).toHaveCount(0);

        await page.getByLabel(t('kiosk.pairCode')).fill('abcd-2345');
        await page.getByRole('button', { name: t('kiosk.pairButton') }).click();
        await expect(page.getByLabel(t('kiosk.pairCode'))).toHaveCount(0);
        expect((await fakeCalls(page, 'rpc.kiosk_pair')).map((c) => c.args)).toEqual([{ p_code: 'ABCD2345' }]);
    });

    test('the QR link pairs by itself', async ({ page }) => {
        await page.goto('/kiosk?code=ABCD2345');
        await expect(page.getByLabel(t('kiosk.pairCode'))).toHaveCount(0);
        await expect(page).toHaveURL(/\/kiosk$/);
    });

    test('assetlinks.json (Android App Links) is served as JSON, not the SPA', async ({ request }) => {
        const res = await request.get('/.well-known/assetlinks.json');
        expect(res.status()).toBe(200);
        expect(res.headers()['content-type']).toContain('application/json');
        const body = (await res.json()) as { target: { package_name: string; sha256_cert_fingerprints: string[] } }[];
        expect(body[0].target.package_name).toBe('com.shiftella.app');
        expect(body[0].target.sha256_cert_fingerprints).toHaveLength(1);
    });
});

// David (Supervisor) is on the roster of the demo's paired Karlín tablet and has no PIN.
const DAVID = '00000000-0000-4000-8001-000000000012';

test.describe('kiosk PIN reminder', () => {
    test('Home reminds a member without a PIN; one tap → Settings with the form open; saving hides it', async ({ page }) => {
        await signIn(page, DAVID);
        await page.goto('/');
        const line = page.getByRole('link', { name: new RegExp(t('kioskPin.nudge')) });
        await expect(line).toBeVisible();
        await line.click();

        await expect(page).toHaveURL(/\/settings$/);
        const field = page.getByLabel(t('kioskPin.field'));
        await expect(field).toBeFocused();
        await field.fill('2580');
        await page.getByRole('button', { name: t('common.save') }).click();
        await expect(page.getByText(t('kioskPin.saved'))).toBeVisible();
        expect((await fakeCalls(page, 'rpc.set_kiosk_pin')).map((c) => c.args)).toEqual([{ p_pin: '2580' }]);

        await page.goto('/');
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
        await expect(page.getByRole('link', { name: new RegExp(t('kioskPin.nudge')) })).toHaveCount(0);
    });

    test('no line for the owner, who has a PIN', async ({ page }) => {
        await signIn(page);
        await page.goto('/');
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
        await expect.poll(async () => (await fakeCalls(page, 'rpc.kiosk_pin_needed')).length).toBeGreaterThan(0);
        await expect(page.getByRole('link', { name: new RegExp(t('kioskPin.nudge')) })).toHaveCount(0);
    });
});
