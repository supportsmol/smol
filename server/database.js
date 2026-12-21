import mysql from 'mysql2/promise';
import crypto from 'crypto';
import path from 'path';
import { fileURLToPath } from 'url';
import { hashPassword, normalizeEmail, setRuntimeAuthSecret } from './auth.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const useMySQL = Boolean(
  process.env.DB_HOST && process.env.DB_NAME && process.env.DB_USER
);

let mysqlPool = null;
let sqliteDb = null;

export async function initDatabase() {
  if (useMySQL) {
    if (!mysqlPool) {
      mysqlPool = mysql.createPool({
        host: process.env.DB_HOST,
        port: parseInt(process.env.DB_PORT || '3306', 10),
        database: process.env.DB_NAME,
        user: process.env.DB_USER,
        password: process.env.DB_PASSWORD || '',
        waitForConnections: true,
        connectionLimit: 10,
        queueLimit: 0,
        enableKeepAlive: true,
        keepAliveInitialDelay: 10000,
        connectTimeout: 15000,
      });

      await mysqlPool.query(`
        CREATE TABLE IF NOT EXISTS banners (
          id VARCHAR(191) PRIMARY KEY,
          type VARCHAR(100) NOT NULL,
          title VARCHAR(255) NOT NULL,
          subtitle TEXT,
          cta VARCHAR(255),
          image TEXT NOT NULL,
          target_category VARCHAR(100),
          badge VARCHAR(255),
          sort_order INT DEFAULT 0,
          is_active TINYINT DEFAULT 1
        );
      `);

      await mysqlPool.query(`
        CREATE TABLE IF NOT EXISTS categories (
          id VARCHAR(191) PRIMARY KEY,
          name VARCHAR(255) NOT NULL,
          tagline VARCHAR(255),
          description TEXT,
          image TEXT NOT NULL,
          item_count INT DEFAULT 0
        );
      `);

      await mysqlPool.query(`
        CREATE TABLE IF NOT EXISTS products (
          id VARCHAR(191) PRIMARY KEY,
          name VARCHAR(255) NOT NULL,
          subtitle VARCHAR(255),
          category VARCHAR(100) NOT NULL,
          price DOUBLE NOT NULL,
          original_price DOUBLE NOT NULL,
          discount_percent INT NOT NULL,
          rating DOUBLE DEFAULT 4.8,
          reviews_count INT DEFAULT 100,
          is_bestseller TINYINT DEFAULT 0,
          is_new TINYINT DEFAULT 0,
          description TEXT,
          sizes TEXT,
          default_size VARCHAR(100),
          purity VARCHAR(255),
          images TEXT,
          stock_quantity INT DEFAULT 50,
          weight_kg DOUBLE DEFAULT 0.15,
          length_cm DOUBLE DEFAULT 12,
          breadth_cm DOUBLE DEFAULT 10,
          height_cm DOUBLE DEFAULT 5
        );
      `);

      await mysqlPool.query(`
        CREATE TABLE IF NOT EXISTS orders (
          id VARCHAR(191) PRIMARY KEY,
          customer_name VARCHAR(255) NOT NULL,
          customer_email VARCHAR(255) NOT NULL,
          customer_phone VARCHAR(100),
          delivery_address TEXT NOT NULL,
          items TEXT NOT NULL,
          subtotal DOUBLE NOT NULL,
          discount DOUBLE NOT NULL,
          shipping DOUBLE NOT NULL,
          total DOUBLE NOT NULL,
          payment_method VARCHAR(100) NOT NULL,
          status VARCHAR(100) DEFAULT 'Confirmed',
          order_source VARCHAR(50) DEFAULT 'website',
          shiprocket_order_id VARCHAR(100),
          shiprocket_shipment_id VARCHAR(100),
          shiprocket_awb VARCHAR(100),
          shiprocket_courier VARCHAR(191),
          payment_status VARCHAR(50) DEFAULT 'Pending',
          razorpay_order_id VARCHAR(100),
          razorpay_payment_id VARCHAR(100),
          razorpay_signature VARCHAR(255),
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
      `);

      await mysqlPool.query(`
        CREATE TABLE IF NOT EXISTS store_settings (
          \`key\` VARCHAR(191) PRIMARY KEY,
          value TEXT NOT NULL
        );
      `);

      await mysqlPool.query(`
        CREATE TABLE IF NOT EXISTS coupons (
          id VARCHAR(191) PRIMARY KEY,
          code VARCHAR(100) NOT NULL UNIQUE,
          discount_type VARCHAR(50) NOT NULL DEFAULT 'flat',
          discount_value DOUBLE NOT NULL,
          min_order DOUBLE DEFAULT 0,
          is_active TINYINT DEFAULT 1,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
      `);

      await mysqlPool.query(`
        CREATE TABLE IF NOT EXISTS media_files (
          id VARCHAR(191) PRIMARY KEY,
          filename VARCHAR(255) NOT NULL,
          mimetype VARCHAR(100) NOT NULL,
          data LONGBLOB NOT NULL,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
      `);

      await mysqlPool.query(`
        CREATE TABLE IF NOT EXISTS users (
          id VARCHAR(191) PRIMARY KEY,
          name VARCHAR(255),
          email VARCHAR(255) NOT NULL UNIQUE,
          phone VARCHAR(100),
          password_hash VARCHAR(255) NOT NULL,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
      `);

      await mysqlPool.query(`
        CREATE TABLE IF NOT EXISTS password_resets (
          id VARCHAR(191) PRIMARY KEY,
          user_id VARCHAR(191) NOT NULL,
          email VARCHAR(255) NOT NULL,
          code_hash VARCHAR(255) NOT NULL,
          expires_at VARCHAR(64) NOT NULL,
          used TINYINT DEFAULT 0,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
      `);

      await mysqlPool.query(`
        CREATE TABLE IF NOT EXISTS reviews (
          id VARCHAR(191) PRIMARY KEY,
          user_id VARCHAR(191),
          customer_name VARCHAR(255) NOT NULL,
          customer_email VARCHAR(255),
          location VARCHAR(150),
          rating INT NOT NULL DEFAULT 5,
          title VARCHAR(255),
          comment TEXT NOT NULL,
          is_verified TINYINT DEFAULT 1,
          is_approved TINYINT DEFAULT 1,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
      `);

      await mysqlPool.query(`
        CREATE TABLE IF NOT EXISTS admins (
          id VARCHAR(191) PRIMARY KEY,
          name VARCHAR(255) NOT NULL DEFAULT 'SMOL Admin',
          email VARCHAR(255) NOT NULL UNIQUE,
          password_hash VARCHAR(255) NOT NULL,
          role VARCHAR(50) NOT NULL DEFAULT 'admin',
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
      `);

      await mysqlPool.query(`
        CREATE TABLE IF NOT EXISTS razorpay_intents (
          razorpay_order_id VARCHAR(191) PRIMARY KEY,
          expected_amount_paise INT NOT NULL,
          used TINYINT DEFAULT 0,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
      `);

      // Safe migrations for existing MySQL tables
      const mysqlMigrations = [
        "ALTER TABLE products ADD COLUMN weight_kg DOUBLE DEFAULT 0.15",
        "ALTER TABLE products ADD COLUMN length_cm DOUBLE DEFAULT 12",
        "ALTER TABLE products ADD COLUMN breadth_cm DOUBLE DEFAULT 10",
        "ALTER TABLE products ADD COLUMN height_cm DOUBLE DEFAULT 5",
        "ALTER TABLE orders ADD COLUMN order_source VARCHAR(50) DEFAULT 'website'",
        "ALTER TABLE orders ADD COLUMN shiprocket_order_id VARCHAR(100)",
        "ALTER TABLE orders ADD COLUMN shiprocket_shipment_id VARCHAR(100)",
        "ALTER TABLE orders ADD COLUMN shiprocket_awb VARCHAR(100)",
        "ALTER TABLE orders ADD COLUMN shiprocket_courier VARCHAR(191)",
        "ALTER TABLE orders ADD COLUMN payment_status VARCHAR(50) DEFAULT 'Pending'",
        "ALTER TABLE orders ADD COLUMN razorpay_order_id VARCHAR(100)",
        "ALTER TABLE orders ADD COLUMN razorpay_payment_id VARCHAR(100)",
        "ALTER TABLE orders ADD COLUMN razorpay_signature VARCHAR(255)",
        "ALTER TABLE password_resets ADD COLUMN attempts INT DEFAULT 0",
        "CREATE UNIQUE INDEX idx_orders_razorpay_payment_id ON orders (razorpay_payment_id)",
        "ALTER TABLE media_files MODIFY COLUMN data LONGBLOB NOT NULL",
        "ALTER TABLE coupons ADD COLUMN expires_at DATETIME NULL",
        "ALTER TABLE coupons ADD COLUMN max_uses INT NULL",
        "ALTER TABLE coupons ADD COLUMN used_count INT DEFAULT 0",
        "ALTER TABLE coupons ADD COLUMN is_hidden TINYINT DEFAULT 0",
        "ALTER TABLE orders ADD COLUMN stock_deducted TINYINT DEFAULT 1",
        "ALTER TABLE orders ADD COLUMN user_id VARCHAR(191)",
        "ALTER TABLE razorpay_intents ADD COLUMN breakdown LONGTEXT",
        "ALTER TABLE razorpay_intents ADD COLUMN user_id VARCHAR(191)",
        "ALTER TABLE razorpay_intents ADD COLUMN reserved TINYINT DEFAULT 0",
        "ALTER TABLE razorpay_intents ADD COLUMN expires_at VARCHAR(40)",
        `CREATE TABLE IF NOT EXISTS admin_logs (
          id VARCHAR(191) PRIMARY KEY,
          admin_id VARCHAR(191),
          admin_email VARCHAR(191),
          action VARCHAR(100) NOT NULL,
          target VARCHAR(191),
          details TEXT,
          ip VARCHAR(100),
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )`,
      ];
      for (const sql of mysqlMigrations) {
        try {
          await mysqlPool.query(sql);
        } catch (err) {
          if (err.code !== 'ER_DUP_FIELDNAME' && err.code !== 'ER_DUP_KEYNAME') {
            console.warn('MySQL migration note:', err.message);
          }
        }
      }

      console.log(`Connected to Hostinger MySQL database: ${process.env.DB_NAME}`);
    }
  } else {
    if (!sqliteDb) {
      const { default: Database } = await import('better-sqlite3');
      const dbPath = process.env.SQLITE_PATH || path.join(__dirname, '..', 'smol_database.db');
      sqliteDb = new Database(dbPath);
      sqliteDb.pragma('journal_mode = WAL');

      sqliteDb.exec(`
        CREATE TABLE IF NOT EXISTS banners (
          id TEXT PRIMARY KEY,
          type TEXT NOT NULL,
          title TEXT NOT NULL,
          subtitle TEXT,
          cta TEXT,
          image TEXT NOT NULL,
          target_category TEXT,
          badge TEXT,
          sort_order INTEGER DEFAULT 0,
          is_active INTEGER DEFAULT 1
        );

        CREATE TABLE IF NOT EXISTS categories (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          tagline TEXT,
          description TEXT,
          image TEXT NOT NULL,
          item_count INTEGER DEFAULT 0
        );

        CREATE TABLE IF NOT EXISTS products (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          subtitle TEXT,
          category TEXT NOT NULL,
          price REAL NOT NULL,
          original_price REAL NOT NULL,
          discount_percent INTEGER NOT NULL,
          rating REAL DEFAULT 4.8,
          reviews_count INTEGER DEFAULT 100,
          is_bestseller INTEGER DEFAULT 0,
          is_new INTEGER DEFAULT 0,
          description TEXT,
          sizes TEXT,
          default_size TEXT,
          purity TEXT,
          images TEXT,
          stock_quantity INTEGER DEFAULT 50,
          weight_kg REAL DEFAULT 0.15,
          length_cm REAL DEFAULT 12,
          breadth_cm REAL DEFAULT 10,
          height_cm REAL DEFAULT 5
        );

        CREATE TABLE IF NOT EXISTS orders (
          id TEXT PRIMARY KEY,
          customer_name TEXT NOT NULL,
          customer_email TEXT NOT NULL,
          customer_phone TEXT,
          delivery_address TEXT NOT NULL,
          items TEXT NOT NULL,
          subtotal REAL NOT NULL,
          discount REAL NOT NULL,
          shipping REAL NOT NULL,
          total REAL NOT NULL,
          payment_method TEXT NOT NULL,
          status TEXT DEFAULT 'Confirmed',
          order_source TEXT DEFAULT 'website',
          shiprocket_order_id TEXT,
          shiprocket_shipment_id TEXT,
          shiprocket_awb TEXT,
          shiprocket_courier TEXT,
          payment_status TEXT DEFAULT 'Pending',
          razorpay_order_id TEXT,
          razorpay_payment_id TEXT,
          razorpay_signature TEXT,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS store_settings (
          \`key\` TEXT PRIMARY KEY,
          value TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS coupons (
          id TEXT PRIMARY KEY,
          code TEXT NOT NULL UNIQUE,
          discount_type TEXT NOT NULL DEFAULT 'flat',
          discount_value REAL NOT NULL,
          min_order REAL DEFAULT 0,
          is_active INTEGER DEFAULT 1,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS media_files (
          id TEXT PRIMARY KEY,
          filename TEXT NOT NULL,
          mimetype TEXT NOT NULL,
          data BLOB NOT NULL,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS users (
          id TEXT PRIMARY KEY,
          name TEXT,
          email TEXT NOT NULL UNIQUE,
          phone TEXT,
          password_hash TEXT NOT NULL,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS password_resets (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL,
          email TEXT NOT NULL,
          code_hash TEXT NOT NULL,
          expires_at TEXT NOT NULL,
          used INTEGER DEFAULT 0,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS reviews (
          id TEXT PRIMARY KEY,
          user_id TEXT,
          customer_name TEXT NOT NULL,
          customer_email TEXT,
          location TEXT,
          rating INTEGER NOT NULL DEFAULT 5,
          title TEXT,
          comment TEXT NOT NULL,
          is_verified INTEGER DEFAULT 1,
          is_approved INTEGER DEFAULT 1,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS admins (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL DEFAULT 'SMOL Admin',
          email TEXT NOT NULL UNIQUE,
          password_hash TEXT NOT NULL,
          role TEXT NOT NULL DEFAULT 'admin',
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS razorpay_intents (
          razorpay_order_id TEXT PRIMARY KEY,
          expected_amount_paise INTEGER NOT NULL,
          used INTEGER DEFAULT 0,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
      `);

      // Safe migrations for existing SQLite tables
      const sqliteMigrations = [
        "ALTER TABLE products ADD COLUMN weight_kg REAL DEFAULT 0.15",
        "ALTER TABLE products ADD COLUMN length_cm REAL DEFAULT 12",
        "ALTER TABLE products ADD COLUMN breadth_cm REAL DEFAULT 10",
        "ALTER TABLE products ADD COLUMN height_cm REAL DEFAULT 5",
        "ALTER TABLE orders ADD COLUMN order_source TEXT DEFAULT 'website'",
        "ALTER TABLE orders ADD COLUMN shiprocket_order_id TEXT",
        "ALTER TABLE orders ADD COLUMN shiprocket_shipment_id TEXT",
        "ALTER TABLE orders ADD COLUMN shiprocket_awb TEXT",
        "ALTER TABLE orders ADD COLUMN shiprocket_courier TEXT",
        "ALTER TABLE orders ADD COLUMN payment_status TEXT DEFAULT 'Pending'",
        "ALTER TABLE orders ADD COLUMN razorpay_order_id TEXT",
        "ALTER TABLE orders ADD COLUMN razorpay_payment_id TEXT",
        "ALTER TABLE orders ADD COLUMN razorpay_signature TEXT",
        "ALTER TABLE password_resets ADD COLUMN attempts INTEGER DEFAULT 0",
        "CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_razorpay_payment_id ON orders (razorpay_payment_id)",
        "ALTER TABLE coupons ADD COLUMN expires_at DATETIME",
        "ALTER TABLE coupons ADD COLUMN max_uses INTEGER",
        "ALTER TABLE coupons ADD COLUMN used_count INTEGER DEFAULT 0",
        "ALTER TABLE coupons ADD COLUMN is_hidden INTEGER DEFAULT 0",
        "ALTER TABLE orders ADD COLUMN stock_deducted INTEGER DEFAULT 1",
        "ALTER TABLE orders ADD COLUMN user_id TEXT",
        "ALTER TABLE razorpay_intents ADD COLUMN breakdown TEXT",
        "ALTER TABLE razorpay_intents ADD COLUMN user_id TEXT",
        "ALTER TABLE razorpay_intents ADD COLUMN reserved INTEGER DEFAULT 0",
        "ALTER TABLE razorpay_intents ADD COLUMN expires_at TEXT",
        `CREATE TABLE IF NOT EXISTS admin_logs (
          id TEXT PRIMARY KEY,
          admin_id TEXT,
          admin_email TEXT,
          action TEXT NOT NULL,
          target TEXT,
          details TEXT,
          ip TEXT,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )`,
      ];
      for (const sql of sqliteMigrations) {
        try {
          sqliteDb.exec(sql);
        } catch {
          // Column already exists
        }
      }

      console.log('Connected to local SQLite database: smol_database.db');
    }
  }
}

const cleanParams = (params = []) => params.map((p) => (p === undefined ? null : p));

export async function query(sql, params = []) {
  await initDatabase();
  const safe = cleanParams(params);
  if (useMySQL) {
    const [rows] = await mysqlPool.execute(sql, safe);
    return rows;
  }
  return sqliteDb.prepare(sql).all(...safe);
}

export async function get(sql, params = []) {
  await initDatabase();
  const safe = cleanParams(params);
  if (useMySQL) {
    const [rows] = await mysqlPool.execute(sql, safe);
    return rows[0] || null;
  }
  return sqliteDb.prepare(sql).get(...safe) || null;
}

export async function run(sql, params = []) {
  await initDatabase();
  const safe = cleanParams(params);
  if (useMySQL) {
    const [result] = await mysqlPool.execute(sql, safe);
    return result;
  }
  return sqliteDb.prepare(sql).run(...safe);
}

export async function seedDatabaseIfEmpty() {
  await initDatabase();
  const countRow = await get('SELECT COUNT(*) as count FROM products');
  const productCount = Number(countRow?.count || 0);

  if (productCount === 0) {
    console.log('Seeding database with initial SMOL jewellery catalogue...');

    const categories = [
      { id: 'rings', name: 'Rings', tagline: 'Solitaires & Minimal Bands', description: 'From everyday minimal rings to statement pieces, find your perfect match.', image: '/assets/products/classic-solitaire.jpg', item_count: 48 },
      { id: 'earrings', name: 'Earrings', tagline: 'Drops & Luminous Studs', description: 'Lustrous studs, hoops, and cascading drops for any occasion.', image: '/assets/products/floral-drop.jpg', item_count: 36 },
      { id: 'necklaces', name: 'Necklaces', tagline: 'Pendants & Delicate Chains', description: 'Fine chains crafted to catch light and elevate your everyday look.', image: '/assets/products/minimal-necklace.jpg', item_count: 28 },
      { id: 'bracelets', name: 'Bracelets', tagline: 'Fine Link & Wrist Statements', description: 'Slender gold chains and delicate wrist statements.', image: '/assets/products/twist-bracelet.jpg', item_count: 22 },
      { id: 'bangles', name: 'Bangles', tagline: 'Stackable Luxury Cuffs', description: 'Timeless circular silhouettes with contemporary polish.', image: '/assets/products/sleek-bangle.jpg', item_count: 19 },
      { id: 'collections', name: 'Collections', tagline: 'Curated Heritage Edits', description: 'Signature designer sets inspired by heritage and modern luxury.', image: '/assets/products/ad-heritage.jpg', item_count: 52 },
    ];

    for (const c of categories) {
      await run(
        'INSERT INTO categories (id, name, tagline, description, image, item_count) VALUES (?, ?, ?, ?, ?, ?)',
        [c.id, c.name, c.tagline, c.description, c.image, c.item_count]
      );
    }

    const products = [
      {
        id: 'classic-solitaire-ring',
        name: 'Classic Solitaire Ring',
        subtitle: 'Everyday Fine Jewellery',
        category: 'rings',
        price: 1490,
        original_price: 1990,
        discount_percent: 25,
        rating: 4.8,
        reviews_count: 326,
        is_bestseller: 1,
        is_new: 0,
        description: 'A timeless solitaire ring with a brilliant finish, perfect for everyday elegance and special occasions. Crafted with precision 18K vermeil on solid sterling silver with conflict-free brilliant stones.',
        sizes: JSON.stringify([6, 7, 8, 9, 10]),
        default_size: '8',
        purity: '18K Yellow Gold Polish / 925 Silver',
        images: JSON.stringify(['/assets/products/classic-solitaire.jpg', '/assets/products/infinity-gold.jpg', '/assets/products/ad-solitaires.jpg']),
        stock_quantity: 45,
      },
      {
        id: 'infinity-gold-ring',
        name: 'Infinity Gold Ring',
        subtitle: 'Symbol of Endless Bond',
        category: 'rings',
        price: 1390,
        original_price: 1790,
        discount_percent: 22,
        rating: 4.7,
        reviews_count: 194,
        is_bestseller: 1,
        is_new: 1,
        description: 'An iconic infinity loop ring symbolising eternal devotion and seamless flow. High polish mirror finish with rounded comfort-fit band.',
        sizes: JSON.stringify([6, 7, 8, 9, 10]),
        default_size: '7',
        purity: '18K Gold Vermeil',
        images: JSON.stringify(['/assets/products/infinity-gold.jpg', '/assets/products/classic-solitaire.jpg']),
        stock_quantity: 32,
      },
      {
        id: 'twist-minimal-ring',
        name: 'Twist Minimal Ring',
        subtitle: 'Contemporary Wave',
        category: 'rings',
        price: 1290,
        original_price: 1690,
        discount_percent: 24,
        rating: 4.6,
        reviews_count: 142,
        is_bestseller: 0,
        is_new: 1,
        description: 'A minimal twisted band providing gentle architectural curves. Gorgeous when stacked or worn solo as an everyday signature.',
        sizes: JSON.stringify([6, 7, 8, 9, 10]),
        default_size: '8',
        purity: '18K Yellow Gold Vermeil',
        images: JSON.stringify(['/assets/products/twist-minimal.jpg', '/assets/products/classic-solitaire.jpg']),
        stock_quantity: 28,
      },
      {
        id: 'pearl-accent-ring',
        name: 'Pearl Accent Ring',
        subtitle: 'Lustrous Freshwater Accent',
        category: 'rings',
        price: 1490,
        original_price: 1990,
        discount_percent: 25,
        rating: 4.9,
        reviews_count: 210,
        is_bestseller: 1,
        is_new: 1,
        description: 'Featuring a handpicked button freshwater pearl nested beside a subtle shimmering accent. Understated luxury at its finest.',
        sizes: JSON.stringify([6, 7, 8, 9]),
        default_size: '7',
        purity: 'Freshwater Pearl + 18K Gold',
        images: JSON.stringify(['/assets/products/pearl-accent.jpg', '/assets/products/classic-solitaire.jpg']),
        stock_quantity: 18,
      },
      {
        id: 'floral-drop-earrings',
        name: 'Floral Drop Earrings',
        subtitle: 'Delicate Botanical Motifs',
        category: 'earrings',
        price: 1990,
        original_price: 2490,
        discount_percent: 20,
        rating: 4.9,
        reviews_count: 284,
        is_bestseller: 1,
        is_new: 0,
        description: 'Charming flower blossoms linked to a gentle drop pendant. Designed to sparkle gracefully with your every movement.',
        sizes: JSON.stringify([]),
        default_size: null,
        purity: '18K Gold Polish with CZ Crystals',
        images: JSON.stringify(['/assets/products/floral-drop.jpg', '/assets/products/minimal-necklace.jpg']),
        stock_quantity: 40,
      },
      {
        id: 'minimal-gold-necklace',
        name: 'Minimal Gold Necklace',
        subtitle: 'Classic Everyday Pendant',
        category: 'necklaces',
        price: 2490,
        original_price: 3290,
        discount_percent: 24,
        rating: 4.8,
        reviews_count: 167,
        is_bestseller: 1,
        is_new: 0,
        description: 'A feather-light golden chain featuring a bezel-set brilliant crystal solitaire. Sits comfortably along the collarbone with 2-inch extension.',
        sizes: JSON.stringify(['16 inch', '18 inch']),
        default_size: '16 inch',
        purity: '18K Yellow Gold Vermeil',
        images: JSON.stringify(['/assets/products/minimal-necklace.jpg', '/assets/products/floral-drop.jpg']),
        stock_quantity: 25,
      },
      {
        id: 'twist-bracelet',
        name: 'Twist Bracelet',
        subtitle: 'Intertwined Golden Links',
        category: 'bracelets',
        price: 1890,
        original_price: 2390,
        discount_percent: 21,
        rating: 4.7,
        reviews_count: 95,
        is_bestseller: 0,
        is_new: 1,
        description: 'Harmoniously woven links that capture and refract warm ambient light. Lobster clasp with safety catch.',
        sizes: JSON.stringify(['Small (6.5")', 'Medium (7")', 'Large (7.5")']),
        default_size: 'Medium (7")',
        purity: '18K Gold Plated Brass',
        images: JSON.stringify(['/assets/products/twist-bracelet.jpg', '/assets/products/sleek-bangle.jpg']),
        stock_quantity: 20,
      },
      {
        id: 'sleek-engraved-bangle',
        name: 'Sleek Engraved Bangle',
        subtitle: 'Minimalist Oval Cuff',
        category: 'bangles',
        price: 2890,
        original_price: 3690,
        discount_percent: 22,
        rating: 4.9,
        reviews_count: 112,
        is_bestseller: 1,
        is_new: 1,
        description: 'Sleek oval bangle featuring delicate micro-etched Roman numerals along the contour. Hinged clasp with magnetic lock.',
        sizes: JSON.stringify(['2.4', '2.6', '2.8']),
        default_size: '2.6',
        purity: '18K Hallmarked Gold Vermeil',
        images: JSON.stringify(['/assets/products/sleek-bangle.jpg', '/assets/products/twist-bracelet.jpg']),
        stock_quantity: 15,
      },
    ];

    for (const p of products) {
      await run(
        `INSERT INTO products (id, name, subtitle, category, price, original_price, discount_percent, rating, reviews_count, is_bestseller, is_new, description, sizes, default_size, purity, images, stock_quantity)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          p.id, p.name, p.subtitle, p.category, p.price, p.original_price,
          p.discount_percent, p.rating, p.reviews_count, p.is_bestseller,
          p.is_new, p.description, p.sizes, p.default_size, p.purity,
          p.images, p.stock_quantity,
        ]
      );
    }

    const banners = [
      { id: 'hero-1', type: 'hero', title: 'Everyday Gold, Made to Stay.', subtitle: 'Elegant jewellery for your everyday moments.', cta: 'Shop the Collection', image: '/assets/homepage-hero-banner.mp4', target_category: 'rings', badge: 'Fine Jewellery', sort_order: 1, is_active: 1 },
      { id: 'hero-2', type: 'hero', title: 'The Solitaire Edition.', subtitle: 'Brilliant stones crafted with 18K gold luster.', cta: 'Explore Solitaires', image: 'https://images.unsplash.com/photo-1515562141207-7a88fb7ce338?auto=format&fit=crop&w=1200&q=85', target_category: 'rings', badge: 'Solitaire Edition', sort_order: 2, is_active: 1 },
      { id: 'hero-3', type: 'hero', title: 'Timeless Heritage Edits.', subtitle: 'Modern bridal and signature festive jewellery.', cta: 'View Collections', image: 'https://images.unsplash.com/photo-1599643478518-a784e5dc4c8f?auto=format&fit=crop&w=1200&q=85', target_category: 'collections', badge: 'Festive & Bridal', sort_order: 3, is_active: 1 },
      { id: 'banner-new-arrivals', type: 'new_arrivals', title: 'New Arrivals', subtitle: 'Fresh geometric cuts and luminous solitaires designed to be worn on repeat.', cta: 'Explore Now', image: '/assets/products/banner-new-arrivals.jpg', target_category: 'rings', badge: 'Just Dropped', sort_order: 1, is_active: 1 },
      { id: 'banner-timeless', type: 'timeless', title: 'Timeless Gold Brilliance', subtitle: 'Classic craftsmanship re-imagined for effortless everyday grace.', cta: 'Explore Edit', image: '/assets/banners/timeless-banner-clean.jpg', target_category: 'collections', badge: 'Signature Collection', sort_order: 1, is_active: 1 },
      { id: 'spotlight-1', type: 'spotlight', title: 'Solitaire Vault', subtitle: 'Conflict-Free Sparkle', cta: 'Shop Now', image: '/assets/products/ad-solitaires.jpg', target_category: 'rings', badge: null, sort_order: 1, is_active: 1 },
      { id: 'spotlight-2', type: 'spotlight', title: 'Everyday 18K Gold', subtitle: 'Designed to Stay', cta: 'Shop Now', image: '/assets/products/ad-everyday.jpg', target_category: 'earrings', badge: null, sort_order: 2, is_active: 1 },
      { id: 'spotlight-3', type: 'spotlight', title: 'Royal Heritage', subtitle: 'Curated Bridal Edits', cta: 'Shop Now', image: '/assets/products/ad-heritage.jpg', target_category: 'collections', badge: null, sort_order: 3, is_active: 1 },
      { id: 'spotlight-4', type: 'spotlight', title: 'Velvet Gifting', subtitle: 'Signature Packaging', cta: 'Shop Now', image: '/assets/products/ad-gifting.jpg', target_category: 'necklaces', badge: null, sort_order: 4, is_active: 1 },
    ];

    for (const b of banners) {
      await run(
        'INSERT INTO banners (id, type, title, subtitle, cta, image, target_category, badge, sort_order, is_active) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [b.id, b.type, b.title, b.subtitle, b.cta, b.image, b.target_category, b.badge, b.sort_order, b.is_active]
      );
    }

    const defaultSettings = [
      ['free_shipping_threshold', '1000'],
      ['store_name', 'SMOL — Beauty Beyond Trends'],
      ['support_phone', '+91 96035 63863'],
      ['support_email', 'bhargavishetty2406@gmail.com'],
      ['store_address', 'Shathavahana Nagar, Road No. 4, Plot No. 76, H.No. 3-2-103, LB Nagar, Hyderabad, Telangana – 500074'],
      ['heading_spotlights_title', 'SMOL Designs'],
      ['heading_spotlights_eyebrow', 'A companion for every occasion'],
    ];

    for (const [k, v] of defaultSettings) {
      await run('REPLACE INTO store_settings (`key`, value) VALUES (?, ?)', [k, v]);
    }

    const twoDaysAgo = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString().slice(0, 19).replace('T', ' ');

    await run(
      `INSERT INTO orders (id, customer_name, customer_email, customer_phone, delivery_address, items, subtotal, discount, shipping, total, payment_method, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        'SMOL-8842',
        'Sri Latha',
        'srilatha@email.com',
        '+91 98765 43210',
        JSON.stringify({ type: 'Home', line1: 'Plot 45, HMT Colony, Miyapur', city: 'Hyderabad', pincode: '500049', state: 'Telangana' }),
        JSON.stringify([
          { id: 'classic-solitaire-ring', name: 'Classic Solitaire Ring', size: 8, quantity: 1, price: 1490 },
          { id: 'floral-drop-earrings', name: 'Floral Drop Earrings', size: null, quantity: 1, price: 1990 },
        ]),
        3480, 600, 0, 2880, 'UPI / GPay', 'Delivered', twoDaysAgo,
      ]
    );

    await run(
      `INSERT INTO orders (id, customer_name, customer_email, customer_phone, delivery_address, items, subtotal, discount, shipping, total, payment_method, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        'SMOL-9104',
        'Ananya Sharma',
        'ananya.s@gmail.com',
        '+91 91234 56789',
        JSON.stringify({ type: 'Home', line1: 'Flat 204, Green Meadows', city: 'Bengaluru', pincode: '560034', state: 'Karnataka' }),
        JSON.stringify([
          { id: 'minimal-gold-necklace', name: 'Minimal Gold Necklace', size: '16 inch', quantity: 1, price: 2490 },
        ]),
        2490, 0, 0, 2490, 'Credit Card', 'Processing', twoDaysAgo,
      ]
    );

    console.log('Database successfully seeded with authentic jewellery data!');
  }

  // Ensure new banner slots exist even on already-seeded databases
  const extraBanners = [
    ['banner-new-arrivals-2', 'new_arrivals', 'Earrings', '', 'Shop Now', '/assets/products/floral-drop.jpg', 'earrings', '', 2, 1],
    ['banner-new-arrivals-3', 'new_arrivals', 'Bangles', '', 'Shop Now', '/assets/products/sleek-bangle.jpg', 'bangles', '', 3, 1],
    ['banner-inner-circle', 'inner_circle', '10% off your first piece', 'Early access to new drops — including our signature solitaires and everyday 18K gold edits.', 'Shop Now', '/assets/products/minimal-necklace.jpg', 'rings', 'The Inner Circle', 1, 1],
    ['banner-category-header', 'category_banner', 'Curated Fine Jewellery', 'Handcrafted 18K gold & solitaire designs.', 'Shop Now', '/assets/banner-timeless-retina.jpg', 'rings', 'The Collection', 1, 1],
  ];

  for (const b of extraBanners) {
    const existing = await get('SELECT id FROM banners WHERE id = ?', [b[0]]);
    if (!existing) {
      await run(
        'INSERT INTO banners (id, type, title, subtitle, cta, image, target_category, badge, sort_order, is_active) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        b
      );
    }
  }

  // Seed default "Our Favorite Designs" carousel slides only when none exist yet
  const favCountRow = await get("SELECT COUNT(*) as cnt FROM banners WHERE type = 'favorite_designs'");
  if (!favCountRow || Number(favCountRow.cnt) === 0) {
    const defaultFavoriteBanners = [
      ['favorite-1', 'favorite_designs', 'Classic Solitaire Ring', '18K Yellow Gold Polish / 925 Silver', 'Shop Now', '/assets/products/classic-solitaire.jpg', 'product:classic-solitaire-ring', 'SMOL', 1, 1],
      ['favorite-2', 'favorite_designs', 'Infinity Gold Ring', 'Handcrafted everyday sparkle', 'Shop Now', '/assets/products/infinity-gold.jpg', 'product:infinity-gold-ring', 'SMOL', 2, 1],
      ['favorite-3', 'favorite_designs', 'Pearl Accent Ring', 'Lustrous freshwater accent', 'Shop Now', '/assets/products/pearl-accent.jpg', 'product:pearl-accent-ring', 'SMOL', 3, 1],
      ['favorite-4', 'favorite_designs', 'Floral Drop Earrings', 'Delicate botanical motifs', 'Shop Now', '/assets/products/floral-drop.jpg', 'product:floral-drop-earrings', 'SMOL', 4, 1],
      ['favorite-5', 'favorite_designs', 'Minimal Gold Necklace', 'Classic everyday pendant', 'Shop Now', '/assets/products/minimal-necklace.jpg', 'product:minimal-gold-necklace', 'SMOL', 5, 1],
      ['favorite-6', 'favorite_designs', 'Sleek Engraved Bangle', 'Minimalist oval cuff', 'Shop Now', '/assets/products/sleek-bangle.jpg', 'product:sleek-engraved-bangle', 'SMOL', 6, 1],
    ];
    for (const b of defaultFavoriteBanners) {
      const existing = await get('SELECT id FROM banners WHERE id = ?', [b[0]]);
      if (!existing) {
        await run(
          'INSERT INTO banners (id, type, title, subtitle, cta, image, target_category, badge, sort_order, is_active) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
          b
        );
      }
    }
  }

  // Upgrade legacy burgundy timeless banner images to the clean warm-beige banner
  await run(
    `UPDATE banners
     SET image = '/assets/banners/timeless-banner-clean.jpg'
     WHERE type = 'timeless'
       AND (image IN ('/assets/banner-timeless-retina.jpg', '/assets/timeless-collections-banner.jpg') OR image IS NULL OR image = '')`
  );

  // Ensure all dynamic site headings, trust bar, footer, and splash settings exist
  const ensureSettings = [
    ['splash_enabled', '1'],
    ['splash_video', '/assets/splash-screen.mp4'],
    ['splash_duration', '4000'],
    ['heading_categories_eyebrow', 'The Collections'],
    ['heading_categories_title', 'Curated *Categories*'],
    ['heading_categories_cta', 'View All'],
    ['heading_new_arrivals_eyebrow', 'Just Dropped'],
    ['heading_new_arrivals_title', 'New *Arrivals*'],
    ['heading_new_arrivals_cta', 'See All'],
    ['heading_latest_pieces_eyebrow', 'Fresh Drops'],
    ['heading_latest_pieces_title', 'Latest *Pieces*'],
    ['heading_latest_pieces_cta', 'Shop All'],
    ['heading_bestsellers_eyebrow', 'The Bestsellers'],
    ['heading_bestsellers_title', 'Pieces you’ll *never take off*'],
    ['heading_bestsellers_cta', 'Shop All'],
    ['heading_spotlights_eyebrow', 'Curated Edits'],
    ['heading_spotlights_title', 'Featured *Spotlights*'],
    ['heading_favorites_title', 'Our Favorite Designs'],
    ['heading_favorites_subtitle', 'Trendsetting jewellery suited for every occasion'],
    ['heading_reviews_eyebrow', 'LOVED BY OUR COMMUNITY'],
    ['heading_reviews_title', 'Words from *SMOL Girls*'],
    ['promise_eyebrow', 'WHAT WE STAND FOR'],
    ['promise_title', 'The SMOL promise'],
    ['promise_1_step', '01 — 316L STAINLESS STEEL'],
    ['promise_1_title', 'Quality in every little detail.'],
    ['promise_1_body', 'Thoughtfully selected 316L stainless-steel jewellery, made for everyday wear.'],
    ['promise_2_step', '02 — ANTI-TARNISH'],
    ['promise_2_title', 'Beauty that stays.'],
    ['promise_2_body', 'Made to retain its beautiful finish, so you can keep reaching for your favourite pieces.'],
    ['promise_3_step', '03 — WATERPROOF & EVERYDAY READY'],
    ['promise_3_title', 'Made for your every day.'],
    ['promise_3_body', 'From morning routines to evening plans, jewellery that fits effortlessly into your lifestyle.'],
    ['story_eyebrow', 'OUR STORY'],
    ['story_title', 'The Story of *SMOL*'],
    ['story_1_label', '01 — WHAT IS SMOL?'],
    ['story_1_heading', 'A LITTLE MORE THAN JUST JEWELLERY.'],
    ['story_1_body', "SMOL is for the girls who love the little details. The ones who believe a simple piece of jewellery can make an ordinary day feel special.\n\nWe bring together everyday style, thoughtful choices and pieces you'll love wearing again and again."],
    ['story_2_label', '02 — WHY WE STARTED'],
    ['story_2_heading', 'BECAUSE WE BELIEVED THERE COULD BE BETTER.'],
    ['story_2_body', "We've all been there. Falling in love with a piece of jewellery, only to think twice about its price or wonder how long it would actually last.\n\nSMOL began with a simple wish: to make finding jewellery you love feel easier, happier and more worthwhile."],
    ['story_2_quote', 'We wanted to change that little experience.'],
    ['story_3_label', '03 — WHAT MAKES US SMOL?'],
    ['story_3_heading', 'LESS COMPROMISE. MORE LOVE.'],
    ['story_3_body', "We believe jewellery should be more than just pretty.\n\nIt's about thoughtful selections, everyday versatility, lasting quality and prices that feel right.\n\nNo unnecessary extravagance. Just beautiful pieces chosen with you in mind."],
    ['story_4_label', '04 — THE GIRL BEHIND THE DREAM'],
    ['story_4_heading', 'STARTED WITH A LITTLE FRUSTRATION. GROWN WITH A LOT OF LOVE.'],
    ['story_4_body', "SMOL began with one girl's wish to find beautiful jewellery without constantly worrying about the price or how long it would last.\n\nWhat started as a personal thought slowly became a dream worth building.\n\nEvery little detail, every choice and every order carries a part of that dream.\n\nThank you for being here and growing with us."],
    ['story_founder_name', 'The Founder, SMOL ♡'],
    ['story_location', 'Hyderabad'],
    ['story_img_1', ''],
    ['story_img_2', ''],
    ['trust_1_title', 'Certified Purity'],
    ['trust_1_sub', '100% Genuine'],
    ['trust_2_title', 'Free Shipping'],
    ['trust_2_sub', 'Above ₹1,000'],
    ['trust_3_title', 'Easy Returns'],
    ['trust_3_sub', '7 Days Hassle-Free'],
    ['trust_4_title', 'Customer Care'],
    ['trust_4_sub', 'Quick & Friendly'],
    ['footer_est', 'Est. 2026'],
    ['footer_quote', 'Minimal pieces, made to be lived in.'],
    ['footer_copyright', '© 2026 SMOL'],
    ['footer_logo', '/assets/smol-logo-main.png'],
  ];

  for (const [k, v] of ensureSettings) {
    const existing = await get('SELECT `key` FROM store_settings WHERE `key` = ?', [k]);
    if (!existing) {
      await run('INSERT INTO store_settings (`key`, value) VALUES (?, ?)', [k, v]);
    }
  }

  // Upgrade legacy splash video setting to the new splash-screen.mp4
  await run(
    `UPDATE store_settings
     SET value = '/assets/splash-screen.mp4'
     WHERE \`key\` = 'splash_video'
       AND (value IN ('/assets/spalshscreen.mp4', '/assets/new spalsh.mp4') OR value IS NULL OR value = '')`
  );

  // Upgrade legacy footer_logo paths to the new EST. 2026 SMOL logo
  await run(
    `UPDATE store_settings
     SET value = '/assets/smol-logo-main.png'
     WHERE \`key\` = 'footer_logo'
       AND (value LIKE '/assets/smol-logo%' OR value IS NULL OR value = '')`
  );

  // Sample reviews were written by the developer, not by customers. Publishing them as real,
  // verified reviews is misleading, so they are no longer created and any already in the
  // database are unpublished. They stay in the admin panel and can be deleted there.
  await run("UPDATE reviews SET is_approved = 0, is_verified = 0 WHERE id LIKE 'rev-seed-%'");

  // Ensure initial admin account exists
  const adminCountRow = await get('SELECT COUNT(*) as count FROM admins');
  if (Number(adminCountRow?.count || 0) === 0) {
    const adminEmail = normalizeEmail(process.env.ADMIN_EMAIL || 'bhargavismol@gmail.com');
    // Never ship a known default password: without ADMIN_PASSWORD a random one is generated
    // and printed once to the server console.
    const envPassword = String(process.env.ADMIN_PASSWORD || '');
    const adminPassword = envPassword.length >= 8 ? envPassword : crypto.randomBytes(12).toString('base64url');
    if (envPassword.length < 8) {
      console.warn(`[SMOL] ADMIN_PASSWORD not set. One-time admin password for ${adminEmail}: ${adminPassword}`);
    }
    await run(
      `INSERT INTO admins (id, name, email, password_hash, role) VALUES (?, ?, ?, ?, 'admin')`,
      ['admin-primary', 'SMOL Store Owner', adminEmail, hashPassword(adminPassword)]
    );
    console.log(`Seeded primary admin account: ${adminEmail}`);
  }

  // Persist a strong server signing secret in DB when AUTH_SECRET env var is omitted
  if (!process.env.AUTH_SECRET || String(process.env.AUTH_SECRET).trim().length < 16) {
    const existingSecretRow = await get(
      "SELECT value FROM store_settings WHERE `key` = '_internal_auth_secret'"
    );
    let dbSecret = existingSecretRow?.value ? String(existingSecretRow.value).trim() : '';
    if (dbSecret.length < 16) {
      dbSecret = crypto.randomBytes(48).toString('hex');
      await run('REPLACE INTO store_settings (`key`, value) VALUES (?, ?)', [
        '_internal_auth_secret',
        dbSecret,
      ]);
    }
    setRuntimeAuthSecret(dbSecret);
  }
}
