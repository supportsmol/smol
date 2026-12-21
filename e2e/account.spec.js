import { test, expect } from '@playwright/test';
import { open, uniqueEmail, PASSWORD } from './helpers.js';

test.describe('Customer account', () => {
  test('sign up, sign out, sign back in, and delete the account', async ({ page }) => {
    const email = uniqueEmail('acct');
    await open(page, '/account');
    await page.getByRole('button', { name: 'Create Account', exact: true }).first().click();
    await page.getByPlaceholder('you@example.com').fill(email);
    await page.getByPlaceholder('Create a password').fill(PASSWORD);
    await page.getByPlaceholder('Your name (optional)').fill('Test Shopper');
    await page.locator('form').getByRole('button', { name: 'Create Account' }).click();
    await expect(page.getByRole('button', { name: /Sign Out/i })).toBeVisible();

    await page.getByRole('button', { name: /Sign Out/i }).click();
    await expect(page.getByPlaceholder('Enter your password')).toBeVisible();

    await page.getByPlaceholder('you@example.com').fill(email);
    await page.getByPlaceholder('Enter your password').fill('wrong-password');
    await page.locator('form').getByRole('button', { name: 'Sign In' }).click();
    await expect(page.getByText(/invalid email or password/i)).toBeVisible();

    await page.getByPlaceholder('Enter your password').fill(PASSWORD);
    await page.locator('form').getByRole('button', { name: 'Sign In' }).click();
    await expect(page.getByRole('button', { name: /Sign Out/i })).toBeVisible();

    await page.getByRole('button', { name: 'Delete my account' }).click();
    await page.getByLabel('Enter your password to confirm').fill(PASSWORD);
    await page.getByRole('button', { name: 'Delete permanently' }).click();
    await expect(page.getByPlaceholder('Enter your password')).toBeVisible();

    const login = await page.request.post('/api/auth/login', { data: { email, password: PASSWORD } });
    expect(login.status()).toBe(401);
  });

  test('a short or bad email is not accepted at sign-up', async ({ page }) => {
    await open(page, '/account');
    await page.getByRole('button', { name: 'Create Account', exact: true }).first().click();
    await page.getByPlaceholder('you@example.com').fill('not-an-email');
    await page.getByPlaceholder('Create a password').fill('x');
    await page.locator('form').getByRole('button', { name: 'Create Account' }).click();
    await expect(page.getByRole('button', { name: /Sign Out/i })).toHaveCount(0);
  });
});
