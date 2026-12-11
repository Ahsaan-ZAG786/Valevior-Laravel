# VALEVOIR

A UK online shop for heated airers, drying pods, dehumidifiers and moisture control, with an admin dashboard to run it.
Built with Next.js 16, React 19, TypeScript, Prisma and PostgreSQL.

- **Storefront:** served at `/` (a static page in `public/storefront/` that reads the live catalogue from the database).
- **Admin:** `/admin`. Sign in with the owner account you create below.

## What works today

| Area | Status |
|---|---|
| Admin sign-in, sessions, roles (owner / admin / staff), sign-out, brute-force lockout | Done |
| Dashboard: sales, orders by status, low stock, revenue chart, best sellers, date filters | Done |
| Products: create, edit, duplicate, delete, variants, images and video, SEO fields, collections, bulk actions, search and filters | Done |
| Storefront reads products, variants, stock and prices from the database; drafts and archived items stay hidden | Done |
| Checkout creates real orders (stock taken safely, prices checked on the server), UK postcode check | Done |
| Orders: list, filters, CSV export, detail with timeline, paid / fulfilled / tracking / notes, cancel, refund record, invoice printing | Done |
| Inventory: stock levels, adjustments with history, low-stock filters, CSV report | Done |
| Settings: store details, delivery, tax (off until you enter your own rate), payment wording | Done |
| Card payments | **Not connected.** Orders are saved as "unpaid"; you mark them paid. A signed webhook endpoint is ready for a provider adapter. |
| Order emails | **Not connected** (no email service chosen yet) |
| Discount codes, customer pages, analytics reports | Not built |
| Theme editor, page and blog editor, media library page, collection editor | Not built |
| Storefront SEO (real page URLs, sitemap, server-rendered product pages) | Not built. The storefront is one page with `#` links. |

Details: `docs/API.md`, `docs/DEPLOYMENT.md`, `docs/TESTING.md`, and the per-stage notes in `docs/stages/`.

## Run it on your computer

You need Node.js 20.9 or newer and a PostgreSQL database (local, or a free hosted one).

```bash
npm install                      # also generates the Prisma client
cp .env.example .env             # then fill in DATABASE_URL, AUTH_SECRET, ADMIN_SEED_EMAIL, ADMIN_SEED_PASSWORD
npx prisma migrate deploy        # creates the tables
npm run db:seed                  # creates your owner account and the 10 VALEVOIR collections
npm run db:seed-demo             # optional: 12 clearly labelled demo products
npm run dev                      # http://localhost:3000  (shop)   http://localhost:3000/admin  (admin)
```

Then open **Admin > Settings** and set your delivery charge, tax and payment wording before taking orders.
If you already ran `prisma migrate dev --name init` earlier, delete `prisma/migrations/20261204000000_init` before step 3 (you already have your own); the later migrations keep your data.

## Environment variables

See `.env.example` for every variable with comments. Required: `DATABASE_URL`, `AUTH_SECRET`.
Never commit `.env`. Secrets are only read on the server.

## Project layout

```
prisma/            schema.prisma, migrations/, seed.ts, seed-demo.ts, collections.ts
public/storefront/ the shop (index.html)
src/app/admin/     admin pages (overview, products, orders, inventory, settings)
src/app/api/       admin API (/api/admin/*), public shop API (/api/store/*), payment webhook
src/lib/           database, auth, sessions, storage, products and orders logic, settings
src/proxy.ts       blocks /admin and /invoice for signed-out visitors
scripts/           media:cleanup (removes abandoned uploads)
```

## Security in brief

Passwords are hashed with bcrypt; sessions are signed, HttpOnly, SameSite=Lax and Secure in production; every admin API call checks the session and role and rejects cross-site writes; all input is validated on the server; uploads are identified by their content (SVG refused), size-limited and re-encoded; product HTML is sanitised; customer text is escaped; the checkout never trusts prices from the browser; CSV exports neutralise spreadsheet formulas.
Known limits: login and checkout rate limits are kept in memory per server instance (use a shared store if you run several); the dashboard uses UTC days.

## Dependencies and audit

`npm audit` reports no known vulnerabilities at the time of writing. `package.json` pins two sub-dependencies of the Prisma command-line tool (`effect`, `deepmerge-ts`) with `overrides` to patched versions; remove the overrides once Prisma ships its own fix.
"# Valevior-Building" 
