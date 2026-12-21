# SMOL — online jewellery store

Shop website and admin panel for SMOL (smolshop.in).

- **Frontend:** React 19, Vite, Tailwind CSS (`src/`)
- **Backend:** Node.js + Express 5 (`server/`), MySQL in production, SQLite on a local machine
- **Services:** Razorpay (online payments), Shiprocket (shipping), SMTP email (password-reset codes)

## Run it locally

```bash
npm install
npm install better-sqlite3 --no-save   # local database driver, only needed without MySQL
npm run server                          # API on http://localhost:5000
npm run dev                             # shop on http://localhost:5173 (calls the API through Vite)
```

The admin panel is at `/admin`.

## Settings (`.env` in the project root)

| Variable | What it is |
|---|---|
| `AUTH_SECRET` | Long random text (32+ characters) used to sign logins. **Set this in production.** |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | First admin account, created only when there is none. Without `ADMIN_PASSWORD` a random one is printed once in the server log. |
| `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` | MySQL connection. Leave unset to use the local SQLite file. |
| `SQLITE_PATH` | Optional location of the SQLite file (default `smol_database.db`). |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | Razorpay keys. |
| `SHIPROCKET_API_EMAIL`, `SHIPROCKET_API_PASSWORD` | Shiprocket API user. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | Email for password-reset codes. |
| `ALLOWED_ORIGINS` | Extra website addresses allowed to call the API, comma-separated. |

## Order rules

- Customers must be signed in to order.
- On the website, online payments go only through Razorpay. Stock is held for 30 minutes while the
  customer pays, so a paid order can never find its items sold out. If the hold runs out and the
  stock is gone, the paid order is still saved with status **Needs Review** for the owner to restock or refund.
- Cash on Delivery orders are confirmed straight away and take stock.
- A customer's WhatsApp order is saved as **Pending**, holds no stock, and takes stock when the owner
  sets it to Confirmed. Cancelled or Returned orders put the stock back.
- Only the admin can record offline orders.
- Coupons can have an expiry date, a usage limit, and can be secret (not listed on the site).

## Tests, lint, build

```bash
npm test        # starts the API on a throwaway database and checks the order, coupon and account rules
npm run lint
npm run build   # production build into dist/, which `npm start` serves
```

## Deploy

`npm run build`, then `npm start` (serves the API and `dist/`). Back up the MySQL database regularly from your hosting panel.
