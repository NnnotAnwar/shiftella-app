import { test, expect, t, signIn, fakeCalls } from './fixtures';

const count = async (text: string | null) => Number(/\d+/.exec(text ?? '')?.[0] ?? 0);

test.describe('publishing the rota', () => {
    test('one location is published from the bar under its rota; the others stay drafts', async ({ page }) => {
        await signIn(page);
        await page.goto('/schedule');
        // The coming week is always published, so late in a month only the next one has drafts.
        const now = new Date();
        const next = new Date(now.getFullYear(), now.getMonth() + 1, 1);
        const short = (d: Date) => d.toLocaleDateString('en', { month: 'short' });
        await page.getByRole('button', { name: `${short(now)} ${now.getFullYear()}`, exact: true }).click();
        if (next.getFullYear() !== now.getFullYear()) await page.getByRole('button', { name: t('picker.nextYear') }).click();
        await page.getByRole('button', { name: short(next), exact: true }).click();
        await expect(page.getByRole('button', { name: `${short(next)} ${next.getFullYear()}`, exact: true })).toBeVisible();
        const all = page.getByRole('button', { name: new RegExp(t('schedule.publishAll').replace(/\s*\(.*/, '')) });
        await expect(all).toBeVisible();
        const before = await count(await all.textContent());

        const bars = page.getByRole('button', { name: new RegExp(`^${t('schedule.publishOne')}: `) });
        const places = await bars.count();
        expect(places).toBeGreaterThan(1);
        const name = (await bars.first().getAttribute('aria-label'))!;
        await bars.first().click();
        // The demo month can hold shifts inside their notice period: then it asks first.
        const anyway = page.getByRole('button', { name: t('labour.publishAnyway') });
        await expect(anyway.or(page.getByText(t('schedule.publishedOneToast').replace('{name}', name.split(': ')[1])))).toBeVisible();
        if (await anyway.isVisible()) await anyway.click();

        await expect(page.getByRole('button', { name, exact: true })).toHaveCount(0);
        await expect(bars).toHaveCount(places - 1);
        const top = page.getByRole('button', { name: /^Publish (all )?\(\d+\)$/ });
        const after = await count(await top.textContent());
        expect(after).toBeGreaterThan(0);
        expect(after).toBeLessThan(before);

        const calls = await fakeCalls(page, 'rpc.publish_schedule');
        expect(calls).toHaveLength(1);
        expect((calls[0].args as { p_location_id?: string }).p_location_id).toBeTruthy();
    });
});
