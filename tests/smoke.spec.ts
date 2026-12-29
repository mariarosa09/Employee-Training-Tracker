import { test, expect } from '@playwright/test';

test('a new account starts empty, and sample records can be added', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('/');
  const form = page.locator('form[data-gate="signUp"]');
  await form.locator('[name="name"]').fill('Test Person');
  await form.locator('[name="email"]').fill('test@example.com');
  await form.locator('[name="password"]').fill('correct horse battery staple');
  await form.locator('[name="confirm"]').fill('correct horse battery staple');
  await expect(page.locator('#h_confirm')).toBeHidden(); // a correct field shows no hint
  await form.getByRole('button', { name: 'Create Account' }).click();

  // The recovery key is shown once and must be confirmed before the app opens.
  await expect(page.locator('.recovery-key')).toBeVisible();
  await page.locator('[data-key-saved]').check();
  await page.locator('[data-key-done]').click();

  await expect(page.locator('#view')).toContainText('No employees yet');

  // Data & sample records > restore the samples
  await page.locator('.sidebar [data-action="data-menu"]').first().click();
  await page.locator('.modal [data-a="restore-sample"]').click();
  await expect(page.locator('#view')).toContainText('Andrea Villanueva');
  expect(errors).toEqual([]);
});
