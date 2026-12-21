// End-to-end checks for the order, coupon and account rules.
// Starts the real server against a throwaway SQLite database: `npm test`.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PORT = 5600 + Math.floor(Math.random() * 300);
const BASE = `http://127.0.0.1:${PORT}`;
const ADMIN_EMAIL = 'owner@example.test';
const ADMIN_PASSWORD = 'test-admin-password';
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'smol-test-'));
let server;

async function waitForServer() {
  for (let i = 0; i < 100; i++) {
    try {
      const res = await fetch(`${BASE}/api/health`);
      if (res.ok) return;
    } catch {
      // not up yet
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('server did not start');
}

// Minimal cookie-keeping client.
function client() {
  let cookie = '';
  return async (method, url, body) => {
    const res = await fetch(`${BASE}${url}`, {
      method,
      headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const set = res.headers.getSetCookie?.() || [];
    for (const c of set) {
      const pair = c.split(';')[0];
      const [name] = pair.split('=');
      const rest = cookie
        .split('; ')
        .filter((p) => p && !p.startsWith(`${name}=`));
      cookie = [...rest, pair].join('; ');
    }
    const data = await res.json().catch(() => ({}));
    return { status: res.status, data };
  };
}

const address = { line1: '12 Test Street', city: 'Hyderabad', state: 'Telangana', pincode: '500001' };

async function newCustomer(tag) {
  const c = client();
  const email = `${tag}-${Date.now()}@example.test`;
  const r = await c('POST', '/api/auth/register', {
    email,
    password: 'customer-pass-1',
    name: 'Test Buyer',
    phone: '9876543210',
  });
  assert.equal(r.status < 300, true, JSON.stringify(r.data));
  return { c, email };
}

async function firstProduct() {
  const r = await client()('GET', '/api/products');
  const p = r.data.find((x) => Number(x.stock_quantity) >= 5);
  assert.ok(p, 'need a product with stock');
  return p;
}

async function stockOf(id) {
  const r = await client()('GET', '/api/products');
  return Number(r.data.find((x) => x.id === id).stock_quantity);
}

const admin = client();

before(async () => {
  server = spawn(process.execPath, ['server/index.js'], {
    env: {
      ...process.env,
      PORT: String(PORT),
      SQLITE_PATH: path.join(tmpDir, 'test.db'),
      ADMIN_EMAIL,
      ADMIN_PASSWORD,
      AUTH_SECRET: 'test-secret-that-is-long-enough-123456',
      NODE_ENV: 'test',
      DB_HOST: '',
      SHIPROCKET_EMAIL: '',
      SHIPROCKET_API_EMAIL: '',
      SHIPROCKET_API_PASSWORD: '',
      RAZORPAY_KEY_ID: '',
      SMTP_HOST: '',
    },
    stdio: 'ignore',
  });
  await waitForServer();
  const r = await admin('POST', '/api/admin/login', { email: ADMIN_EMAIL, password: ADMIN_PASSWORD });
  assert.equal(r.status, 200);
});

after(() => {
  server?.kill();
  try {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  } catch {
    // Windows may still hold the db file briefly
  }
});

test('orders need a signed-in customer', async () => {
  const p = await firstProduct();
  const r = await client()('POST', '/api/orders', {
    items: [{ id: p.id, quantity: 1 }],
    paymentMethod: 'COD',
    customerName: 'X',
    customerEmail: 'x@example.test',
    customerPhone: '9876543210',
    deliveryAddress: address,
  });
  assert.equal(r.status, 401);
});

test('unpaid online orders are refused', async () => {
  const { c, email } = await newCustomer('upi');
  const p = await firstProduct();
  const before = await stockOf(p.id);
  const r = await c('POST', '/api/orders', {
    items: [{ id: p.id, quantity: 1 }],
    paymentMethod: 'UPI',
    customerName: 'Test Buyer',
    customerEmail: email,
    customerPhone: '9876543210',
    deliveryAddress: address,
  });
  assert.equal(r.status, 400);
  assert.equal(await stockOf(p.id), before);
});

test('customers cannot record offline orders', async () => {
  const { c } = await newCustomer('offline');
  const p = await firstProduct();
  const r = await c('POST', '/api/orders', { items: [{ id: p.id, quantity: 1 }], orderSource: 'offline' });
  assert.equal(r.status, 403);
});

test('COD order takes stock; cancelling returns it; bad statuses are refused', async () => {
  const { c, email } = await newCustomer('cod');
  const p = await firstProduct();
  const before = await stockOf(p.id);
  const r = await c('POST', '/api/orders', {
    items: [{ id: p.id, quantity: 2 }],
    paymentMethod: 'COD',
    customerName: 'Test Buyer',
    customerEmail: 'someone-else@example.test',
    customerPhone: '9876543210',
    deliveryAddress: address,
  });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  assert.equal(r.data.status, 'Confirmed');
  assert.equal(r.data.customer_email, email, 'order is tied to the signed-in account');
  assert.equal(await stockOf(p.id), before - 2);

  const bad = await admin('PUT', `/api/orders/${r.data.id}/status`, { status: 'Hacked' });
  assert.equal(bad.status, 400);

  const cancel = await admin('PUT', `/api/orders/${r.data.id}/status`, { status: 'Cancelled' });
  assert.equal(cancel.status, 200);
  assert.equal(await stockOf(p.id), before);
});

test('customer WhatsApp request holds no stock until the owner confirms it', async () => {
  const { c, email } = await newCustomer('wa');
  const p = await firstProduct();
  const before = await stockOf(p.id);
  const r = await c('POST', '/api/orders', {
    items: [{ id: p.id, quantity: 1 }],
    paymentMethod: 'WHATSAPP',
    orderSource: 'whatsapp',
    customerName: 'Test Buyer',
    customerEmail: email,
    customerPhone: '9876543210',
    deliveryAddress: address,
  });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  assert.equal(r.data.status, 'Pending');
  assert.equal(await stockOf(p.id), before);

  const confirm = await admin('PUT', `/api/orders/${r.data.id}/status`, { status: 'Confirmed' });
  assert.equal(confirm.status, 200);
  assert.equal(await stockOf(p.id), before - 1);
});

test('coupons: secret, expired and used-up codes', async () => {
  const mk = (body) => admin('POST', '/api/coupons', { discount_type: 'flat', discount_value: 50, ...body });
  assert.equal((await mk({ code: 'PUBLIC50' })).status, 201);
  assert.equal((await mk({ code: 'SECRET50', is_hidden: 1 })).status, 201);
  assert.equal((await mk({ code: 'OLD50', expires_at: '2020-01-01T00:00:00Z' })).status, 201);
  assert.equal((await mk({ code: 'ONCE50', max_uses: 1 })).status, 201);

  const pub = await client()('GET', '/api/coupons');
  const codes = pub.data.map((x) => x.code);
  assert.ok(codes.includes('PUBLIC50'));
  assert.ok(!codes.includes('SECRET50'));
  assert.ok(!codes.includes('OLD50'));
  assert.ok(pub.data.every((x) => x.used_count === undefined));

  const v = (code) => client()('POST', '/api/coupons/validate', { code, subtotal: 2000 });
  assert.equal((await v('SECRET50')).status, 200);
  assert.equal((await v('OLD50')).status, 400);

  const { c, email } = await newCustomer('coupon');
  const p = await firstProduct();
  const order = await c('POST', '/api/orders', {
    items: [{ id: p.id, quantity: 1 }],
    paymentMethod: 'COD',
    couponCode: 'ONCE50',
    customerName: 'Test Buyer',
    customerEmail: email,
    customerPhone: '9876543210',
    deliveryAddress: address,
  });
  assert.equal(order.status, 201);
  assert.equal(Number(order.data.discount), 50);
  assert.equal((await v('ONCE50')).status, 400, 'limit of 1 use reached');
});

test('changing a password signs out old sessions', async () => {
  const { c, email } = await newCustomer('pw');
  const other = client();
  assert.equal((await other('POST', '/api/auth/login', { email, password: 'customer-pass-1' })).status, 200);
  assert.equal((await other('GET', '/api/auth/me')).status, 200);

  // Admin password change: the old admin session on another device stops working.
  const admin2 = client();
  await admin2('POST', '/api/admin/login', { email: ADMIN_EMAIL, password: ADMIN_PASSWORD });
  assert.equal((await admin2('GET', '/api/admin/me')).status, 200);
  const ch = await admin('PUT', '/api/admin/password', {
    currentPassword: ADMIN_PASSWORD,
    newPassword: 'new-admin-password-2',
  });
  assert.equal(ch.status, 200);
  assert.equal((await admin2('GET', '/api/admin/me')).status, 401);
  assert.equal((await admin('GET', '/api/admin/me')).status, 200, 'the admin who changed it stays in');
  await admin('PUT', '/api/admin/password', {
    currentPassword: 'new-admin-password-2',
    newPassword: ADMIN_PASSWORD,
  });
  assert.ok(c);
});

test('customers can delete their account', async () => {
  const { c, email } = await newCustomer('del');
  assert.equal((await c('DELETE', '/api/auth/account', { password: 'wrong' })).status, 401);
  assert.equal((await c('DELETE', '/api/auth/account', { password: 'customer-pass-1' })).status, 200);
  const again = await client()('POST', '/api/auth/login', { email, password: 'customer-pass-1' });
  assert.equal(again.status, 401);
});

test('admin changes are logged', async () => {
  const r = await admin('GET', '/api/admin/logs');
  assert.equal(r.status, 200);
  assert.ok(r.data.some((l) => String(l.action).includes('/api/coupons')));
});

test('security headers are sent', async () => {
  const res = await fetch(`${BASE}/api/health`);
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(res.headers.get('x-frame-options'), 'SAMEORIGIN');
  assert.equal(res.headers.get('x-powered-by'), null);
});
