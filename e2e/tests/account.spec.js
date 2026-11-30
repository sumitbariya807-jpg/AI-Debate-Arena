import crypto from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test, expect, asAdmin } from './fixtures.js';
import { API_URL } from '../playwright.config.js';

const adminCookie = () => JSON.parse(readFileSync('.auth/admin.json', 'utf8')).cookies[0].value;
// The admin outbox holds emails when no SMTP server is configured (local/CI)
async function latestLink(request, to, kind) {
  for (let i = 0; i < 20; i++) {
    const r = await request.get(`${API_URL}/api/admin/outbox?limit=50`, { headers: { cookie: `ada_session=${adminCookie()}` } });
    const mail = (await r.json()).emails.find((e) => e.to === to && e.kind === kind);
    if (mail?.link) return new URL(mail.link);
    await new Promise((res) => setTimeout(res, 250));
  }
  throw new Error(`no ${kind} email for ${to}`);
}

async function signUp(page) {
  const username = `e2e_acct_${crypto.randomBytes(3).toString('hex')}`;
  const email = `${username}@example.test`;
  const password = `${crypto.randomBytes(9).toString('base64url')}A1!`;
  await page.goto('/register');
  await page.getByLabel('Username').fill(username);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('checkbox', { name: /I agree to the Terms/ }).check();
  await page.getByRole('main').getByRole('button', { name: 'Register' }).click();
  await expect(page).toHaveURL(/\/dashboard/);
  return { username, email, password };
}

test('sign-up needs the terms box, and the session is an httpOnly cookie', async ({ page, context }) => {
  await page.goto('/register');
  await page.getByLabel('Username').fill('e2e_noterms');
  await page.getByLabel('Email').fill('e2e_noterms@example.test');
  await page.getByLabel('Password').fill('longenough123');
  await page.getByRole('main').getByRole('button', { name: 'Register' }).click();
  await expect(page).toHaveURL(/\/register/); // the browser blocks the unticked required box

  const { username } = await signUp(page);
  const cookie = (await context.cookies()).find((c) => c.name === 'ada_session');
  expect(cookie?.httpOnly).toBe(true);
  expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => k.includes('token')))).toEqual([]);
  expect(await page.evaluate(() => document.cookie)).not.toContain('ada_session'); // scripts can't read it
  await expect(page.getByText(/Please confirm your email/)).toBeVisible();
  expect(username).toMatch(/^e2e_acct_/);
});

test('verify email, forgot password, reset, and sign in with the new password', async ({ page, request }) => {
  const { email, username } = await signUp(page);
  const verify = await latestLink(request, email, 'verify');
  await page.goto(verify.pathname + verify.search);
  await expect(page.getByRole('heading', { name: 'Email confirmed ✓' })).toBeVisible();
  await page.goto('/profile');
  await expect(page.getByText('✓ Confirmed')).toBeVisible();

  await page.getByRole('button', { name: 'Logout' }).first().click();
  await page.goto('/login');
  await page.getByRole('link', { name: 'Forgot password?' }).click();
  await expect(page.getByRole('heading', { name: 'Forgot your password?' })).toBeVisible();
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByRole('button', { name: 'Send reset link' }).click();
  await expect(page.getByText(/If an account uses that email/)).toBeVisible();

  const reset = await latestLink(request, email, 'reset');
  await page.goto(reset.pathname + reset.search);
  const fresh = `${crypto.randomBytes(9).toString('base64url')}Z9!`;
  await page.getByLabel('New password', { exact: true }).fill(fresh);
  await page.getByLabel('Repeat new password').fill(fresh);
  await page.getByRole('button', { name: 'Save password and sign in' }).click();
  await expect(page).toHaveURL(/\/dashboard/);

  // The link is single use
  await page.goto(reset.pathname + reset.search);
  await page.getByLabel('New password', { exact: true }).fill(fresh);
  await page.getByLabel('Repeat new password').fill(fresh);
  await page.getByRole('button', { name: 'Save password and sign in' }).click();
  await expect(page.getByText(/invalid or has expired/)).toBeVisible();

  await page.goto('/dashboard');
  await page.getByRole('button', { name: 'Logout' }).first().click();
  await page.goto('/login');
  await page.getByLabel('Email or Username').fill(username);
  await page.getByLabel('Password').fill(fresh);
  await page.getByRole('main').getByRole('button', { name: 'Login' }).click();
  await expect(page).toHaveURL(/\/dashboard/);
});

test('download my data, then delete the account', async ({ page }) => {
  const { username, password } = await signUp(page);
  await page.goto('/profile');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download my data' }).click()]);
  const data = JSON.parse(readFileSync(await download.path(), 'utf8'));
  expect(data.account.username).toBe(username);
  expect(JSON.stringify(data)).not.toContain('passwordHash');

  await page.getByRole('button', { name: 'Delete my account…' }).click();
  await expect(page.getByRole('button', { name: 'Permanently delete' })).toBeDisabled();
  await page.getByPlaceholder('DELETE').fill('DELETE');
  await page.getByPlaceholder('Your password').fill(password);
  await page.getByRole('button', { name: 'Permanently delete' }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.goto('/login');
  await page.getByLabel('Email or Username').fill(username);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('main').getByRole('button', { name: 'Login' }).click();
  await expect(page.getByText(/Invalid credentials/)).toBeVisible();
});

test('privacy and terms pages are public', async ({ page }) => {
  await page.goto('/privacy');
  await expect(page.getByRole('heading', { name: 'How we handle your data' })).toBeVisible();
  await expect(page.getByText(/Google Gemini/).first()).toBeVisible();
  await page.goto('/terms');
  await expect(page.getByRole('heading', { name: 'Terms of use' })).toBeVisible();
});

test('landing page leads with placement prep and real counts', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Practise the test.');
  await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link').first()).toHaveText('Prepare');
  const questions = page.locator('div', { has: page.getByText('Practice questions', { exact: true }) }).last();
  await expect(questions).not.toContainText(/^Practice questions00$/);
});

test.describe('admin', () => {
  test.use(asAdmin);
  test('shows AI health and the email outbox', async ({ page }) => {
    await page.goto('/admin');
    await expect(page.getByText(/^AI (healthy|degraded|down|not configured|: no calls yet)/)).toBeVisible();
    await expect(page.getByText('Email outbox')).toBeVisible();
  });
});
