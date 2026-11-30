import crypto from 'node:crypto';
import { test, expect } from './fixtures.js';

test('register, log out and log back in', async ({ page }) => {
  const username = `e2e_ui_${crypto.randomBytes(3).toString('hex')}`;
  const password = `${crypto.randomBytes(10).toString('base64url')}A1!`;

  await page.goto('/register');
  await page.getByLabel('Full Name').fill('E2E Browser User');
  await page.getByLabel('Username').fill(username);
  await page.getByLabel('Email').fill(`${username}@example.test`);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('checkbox', { name: /I agree to the Terms/ }).check();
  await page.getByRole('main').getByRole('button', { name: 'Register' }).click();
  await expect(page).toHaveURL(/\/dashboard/);
  await expect(page.getByText('Career readiness').first()).toBeVisible();

  await page.getByRole('button', { name: 'Logout' }).first().click();
  await expect(page.getByRole('banner').getByRole('button', { name: 'Login' })).toBeVisible();

  await page.goto('/login');
  await page.getByLabel('Email or Username').fill(username);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('main').getByRole('button', { name: 'Login' }).click();
  await expect(page).toHaveURL(/\/dashboard/);
});

test('wrong password shows an error and stays on login', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Email or Username').fill('e2e_nobody_here');
  await page.getByLabel('Password').fill('definitely-wrong-1');
  await page.getByRole('main').getByRole('button', { name: 'Login' }).click();
  await expect(page.getByText(/invalid|incorrect|wrong/i)).toBeVisible();
  await expect(page).toHaveURL(/\/login/);
});

test('protected pages redirect to login', async ({ page }) => {
  await page.goto('/practice/exams');
  await expect(page).toHaveURL(/\/login/);
});
