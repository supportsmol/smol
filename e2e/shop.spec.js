import { test, expect } from '@playwright/test';
import { open, productsInStock } from './helpers.js';

test.describe('Browsing the shop', () => {
  test('home page loads with no script errors or broken images', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await open(page, '/');
    await expect(page.getByRole('heading', { name: /Curated Categories/i })).toBeVisible();
    await page.waitForLoadState('load');
    await page.waitForTimeout(1500);
    const broken = await page.evaluate(() =>
      [...document.images]
        .filter((img) => img.complete && img.naturalWidth === 0 && img.src)
        .map((img) => img.src)
    );
    expect(broken, `broken images: ${broken.join(', ')}`).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('category pages have their own address and work with Back', async ({ page }) => {
    await open(page, '/category/earrings');
    await expect(page).toHaveURL(/\/category\/earrings$/);
    await expect(page.getByRole('heading', { name: /Earrings/i }).first()).toBeVisible();
    await open(page, '/category/necklaces');
    await page.goBack();
    await expect(page).toHaveURL(/\/category\/earrings$/);
    await expect(page.getByRole('heading', { name: /Earrings/i }).first()).toBeVisible();
  });

  test('a shared product link opens that product', async ({ page, request }) => {
    const [, product] = await productsInStock(request);
    await open(page, `/product/${encodeURIComponent(product.id)}`);
    await expect(page.getByRole('heading', { level: 1, name: product.name })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: product.name })).toBeVisible();
  });

  test('search finds a product', async ({ page, request }) => {
    const [product] = await productsInStock(request);
    await open(page, '/');
    await page.getByRole('button', { name: 'Search' }).first().click();
    const box = page.getByRole('searchbox').or(page.getByPlaceholder(/search/i)).first();
    await box.fill(product.name.split(' ')[0]);
    await expect(page.getByText(product.name).first()).toBeVisible();
  });

  test('the word "admin" in a link does not open the admin panel', async ({ page }) => {
    await open(page, '/?ref=admin');
    await expect(page.getByText('Store Owner Sign In')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: /Curated Categories/i })).toBeVisible();
  });

  test('unknown addresses fall back to the home page', async ({ page }) => {
    await open(page, '/this-page-does-not-exist');
    await expect(page.getByRole('heading', { name: /Curated Categories/i })).toBeVisible();
  });
});
