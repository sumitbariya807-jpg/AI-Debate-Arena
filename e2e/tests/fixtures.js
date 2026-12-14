import { test as base, expect } from '@playwright/test';

// Fails a test if the page logs an uncaught error or the app shows its
// error boundary, so broken pages can't pass silently.
export const test = base.extend({
  page: async ({ page }, use) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    // Proctoring overlays (components/Proctored.jsx): accept the camera rules and
    // dismiss warnings whenever they appear, so feature tests can carry on.
    await page.addLocatorHandler(page.getByRole('button', { name: /I agree — turn on camera/ }), (b) => b.click());
    await page.addLocatorHandler(page.getByRole('button', { name: /^(I understand, continue|Return to full screen and continue)$/ }), (b) => b.click());
    await use(page);
    await expect(page.getByText('This page hit an error.'), 'error boundary shown').toHaveCount(0);
    expect(errors, 'uncaught page errors').toEqual([]);
  },
});
export { expect };

export const asStudent = { storageState: '.auth/student.json' };
export const asAdmin = { storageState: '.auth/admin.json' };
