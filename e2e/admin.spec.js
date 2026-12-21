import { test, expect } from '@playwright/test';
import { open, ADMIN, registerViaApi, productsInStock, stockOf } from './helpers.js';

async function adminLogin(page) {
  await open(page, '/admin');
  await expect(page.getByText('Store Owner Sign In')).toBeVisible();
  await page.locator('input[type="email"]').first().fill(ADMIN.email);
  await page.locator('input[type="password"]').first().fill(ADMIN.password);
  await page.locator('form').getByRole('button', { name: /sign in/i }).click();
  await expect(page.getByText('Store Owner Sign In')).toHaveCount(0);
}

test.describe('Admin panel', () => {
  test('wrong admin password is refused', async ({ page }) => {
    await open(page, '/admin');
    await page.locator('input[type="email"]').first().fill(ADMIN.email);
    await page.locator('input[type="password"]').first().fill('not-the-password');
    await page.locator('form').getByRole('button', { name: /sign in/i }).click();
    await expect(page.getByText(/invalid admin email or password/i)).toBeVisible();
  });

  test('admin data is private without signing in', async ({ request }) => {
    for (const url of ['/api/orders', '/api/admin/customers', '/api/admin/logs', '/api/stats']) {
      const res = await request.get(url);
      expect(res.status(), url).toBe(401);
    }
  });

  test('owner confirms a WhatsApp request, which then takes stock', async ({ browser, request }) => {
    const [product] = await productsInStock(request);
    const shopper = await browser.newPage();
    await registerViaApi(shopper, 'wa');
    const order = await shopper.request.post('/api/orders', {
      data: {
        items: [{ id: product.id, quantity: 1 }],
        paymentMethod: 'WHATSAPP',
        orderSource: 'whatsapp',
        customerName: 'Test Shopper',
        customerPhone: '9876543210',
        deliveryAddress: { line1: '1 Road', city: 'Hyderabad', pincode: '500001' },
      },
    });
    expect(order.status()).toBe(201);
    const { id, status } = await order.json();
    expect(status).toBe('Pending');
    const before = await stockOf(request, product.id);
    await shopper.close();

    const page = await browser.newPage();
    await adminLogin(page);
    const res = await page.request.put(`/api/orders/${id}/status`, { data: { status: 'Confirmed' } });
    expect(res.ok()).toBeTruthy();
    expect(await stockOf(request, product.id)).toBe(before - 1);
    await page.close();
  });

  test('owner creates a secret coupon that shoppers cannot see listed', async ({ page, request }) => {
    await adminLogin(page);
    const code = `SECRET${Date.now() % 100000}`;
    const res = await page.request.post('/api/coupons', {
      data: { code, discount_type: 'flat', discount_value: 100, is_hidden: 1 },
    });
    expect(res.status()).toBe(201);
    const listed = await (await request.get('/api/coupons')).json();
    expect(listed.map((c) => c.code)).not.toContain(code);
    const check = await request.post('/api/coupons/validate', { data: { code, subtotal: 2000 } });
    expect(check.ok()).toBeTruthy();
  });
});
