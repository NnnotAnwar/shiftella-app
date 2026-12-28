import type { Page } from '@playwright/test';
import { test, expect, signIn } from './fixtures';

/**
 * Text squeezed into a column, one letter per line, on common phone widths.
 *
 * In a `flex-wrap` row, a `min-w-0 flex-1` title next to `shrink-0` actions can
 * be squeezed to ~0 px when the actions *just* fit beside it: 375/390 px phones
 * were fine, 412/430 px ones broke (open shifts, 1.16.4). So check several
 * widths, not one "mobile" size, on the screens a manager uses most, with the
 * fake's demo data (it includes the long cases: claimed open shifts, notes…).
 */
const WIDTHS = [360, 390, 412, 430];
const SCREENS = ['/', '/overview', '/schedule', '/admin', '/timesheets', '/requests', '/announcements', '/notes', '/analytics', '/activity', '/profile', '/colleagues', '/settings', '/billing'];

/** Visible elements whose own text (≥ 6 letters) is laid out narrower than 40 px and taller than 3 lines. */
function squeezedText(page: Page) {
    return page.evaluate(() => {
        const out: string[] = [];
        for (const el of Array.from(document.querySelectorAll<HTMLElement>('body *'))) {
            const own = Array.from(el.childNodes)
                .filter((n) => n.nodeType === Node.TEXT_NODE)
                .map((n) => n.textContent ?? '')
                .join('')
                .trim();
            if (own.replace(/\s/g, '').length < 6) continue;
            const r = el.getBoundingClientRect();
            if (r.width === 0 || r.height === 0) continue;
            const s = getComputedStyle(el);
            if (s.visibility === 'hidden' || s.writingMode !== 'horizontal-tb') continue;
            const line = parseFloat(s.lineHeight) || parseFloat(s.fontSize) * 1.2;
            if (r.width < 40 && r.height > line * 3) out.push(`"${own.slice(0, 40)}" ${Math.round(r.width)}×${Math.round(r.height)}px`);
        }
        return out;
    });
}

for (const width of WIDTHS) {
    test.describe(`${width} px wide`, () => {
        test.use({ viewport: { width, height: 860 }, isMobile: true, hasTouch: true });

        test('no text is squeezed into one letter per line', async ({ page }) => {
            await signIn(page);
            const found: string[] = [];
            for (const path of SCREENS) {
                await page.goto(path);
                await page.waitForLoadState('networkidle');
                // Lazy routes and queries settle; the bottom nav means the shell is up.
                await expect(page.getByRole('navigation').last()).toBeVisible();
                await page.waitForTimeout(300);
                for (const hit of await squeezedText(page)) found.push(`${path}: ${hit}`);
            }
            expect(found, 'squeezed text').toEqual([]);
        });
    });
}
