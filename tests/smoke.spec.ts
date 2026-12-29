import { test, expect } from '@playwright/test';

test('a new account starts empty and can change its name and photo', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('/');
  const form = page.locator('form[data-gate="signUp"]');
  await form.locator('[name="name"]').fill('Test Person');
  await form.locator('[name="email"]').fill('test@example.com');
  await form.locator('[name="password"]').fill('correct horse battery staple');
  await form.locator('[name="confirm"]').fill('correct horse battery staple');
  await expect(page.locator('#h_confirm')).toBeHidden(); // a correct field shows no hint
  // Without the age and terms box ticked, the account is not created.
  await form.getByRole('button', { name: 'Create Account' }).click();
  await expect(form.locator('[name="consent"]')).toHaveAttribute('aria-invalid', 'true');
  await form.locator('[name="consent"]').check();
  await form.getByRole('button', { name: 'Create Account' }).click();

  // The recovery key is shown once and must be confirmed before the app opens.
  await expect(page.locator('.recovery-key')).toBeVisible();
  await page.locator('[data-key-saved]').check();
  await page.locator('[data-key-done]').click();

  await expect(page.locator('#view')).toContainText('No employees yet');

  // Data & backup: counts and backup, no sample records
  await page.locator('.sidebar [data-action="data-menu"]').first().click();
  await expect(page.locator('.modal')).toContainText('Download backup');
  await expect(page.locator('.modal [data-a="restore-sample"]')).toHaveCount(0);
  await page.locator('.modal [data-close]').first().click();

  // Account: edit the name, add a profile picture
  await page.locator('.sidebar [data-action="account"]').click();
  await page.locator('.modal [data-a="name"]').click();
  await page.locator('.modal [name="name"]').fill('Renamed Person');
  await page.locator('.modal [data-submit]').click();
  await expect(page.locator('.sidebar [data-action="account"]')).toContainText('Renamed Person');
  await page.locator('.sidebar [data-action="account"]').click();
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  await page.locator('.modal [data-acct-photo]').setInputFiles({ name: 'me.png', mimeType: 'image/png', buffer: png });
  await expect(page.locator('.sidebar [data-action="account"] img.acct-face')).toBeVisible();
  expect(errors).toEqual([]);
});
