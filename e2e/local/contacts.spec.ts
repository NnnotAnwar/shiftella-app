import { test, expect, t, signIn, fakeCalls } from './fixtures';

const EMPLOYEE = '00000000-0000-4000-8001-000000000005';

test.describe('profile contacts', () => {
    test('phone and Telegram: checked, normalized, saved, then shown as links', async ({ page }) => {
        await signIn(page);
        await page.goto('/profile');
        await page.getByRole('button', { name: t('profile.edit') }).click();
        const phone = page.getByLabel(t('profile.field.phone'));
        const telegram = page.getByLabel(t('profile.field.telegram'));
        const save = page.getByRole('button', { name: t('profile.editor.saveContacts') });
        await expect(save).toBeDisabled();

        await phone.fill('0901 234 567');
        await save.click();
        await expect(page.getByText(t('profile.editor.phoneInvalid'))).toBeVisible();
        expect(await fakeCalls(page, 'update.profiles')).toHaveLength(0);

        await phone.fill('601 234 567');
        await telegram.fill('https://t.me/petra_n');
        await save.click();
        await expect(page.getByText(t('profile.editor.contactsUpdated'))).toBeVisible();
        await expect(phone).toHaveValue('+420 601 234 567');

        await page.getByRole('button', { name: t('profile.done') }).click();
        await expect(page.getByRole('link', { name: '+420 601 234 567' })).toHaveAttribute('href', 'tel:+420601234567');
        await expect(page.getByRole('link', { name: '@petra_n' })).toHaveAttribute('href', 'https://t.me/petra_n');
    });

    test('an employee sees a colleague’s contacts', async ({ page }) => {
        await signIn(page, EMPLOYEE);
        await page.goto('/colleagues');
        await expect(page.getByRole('link', { name: t('colleagues.call', { name: 'Tomáš Král' }) })).toHaveAttribute('href', 'tel:+420000000102');
        await expect(page.getByRole('link', { name: t('colleagues.telegram', { name: 'Tomáš Král' }) })).toHaveAttribute('href', 'https://t.me/tomas_umostu');
        // No contacts given: no buttons, still in the list.
        await expect(page.getByText('Lukáš Černý')).toBeVisible();
        await expect(page.getByRole('link', { name: t('colleagues.call', { name: 'Lukáš Černý' }) })).toHaveCount(0);

        // Diacritics-insensitive search, then the full profile.
        await page.getByPlaceholder(t('colleagues.search')).fill('tomas');
        await expect(page.getByText('Lukáš Černý')).toHaveCount(0);
        await page.getByRole('button', { name: /Tomáš Král/ }).click();
        await expect(page.getByRole('dialog').getByRole('link', { name: '+420 000 000 102' })).toBeVisible();
    });
});
