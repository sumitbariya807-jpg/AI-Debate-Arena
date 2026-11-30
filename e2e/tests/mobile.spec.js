// Phone-width checks (Pixel 7 project): no sideways scrolling, and the main
// navigation works from the mobile menu.
import { test, expect, asStudent } from './fixtures.js';

const PAGES = ['/', '/login', '/register', '/forgot-password', '/privacy', '/terms', '/leaderboard', '/topics'];
const SIGNED_IN = ['/dashboard', '/profile', '/practice', '/practice/aptitude', '/practice/exams', '/practice/coding', '/practice/coding/two-sum-indices', '/practice/plan', '/practice/interview'];

async function overflow(page) {
  return page.evaluate(() => {
    const w = document.documentElement.clientWidth;
    const wide = [...document.querySelectorAll('body *')]
      .filter((el) => {
        const r = el.getBoundingClientRect();
        const style = getComputedStyle(el);
        return r.width > 0 && r.right > w + 1 && style.position !== 'fixed' && !el.closest('[data-allow-overflow], .cm-editor, pre, .overflow-x-auto, .overflow-auto');
      })
      .slice(0, 5)
      .map((el) => `${el.tagName.toLowerCase()}.${String(el.className).split(' ').slice(0, 3).join('.')} (right ${Math.round(el.getBoundingClientRect().right)} > ${w})`);
    return { scroll: document.documentElement.scrollWidth - w, wide };
  });
}

for (const path of PAGES) {
  test(`no horizontal scroll on ${path}`, async ({ page }) => {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    const o = await overflow(page);
    expect(o.scroll, o.wide.join('\n')).toBeLessThanOrEqual(1);
  });
}

test.describe('signed in', () => {
  test.use(asStudent);
  for (const path of SIGNED_IN) {
    test(`no horizontal scroll on ${path}`, async ({ page }) => {
      await page.goto(path);
      await page.waitForLoadState('networkidle');
      const o = await overflow(page);
      expect(o.scroll, o.wide.join('\n')).toBeLessThanOrEqual(1);
    });
  }

  test('mobile menu opens and navigates', async ({ page }) => {
    await page.goto('/dashboard');
    await page.getByRole('button', { name: /menu/i }).click();
    await page.getByRole('link', { name: /practice/i }).last().click();
    await expect(page).toHaveURL(/\/practice/);
  });
});
