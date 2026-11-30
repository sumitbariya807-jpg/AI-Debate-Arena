import { readFileSync } from 'node:fs';
import { test, expect, asStudent } from './fixtures.js';
import { API_URL } from '../playwright.config.js';

test.use(asStudent);

const cookie = (who) => `ada_session=${JSON.parse(readFileSync(`.auth/${who}.json`, 'utf8')).cookies[0].value}`;
let examId;

test.beforeAll(async ({ request }) => {
  const r = await request.post(`${API_URL}/api/admin/assessments/exams`, {
    headers: { cookie: cookie('admin'), 'x-ada-request': '1' },
    data: { title: 'E2E proctored paper', categories: ['verbal'], questionCount: 5, durationMin: 10, maxTabSwitches: 1, shuffleOptions: true },
  });
  expect(r.status()).toBe(201);
  examId = (await r.json()).exam._id;
});
test.afterAll(async ({ request }) => {
  await request.delete(`${API_URL}/api/admin/assessments/exams/${examId}`, { headers: { cookie: cookie('admin'), 'x-ada-request': '1' } });
});

test('leaving the exam is warned, then the attempt is submitted automatically', async ({ page }) => {
  await page.goto('/practice/exams');
  const card = page.locator('div', { has: page.getByText('E2E proctored paper', { exact: true }) }).filter({ has: page.getByRole('button', { name: 'Start exam →' }) }).last();
  await expect(card.getByText(/Proctored · ends after 1 tab switches/)).toBeVisible();
  await card.getByRole('button', { name: 'Start exam →' }).click();
  await expect(page).toHaveURL(/\/practice\/exams\/attempt\//);
  await page.getByRole('radiogroup', { name: 'Answer' }).getByRole('radio').first().click();

  // Simulate switching to another tab/window
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expect(page.getByRole('alert')).toContainText(/You left the exam tab/);
  await page.waitForTimeout(1100); // events are rate-limited to one per second
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expect(page.getByText(/Ended early for leaving the exam too often/)).toBeVisible();
  await expect(page.getByText(/auto-submitted/)).toBeVisible();
});
