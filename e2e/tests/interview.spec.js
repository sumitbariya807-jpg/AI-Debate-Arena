import { test, expect, asStudent } from './fixtures.js';

test.use(asStudent);
test.setTimeout(180_000); // may call Gemini for follow-ups and scoring

const ANSWER =
  'In my final-year project I led a team of four building a placement portal. The situation was a tight eight-week deadline. ' +
  'My task was the backend, so I designed the API and database, wrote tests and reviewed every pull request. ' +
  'As a result we shipped on time, cut page load time by 40% and learned to plan in weekly milestones.';

test('mock interview: choose role and type, answer, get scored feedback', async ({ page }) => {
  await page.goto('/practice/interview');
  await page.getByRole('radiogroup', { name: 'Role' }).getByRole('radio').first().click();
  await page.getByRole('radiogroup', { name: 'Interview type' }).getByRole('radio', { name: /behavioural/i }).click();
  await page.getByRole('button', { name: 'Begin interview →' }).click();
  await expect(page.getByText(/Question 1 of/)).toBeVisible({ timeout: 30_000 });

  // Answer until the interview completes (follow-ups may be inserted)
  for (let i = 0; i < 12; i++) {
    if (await page.getByText('Interview complete').isVisible().catch(() => false)) break;
    const box = page.getByPlaceholder(/Your answer/);
    await box.fill(ANSWER);
    await page.getByRole('button', { name: 'Send answer →' }).click();
    await expect(box).toHaveValue('', { timeout: 60_000 }).catch(() => {});
    await page.waitForLoadState('networkidle');
  }
  await expect(page.getByText('Interview complete')).toBeVisible({ timeout: 90_000 });
  await expect(page.getByText('Overall', { exact: true })).toBeVisible();
  await expect(page.getByText('To improve')).toBeVisible();
});
