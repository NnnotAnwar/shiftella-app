import { test, expect, t, signIn } from './fixtures';

/** Martin, an operations manager: sees the team rota, can't change it. */
const MANAGER = '00000000-0000-4000-8001-000000000004';
const chip = new RegExp(`^${t('labour.summary').split('{')[0]}`);

test.describe('labour-law warnings in the rota', () => {
    test('the planner sees them', async ({ page }) => {
        await signIn(page);
        await page.goto('/schedule');
        await expect(page.getByRole('button', { name: chip })).toBeVisible();
    });

    test('a manager who only views the rota does not', async ({ page }) => {
        await signIn(page, MANAGER);
        await page.goto('/schedule');
        await expect(page.locator('.rota-chip').first()).toBeVisible();
        // Any schedule data that feeds the warnings has settled by now.
        await page.waitForLoadState('networkidle');
        await expect(page.getByRole('button', { name: chip })).toHaveCount(0);
        await expect(page.getByLabel(new RegExp(t('labour.rowBadge').split('{')[0].trim() || 'Labour'))).toHaveCount(0);
        await expect(page.getByRole('button', { name: /^Publish/ })).toHaveCount(0);
    });
});
