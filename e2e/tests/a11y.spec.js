// Automated accessibility scan (axe-core) of the main pages. Fails on
// "serious" or "critical" WCAG 2 A/AA violations.
import AxeBuilder from '@axe-core/playwright';
import { test, expect, asStudent } from './fixtures.js';

const PUBLIC = ['/', '/login', '/register', '/forgot-password', '/privacy', '/terms', '/leaderboard'];
const SIGNED_IN = ['/dashboard', '/profile', '/practice', '/practice/aptitude', '/practice/exams', '/practice/coding', '/practice/coding/fizzbuzz', '/practice/plan', '/practice/interview'];

async function scan(page, path) {
  await page.goto(path);
  await page.waitForLoadState('networkidle');
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  return results.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${v.id} (${v.impact}): ${v.help} — ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`);
}

for (const path of PUBLIC) {
  test(`a11y ${path}`, async ({ page }) => {
    expect(await scan(page, path)).toEqual([]);
  });
}

test.describe('signed in', () => {
  test.use(asStudent);
  for (const path of SIGNED_IN) {
    test(`a11y ${path}`, async ({ page }) => {
      expect(await scan(page, path)).toEqual([]);
    });
  }
});
