import { test, expect, asAdmin, asStudent } from './fixtures.js';

test.describe('admin', () => {
  test.use(asAdmin);

  test('create, find and delete a question', async ({ page }) => {
    await page.goto('/admin/assessments');
    await page.getByRole('button', { name: '+ New question' }).click();
    await page.getByLabel('Topic').fill('e2e topic');
    await page.getByLabel('Question').fill('E2E question: what is 2 + 2?');
    const options = page.getByPlaceholder(/^Option [A-D]$/);
    for (const [i, v] of ['3', '4', '5', '22'].entries()) await options.nth(i).fill(v);
    await page.getByRole('radio', { name: 'Option 2 is correct' }).check();
    await page.getByLabel('Explanation').fill('2 + 2 = 4.');
    await page.getByRole('button', { name: 'Save question' }).click();
    await expect(page.getByText('Question saved.')).toBeVisible();

    await page.getByPlaceholder(/Search question text/).fill('E2E question');
    const row = page.locator('div', { hasText: 'E2E question: what is 2 + 2?' }).filter({ has: page.getByRole('button', { name: 'Delete' }) }).last();
    await expect(row).toBeVisible();
    page.once('dialog', (d) => d.accept());
    await row.getByRole('button', { name: 'Delete' }).click();
    await expect(page.getByText(/Question deleted|deactivated/)).toBeVisible();
  });

  test('import questions from CSV with a preview', async ({ page }) => {
    await page.goto('/admin/assessments');
    await page.getByRole('button', { name: 'Import CSV' }).click();
    const csv = [
      'category,topic,difficulty,text,option_a,option_b,option_c,option_d,answer,explanation',
      'quantitative,e2e,easy,E2E import: 10% of 50?,5,10,15,20,A,10% of 50 = 5.',
      'nosuchcategory,e2e,easy,E2E bad row?,1,2,3,4,A,',
    ].join('\n');
    await page.getByLabel('CSV file').setInputFiles({ name: 'questions.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
    await page.getByRole('button', { name: 'Check file' }).click();
    await expect(page.getByText('1 ready to import')).toBeVisible();
    await expect(page.getByText(/Line 3: category: unknown/)).toBeVisible();
    await page.getByRole('button', { name: 'Import 1 questions' }).click();
    await expect(page.getByText(/Imported 1 question/)).toBeVisible();
  });

  test('coding problems tab and browser error log load', async ({ page }) => {
    await page.goto('/admin/assessments');
    await page.getByRole('tab', { name: 'Coding problems' }).click();
    await expect(page.getByText('sum-of-numbers')).toBeVisible();
    await page.goto('/admin');
    await expect(page.getByText('Browser errors')).toBeVisible();
  });
});

test.describe('non-admin', () => {
  test.use(asStudent);
  test('cannot open the admin pages', async ({ page }) => {
    await page.goto('/admin/assessments');
    await expect(page).not.toHaveURL(/\/admin/);
  });
});
