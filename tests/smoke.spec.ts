import { test, expect } from '@playwright/test';

test('create an account with sample records, then see the employees', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('/');
  const form = page.locator('form[data-gate="signUp"]');
  await form.locator('[name="name"]').fill('Test Person');
  await form.locator('[name="email"]').fill('test@example.com');
  await form.locator('[name="password"]').fill('correct horse battery staple');
  await form.locator('[name="confirm"]').fill('correct horse battery staple');
  const samples = form.locator('input[name="samples"]');
  if (await samples.count()) await samples.check();
  await form.getByRole('button', { name: 'Create Account' }).click();

  // The recovery key is shown once and must be confirmed before the app opens.
  await expect(page.locator('.recovery-key')).toBeVisible();
  await page.locator('[data-key-saved]').check();
  await page.locator('[data-key-done]').click();

  await expect(page.locator('#view')).toContainText('Andrea Villanueva');
  expect(errors).toEqual([]);
});
