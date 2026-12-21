import express from 'express';
import cors from 'cors';
import multer from 'multer';
import sharp from 'sharp';
import crypto from 'crypto';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { query, get, run, seedDatabaseIfEmpty, useMySQL } from './database.js';
import {
  normalizeEmail,
  isValidEmail,
  normalizePhone,
  hashPassword,
  verifyPassword,
  signSessionToken,
  verifySessionToken,
  signAdminToken,
  verifyAdminToken,
  tokenMatchesPassword,
  hashResetCode,
  verifyResetCode,
  sanitizeUser,
  CUSTOMER_COOKIE_NAME,
  ADMIN_COOKIE_NAME,
  parseCookies,
  setSessionCookie,
  clearSessionCookie,
} from './auth.js';
import { isSmtpConfigured, sendPasswordResetEmail } from './mailer.js';
import {
  isShiprocketConfigured,
  calculatePackedPackage,
  estimateShippingRate,
  createShiprocketAdhocOrder,
  clearPickupCache,
  listPickupLocations,
  addPickupLocation,
} from './shiprocket.js';
import {
  isRazorpayConfigured,
  getRazorpayKeyId,
  createRazorpayOrder,
  verifyRazorpaySignature,
  fetchRazorpayPayment,
} from './razorpay.js';

async function getActivePickupSetting() {
  const row = await get("SELECT value FROM store_settings WHERE `key` = 'shiprocket_pickup_location'");
  const val = row?.value ? String(row.value).trim() : '';
  return val || null;
}

function toFiniteFloat(val, fallback) {
  if (val === undefined || val === null || val === '') return fallback;
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

function toFiniteInt(val, fallback) {
  if (val === undefined || val === null || val === '') return fallback;
  const n = parseInt(val, 10);
  return Number.isFinite(n) ? n : fallback;
}

function safeJsonParse(raw, fallback) {
  if (raw === undefined || raw === null || raw === '') return fallback;
  if (typeof raw !== 'string') return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function sendServerError(res, context, error) {
  console.error(`${context}:`, error);
  return res.status(500).json({ error: 'An internal server error occurred. Please try again.' });
}

function createRateLimiter({ windowMs, max }) {
  const attempts = new Map();
  return (key) => {
    const k = String(key || 'unknown');
    const now = Date.now();
    const entry = attempts.get(k);
    if (!entry || now - entry.windowStart > windowMs) {
      attempts.set(k, { count: 1, windowStart: now });
      return true;
    }
    if (entry.count >= max) {
      return false;
    }
    entry.count += 1;
    return true;
  };
}

const adminLoginLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 10 });
const authLoginLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 15 });
const authRegisterLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 10 });
const forgotPasswordLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 5 });
const resetPasswordLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 10 });
const orderLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 10 });
const deleteAccountLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 5 });

// Order statuses the admin panel may set. Anything else is rejected.
const ORDER_STATUSES = [
  'Pending',
  'Confirmed',
  'Processing',
  'Shipped',
  'Delivered',
  'Cancelled',
  'Returned',
  'Needs Review',
];
// Statuses that mean the goods are (or were) committed to the customer.
const STOCK_HOLDING_STATUSES = new Set(['Confirmed', 'Processing', 'Shipped', 'Delivered', 'Needs Review']);
const STOCK_RELEASING_STATUSES = new Set(['Cancelled', 'Returned']);

// How long stock stays held for a customer who has opened the Razorpay window.
const PAYMENT_RESERVATION_MS = 30 * 60 * 1000;

function nowSqlString() {
  return new Date().toISOString().slice(0, 19).replace('T', ' ');
}

function affectedRows(result) {
  return Number(result?.affectedRows ?? result?.changes ?? 0);
}

// Takes stock for every item, or none of them. Returns true when all were taken.
async function takeStock(items) {
  const taken = [];
  for (const it of items) {
    if (!it.id) continue;
    const res = await run(
      'UPDATE products SET stock_quantity = stock_quantity - ? WHERE id = ? AND stock_quantity >= ?',
      [it.quantity, it.id, it.quantity]
    );
    if (affectedRows(res) !== 1) {
      await returnStock(taken);
      return false;
    }
    taken.push(it);
  }
  return true;
}

async function returnStock(items) {
  for (const it of items) {
    if (!it.id) continue;
    await run('UPDATE products SET stock_quantity = stock_quantity + ? WHERE id = ?', [
      it.quantity,
      it.id,
    ]).catch((err) => console.error('Stock return failed:', it.id, err.message));
  }
}

// Gives back stock held for Razorpay checkouts that were never paid.
async function releaseExpiredReservations() {
  const nowIso = new Date().toISOString();
  const stale = await query(
    'SELECT razorpay_order_id, breakdown FROM razorpay_intents WHERE used = 0 AND reserved = 1 AND expires_at IS NOT NULL AND expires_at < ?',
    [nowIso]
  );
  for (const row of stale) {
    const claim = await run(
      'UPDATE razorpay_intents SET reserved = 0 WHERE razorpay_order_id = ? AND reserved = 1 AND used = 0',
      [row.razorpay_order_id]
    );
    if (affectedRows(claim) === 1) {
      const breakdown = safeJsonParse(row.breakdown, null);
      await returnStock(breakdown?.verifiedItems || []);
    }
  }
}

// Returns an error message when the coupon cannot be used right now, otherwise null.
function couponProblem(coupon, subtotal) {
  if (!coupon || Number(coupon.is_active) !== 1) return 'Invalid or inactive coupon code';
  if (coupon.expires_at && couponExpiryMs(coupon.expires_at) <= Date.now()) {
    return `Coupon ${coupon.code} has expired`;
  }
  if (
    coupon.max_uses !== null &&
    coupon.max_uses !== undefined &&
    coupon.max_uses !== '' &&
    Number(coupon.used_count || 0) >= Number(coupon.max_uses)
  ) {
    return `Coupon ${coupon.code} has reached its usage limit`;
  }
  if (subtotal < Number(coupon.min_order || 0)) {
    return `Minimum order of ₹${Number(coupon.min_order).toLocaleString('en-IN')} required for ${coupon.code}`;
  }
  return null;
}

// Coupon expiry times are stored in UTC as "YYYY-MM-DD HH:MM:SS".
function couponExpiryMs(val) {
  if (val instanceof Date) return val.getTime();
  const raw = String(val);
  const iso = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(raw) ? `${raw.replace(' ', 'T')}Z` : raw;
  return new Date(iso).getTime();
}

function couponDiscount(coupon, subtotal) {
  return coupon.discount_type === 'percent'
    ? Math.min(subtotal, Math.round((subtotal * Number(coupon.discount_value)) / 100))
    : Math.min(subtotal, Math.round(Number(coupon.discount_value)));
}

function publicCoupon(c) {
  return {
    id: c.id,
    code: c.code,
    discount_type: c.discount_type,
    discount_value: c.discount_value,
    min_order: c.min_order,
    is_active: c.is_active,
    expires_at: c.expires_at || null,
  };
}

function normalizeCouponDate(val) {
  if (val === undefined) return undefined;
  if (val === null || String(val).trim() === '') return null;
  const ms = couponExpiryMs(val);
  if (Number.isNaN(ms)) return undefined;
  return new Date(ms).toISOString().slice(0, 19).replace('T', ' ');
}

function normalizeMaxUses(val) {
  if (val === undefined) return undefined;
  if (val === null || String(val).trim() === '') return null;
  const n = parseInt(val, 10);
  return Number.isInteger(n) && n > 0 ? n : undefined;
}

async function logAdminAction(req, action, target, details) {
  try {
    await run(
      'INSERT INTO admin_logs (id, admin_id, admin_email, action, target, details, ip, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [
        `alog-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        req.admin?.id || null,
        req.admin?.email || null,
        String(action).slice(0, 100),
        target ? String(target).slice(0, 191) : null,
        details ? JSON.stringify(details).slice(0, 4000) : null,
        String(getRequestClientKey(req)).slice(0, 100),
        nowSqlString(),
      ]
    );
  } catch (err) {
    console.error('Admin log write failed:', err.message);
  }
}

function detectMediaMagicBytes(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 12) return null;
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { kind: 'image', mime: 'image/jpeg', ext: '.jpg' };
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return { kind: 'image', mime: 'image/png', ext: '.png' };
  }
  // GIF: GIF87a / GIF89a
  const head6 = buf.slice(0, 6).toString('ascii');
  if (head6 === 'GIF87a' || head6 === 'GIF89a') {
    return { kind: 'image', mime: 'image/gif', ext: '.gif' };
  }
  // WebP: RIFF....WEBP
  if (
    buf.slice(0, 4).toString('ascii') === 'RIFF' &&
    buf.slice(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { kind: 'image', mime: 'image/webp', ext: '.webp' };
  }
  // BMP: 42 4D
  if (buf[0] === 0x42 && buf[1] === 0x4d) {
    return { kind: 'image', mime: 'image/bmp', ext: '.bmp' };
  }
  // TIFF: II* or MM*
  if (
    (buf[0] === 0x49 && buf[1] === 0x49 && buf[2] === 0x2a && buf[3] === 0x00) ||
    (buf[0] === 0x4d && buf[1] === 0x4d && buf[2] === 0x00 && buf[3] === 0x2a)
  ) {
    return { kind: 'image', mime: 'image/tiff', ext: '.tiff' };
  }
  // ISO Base Media File Format: distinguish AVIF / HEIC images vs MP4 / MOV videos by major brand
  if (buf.slice(4, 8).toString('ascii') === 'ftyp') {
    const majorBrand = buf.slice(8, 12).toString('ascii').toLowerCase();
    if (majorBrand === 'avif' || majorBrand === 'avis') {
      return { kind: 'image', mime: 'image/avif', ext: '.avif' };
    }
    if (['heic', 'heix', 'hevc', 'mif1', 'msf1'].includes(majorBrand)) {
      return { kind: 'image', mime: 'image/heic', ext: '.heic' };
    }
    return { kind: 'video', mime: 'video/mp4', ext: '.mp4' };
  }
  // WebM / EBML: 1A 45 DF A3
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) {
    return { kind: 'video', mime: 'video/webm', ext: '.webm' };
  }
  return null;
}

function validateWebsiteCustomerDetails({ customerName, customerEmail, customerPhone, deliveryAddress }) {
  const name = String(customerName || '').trim();
  const email = normalizeEmail(customerEmail);
  const phoneDigits = String(customerPhone || '').replace(/\D/g, '');
  const addrLine = String(deliveryAddress?.line1 || '').trim();
  const city = String(deliveryAddress?.city || '').trim();
  const pincode = String(deliveryAddress?.pincode || '').replace(/\D/g, '');

  if (!name) return 'Customer full name is required';
  if (!email || !isValidEmail(email)) return 'A valid customer email address is required';
  if (phoneDigits.length < 10 || phoneDigits.length > 15) {
    return 'A valid 10 to 15 digit customer phone number is required';
  }
  if (!addrLine || !city || pincode.length !== 6) {
    return 'Complete delivery address (street, city, and 6-digit pincode) is required';
  }
  return null;
}

function getRequestClientKey(req) {
  return req.ip || req.headers['x-forwarded-for'] || 'unknown';
}

async function getAuthenticatedAdmin(req) {
  const cookies = parseCookies(req.headers.cookie);
  const authHeader = req.headers.authorization || '';
  const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const token = cookies[ADMIN_COOKIE_NAME] || bearerToken;
  if (!token) return null;
  const payload = verifyAdminToken(token);
  if (!payload?.sub) return null;
  const admin = await get(
    'SELECT id, name, email, role, password_hash, created_at, updated_at FROM admins WHERE id = ?',
    [payload.sub]
  );
  if (!admin || !tokenMatchesPassword(payload, admin.password_hash)) return null;
  const { password_hash: _hidden, ...safeAdmin } = admin;
  return safeAdmin;
}

async function requireAdmin(req, res, next) {
  try {
    const admin = await getAuthenticatedAdmin(req);
    if (!admin) {
      return res.status(401).json({ error: 'Admin authentication required' });
    }
    req.admin = admin;
    if (req.method !== 'GET') {
      res.on('finish', () => {
        if (res.statusCode < 400) {
          logAdminAction(req, `${req.method} ${req.baseUrl || ''}${req.path}`, req.params?.id || null, {
            status: res.statusCode,
          });
        }
      });
    }
    next();
  } catch (error) {
    return sendServerError(res, 'Admin auth error', error);
  }
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 5000;
app.set('trust proxy', 1);

const EXTRA_ALLOWED_ORIGINS = String(process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);
const BASE_ALLOWED_ORIGINS = new Set([
  'https://smolshop.in',
  'https://www.smolshop.in',
  'http://smolshop.in',
  'http://www.smolshop.in',
  ...EXTRA_ALLOWED_ORIGINS,
]);

// Middleware
app.use(
  cors({
    credentials: true,
    origin(origin, callback) {
      if (!origin) return callback(null, true);
      if (BASE_ALLOWED_ORIGINS.has(origin)) return callback(null, true);
      if (
        process.env.NODE_ENV !== 'production' &&
        /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)
      ) {
        return callback(null, true);
      }
      return callback(Object.assign(new Error('CORS origin not allowed'), { status: 403 }));
    },
  })
);
app.use(express.json({ limit: '1mb' }));
app.disable('x-powered-by');
app.use((req, res, next) => {
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('X-Frame-Options', 'SAMEORIGIN');
  res.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(self "https://checkout.razorpay.com")');
  res.set('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  if (req.secure) {
    res.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  if (!req.path.startsWith('/api')) {
    res.set(
      'Content-Security-Policy',
      [
        "default-src 'self'",
        "script-src 'self' https://checkout.razorpay.com https://*.razorpay.com",
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
        "font-src 'self' data: https://fonts.gstatic.com",
        "img-src 'self' data: blob: https:",
        "media-src 'self' blob: https:",
        "connect-src 'self' https://*.razorpay.com",
        "frame-src https://*.razorpay.com",
        "object-src 'none'",
        "base-uri 'self'",
        "frame-ancestors 'self'",
        "form-action 'self'",
      ].join('; ')
    );
  }
  next();
});
app.use('/api', (req, res, next) => {
  if (!req.path.startsWith('/media/')) {
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.set('Pragma', 'no-cache');
    res.set('Expires', '0');
  }
  next();
});

// Legacy static uploads directory (kept only to serve historical files safely)
const uploadsDir = path.join(__dirname, '..', 'public', 'uploads');
if (fs.existsSync(uploadsDir)) {
  app.use(
    '/uploads',
    express.static(uploadsDir, {
      setHeaders(res) {
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
      },
    })
  );
}

// Multer Memory Storage Configuration (all uploads are processed in RAM & stored directly in DB)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 }, // 15MB limit
  fileFilter: (req, file, cb) => {
    const mime = String(file.mimetype || '').toLowerCase();
    // Reject obvious unsafe/non-media MIME declarations early; real type is enforced via magic bytes
    if (
      !mime ||
      mime === 'application/octet-stream' ||
      ((mime.startsWith('image/') || mime.startsWith('video/')) && !mime.includes('svg'))
    ) {
      cb(null, true);
    } else {
      cb(new Error('Only image and MP4/WebM video files are allowed (SVG is not supported).'), false);
    }
  },
});

function uploadSingleImage(req, res, next) {
  upload.single('image')(req, res, (err) => {
    if (err) {
      const status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
      return res.status(status).json({ error: err.message || 'Invalid file upload' });
    }
    next();
  });
}

// Health Check Endpoint (Reports live DB mode: mysql vs sqlite)
app.get('/api/health', async (req, res) => {
  try {
    await get('SELECT 1 as ok');
    res.json({ ok: true, db: useMySQL ? 'mysql' : 'sqlite' });
  } catch (error) {
    console.error('Health check failed:', error);
    res.status(500).json({ ok: false, db: useMySQL ? 'mysql' : 'sqlite' });
  }
});

// ==========================================
// 0. ADMIN AUTHENTICATION API
// ==========================================
app.post('/api/admin/login', async (req, res) => {
  try {
    if (!adminLoginLimiter(getRequestClientKey(req))) {
      return res.status(429).json({
        error: 'Too many login attempts. Please wait 15 minutes before trying again.',
      });
    }

    const { email, password } = req.body || {};
    const cleanEmail = normalizeEmail(email);
    if (!cleanEmail || !isValidEmail(cleanEmail) || typeof password !== 'string' || !password) {
      return res.status(400).json({ error: 'Valid admin email and password are required' });
    }

    const admin = await get('SELECT * FROM admins WHERE LOWER(email) = ?', [cleanEmail]);
    if (!admin || !verifyPassword(password, admin.password_hash)) {
      return res.status(401).json({ error: 'Invalid admin email or password' });
    }

    const token = signAdminToken(admin);
    setSessionCookie(res, req, ADMIN_COOKIE_NAME, token, 7 * 24 * 60 * 60);
    res.json({
      authenticated: true,
      admin: {
        id: admin.id,
        name: admin.name,
        email: admin.email,
        role: admin.role,
      },
    });
  } catch (error) {
    return sendServerError(res, 'Admin login error', error);
  }
});

app.post('/api/admin/logout', (req, res) => {
  clearSessionCookie(res, req, ADMIN_COOKIE_NAME);
  res.json({ success: true });
});

app.get('/api/admin/me', requireAdmin, async (req, res) => {
  res.json({ admin: req.admin });
});

app.put('/api/admin/password', requireAdmin, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body || {};
    if (typeof currentPassword !== 'string' || !currentPassword) {
      return res.status(400).json({ error: 'Current password is required' });
    }
    if (typeof newPassword !== 'string' || newPassword.length < 8) {
      return res.status(400).json({ error: 'New password must be at least 8 characters long' });
    }

    const adminRow = await get('SELECT * FROM admins WHERE id = ?', [req.admin.id]);
    if (!adminRow || !verifyPassword(currentPassword, adminRow.password_hash)) {
      return res.status(401).json({ error: 'Current password is incorrect' });
    }

    const nextHash = hashPassword(newPassword);
    const nowSql = new Date().toISOString().slice(0, 19).replace('T', ' ');
    await run('UPDATE admins SET password_hash = ?, updated_at = ? WHERE id = ?', [
      nextHash,
      nowSql,
      req.admin.id,
    ]);
    const refreshed = await get('SELECT * FROM admins WHERE id = ?', [req.admin.id]);
    setSessionCookie(res, req, ADMIN_COOKIE_NAME, signAdminToken(refreshed), 7 * 24 * 60 * 60);

    res.json({
      success: true,
      message: 'Admin password updated successfully. Other devices have been signed out.',
    });
  } catch (error) {
    return sendServerError(res, 'Admin password update error', error);
  }
});

app.post('/api/admin/forgot-password', async (req, res) => {
  try {
    if (!forgotPasswordLimiter(getRequestClientKey(req))) {
      return res.status(429).json({
        error: 'Too many password reset requests. Please wait 15 minutes before trying again.',
      });
    }

    const cleanEmail = normalizeEmail(req.body?.email);
    if (!cleanEmail || !isValidEmail(cleanEmail)) {
      return res.status(400).json({ error: 'Please enter a valid admin email address' });
    }

    const genericSuccess = {
      success: true,
      email: cleanEmail,
      message:
        'If an admin account exists with this email address, a 6-digit reset code has been sent.',
    };

    const admin = await get('SELECT id, name, email FROM admins WHERE LOWER(email) = ?', [cleanEmail]);
    if (!admin) {
      return res.json(genericSuccess);
    }

    const adminResetKey = `admin:${admin.id}`;
    await run('UPDATE password_resets SET used = 1 WHERE user_id = ? AND used = 0', [adminResetKey]);

    const code = String(crypto.randomInt(100000, 1000000));
    const codeHash = hashResetCode(code);
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
    const createdAt = new Date().toISOString().slice(0, 19).replace('T', ' ');
    const resetId = `arst-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;

    await run(
      `INSERT INTO password_resets (id, user_id, email, code_hash, expires_at, used, attempts, created_at)
       VALUES (?, ?, ?, ?, ?, 0, 0, ?)`,
      [resetId, adminResetKey, normalizeEmail(admin.email), codeHash, expiresAt, createdAt]
    );

    if (isSmtpConfigured()) {
      await sendPasswordResetEmail({ to: admin.email, code, name: admin.name || 'SMOL Admin' });
      return res.json({ ...genericSuccess, delivery: 'email' });
    }

    if (useMySQL || process.env.NODE_ENV === 'production') {
      await run('UPDATE password_resets SET used = 1 WHERE id = ?', [resetId]);
      return res.status(503).json({
        error:
          'Password reset email service (SMTP) is not configured on the server yet. Please configure SMTP_HOST, SMTP_USER, and SMTP_PASS.',
      });
    }

    console.log(`[SMOL DEV ADMIN RESET CODE] email=${normalizeEmail(admin.email)} code=${code}`);
    return res.json({
      success: true,
      delivery: 'dev-console',
      email: normalizeEmail(admin.email),
      message:
        'If an admin account exists with this email address, a 6-digit reset code was logged to the local server console.',
    });
  } catch (error) {
    return sendServerError(res, 'Admin forgot password error', error);
  }
});

app.post('/api/admin/reset-password', async (req, res) => {
  try {
    if (!resetPasswordLimiter(getRequestClientKey(req))) {
      return res.status(429).json({
        error: 'Too many reset attempts. Please wait 15 minutes before trying again.',
      });
    }

    const { email, code, newPassword } = req.body || {};
    const cleanEmail = normalizeEmail(email);
    const cleanCode = String(code || '').trim();

    if (!cleanEmail || !isValidEmail(cleanEmail)) {
      return res.status(400).json({ error: 'Please enter the admin email address' });
    }
    if (!/^\d{6}$/.test(cleanCode)) {
      return res.status(400).json({ error: 'Please enter the 6-digit reset code sent to your email' });
    }
    if (typeof newPassword !== 'string' || newPassword.length < 8) {
      return res.status(400).json({ error: 'New admin password must be at least 8 characters long' });
    }

    const admin = await get('SELECT * FROM admins WHERE LOWER(email) = ?', [cleanEmail]);
    if (!admin) {
      return res.status(400).json({ error: 'Invalid or expired reset code' });
    }

    const adminResetKey = `admin:${admin.id}`;
    const resetRow = await get(
      `SELECT * FROM password_resets
       WHERE user_id = ? AND LOWER(email) = ? AND used = 0
       ORDER BY created_at DESC
       LIMIT 1`,
      [adminResetKey, cleanEmail]
    );

    if (!resetRow || new Date(resetRow.expires_at).getTime() <= Date.now()) {
      return res.status(400).json({ error: 'Invalid or expired reset code' });
    }

    const currentAttempts = Number(resetRow.attempts || 0);
    if (currentAttempts >= 5) {
      await run('UPDATE password_resets SET used = 1 WHERE id = ?', [resetRow.id]);
      return res.status(400).json({
        error: 'Too many failed verification attempts. Please request a new reset code.',
      });
    }

    if (!verifyResetCode(cleanCode, resetRow.code_hash)) {
      const nextAttempts = currentAttempts + 1;
      await run(
        'UPDATE password_resets SET attempts = ?, used = CASE WHEN ? >= 5 THEN 1 ELSE used END WHERE id = ?',
        [nextAttempts, nextAttempts, resetRow.id]
      );
      return res.status(400).json({ error: 'Invalid or expired reset code' });
    }

    const nextHash = hashPassword(newPassword);
    const nowSql = new Date().toISOString().slice(0, 19).replace('T', ' ');
    await run('UPDATE admins SET password_hash = ?, updated_at = ? WHERE id = ?', [
      nextHash,
      nowSql,
      admin.id,
    ]);
    await run('UPDATE password_resets SET used = 1 WHERE id = ?', [resetRow.id]);

    res.json({
      success: true,
      message: 'Admin password updated successfully. Please sign in.',
    });
  } catch (error) {
    return sendServerError(res, 'Admin reset password error', error);
  }
});

// ==========================================
// 1. IMAGE / VIDEO UPLOAD ENDPOINT (Magic-Byte Verified + RAM + Sharp Optimization -> DB)
// ==========================================
app.post('/api/upload', requireAdmin, uploadSingleImage, async (req, res) => {
  try {
    if (!req.file || !req.file.buffer) {
      return res.status(400).json({ error: 'No image or video file uploaded' });
    }

    const detected = detectMediaMagicBytes(req.file.buffer);
    if (!detected) {
      return res.status(400).json({
        error: 'Unsupported or invalid file format. Only JPEG, PNG, WebP, GIF, MP4, and WebM files are allowed.',
      });
    }

    const origExt = path.extname(req.file.originalname || '');
    const cleanBase =
      path.basename(req.file.originalname || 'upload', origExt).replace(/[^a-zA-Z0-9_-]/g, '') ||
      'media';

    let finalBuffer = req.file.buffer;
    let finalMime = detected.mime;
    let finalExt = detected.ext;

    if (detected.kind === 'image') {
      try {
        finalBuffer = await sharp(req.file.buffer)
          .rotate()
          .resize({ width: 1400, height: 1400, fit: 'inside', withoutEnlargement: true })
          .webp({ quality: 82 })
          .toBuffer();
        finalMime = 'image/webp';
        finalExt = '.webp';
      } catch (sharpErr) {
        if (detected.mime === 'image/heic' || detected.mime === 'image/avif' || detected.mime === 'image/bmp' || detected.mime === 'image/tiff') {
          return res.status(400).json({
            error: 'Could not process this image format on the server. Please convert it to JPG, PNG, or WebP and upload again.',
          });
        }
        console.warn('Sharp optimization skipped, storing verified image buffer:', sharpErr.message);
      }
    }

    if (finalBuffer.length > 14 * 1024 * 1024) {
      return res.status(413).json({
        error: 'Uploaded media exceeds 14 MB after processing. Please upload a smaller file.',
      });
    }

    const mediaId = `med-${Date.now()}-${Math.round(Math.random() * 1e4)}${finalExt}`;
    const storedFilename = `${cleanBase}-${Date.now()}${finalExt}`;
    const createdAt = new Date().toISOString().slice(0, 19).replace('T', ' ');

    await run(
      'INSERT INTO media_files (id, filename, mimetype, data, created_at) VALUES (?, ?, ?, ?, ?)',
      [mediaId, storedFilename, finalMime, finalBuffer, createdAt]
    );

    res.json({
      success: true,
      url: `/api/media/${mediaId}`,
      filename: storedFilename,
      persistedInDb: true,
      bytes: finalBuffer.length,
    });
  } catch (error) {
    if (error?.code === 'ER_NET_PACKET_TOO_LARGE' || error?.code === 'ER_DATA_TOO_LONG') {
      return res.status(413).json({
        error: 'File is too large for database storage. Please compress the video under 4 MB or upload an image.',
      });
    }
    return sendServerError(res, 'Upload error', error);
  }
});

app.get('/api/media/:id', async (req, res) => {
  try {
    const row = await get('SELECT mimetype, data FROM media_files WHERE id = ?', [req.params.id]);
    if (!row || !row.data) {
      return res.status(404).json({ error: 'Media file not found' });
    }
    res.set('Content-Type', row.mimetype || 'application/octet-stream');
    res.set('X-Content-Type-Options', 'nosniff');
    res.set('Content-Security-Policy', "default-src 'none'; sandbox");
    res.set('Content-Disposition', 'inline');
    res.set('Cache-Control', 'public, max-age=31536000, immutable');
    res.send(Buffer.from(row.data));
  } catch (error) {
    return sendServerError(res, 'Media fetch error', error);
  }
});

// ==========================================
// 2. BANNERS API
// ==========================================
app.get('/api/banners', async (req, res) => {
  try {
    const banners = await query('SELECT * FROM banners ORDER BY sort_order ASC, id ASC');
    res.json(banners);
  } catch (error) {
    return sendServerError(res, 'Banners fetch error', error);
  }
});

app.put('/api/banners/:id', requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const { title, subtitle, cta, image, target_category, badge, sort_order, is_active } = req.body;

    if (image !== undefined && !String(image).trim()) {
      return res.status(400).json({ error: 'Banner image or video URL cannot be empty' });
    }

    await run(
      `UPDATE banners
       SET title = COALESCE(?, title),
           subtitle = COALESCE(?, subtitle),
           cta = COALESCE(?, cta),
           image = COALESCE(?, image),
           target_category = COALESCE(?, target_category),
           badge = COALESCE(?, badge),
           sort_order = COALESCE(?, sort_order),
           is_active = COALESCE(?, is_active)
       WHERE id = ?`,
      [
        title,
        subtitle,
        cta,
        image,
        target_category,
        badge,
        sort_order !== undefined ? toFiniteInt(sort_order, 0) : null,
        is_active !== undefined ? (Number(is_active) === 0 || is_active === false ? 0 : 1) : null,
        id,
      ]
    );

    const updated = await get('SELECT * FROM banners WHERE id = ?', [id]);
    if (!updated) return res.status(404).json({ error: 'Banner not found' });
    res.json(updated);
  } catch (error) {
    return sendServerError(res, 'Update banner error', error);
  }
});

app.post('/api/banners', requireAdmin, async (req, res) => {
  try {
    const { type, title, subtitle, cta, image, target_category, badge, sort_order, is_active } = req.body;
    const id = `${type || 'hero'}-${Date.now()}`;
    await run(
      `INSERT INTO banners (id, type, title, subtitle, cta, image, target_category, badge, sort_order, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        type || 'hero',
        title || 'New Banner',
        subtitle || '',
        cta || 'Shop Now',
        image || '/assets/banner-hero-retina.jpg',
        target_category || 'rings',
        badge || '',
        parseInt(sort_order || 1, 10),
        is_active !== undefined ? (is_active ? 1 : 0) : 1,
      ]
    );
    const created = await get('SELECT * FROM banners WHERE id = ?', [id]);
    res.status(201).json(created);
  } catch (error) {
    return sendServerError(res, 'Create banner error', error);
  }
});

app.delete('/api/banners/:id', requireAdmin, async (req, res) => {
  try {
    await run('DELETE FROM banners WHERE id = ?', [req.params.id]);
    res.json({ success: true });
  } catch (error) {
    return sendServerError(res, 'Delete banner error', error);
  }
});

// ==========================================
// 3. PRODUCTS API
// ==========================================
app.get('/api/products', async (req, res) => {
  try {
    const rawProducts = await query('SELECT * FROM products');
    const products = rawProducts.map((p) => ({
      ...p,
      isBestseller: Boolean(p.is_bestseller),
      isNew: Boolean(p.is_new),
      originalPrice: p.original_price,
      discountPercent: p.discount_percent,
      reviewsCount: p.reviews_count,
      defaultSize: p.default_size,
      stockQuantity: p.stock_quantity,
      weightKg: p.weight_kg ?? 0.15,
      lengthCm: p.length_cm ?? 12,
      breadthCm: p.breadth_cm ?? 10,
      heightCm: p.height_cm ?? 5,
      sizes: safeJsonParse(p.sizes, []),
      images: safeJsonParse(p.images, []),
    }));
    res.json(products);
  } catch (error) {
    return sendServerError(res, 'Fetch products error', error);
  }
});

app.post('/api/products', requireAdmin, async (req, res) => {
  try {
    const {
      name,
      subtitle,
      category,
      price,
      originalPrice,
      discountPercent,
      description,
      sizes,
      defaultSize,
      purity,
      images,
      isBestseller,
      isNew,
      stockQuantity,
      weightKg,
      lengthCm,
      breadthCm,
      heightCm,
    } = req.body;

    const cleanName = String(name || '').trim();
    const numPrice = Number(price);
    if (!cleanName || !Number.isFinite(numPrice) || numPrice <= 0) {
      return res.status(400).json({ error: 'Valid product name and positive price are required' });
    }

    const id = cleanName.toLowerCase().replace(/[^a-z0-9]/g, '-') + '-' + Math.round(Math.random() * 1000);

    await run(
      `INSERT INTO products (
        id, name, subtitle, category, price, original_price, discount_percent,
        rating, reviews_count, is_bestseller, is_new, description, sizes,
        default_size, purity, images, stock_quantity,
        weight_kg, length_cm, breadth_cm, height_cm
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        name,
        subtitle || '',
        category || 'rings',
        parseFloat(price),
        parseFloat(originalPrice || price),
        toFiniteInt(discountPercent, 0),
        4.9,
        1,
        isBestseller ? 1 : 0,
        isNew ? 1 : 0,
        description || '',
        JSON.stringify(sizes || []),
        defaultSize || (sizes?.length ? sizes[0] : null),
        purity || '18K Yellow Gold Polish',
        JSON.stringify(images || []),
        toFiniteInt(stockQuantity, 50),
        toFiniteFloat(weightKg, 0.15),
        toFiniteFloat(lengthCm, 12),
        toFiniteFloat(breadthCm, 10),
        toFiniteFloat(heightCm, 5),
      ]
    );

    const created = await get('SELECT * FROM products WHERE id = ?', [id]);
    res.status(201).json(created);
  } catch (error) {
    return sendServerError(res, 'Create product error', error);
  }
});

app.put('/api/products/:id', requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const {
      name,
      subtitle,
      category,
      price,
      originalPrice,
      discountPercent,
      description,
      sizes,
      defaultSize,
      purity,
      images,
      isBestseller,
      isNew,
      stockQuantity,
      weightKg,
      lengthCm,
      breadthCm,
      heightCm,
    } = req.body;

    if (price !== undefined && (!Number.isFinite(Number(price)) || Number(price) <= 0)) {
      return res.status(400).json({ error: 'Product price must be a positive number' });
    }

    await run(
      `UPDATE products
       SET name = COALESCE(?, name),
           subtitle = COALESCE(?, subtitle),
           category = COALESCE(?, category),
           price = COALESCE(?, price),
           original_price = COALESCE(?, original_price),
           discount_percent = COALESCE(?, discount_percent),
           description = COALESCE(?, description),
           sizes = COALESCE(?, sizes),
           default_size = COALESCE(?, default_size),
           purity = COALESCE(?, purity),
           images = COALESCE(?, images),
           is_bestseller = COALESCE(?, is_bestseller),
           is_new = COALESCE(?, is_new),
           stock_quantity = COALESCE(?, stock_quantity),
           weight_kg = COALESCE(?, weight_kg),
           length_cm = COALESCE(?, length_cm),
           breadth_cm = COALESCE(?, breadth_cm),
           height_cm = COALESCE(?, height_cm)
       WHERE id = ?`,
      [
        name,
        subtitle,
        category,
        price !== undefined ? toFiniteFloat(price, null) : null,
        originalPrice !== undefined ? toFiniteFloat(originalPrice, null) : null,
        discountPercent !== undefined ? toFiniteInt(discountPercent, null) : null,
        description,
        sizes !== undefined ? JSON.stringify(sizes) : null,
        defaultSize,
        purity,
        images !== undefined ? JSON.stringify(images) : null,
        isBestseller !== undefined ? (isBestseller ? 1 : 0) : null,
        isNew !== undefined ? (isNew ? 1 : 0) : null,
        stockQuantity !== undefined ? Math.max(0, toFiniteInt(stockQuantity, 0)) : null,
        weightKg !== undefined ? toFiniteFloat(weightKg, null) : null,
        lengthCm !== undefined ? toFiniteFloat(lengthCm, null) : null,
        breadthCm !== undefined ? toFiniteFloat(breadthCm, null) : null,
        heightCm !== undefined ? toFiniteFloat(heightCm, null) : null,
        id,
      ]
    );

    const updated = await get('SELECT * FROM products WHERE id = ?', [id]);
    if (!updated) return res.status(404).json({ error: 'Product not found' });
    res.json(updated);
  } catch (error) {
    return sendServerError(res, 'Update product error', error);
  }
});

app.delete('/api/products/:id', requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    await run('DELETE FROM products WHERE id = ?', [id]);
    res.json({ success: true, message: 'Product deleted' });
  } catch (error) {
    return sendServerError(res, 'Delete product error', error);
  }
});

// ==========================================
// 4. CATEGORIES API
// ==========================================
app.get('/api/categories', async (req, res) => {
  try {
    const categories = await query('SELECT * FROM categories');
    const countRows = await query('SELECT category, COUNT(*) as cnt FROM products GROUP BY category');
    const countsByCat = {};
    let totalCount = 0;
    for (const r of countRows) {
      const cnt = Number(r.cnt || 0);
      countsByCat[String(r.category || '').toLowerCase()] = cnt;
      totalCount += cnt;
    }

    const enriched = categories.map((c) => {
      const key = String(c.id || '').toLowerCase();
      const liveCount = key === 'collections' ? totalCount : countsByCat[key] ?? 0;
      return {
        ...c,
        item_count: liveCount,
        itemCount: liveCount,
      };
    });
    res.json(enriched);
  } catch (error) {
    return sendServerError(res, 'Fetch categories error', error);
  }
});

app.post('/api/categories', requireAdmin, async (req, res) => {
  try {
    const { id: rawId, name, tagline, description, image } = req.body || {};
    const cleanName = String(name || '').trim();
    if (!cleanName) {
      return res.status(400).json({ error: 'Category name is required' });
    }
    const slug = (String(rawId || cleanName)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')) || `cat-${Date.now()}`;

    const existing = await get('SELECT id FROM categories WHERE id = ?', [slug]);
    const finalId = existing ? `${slug}-${Math.round(Math.random() * 900 + 100)}` : slug;

    await run(
      'INSERT INTO categories (id, name, tagline, description, image, item_count) VALUES (?, ?, ?, ?, ?, 0)',
      [
        finalId,
        cleanName,
        tagline || 'Handcrafted Edit',
        description || '',
        image || '/assets/cat-rings.jpg',
      ]
    );
    const created = await get('SELECT * FROM categories WHERE id = ?', [finalId]);
    res.status(201).json({ ...created, itemCount: Number(created.item_count || 0) });
  } catch (error) {
    return sendServerError(res, 'Create category error', error);
  }
});

app.put('/api/categories/:id', requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const { name, tagline, description, image } = req.body;
    await run(
      `UPDATE categories
       SET name = COALESCE(?, name),
           tagline = COALESCE(?, tagline),
           description = COALESCE(?, description),
           image = COALESCE(?, image)
       WHERE id = ?`,
      [name, tagline, description, image, id]
    );

    const updated = await get('SELECT * FROM categories WHERE id = ?', [id]);
    if (!updated) return res.status(404).json({ error: 'Category not found' });
    res.json(updated);
  } catch (error) {
    return sendServerError(res, 'Update category error', error);
  }
});

app.delete('/api/categories/:id', requireAdmin, async (req, res) => {
  try {
    const prodCountRow = await get('SELECT COUNT(*) as count FROM products WHERE LOWER(category) = LOWER(?)', [
      req.params.id,
    ]);
    const prodCount = Number(prodCountRow?.count || 0);
    if (prodCount > 0) {
      return res.status(409).json({
        error: `Cannot delete category "${req.params.id}" because ${prodCount} product(s) still belong to it. Reassign or delete those products first.`,
      });
    }
    await run('DELETE FROM categories WHERE id = ?', [req.params.id]);
    res.json({ success: true });
  } catch (error) {
    return sendServerError(res, 'Delete category error', error);
  }
});

// ==========================================
// 5. SHIPPING ESTIMATE & ORDERS API (Shiprocket for Website Orders Only)
// ==========================================
app.post('/api/shipping/estimate', async (req, res) => {
  try {
    const { deliveryPincode, items, paymentMethod, orderSource } = req.body;
    const source = String(orderSource || 'website').toLowerCase();
    const isWhatsAppOrOffline =
      source === 'whatsapp' ||
      source === 'offline' ||
      String(paymentMethod || '').toUpperCase() === 'WHATSAPP';

    if (isWhatsAppOrOffline) {
      return res.json({
        applicable: false,
        rate: 0,
        freeShipping: false,
        message: 'Shiprocket is disabled for WhatsApp and offline orders.',
      });
    }

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Cart items are required for shipping estimate' });
    }

    let subtotal = 0;
    const packedItems = [];
    for (const it of items) {
      const qty = Math.max(1, parseInt(it.quantity || 1, 10));
      const prodId = it.product?.id || it.id;
      const dbProd = prodId
        ? await get(
            'SELECT id, price, weight_kg, length_cm, breadth_cm, height_cm FROM products WHERE id = ?',
            [prodId]
          )
        : null;
      const unitPrice = dbProd ? Number(dbProd.price) : Math.max(0, Number(it.price || it.product?.price || 0));
      subtotal += Math.round(unitPrice) * qty;
      packedItems.push({
        quantity: qty,
        weight_kg: dbProd?.weight_kg ?? 0.15,
        length_cm: dbProd?.length_cm ?? 12,
        breadth_cm: dbProd?.breadth_cm ?? 10,
        height_cm: dbProd?.height_cm ?? 5,
      });
    }

    const packageDimensions = calculatePackedPackage(packedItems);
    const thresholdRow = await get("SELECT value FROM store_settings WHERE `key` = 'free_shipping_threshold'");
    const freeThreshold = parseFloat(thresholdRow?.value || '1000');

    if (subtotal >= freeThreshold) {
      return res.json({
        applicable: true,
        freeShipping: true,
        rate: 0,
        courierName: 'Free Store Shipping',
        etd: '3-5 Business Days',
        packageDimensions,
      });
    }

    if (!isShiprocketConfigured()) {
      return res.json({
        applicable: true,
        freeShipping: false,
        rate: 99,
        courierName: 'Standard Delivery',
        etd: '3-5 Business Days',
        packageDimensions,
      });
    }

    const pickupOverride = await getActivePickupSetting();
    const estimate = await estimateShippingRate({
      deliveryPincode,
      ...packageDimensions,
      cod: String(paymentMethod || '').toUpperCase() === 'COD',
      pickupLocationOverride: pickupOverride,
    });

    res.json({
      applicable: true,
      freeShipping: false,
      ...estimate,
      packageDimensions,
    });
  } catch (error) {
    console.warn('Shipping estimate fallback:', error.message);
    res.status(200).json({
      applicable: true,
      freeShipping: false,
      rate: 99,
      courierName: 'Standard Delivery',
      etd: '3-5 Business Days',
      fallback: true,
      warning: error.message,
    });
  }
});

app.get('/api/orders', requireAdmin, async (req, res) => {
  try {
    const rawOrders = await query('SELECT * FROM orders ORDER BY created_at DESC');
    const orders = rawOrders.map((o) => ({
      ...o,
      deliveryAddress: safeJsonParse(o.delivery_address, {}),
      items: safeJsonParse(o.items, []),
    }));
    res.json(orders);
  } catch (error) {
    return sendServerError(res, 'Fetch orders error', error);
  }
});

// Shared authoritative server breakdown for both Razorpay & Direct Orders
async function computeOrderBreakdown({ items, couponCode, deliveryAddress, paymentMethod, isWebsiteOrder }) {
  let serverSubtotal = 0;
  const verifiedItems = [];
  const packedItems = [];
  for (const it of items) {
    const qty = parseInt(it.quantity ?? 1, 10);
    if (!Number.isInteger(qty) || qty < 1 || qty > 50) {
      throw Object.assign(new Error('Item quantity must be between 1 and 50'), { status: 400 });
    }
    const prodId = it.product?.id || it.id;
    const dbProd = prodId
      ? await get(
          'SELECT id, name, price, stock_quantity, weight_kg, length_cm, breadth_cm, height_cm FROM products WHERE id = ?',
          [prodId]
        )
      : null;
    if (!prodId || !dbProd) {
      throw Object.assign(
        new Error('One or more items in your cart are not available in our catalog.'),
        { status: 400 }
      );
    }
    const availableStock = Number(dbProd.stock_quantity || 0);
    if (availableStock < qty) {
      throw Object.assign(
        new Error(
          availableStock <= 0
            ? `"${dbProd.name}" is currently out of stock.`
            : `Only ${availableStock} unit(s) of "${dbProd.name}" left in stock.`
        ),
        { status: 409 }
      );
    }
    const unitPrice = Math.round(Number(dbProd.price));
    serverSubtotal += unitPrice * qty;
    verifiedItems.push({
      id: dbProd.id,
      name: dbProd.name,
      price: unitPrice,
      size: it.size || null,
      quantity: qty,
    });
    packedItems.push({
      quantity: qty,
      weight_kg: dbProd.weight_kg ?? 0.15,
      length_cm: dbProd.length_cm ?? 12,
      breadth_cm: dbProd.breadth_cm ?? 10,
      height_cm: dbProd.height_cm ?? 5,
    });
  }

  let serverDiscount = 0;
  let appliedCouponId = null;
  if (couponCode && String(couponCode).trim()) {
    const cleanCode = String(couponCode).trim().toUpperCase();
    const coupon = await get('SELECT * FROM coupons WHERE UPPER(code) = ? AND is_active = 1', [cleanCode]);
    if (coupon && !couponProblem(coupon, serverSubtotal)) {
      serverDiscount = couponDiscount(coupon, serverSubtotal);
      appliedCouponId = coupon.id;
    }
  }

  const packageDimensions = calculatePackedPackage(packedItems);
  let serverShipping = 0;
  let estimatedCourierName = null;
  const pickupOverride = isWebsiteOrder ? await getActivePickupSetting() : null;

  if (isWebsiteOrder) {
    const thresholdRow = await get("SELECT value FROM store_settings WHERE `key` = 'free_shipping_threshold'");
    const freeThreshold = parseFloat(thresholdRow?.value || '1000');
    if (serverSubtotal > 0 && serverSubtotal < freeThreshold) {
      const pin = String(deliveryAddress?.pincode || '').replace(/\D/g, '');
      if (pin.length === 6 && isShiprocketConfigured()) {
        try {
          const est = await estimateShippingRate({
            deliveryPincode: pin,
            ...packageDimensions,
            cod: String(paymentMethod || '').toUpperCase() === 'COD',
            pickupLocationOverride: pickupOverride,
          });
          serverShipping = est.rate;
          estimatedCourierName = est.courierName;
        } catch (err) {
          console.warn('Shiprocket rate fallback to 99:', err.message);
          serverShipping = 99;
        }
      } else {
        serverShipping = 99;
      }
    }
  }

  const serverTotal = Math.max(0, serverSubtotal - serverDiscount + serverShipping);
  return {
    verifiedItems,
    packageDimensions,
    serverSubtotal,
    serverDiscount,
    serverShipping,
    estimatedCourierName,
    pickupOverride,
    serverTotal,
    appliedCouponId,
  };
}

async function saveOrderToDb({
  customerName,
  customerEmail,
  customerPhone,
  deliveryAddress,
  paymentMethod,
  normalizedSource,
  paymentStatus,
  status = 'Confirmed',
  userId = null,
  // 'take' = take stock now (fail if short), 'already' = stock was held earlier, 'none' = do not touch stock
  stockMode = 'take',
  razorpayOrderId = null,
  razorpayPaymentId = null,
  razorpaySignature = null,
  breakdown,
}) {
  const isWebsiteOrder = normalizedSource === 'website';
  const datePart = new Date().toISOString().slice(2, 10).replace(/-/g, '');
  const orderId = `SMOL-${datePart}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  const createdAt = nowSqlString();

  const cleanName = String(customerName || '').trim() || (isWebsiteOrder ? '' : 'WhatsApp / Store Customer');
  const cleanEmail = normalizeEmail(customerEmail);
  const cleanPhone = String(customerPhone || '').trim();

  if (stockMode === 'take') {
    const ok = await takeStock(breakdown.verifiedItems);
    if (!ok) {
      throw Object.assign(new Error('One or more items no longer have enough stock available.'), {
        status: 409,
      });
    }
  }
  const stockDeducted = stockMode === 'none' ? 0 : 1;

  try {
    await run(
      `INSERT INTO orders (
        id, customer_name, customer_email, customer_phone, delivery_address,
        items, subtotal, discount, shipping, total, payment_method, status,
        order_source, shiprocket_order_id, shiprocket_shipment_id, shiprocket_courier,
        payment_status, razorpay_order_id, razorpay_payment_id, razorpay_signature, created_at,
        stock_deducted, user_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        orderId,
        cleanName,
        cleanEmail,
        cleanPhone,
        JSON.stringify(deliveryAddress || {}),
        JSON.stringify(breakdown.verifiedItems),
        breakdown.serverSubtotal,
        breakdown.serverDiscount,
        breakdown.serverShipping,
        breakdown.serverTotal,
        paymentMethod || 'UPI',
        status,
        normalizedSource,
        breakdown.estimatedCourierName,
        paymentStatus,
        razorpayOrderId,
        razorpayPaymentId,
        razorpaySignature,
        createdAt,
        stockDeducted,
        userId,
      ]
    );
  } catch (err) {
    if (stockMode === 'take') await returnStock(breakdown.verifiedItems);
    throw err;
  }

  if (breakdown.appliedCouponId) {
    await run('UPDATE coupons SET used_count = COALESCE(used_count, 0) + 1 WHERE id = ?', [
      breakdown.appliedCouponId,
    ]).catch((err) => console.error('Coupon usage count failed:', err.message));
  }

  // Shipment is booked only after the order is safely saved, so a failed save can never
  // leave a Shiprocket shipment behind. Orders needing review are not shipped automatically.
  if (isWebsiteOrder && status === 'Confirmed' && isShiprocketConfigured()) {
    try {
      const srResult = await createShiprocketAdhocOrder({
        orderId,
        orderDate: createdAt,
        customerName: cleanName,
        customerEmail: cleanEmail,
        customerPhone: cleanPhone,
        deliveryAddress: deliveryAddress || {},
        items: breakdown.verifiedItems,
        paymentMethod: paymentMethod || 'UPI',
        subtotal: breakdown.serverSubtotal,
        discount: breakdown.serverDiscount,
        shipping: breakdown.serverShipping,
        packageDimensions: breakdown.packageDimensions,
        pickupLocationOverride: breakdown.pickupOverride,
      });
      await run('UPDATE orders SET shiprocket_order_id = ?, shiprocket_shipment_id = ? WHERE id = ?', [
        srResult.shiprocketOrderId,
        srResult.shiprocketShipmentId,
        orderId,
      ]);
    } catch (srErr) {
      console.error('Shiprocket create order error (order still saved):', srErr.message);
    }
  }

  const created = await get('SELECT * FROM orders WHERE id = ?', [orderId]);
  return {
    ...created,
    deliveryAddress: safeJsonParse(created.delivery_address, {}),
    items: safeJsonParse(created.items, []),
  };
}

// ==========================================
// 5B. RAZORPAY ONLINE PAYMENT API (Website Prepaid Orders)
// ==========================================
app.get('/api/payment/razorpay/config', (req, res) => {
  res.json({
    configured: isRazorpayConfigured(),
    keyId: getRazorpayKeyId(),
  });
});

app.post('/api/payment/razorpay/create-order', async (req, res) => {
  try {
    if (!isRazorpayConfigured()) {
      return res.status(503).json({ error: 'Razorpay credentials are not configured on the server' });
    }
    const user = await getAuthenticatedUser(req);
    if (!user) {
      return res.status(401).json({ error: 'Please sign in to place an order' });
    }
    if (!orderLimiter(`user:${user.id}`) || !orderLimiter(getRequestClientKey(req))) {
      return res.status(429).json({ error: 'Too many checkout attempts. Please wait a few minutes.' });
    }
    await releaseExpiredReservations();
    const { items, couponCode, deliveryAddress, paymentMethod } = req.body || {};
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Order must contain at least one item' });
    }

    const breakdown = await computeOrderBreakdown({
      items,
      couponCode,
      deliveryAddress,
      paymentMethod: paymentMethod || 'RAZORPAY',
      isWebsiteOrder: true,
    });

    if (breakdown.serverTotal < 1) {
      return res.status(400).json({ error: 'Order total must be at least ₹1 for online payment' });
    }

    const rzpOrder = await createRazorpayOrder({
      amountInRupees: breakdown.serverTotal,
      receipt: `SMOL-${Date.now()}`,
      notes: { source: 'website' },
    });

    // Hold the stock while the customer pays, so a paid order can never find it sold out.
    const held = await takeStock(breakdown.verifiedItems);
    if (!held) {
      return res.status(409).json({ error: 'One or more items just went out of stock. Please review your cart.' });
    }
    const expectedPaise = Math.round(breakdown.serverTotal * 100);
    try {
      await run(
        `INSERT INTO razorpay_intents
          (razorpay_order_id, expected_amount_paise, used, created_at, breakdown, user_id, reserved, expires_at)
         VALUES (?, ?, 0, ?, ?, ?, 1, ?)`,
        [
          rzpOrder.id,
          expectedPaise,
          nowSqlString(),
          JSON.stringify(breakdown),
          user.id,
          new Date(Date.now() + PAYMENT_RESERVATION_MS).toISOString(),
        ]
      );
    } catch (err) {
      await returnStock(breakdown.verifiedItems);
      throw err;
    }

    res.json({
      keyId: getRazorpayKeyId(),
      razorpayOrderId: rzpOrder.id,
      amount: rzpOrder.amount,
      currency: rzpOrder.currency,
      breakdown: {
        subtotal: breakdown.serverSubtotal,
        discount: breakdown.serverDiscount,
        shipping: breakdown.serverShipping,
        total: breakdown.serverTotal,
        courierName: breakdown.estimatedCourierName,
      },
    });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ error: error.message });
    }
    return sendServerError(res, 'Razorpay create-order error', error);
  }
});

app.post('/api/payment/razorpay/verify-and-place', async (req, res) => {
  let claimedIntentId = null;
  try {
    const {
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
      customerName,
      customerEmail,
      customerPhone,
      deliveryAddress,
      items,
      paymentMethod,
    } = req.body || {};

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return res.status(400).json({ error: 'Missing Razorpay payment verification fields' });
    }
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Order must contain at least one item' });
    }

    const contactErr = validateWebsiteCustomerDetails({
      customerName,
      customerEmail,
      customerPhone,
      deliveryAddress,
    });
    if (contactErr) {
      return res.status(400).json({ error: contactErr });
    }

    const isValid = verifyRazorpaySignature({
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
    });
    if (!isValid) {
      return res.status(400).json({ error: 'Payment verification failed: invalid Razorpay signature' });
    }

    const user = await getAuthenticatedUser(req);
    if (!user) {
      return res.status(401).json({ error: 'Your session expired. Please sign in again; your payment is safe.' });
    }

    const existingOrder = await get(
      'SELECT id FROM orders WHERE razorpay_payment_id = ? OR razorpay_order_id = ? LIMIT 1',
      [razorpay_payment_id, razorpay_order_id]
    );
    if (existingOrder) {
      return res.status(409).json({ error: 'This payment has already been used for an order.' });
    }

    const intent = await get('SELECT * FROM razorpay_intents WHERE razorpay_order_id = ?', [
      razorpay_order_id,
    ]);
    if (!intent) {
      return res.status(400).json({ error: 'Unknown Razorpay order session. Please restart checkout.' });
    }
    if (Number(intent.used) === 1) {
      return res.status(409).json({ error: 'This payment order has already been completed.' });
    }
    if (intent.user_id && intent.user_id !== user.id) {
      return res.status(403).json({ error: 'This payment belongs to a different account.' });
    }

    // Use the exact cart and price fixed when the payment started, not a fresh recalculation:
    // the customer has already paid that amount.
    const breakdown = safeJsonParse(intent.breakdown, null);
    if (!breakdown || !Array.isArray(breakdown.verifiedItems)) {
      return res.status(400).json({ error: 'Payment session is incomplete. Please contact support.' });
    }
    const expectedPaise = Number(intent.expected_amount_paise);

    const payment = await fetchRazorpayPayment(razorpay_payment_id);
    const payStatus = String(payment.status || '').toLowerCase();
    if (
      payment.order_id !== razorpay_order_id ||
      String(payment.currency || '').toUpperCase() !== 'INR' ||
      Number(payment.amount) !== expectedPaise ||
      (payStatus !== 'captured' && payStatus !== 'authorized')
    ) {
      return res.status(400).json({
        error: 'Verified Razorpay payment amount or status does not match this order.',
      });
    }

    const claimRes = await run(
      'UPDATE razorpay_intents SET used = 1 WHERE razorpay_order_id = ? AND used = 0',
      [razorpay_order_id]
    );
    if (affectedRows(claimRes) !== 1) {
      return res.status(409).json({ error: 'This payment has already been claimed.' });
    }
    claimedIntentId = razorpay_order_id;

    // If the hold expired before payment finished, try to take the stock again. When that is
    // no longer possible the money has still been taken, so the order is saved for the owner
    // to review (restock or refund) instead of being lost.
    let stockMode = 'already';
    let orderStatus = 'Confirmed';
    if (Number(intent.reserved) !== 1) {
      if (await takeStock(breakdown.verifiedItems)) {
        stockMode = 'already';
      } else {
        stockMode = 'none';
        orderStatus = 'Needs Review';
      }
    }
    await run('UPDATE razorpay_intents SET reserved = 0 WHERE razorpay_order_id = ?', [razorpay_order_id]);

    let savedOrder;
    try {
      savedOrder = await saveOrderToDb({
        customerName,
        customerEmail: user.email,
        customerPhone,
        deliveryAddress,
        paymentMethod: paymentMethod || 'RAZORPAY',
        normalizedSource: 'website',
        paymentStatus: 'Paid',
        status: orderStatus,
        userId: user.id,
        stockMode,
        razorpayOrderId: razorpay_order_id,
        razorpayPaymentId: razorpay_payment_id,
        razorpaySignature: razorpay_signature,
        breakdown,
      });
    } catch (saveErr) {
      // Never put a paid order's stock back on sale; just log loudly for manual follow-up.
      console.error(
        `PAID ORDER NOT SAVED razorpay_order_id=${razorpay_order_id} payment_id=${razorpay_payment_id}:`,
        saveErr
      );
      claimedIntentId = null;
      throw saveErr;
    }

    res.status(201).json(savedOrder);
  } catch (error) {
    if (claimedIntentId) {
      await run('UPDATE razorpay_intents SET used = 0 WHERE razorpay_order_id = ?', [claimedIntentId]).catch(() => {});
    }
    if (error.status) {
      return res.status(error.status).json({ error: error.message });
    }
    return sendServerError(res, 'Razorpay verify-and-place error', error);
  }
});

app.post('/api/orders', async (req, res) => {
  try {
    const {
      customerName,
      customerEmail,
      customerPhone,
      deliveryAddress,
      items,
      couponCode,
      paymentMethod,
      orderSource,
    } = req.body;

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Order must contain at least one item' });
    }

    const admin = await getAuthenticatedAdmin(req);
    const user = admin ? null : await getAuthenticatedUser(req);
    if (!admin && !user) {
      return res.status(401).json({ error: 'Please sign in to place an order' });
    }
    if (!admin && (!orderLimiter(`user:${user.id}`) || !orderLimiter(getRequestClientKey(req)))) {
      return res.status(429).json({ error: 'Too many orders in a short time. Please wait a few minutes.' });
    }

    const normalizedSource =
      String(orderSource || 'website').toLowerCase() === 'whatsapp' ||
      String(orderSource || '').toLowerCase() === 'offline' ||
      String(paymentMethod || '').toUpperCase() === 'WHATSAPP'
        ? String(orderSource || 'whatsapp').toLowerCase() === 'offline'
          ? 'offline'
          : 'whatsapp'
        : 'website';
    const isWebsiteOrder = normalizedSource === 'website';
    const upperMethod = String(paymentMethod || '').toUpperCase();

    if (normalizedSource === 'offline' && !admin) {
      return res.status(403).json({ error: 'Only the store admin can record offline orders' });
    }
    // Online payments must go through Razorpay; the only unpaid website method is Cash on Delivery.
    if (isWebsiteOrder && upperMethod !== 'COD') {
      return res.status(400).json({ error: 'Online payments must be completed through the payment window' });
    }

    if (isWebsiteOrder || (normalizedSource === 'whatsapp' && !admin)) {
      const contactErr = validateWebsiteCustomerDetails({
        customerName,
        customerEmail: user ? user.email : customerEmail,
        customerPhone,
        deliveryAddress,
      });
      if (contactErr) {
        return res.status(400).json({ error: contactErr });
      }
    }

    const breakdown = await computeOrderBreakdown({
      items,
      couponCode,
      deliveryAddress,
      paymentMethod,
      isWebsiteOrder,
    });

    const paymentStatus =
      normalizedSource === 'whatsapp'
        ? 'WhatsApp'
        : normalizedSource === 'offline'
        ? 'Offline'
        : upperMethod === 'COD'
        ? 'COD'
        : 'Pending';

    // A customer's WhatsApp request is only a request: it holds no stock and stays Pending
    // until the owner confirms it in the admin panel.
    const customerWhatsapp = normalizedSource === 'whatsapp' && !admin;

    const savedOrder = await saveOrderToDb({
      customerName,
      customerEmail: user ? user.email : customerEmail,
      customerPhone,
      deliveryAddress,
      paymentMethod,
      normalizedSource,
      paymentStatus,
      status: customerWhatsapp ? 'Pending' : 'Confirmed',
      userId: user ? user.id : null,
      stockMode: customerWhatsapp ? 'none' : 'take',
      breakdown,
    });

    res.status(201).json(savedOrder);
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ error: error.message });
    }
    return sendServerError(res, 'Create order error', error);
  }
});

app.put('/api/orders/:id/status', requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const status = String(req.body?.status || '').trim();
    if (!ORDER_STATUSES.includes(status)) {
      return res.status(400).json({ error: `Status must be one of: ${ORDER_STATUSES.join(', ')}` });
    }
    const order = await get('SELECT * FROM orders WHERE id = ?', [id]);
    if (!order) return res.status(404).json({ error: 'Order not found' });

    const items = safeJsonParse(order.items, []);
    const holdsStock = Number(order.stock_deducted ?? 1) === 1;
    let nextDeducted = holdsStock ? 1 : 0;
    if (STOCK_HOLDING_STATUSES.has(status) && !holdsStock && status !== 'Needs Review') {
      const ok = await takeStock(items);
      if (!ok) {
        return res.status(409).json({ error: 'Not enough stock to confirm this order. Restock first.' });
      }
      nextDeducted = 1;
    } else if (STOCK_RELEASING_STATUSES.has(status) && holdsStock) {
      await returnStock(items);
      nextDeducted = 0;
    }

    await run('UPDATE orders SET status = ?, stock_deducted = ? WHERE id = ?', [status, nextDeducted, id]);
    const updated = await get('SELECT * FROM orders WHERE id = ?', [id]);
    res.json(updated);
  } catch (error) {
    return sendServerError(res, 'Update order status error', error);
  }
});

app.get('/api/admin/logs', requireAdmin, async (req, res) => {
  try {
    const rows = await query('SELECT * FROM admin_logs ORDER BY created_at DESC LIMIT 500');
    res.json(rows);
  } catch (error) {
    return sendServerError(res, 'Admin logs error', error);
  }
});

// ==========================================
// 6. STORE SETTINGS API
// ==========================================
app.get('/api/settings', async (req, res) => {
  try {
    const rows = await query('SELECT * FROM store_settings');
    const settings = {};
    for (const r of rows) {
      if (!String(r.key || '').startsWith('_internal_')) {
        settings[r.key] = r.value;
      }
    }
    res.json(settings);
  } catch (error) {
    return sendServerError(res, 'Fetch settings error', error);
  }
});

app.put('/api/settings', requireAdmin, async (req, res) => {
  try {
    const entries = Object.entries(req.body || {});
    for (const [k, v] of entries) {
      if (String(k || '').startsWith('_internal_')) continue;
      await run('REPLACE INTO store_settings (`key`, value) VALUES (?, ?)', [k, String(v)]);
    }
    if (req.body?.shiprocket_pickup_location !== undefined) {
      clearPickupCache();
    }
    res.json({ success: true, message: 'Settings saved' });
  } catch (error) {
    return sendServerError(res, 'Save settings error', error);
  }
});

// ==========================================
// 6B. SHIPROCKET PICKUP LOCATIONS API
// ==========================================
app.get('/api/shiprocket/pickups', requireAdmin, async (req, res) => {
  try {
    const activeFromDb = await getActivePickupSetting();
    const envFallback = process.env.SHIPROCKET_PICKUP_LOCATION || 'Primary';

    if (!isShiprocketConfigured()) {
      return res.json({
        configured: false,
        activePickupLocation: activeFromDb || envFallback,
        source: activeFromDb ? 'admin' : 'env',
        envFallback,
        locations: [],
      });
    }

    const locations = await listPickupLocations();
    const primaryFallback =
      locations.find((l) => l.is_primary_location === 1)?.pickup_location ||
      locations[0]?.pickup_location ||
      envFallback;

    res.json({
      configured: true,
      activePickupLocation: activeFromDb || envFallback || primaryFallback,
      source: activeFromDb ? 'admin' : 'env',
      envFallback,
      locations,
    });
  } catch (error) {
    return sendServerError(res, 'Shiprocket pickup list error', error);
  }
});

app.put('/api/shiprocket/pickups/active', requireAdmin, async (req, res) => {
  try {
    const cleanName = String(req.body?.pickup_location || '').trim();
    if (!cleanName) {
      return res.status(400).json({ error: 'pickup_location is required' });
    }
    await run('REPLACE INTO store_settings (`key`, value) VALUES (?, ?)', [
      'shiprocket_pickup_location',
      cleanName,
    ]);
    clearPickupCache();
    res.json({ success: true, activePickupLocation: cleanName });
  } catch (error) {
    return sendServerError(res, 'Shiprocket active pickup update error', error);
  }
});

app.post('/api/shiprocket/pickups', requireAdmin, async (req, res) => {
  try {
    const {
      pickup_location,
      name,
      email,
      phone,
      address,
      address_2,
      city,
      state,
      country,
      pin_code,
      setAsActive,
    } = req.body || {};

    if (!pickup_location || !name || !email || !phone || !address || !city || !state || !pin_code) {
      return res.status(400).json({
        error: 'All required fields (nickname, name, email, phone, address, city, state, pin_code) must be provided',
      });
    }

    const created = await addPickupLocation({
      pickup_location,
      name,
      email,
      phone,
      address,
      address_2,
      city,
      state,
      country,
      pin_code,
    });

    const cleanLocation = String(pickup_location).trim().slice(0, 36);
    if (setAsActive !== false) {
      await run('REPLACE INTO store_settings (`key`, value) VALUES (?, ?)', [
        'shiprocket_pickup_location',
        cleanLocation,
      ]);
      clearPickupCache();
    }

    const activePickupLocation = await getActivePickupSetting();
    res.status(201).json({
      success: true,
      created,
      activePickupLocation: activePickupLocation || process.env.SHIPROCKET_PICKUP_LOCATION || 'Primary',
    });
  } catch (error) {
    const isValidation = /required|valid/i.test(error.message);
    if (isValidation) {
      return res.status(400).json({ error: error.message });
    }
    return sendServerError(res, 'Add Shiprocket pickup error', error);
  }
});

// ==========================================
// 7. COUPONS API (Admin-Controlled, No Forced Coupons)
// ==========================================
app.get('/api/coupons', async (req, res) => {
  try {
    const rows = await query('SELECT * FROM coupons ORDER BY created_at DESC');
    const admin = await getAuthenticatedAdmin(req).catch(() => null);
    if (admin) return res.json(rows);
    // Shoppers only see active, public, still-usable coupons, without usage numbers.
    const visible = rows.filter(
      (c) => Number(c.is_hidden || 0) !== 1 && !couponProblem(c, Number.MAX_SAFE_INTEGER)
    );
    res.json(visible.map(publicCoupon));
  } catch (error) {
    return sendServerError(res, 'Fetch coupons error', error);
  }
});

app.post('/api/coupons', requireAdmin, async (req, res) => {
  try {
    const { code, discount_type, discount_value, min_order, is_active, is_hidden } = req.body;
    const cleanCode = String(code || '').trim().toUpperCase();
    const val = parseFloat(discount_value);
    if (!cleanCode || Number.isNaN(val) || val <= 0) {
      return res.status(400).json({ error: 'Valid coupon code and positive discount value are required' });
    }
    if (discount_type === 'percent' && val > 100) {
      return res.status(400).json({ error: 'A percentage discount cannot be more than 100%' });
    }
    const expiresAt = normalizeCouponDate(req.body.expires_at);
    const maxUses = normalizeMaxUses(req.body.max_uses);
    if (req.body.expires_at && expiresAt === undefined) {
      return res.status(400).json({ error: 'Expiry date is not a valid date' });
    }
    if (req.body.max_uses && maxUses === undefined) {
      return res.status(400).json({ error: 'Usage limit must be a whole number above 0' });
    }
    const existing = await get('SELECT id FROM coupons WHERE UPPER(code) = ?', [cleanCode]);
    if (existing) {
      return res.status(409).json({ error: `Coupon code "${cleanCode}" already exists` });
    }

    const id = `cpn-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
    await run(
      `INSERT INTO coupons (id, code, discount_type, discount_value, min_order, is_active, created_at,
         expires_at, max_uses, used_count, is_hidden)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
      [
        id,
        cleanCode,
        discount_type === 'percent' ? 'percent' : 'flat',
        val,
        Math.max(0, parseFloat(min_order || 0)),
        is_active !== undefined ? (is_active ? 1 : 0) : 1,
        nowSqlString(),
        expiresAt ?? null,
        maxUses ?? null,
        is_hidden ? 1 : 0,
      ]
    );
    const created = await get('SELECT * FROM coupons WHERE id = ?', [id]);
    res.status(201).json(created);
  } catch (error) {
    return sendServerError(res, 'Create coupon error', error);
  }
});

app.put('/api/coupons/:id', requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const { code, discount_type, discount_value, min_order, is_active, is_hidden } = req.body;
    const existing = await get('SELECT * FROM coupons WHERE id = ?', [id]);
    if (!existing) return res.status(404).json({ error: 'Coupon not found' });

    const nextType = discount_type !== undefined ? (discount_type === 'percent' ? 'percent' : 'flat') : existing.discount_type;
    const nextValue = discount_value !== undefined ? toFiniteFloat(discount_value, null) : Number(existing.discount_value);
    if (nextValue === null || nextValue <= 0 || (nextType === 'percent' && nextValue > 100)) {
      return res.status(400).json({ error: 'Discount must be above 0 (and at most 100 for a percentage)' });
    }
    const expiresAt = normalizeCouponDate(req.body.expires_at);
    const maxUses = normalizeMaxUses(req.body.max_uses);
    if (req.body.expires_at && expiresAt === undefined) {
      return res.status(400).json({ error: 'Expiry date is not a valid date' });
    }
    if (req.body.max_uses && maxUses === undefined) {
      return res.status(400).json({ error: 'Usage limit must be a whole number above 0' });
    }

    await run(
      `UPDATE coupons
       SET code = ?, discount_type = ?, discount_value = ?, min_order = ?, is_active = ?,
           expires_at = ?, max_uses = ?, is_hidden = ?
       WHERE id = ?`,
      [
        code !== undefined && String(code).trim() ? String(code).trim().toUpperCase() : existing.code,
        nextType,
        nextValue,
        min_order !== undefined ? Math.max(0, toFiniteFloat(min_order, 0)) : existing.min_order,
        is_active !== undefined ? (is_active ? 1 : 0) : existing.is_active,
        expiresAt !== undefined ? expiresAt : existing.expires_at,
        maxUses !== undefined ? maxUses : existing.max_uses,
        is_hidden !== undefined ? (is_hidden ? 1 : 0) : existing.is_hidden || 0,
        id,
      ]
    );
    const updated = await get('SELECT * FROM coupons WHERE id = ?', [id]);
    res.json(updated);
  } catch (error) {
    return sendServerError(res, 'Update coupon error', error);
  }
});

app.delete('/api/coupons/:id', requireAdmin, async (req, res) => {
  try {
    await run('DELETE FROM coupons WHERE id = ?', [req.params.id]);
    res.json({ success: true });
  } catch (error) {
    return sendServerError(res, 'Delete coupon error', error);
  }
});

app.post('/api/coupons/validate', async (req, res) => {
  try {
    const { code, subtotal } = req.body;
    const cleanCode = String(code || '').trim().toUpperCase();
    const sub = Math.max(0, parseFloat(subtotal || 0));

    const coupon = await get('SELECT * FROM coupons WHERE UPPER(code) = ? AND is_active = 1', [cleanCode]);
    if (!coupon) {
      return res.status(404).json({ valid: false, error: 'Invalid or inactive coupon code' });
    }
    const problem = couponProblem(coupon, sub);
    if (problem) {
      return res.status(400).json({ valid: false, error: problem });
    }

    res.json({ valid: true, coupon: publicCoupon(coupon), discount: couponDiscount(coupon, sub) });
  } catch (error) {
    return sendServerError(res, 'Validate coupon error', error);
  }
});

// ==========================================
// 8. ANALYTICS / STATS FOR ADMIN DASHBOARD
// ==========================================
app.get('/api/stats', requireAdmin, async (req, res) => {
  try {
    const totalOrdersRow = await get('SELECT COUNT(*) as count FROM orders');
    const totalRevenueRow = await get("SELECT COALESCE(SUM(total), 0) as total FROM orders WHERE status != 'Cancelled'");
    const totalProductsRow = await get('SELECT COUNT(*) as count FROM products');
    const lowStockRow = await get('SELECT COUNT(*) as count FROM products WHERE stock_quantity <= 20');

    res.json({
      totalOrders: Number(totalOrdersRow?.count || 0),
      totalRevenue: Number(totalRevenueRow?.total || 0),
      totalProducts: Number(totalProductsRow?.count || 0),
      lowStockCount: Number(lowStockRow?.count || 0),
    });
  } catch (error) {
    return sendServerError(res, 'Fetch stats error', error);
  }
});

// ==========================================
// 9. CUSTOMER AUTHENTICATION & FORGOT PASSWORD API
// ==========================================
async function getAuthenticatedUser(req) {
  const cookies = parseCookies(req.headers.cookie);
  const authHeader = req.headers.authorization || '';
  const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const token = cookies[CUSTOMER_COOKIE_NAME] || bearerToken;
  if (!token) return null;
  const payload = verifySessionToken(token);
  if (!payload?.sub) return null;
  const row = await get('SELECT * FROM users WHERE id = ?', [payload.sub]);
  if (!row || !tokenMatchesPassword(payload, row.password_hash)) return null;
  return row;
}

app.post('/api/auth/register', async (req, res) => {
  try {
    if (!authRegisterLimiter(getRequestClientKey(req))) {
      return res.status(429).json({
        error: 'Too many signup attempts. Please wait a few minutes before trying again.',
      });
    }

    const { email, password, phone, name } = req.body || {};
    const cleanEmail = normalizeEmail(email);

    if (!cleanEmail || !isValidEmail(cleanEmail)) {
      return res.status(400).json({ error: 'A valid email address is required to create an account' });
    }
    if (typeof password !== 'string' || password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters long' });
    }

    const phoneCheck = normalizePhone(phone);
    if (!phoneCheck.valid) {
      return res.status(400).json({ error: phoneCheck.error });
    }

    const existing = await get('SELECT id FROM users WHERE LOWER(email) = ?', [cleanEmail]);
    if (existing) {
      return res.status(409).json({ error: 'An account with this email address already exists' });
    }

    const cleanName = String(name || '').trim() || cleanEmail.split('@')[0];
    const userId = `usr-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
    const passwordHash = hashPassword(password);
    const nowSql = new Date().toISOString().slice(0, 19).replace('T', ' ');

    await run(
      `INSERT INTO users (id, name, email, phone, password_hash, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [userId, cleanName, cleanEmail, phoneCheck.value, passwordHash, nowSql, nowSql]
    );

    const created = await get('SELECT * FROM users WHERE id = ?', [userId]);
    const token = signSessionToken(created);
    setSessionCookie(res, req, CUSTOMER_COOKIE_NAME, token, 30 * 24 * 60 * 60);
    res.status(201).json({ user: sanitizeUser(created) });
  } catch (error) {
    return sendServerError(res, 'Register error', error);
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    if (!authLoginLimiter(getRequestClientKey(req))) {
      return res.status(429).json({
        error: 'Too many login attempts. Please wait 15 minutes before trying again.',
      });
    }

    const { email, password } = req.body || {};
    const cleanEmail = normalizeEmail(email);

    if (!cleanEmail || !isValidEmail(cleanEmail) || typeof password !== 'string' || !password) {
      return res.status(400).json({ error: 'Valid email address and password are required' });
    }

    const user = await get('SELECT * FROM users WHERE LOWER(email) = ?', [cleanEmail]);
    if (!user || !verifyPassword(password, user.password_hash)) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const token = signSessionToken(user);
    setSessionCookie(res, req, CUSTOMER_COOKIE_NAME, token, 30 * 24 * 60 * 60);
    res.json({ user: sanitizeUser(user) });
  } catch (error) {
    return sendServerError(res, 'Login error', error);
  }
});

app.post('/api/auth/logout', (req, res) => {
  clearSessionCookie(res, req, CUSTOMER_COOKIE_NAME);
  res.json({ success: true });
});

// Customer deletes their own account. Order records are kept (they are needed for tax and
// accounting) but their personal contact details are removed from them.
app.delete('/api/auth/account', async (req, res) => {
  try {
    if (!deleteAccountLimiter(getRequestClientKey(req))) {
      return res.status(429).json({ error: 'Too many attempts. Please wait 15 minutes.' });
    }
    const user = await getAuthenticatedUser(req);
    if (!user) {
      return res.status(401).json({ error: 'Not authenticated' });
    }
    const { password } = req.body || {};
    if (typeof password !== 'string' || !verifyPassword(password, user.password_hash)) {
      return res.status(401).json({ error: 'Password is incorrect' });
    }

    const email = normalizeEmail(user.email);
    await run(
      `UPDATE orders
       SET customer_name = 'Deleted customer', customer_email = '', customer_phone = '', user_id = NULL
       WHERE user_id = ? OR LOWER(customer_email) = ?`,
      [user.id, email]
    );
    await run('DELETE FROM reviews WHERE user_id = ? OR LOWER(customer_email) = ?', [user.id, email]);
    await run('DELETE FROM password_resets WHERE LOWER(email) = ? AND user_id NOT LIKE ?', [email, 'admin:%']);
    await run('DELETE FROM users WHERE id = ?', [user.id]);

    clearSessionCookie(res, req, CUSTOMER_COOKIE_NAME);
    res.json({ success: true, message: 'Your account and personal details have been deleted.' });
  } catch (error) {
    return sendServerError(res, 'Delete account error', error);
  }
});

app.get('/api/auth/me', async (req, res) => {
  try {
    const user = await getAuthenticatedUser(req);
    if (!user) {
      return res.status(401).json({ error: 'Not authenticated' });
    }
    res.json({ user: sanitizeUser(user) });
  } catch (error) {
    return sendServerError(res, 'Fetch customer profile error', error);
  }
});

app.put('/api/auth/profile', async (req, res) => {
  try {
    const user = await getAuthenticatedUser(req);
    if (!user) {
      return res.status(401).json({ error: 'Not authenticated' });
    }

    const { name, phone } = req.body || {};
    let nextPhone = user.phone;
    if (phone !== undefined) {
      const phoneCheck = normalizePhone(phone);
      if (!phoneCheck.valid) {
        return res.status(400).json({ error: phoneCheck.error });
      }
      nextPhone = phoneCheck.value;
    }

    const nextName =
      name !== undefined
        ? String(name || '').trim() || normalizeEmail(user.email).split('@')[0]
        : user.name;
    const nowSql = new Date().toISOString().slice(0, 19).replace('T', ' ');

    await run('UPDATE users SET name = ?, phone = ?, updated_at = ? WHERE id = ?', [
      nextName,
      nextPhone,
      nowSql,
      user.id,
    ]);

    const updated = await get('SELECT * FROM users WHERE id = ?', [user.id]);
    res.json({ user: sanitizeUser(updated) });
  } catch (error) {
    return sendServerError(res, 'Update customer profile error', error);
  }
});

app.get('/api/auth/orders', async (req, res) => {
  try {
    const user = await getAuthenticatedUser(req);
    if (!user) {
      return res.status(401).json({ error: 'Not authenticated' });
    }

    const rawOrders = await query(
      `SELECT * FROM orders
       WHERE user_id = ? OR (user_id IS NULL AND LOWER(customer_email) = ?)
       ORDER BY created_at DESC`,
      [user.id, normalizeEmail(user.email)]
    );
    const orders = rawOrders.map((o) => ({
      ...o,
      deliveryAddress: safeJsonParse(o.delivery_address, {}),
      items: safeJsonParse(o.items, []),
    }));
    res.json(orders);
  } catch (error) {
    return sendServerError(res, 'Fetch customer orders error', error);
  }
});

app.post('/api/auth/forgot-password', async (req, res) => {
  try {
    if (!forgotPasswordLimiter(getRequestClientKey(req))) {
      return res.status(429).json({
        error: 'Too many password reset requests. Please wait 15 minutes before trying again.',
      });
    }

    const cleanEmail = normalizeEmail(req.body?.email);
    if (!cleanEmail || !isValidEmail(cleanEmail)) {
      return res.status(400).json({ error: 'Please enter a valid registered email address' });
    }

    const genericSuccess = {
      success: true,
      email: cleanEmail,
      message:
        'If an account exists with this registered email address, a 6-digit reset code has been sent.',
    };

    const user = await get('SELECT id, name, email FROM users WHERE LOWER(email) = ?', [cleanEmail]);
    if (!user) {
      return res.json(genericSuccess);
    }

    await run('UPDATE password_resets SET used = 1 WHERE user_id = ? AND used = 0', [user.id]);

    const code = String(crypto.randomInt(100000, 1000000));
    const codeHash = hashResetCode(code);
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
    const createdAt = new Date().toISOString().slice(0, 19).replace('T', ' ');
    const resetId = `rst-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;

    await run(
      `INSERT INTO password_resets (id, user_id, email, code_hash, expires_at, used, attempts, created_at)
       VALUES (?, ?, ?, ?, ?, 0, 0, ?)`,
      [resetId, user.id, normalizeEmail(user.email), codeHash, expiresAt, createdAt]
    );

    if (isSmtpConfigured()) {
      await sendPasswordResetEmail({ to: user.email, code, name: user.name });
      return res.json({ ...genericSuccess, delivery: 'email' });
    }

    if (useMySQL || process.env.NODE_ENV === 'production') {
      await run('UPDATE password_resets SET used = 1 WHERE id = ?', [resetId]);
      return res.status(503).json({
        error:
          'Password reset email service (SMTP) is not configured on the server yet. Please configure SMTP_HOST, SMTP_USER, and SMTP_PASS.',
      });
    }

    console.log(`[SMOL DEV RESET CODE] email=${normalizeEmail(user.email)} code=${code}`);
    return res.json({
      success: true,
      delivery: 'dev-console',
      email: normalizeEmail(user.email),
      message:
        'If an account exists with this registered email address, a 6-digit reset code was logged to the local server console.',
    });
  } catch (error) {
    return sendServerError(res, 'Forgot password error', error);
  }
});

app.post('/api/auth/reset-password', async (req, res) => {
  try {
    if (!resetPasswordLimiter(getRequestClientKey(req))) {
      return res.status(429).json({
        error: 'Too many reset attempts. Please wait 15 minutes before trying again.',
      });
    }

    const { email, code, newPassword } = req.body || {};
    const cleanEmail = normalizeEmail(email);
    const cleanCode = String(code || '').trim();

    if (!cleanEmail || !isValidEmail(cleanEmail)) {
      return res.status(400).json({ error: 'Please enter the registered email address' });
    }
    if (!/^\d{6}$/.test(cleanCode)) {
      return res.status(400).json({ error: 'Please enter the 6-digit reset code sent to your email' });
    }
    if (typeof newPassword !== 'string' || newPassword.length < 6) {
      return res.status(400).json({ error: 'New password must be at least 6 characters long' });
    }

    const user = await get('SELECT * FROM users WHERE LOWER(email) = ?', [cleanEmail]);
    if (!user) {
      return res.status(400).json({ error: 'Invalid or expired reset code' });
    }

    const resetRow = await get(
      `SELECT * FROM password_resets
       WHERE user_id = ? AND LOWER(email) = ? AND used = 0
       ORDER BY created_at DESC
       LIMIT 1`,
      [user.id, cleanEmail]
    );

    if (!resetRow || new Date(resetRow.expires_at).getTime() <= Date.now()) {
      return res.status(400).json({ error: 'Invalid or expired reset code' });
    }

    const currentAttempts = Number(resetRow.attempts || 0);
    if (currentAttempts >= 5) {
      await run('UPDATE password_resets SET used = 1 WHERE id = ?', [resetRow.id]);
      return res.status(400).json({ error: 'Too many failed verification attempts. Please request a new reset code.' });
    }

    if (!verifyResetCode(cleanCode, resetRow.code_hash)) {
      const nextAttempts = currentAttempts + 1;
      await run(
        'UPDATE password_resets SET attempts = ?, used = CASE WHEN ? >= 5 THEN 1 ELSE used END WHERE id = ?',
        [nextAttempts, nextAttempts, resetRow.id]
      );
      return res.status(400).json({ error: 'Invalid or expired reset code' });
    }

    const nextHash = hashPassword(newPassword);
    const nowSql = new Date().toISOString().slice(0, 19).replace('T', ' ');
    await run('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?', [
      nextHash,
      nowSql,
      user.id,
    ]);
    await run('UPDATE password_resets SET used = 1 WHERE id = ?', [resetRow.id]);

    res.json({
      success: true,
      message: 'Password reset successful. Please sign in with your new password.',
    });
  } catch (error) {
    return sendServerError(res, 'Reset password error', error);
  }
});

// ==========================================
// 10. CUSTOMER REVIEWS API (Public Read + Moderated Write)
// ==========================================
app.get('/api/reviews', async (req, res) => {
  try {
    const rows = await query(
      `SELECT id, customer_name, location, rating, title, comment, is_verified, created_at
       FROM reviews
       WHERE is_approved = 1
       ORDER BY created_at DESC`
    );
    res.json(rows);
  } catch (error) {
    return sendServerError(res, 'Fetch reviews error', error);
  }
});

app.post('/api/reviews', async (req, res) => {
  try {
    const user = await getAuthenticatedUser(req);
    if (!user) {
      return res.status(401).json({
        error: 'Please sign in with a registered account to submit a review',
      });
    }

    const { rating, title, comment, location } = req.body || {};
    const numRating = Number(rating);
    if (!Number.isInteger(numRating) || numRating < 1 || numRating > 5) {
      return res.status(400).json({ error: 'Rating must be an integer between 1 and 5' });
    }

    const cleanComment = String(comment || '').trim();
    if (cleanComment.length < 8 || cleanComment.length > 600) {
      return res.status(400).json({
        error: 'Review comment must be between 8 and 600 characters long',
      });
    }

    const cleanTitle = String(title || '').trim().slice(0, 100);
    const cleanLocation = String(location || '').trim().slice(0, 80);
    const cleanUserEmail = normalizeEmail(user.email);
    const customerName = String(user.name || '').trim() || cleanUserEmail.split('@')[0];
    const reviewId = `rev-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
    const nowSql = new Date().toISOString().slice(0, 19).replace('T', ' ');

    const purchaseRow = await get(
      `SELECT id FROM orders
       WHERE user_id = ?
         AND status IN ('Confirmed', 'Processing', 'Shipped', 'Delivered')
         AND (payment_status = 'Paid' OR status = 'Delivered')
       LIMIT 1`,
      [user.id]
    );
    const isVerifiedBuyer = purchaseRow ? 1 : 0;

    await run(
      `INSERT INTO reviews (id, user_id, customer_name, customer_email, location, rating, title, comment, is_verified, is_approved, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
      [
        reviewId,
        user.id,
        customerName,
        cleanUserEmail,
        cleanLocation || null,
        numRating,
        cleanTitle || null,
        cleanComment,
        isVerifiedBuyer,
        nowSql,
      ]
    );

    const created = await get(
      `SELECT id, customer_name, location, rating, title, comment, is_verified, is_approved, created_at
       FROM reviews
       WHERE id = ?`,
      [reviewId]
    );
    res.status(201).json({
      ...created,
      pendingModeration: true,
      message: 'Thank you! Your review has been submitted and will appear after moderation.',
    });
  } catch (error) {
    return sendServerError(res, 'Create review error', error);
  }
});

// ==========================================
// 11. ADMIN REVIEWS MODERATION & CUSTOMERS API
// ==========================================
app.get('/api/admin/reviews', requireAdmin, async (req, res) => {
  try {
    const rows = await query('SELECT * FROM reviews ORDER BY created_at DESC');
    res.json(rows);
  } catch (error) {
    return sendServerError(res, 'Admin reviews list error', error);
  }
});

app.put('/api/admin/reviews/:id', requireAdmin, async (req, res) => {
  try {
    const { is_approved, is_verified } = req.body || {};
    await run(
      `UPDATE reviews
       SET is_approved = COALESCE(?, is_approved),
           is_verified = COALESCE(?, is_verified)
       WHERE id = ?`,
      [
        is_approved !== undefined ? (is_approved ? 1 : 0) : null,
        is_verified !== undefined ? (is_verified ? 1 : 0) : null,
        req.params.id,
      ]
    );
    const updated = await get('SELECT * FROM reviews WHERE id = ?', [req.params.id]);
    if (!updated) return res.status(404).json({ error: 'Review not found' });
    res.json(updated);
  } catch (error) {
    return sendServerError(res, 'Admin review update error', error);
  }
});

app.delete('/api/admin/reviews/:id', requireAdmin, async (req, res) => {
  try {
    await run('DELETE FROM reviews WHERE id = ?', [req.params.id]);
    res.json({ success: true });
  } catch (error) {
    return sendServerError(res, 'Admin review delete error', error);
  }
});

app.get('/api/admin/customers', requireAdmin, async (req, res) => {
  try {
    const users = await query(
      'SELECT id, name, email, phone, created_at, updated_at FROM users ORDER BY created_at DESC'
    );
    const orderStats = await query(
      `SELECT LOWER(customer_email) as email_key,
              COUNT(*) as order_count,
              COALESCE(SUM(CASE WHEN status != 'Cancelled' THEN total ELSE 0 END), 0) as total_spent
       FROM orders
       WHERE customer_email IS NOT NULL AND customer_email != ''
       GROUP BY LOWER(customer_email)`
    );
    const statsByEmail = {};
    for (const row of orderStats) {
      if (row.email_key) {
        statsByEmail[row.email_key] = {
          orderCount: Number(row.order_count || 0),
          totalSpent: Number(row.total_spent || 0),
        };
      }
    }
    const enriched = users.map((u) => {
      const key = normalizeEmail(u.email);
      const st = statsByEmail[key] || { orderCount: 0, totalSpent: 0 };
      return {
        ...u,
        orderCount: st.orderCount,
        totalSpent: st.totalSpent,
      };
    });
    res.json(enriched);
  } catch (error) {
    return sendServerError(res, 'Admin customers list error', error);
  }
});

// Serve built React frontend (dist) when running in production (e.g. Hostinger)
const distDir = path.join(__dirname, '..', 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.use((req, res, next) => {
    if (req.method === 'GET' && !req.path.startsWith('/api') && !req.path.startsWith('/uploads')) {
      return res.sendFile(path.join(distDir, 'index.html'));
    }
    next();
  });
}

// JSON error middleware
app.use((err, req, res, _next) => {
  console.error('Unhandled API error:', err);
  const status = err?.status && err.status < 500 ? err.status : 500;
  const message =
    status < 500
      ? err.message || 'Request rejected'
      : 'An internal server error occurred. Please try again.';
  res.status(status).json({ error: message });
});

// Initialize DB schema/seeds before accepting traffic
async function startServer() {
  try {
    await seedDatabaseIfEmpty();
    app.listen(PORT, () => {
      console.log(`SMOL Jewellery Backend API running on http://localhost:${PORT}`);
    });
  } catch (err) {
    console.error('Fatal startup error while initializing database:', err);
    process.exit(1);
  }
}

startServer();
