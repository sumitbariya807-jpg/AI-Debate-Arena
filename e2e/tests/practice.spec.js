import { test, expect, asStudent } from './fixtures.js';

test.use(asStudent);

test('daily aptitude challenge: answer, submit, see explanations', async ({ page }) => {
  await page.goto('/practice/aptitude');
  await page.getByRole('button', { name: /today’s challenge/ }).click();
  for (let i = 0; i < 5; i++) {
    await page.getByRole('radiogroup', { name: 'Answer' }).getByRole('radio').first().click();
    if (i < 4) await page.getByRole('button', { name: 'Next →' }).click();
  }
  await page.getByRole('button', { name: 'Submit' }).click();
  await expect(page.getByText(/daily practice · result/i)).toBeVisible();
  await expect(page.getByText(/of 5 correct/)).toBeVisible();
  // The daily challenge can only be taken once a day
  await page.getByRole('button', { name: 'Practise again' }).click();
  await expect(page.getByRole('button', { name: /take today’s challenge/i })).toHaveCount(0);
});

test('mock exam: answer, mark for review, submit with negative marking', async ({ page }) => {
  await page.goto('/practice/exams');
  const card = page.locator('div', { has: page.getByText('Quant sprint', { exact: true }) }).filter({ has: page.getByRole('button', { name: 'Start exam →' }) }).last();
  await card.getByRole('button', { name: 'Start exam →' }).click();
  await expect(page).toHaveURL(/\/practice\/exams\/attempt\//);

  await page.getByRole('radiogroup', { name: 'Answer' }).getByRole('radio').nth(1).click();
  await page.getByRole('button', { name: '☆ Mark for review' }).click();
  await expect(page.getByRole('button', { name: '★ Marked for review' })).toBeVisible();
  await page.getByRole('button', { name: 'Save & next →' }).click();
  await page.getByRole('radiogroup', { name: 'Answer' }).getByRole('radio').first().click();

  // Answers are saved on the server: a reload keeps them
  await page.reload();
  await expect(page.getByRole('radiogroup', { name: 'Answer' }).getByRole('radio', { checked: true })).toHaveCount(1);

  await page.getByRole('button', { name: 'Submit exam' }).click();
  await page.getByRole('button', { name: 'Submit', exact: true }).click();
  await expect(page.getByText(/Quant sprint · submitted/)).toBeVisible();
  await expect(page.getByText('Unanswered')).toBeVisible();
});

test('study plan: build, see today, tick a task', async ({ page }) => {
  await page.goto('/practice/plan');
  const rebuild = page.getByRole('button', { name: 'Rebuild' });
  if (await rebuild.isVisible().catch(() => false)) await rebuild.click();
  await page.getByRole('radio', { name: '1 week' }).click();
  await page.getByRole('radio', { name: '60 min' }).click();
  await page.getByRole('button', { name: /build my plan|rebuild plan/i }).click();
  await expect(page.getByText(/^Today ·/)).toBeVisible();
  await expect(page.getByText('0 of')).toBeVisible();
  await page.getByRole('checkbox', { name: /Daily challenge/ }).first().click();
  await expect(page.getByRole('checkbox', { name: /Daily challenge/ }).first()).toBeChecked();
  await expect(page.getByText(/^1 of \d+ tasks done/)).toBeVisible();
  // Persisted on the server
  await page.reload();
  await expect(page.getByText(/^1 of \d+ tasks done/)).toBeVisible();
  // and shown on the dashboard
  await page.goto('/dashboard');
  await expect(page.getByText('Today’s plan')).toBeVisible();
  await expect(page.getByRole('checkbox', { name: /Daily challenge/ }).first()).toBeChecked();
});
