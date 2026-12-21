import { expect } from '@playwright/test';

export const ADMIN = { email: 'owner@example.test', password: 'e2e-admin-password' };
export const PASSWORD = 'Shopper-pass-1';

export function uniqueEmail(tag) {
  return `${tag}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.test`;
}

// Opens a page and gets the intro video out of the way.
export async function open(page, url = '/') {
  await page.goto(url);
  const skip = page.getByRole('button', { name: 'Skip splash screen' });
  if (await skip.isVisible({ timeout: 2500 }).catch(() => false)) {
    await skip.click();
  }
  await expect(skip).toBeHidden();
}

// Creates a customer through the API; the browser shares the login cookie.
export async function registerViaApi(page, tag = 'shopper') {
  const email = uniqueEmail(tag);
  const res = await page.request.post('/api/auth/register', {
    data: { email, password: PASSWORD, name: 'Test Shopper', phone: '9876543210' },
  });
  expect(res.ok(), await res.text()).toBeTruthy();
  return email;
}

export async function productsInStock(request) {
  const res = await request.get('/api/products');
  const all = await res.json();
  return all.filter((p) => Number(p.stock_quantity) > 3);
}

export async function stockOf(request, id) {
  const res = await request.get('/api/products');
  return Number((await res.json()).find((p) => p.id === id).stock_quantity);
}

// Puts one product in the bag through the product page.
export async function addProductToBag(page, product) {
  await open(page, `/product/${encodeURIComponent(product.id)}`);
  await expect(page.getByRole('heading', { level: 1, name: product.name })).toBeVisible();
  await page.getByRole('button', { name: 'Add to Bag' }).locator('visible=true').first().click();
}

export async function fillCheckout(page) {
  await page.getByPlaceholder('Mobile number').fill('9876543210');
  await page.getByPlaceholder('First name').fill('Test');
  await page.getByPlaceholder('Last name').fill('Shopper');
  await page.getByPlaceholder('Address').fill('12 Test Street');
  await page.getByPlaceholder('City').fill('Hyderabad');
  await page.getByPlaceholder('State').fill('Telangana');
  await page.getByPlaceholder('PIN code').fill('500001');
}
