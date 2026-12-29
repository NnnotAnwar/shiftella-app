import { test, expect, t, fakeCalls, E2E_OWNER } from './fixtures';
import { E2E_AUTH_KEY } from '../../tools/screenshots/fake/e2eConstants';

/** A new owner, straight after sign-up: everything up to a published week happens on Home. */
test.describe('first run', () => {
    test.beforeEach(async ({ page }) => {
        await page.addInitScript(
            ([key, id]) => {
                localStorage.setItem(key, id);
                localStorage.setItem('demo-org', 'empty');
            },
            [E2E_AUTH_KEY, E2E_OWNER.id] as const,
        );
        await page.goto('/');
    });

    test('location → invite → first week → publish, without leaving Home', async ({ page }) => {
        // The place is named after the organization already.
        await expect(page.getByRole('heading', { name: t('start.location') })).toBeVisible();
        await expect(page.getByLabel(t('setup.placeName'))).not.toHaveValue('');
        await expect(page.getByText(t('noLoc.hint'))).toHaveCount(0);
        await page.getByRole('button', { name: t('setup.saveNext') }).click();

        await expect(page.getByRole('heading', { name: t('start.invite') })).toBeFocused();
        await page.getByLabel(t('setup.name')).first().fill('Jana Nová');
        await page.getByLabel(t('profile.field.email')).first().fill('jana@bistro.example');
        await page.getByRole('button', { name: t('setup.sendInvites') }).click();

        await expect(page.getByRole('heading', { name: t('start.plan') })).toBeVisible();
        // The Start bar waits until the setup is through.
        await expect(page.getByRole('button', { name: t('shifts.start') })).toHaveCount(0);
        const jana = page.getByRole('group', { name: 'Jana Nová' });
        await jana.getByRole('button').nth(0).click();
        await jana.getByRole('button').nth(1).click();
        await jana.getByRole('button').nth(1).click(); // changed their mind
        await jana.getByRole('button').nth(2).click();
        await page.getByRole('button', { name: t('setup.saveWeekCount', { count: 2 }) }).click();

        await expect(page.getByRole('heading', { name: t('start.publish') })).toBeVisible();
        await page.getByRole('button', { name: t('schedule.publishOne'), exact: true }).click();
        await expect(page.getByRole('heading', { name: t('setup.doneTitle') })).toBeVisible();
        await expect(page).toHaveURL(/\/$/);
        expect((await fakeCalls(page, 'rpc.publish_schedule')).length).toBeGreaterThan(0);

        await page.getByRole('region', { name: t('start.title') }).getByRole('button', { name: t('setup.close') }).last().click();
        await expect(page.getByText(t('start.title'))).toHaveCount(0);
    });

    test('inviting can wait; a mistyped address is said at its row', async ({ page }) => {
        await page.getByRole('button', { name: t('setup.saveNext') }).click();
        await page.getByLabel(t('profile.field.email')).first().fill('jana@');
        await page.getByRole('button', { name: t('setup.sendInvites') }).click();
        await expect(page.getByText(t('auth.emailInvalid'))).toBeVisible();
        await page.getByRole('button', { name: t('setup.inviteLater') }).click();
        await expect(page.getByRole('heading', { name: t('start.plan') })).toBeVisible();
        await page.reload();
        await expect(page.getByRole('heading', { name: t('start.plan') })).toBeVisible();
    });
});
