import { test, expect, asStudent } from './fixtures.js';

test.use(asStudent);

async function setCode(page, code) {
  const editor = page.locator('.cm-content');
  await editor.click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.press('Delete');
  // insertText avoids the editor's auto-indent and bracket closing
  await page.keyboard.insertText(code);
}

test('coding round: syntax-highlighted editor, run samples, submit', async ({ page }) => {
  await page.goto('/practice/coding');
  await page.getByRole('link', { name: /Sum of numbers/ }).click();
  await expect(page.getByRole('heading', { name: 'Sum of numbers' })).toBeVisible();
  await page.getByRole('radio', { name: 'JavaScript' }).click();
  await expect(page.locator('.cm-editor')).toBeVisible();
  // CodeMirror highlights keywords in their own spans
  await expect(page.locator('.cm-content span').first()).toBeVisible();

  await setCode(page, 'console.log(1)');
  await page.getByRole('button', { name: 'Run samples' }).click();
  await expect(page.getByText('0/2 passed')).toBeVisible({ timeout: 30_000 });

  await setCode(page, "const d = require('fs').readFileSync(0, 'utf8').trim().split(/\\s+/).map(Number);\nconsole.log(d.slice(1).reduce((a, b) => a + b, 0));");
  await page.getByRole('button', { name: 'Run samples' }).click();
  await expect(page.getByText('2/2 passed')).toBeVisible({ timeout: 30_000 });

  await page.getByRole('button', { name: 'Submit →' }).click();
  await expect(page.locator('div', { hasText: /^Accepted$/ })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(/4 of 4 tests passed/)).toBeVisible();
});

test('coding round: C++ compile error is shown', async ({ page }) => {
  await page.goto('/practice/coding/fizzbuzz');
  await page.getByRole('radio', { name: 'C++' }).click();
  await setCode(page, 'int main() { return undefined_name; }');
  await page.getByRole('button', { name: 'Run samples' }).click();
  await expect(page.getByText('Compilation error')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(/undefined_name/).first()).toBeVisible();
});
