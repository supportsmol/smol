import { test, expect } from '@playwright/test';
import {
  open,
  registerViaApi,
  productsInStock,
  stockOf,
  addProductToBag,
  fillCheckout,
} from './helpers.js';

test.describe('Bag and checkout', () => {
  test('guests are asked to sign in before checkout', async ({ page, request }) => {
    const [product] = await productsInStock(request);
    await addProductToBag(page, product);
    await open(page, '/cart');
    await page.getByRole('button', { name: /Proceed to Checkout/i }).locator('visible=true').first().click();
    await expect(page).toHaveURL(/\/account$/);
    await expect(page.getByRole('button', { name: 'Sign In', exact: true }).first()).toBeVisible();
  });

  test('bag keeps items after a refresh', async ({ page, request }) => {
    const [product] = await productsInStock(request);
    await addProductToBag(page, product);
    await open(page, '/cart');
    await expect(page.getByText(product.name).first()).toBeVisible();
    await page.reload();
    await expect(page.getByText(product.name).first()).toBeVisible();
  });

  test('a signed-in shopper places a Cash on Delivery order and stock goes down', async ({
    page,
    request,
  }) => {
    const [product] = await productsInStock(request);
    const before = await stockOf(request, product.id);
    await registerViaApi(page, 'cod');
    await addProductToBag(page, product);
    await open(page, '/checkout');
    await fillCheckout(page);
    await page.getByRole('button', { name: /Cash on Delivery/i }).click();
    await page.getByRole('button', { name: /Complete Order/i }).locator('visible=true').first().click();
    await expect(page.getByText(/order (is )?(placed|confirmed)|thank you/i).first()).toBeVisible();
    await expect.poll(() => stockOf(request, product.id)).toBe(before - 1);

    const mine = await page.request.get('/api/auth/orders');
    const orders = await mine.json();
    expect(orders[0].status).toBe('Confirmed');
    expect(orders[0].payment_method).toBe('COD');
  });

  test('an invalid promo code is rejected', async ({ page, request }) => {
    const [product] = await productsInStock(request);
    await addProductToBag(page, product);
    await open(page, '/cart');
    await page.getByRole('button', { name: /Apply Coupon/i }).click();
    await page.getByPlaceholder('Enter promo code').fill('NOTAREALCODE');
    await page.getByPlaceholder('Enter promo code').press('Enter');
    await expect(page.getByText(/invalid|inactive/i).first()).toBeVisible();
  });

  test('the server refuses an unpaid online order even if the page is bypassed', async ({
    page,
    request,
  }) => {
    const [product] = await productsInStock(request);
    const before = await stockOf(request, product.id);
    await registerViaApi(page, 'bypass');
    const res = await page.request.post('/api/orders', {
      data: {
        items: [{ id: product.id, quantity: 1 }],
        paymentMethod: 'UPI',
        customerName: 'Test Shopper',
        customerEmail: 'x@example.test',
        customerPhone: '9876543210',
        deliveryAddress: { line1: '1 Road', city: 'Hyderabad', pincode: '500001' },
      },
    });
    expect(res.status()).toBe(400);
    expect(await stockOf(request, product.id)).toBe(before);
  });
});
