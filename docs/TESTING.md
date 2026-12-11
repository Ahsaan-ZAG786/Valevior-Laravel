# Testing report

## Result
The final package was unzipped into an empty folder, installed with `npm ci`, type-checked, built for production (Next.js 16.5.0) and tested. `npm audit` reports 0 known vulnerabilities.

| Suite | Checks | Passed |
|---|---|---|
| Sign-in, sessions, redirects, lockout, security headers, dashboard filters | 26 | 26 |
| Products, variants, images, bulk actions, search and filters, storefront connection | 86 | 86 |
| Checkout, orders, cancel and refund, payment webhook, inventory, settings, invoice | 91 | 91 |
| **Total** | **203** | **203** |

## How it was tested
- A real PostgreSQL engine (PGlite, PostgreSQL compiled to WebAssembly) with this project's own migration files applied in order, including the migration that converts old product statuses.
- The production build (`next build`, `next start`), driven by a real Chromium browser (Playwright). Admin API calls were made from the signed-in browser, as the admin screens do.
- Totals on the dashboard and in the stock log were checked against the database with SQL.

## What the suites cover
- **Access:** signed-out redirects, forged cookies, identical error for wrong password / unknown user / disabled user, 5-attempt lockout, open-redirect attempts, cookie flags, security headers, owner / admin / staff permissions, cross-site write blocking.
- **Products:** create, draft, publish, edit without losing data, duplicate, delete; options and variants; multi-image upload, reorder, featured image, alt text; oversize, fake, corrupt and SVG uploads refused; images shared between products are kept until the last user is deleted; HTML sanitising; duplicate SKU and handle; search, filters, sorting, pagination; bulk actions; inventory updates.
- **Storefront link:** active products appear in the right collection with their images, prices and variants; draft and archived products stay hidden; edits, restocks and unpublishing show up immediately; product names are escaped.
- **Orders:** server-side prices, delivery and tax; stock taken once; the last unit cannot be sold twice; failed baskets roll back; retry-safe checkout; backorders and untracked items; validation (email, UK postcode, quantities, honeypot, rate limit); status changes, paid, fulfilled, tracking, notes, cancel, refund; stock returned exactly once; CSV export (formula-safe); invoice; signed webhook (bad signature, replay, amount mismatch, unknown order).
- **Inventory and settings:** adjustments and history, below-zero and untracked protection, stock always equals the sum of its movement log; settings saved in pence and used by checkout and invoices.
- **Layout:** no sideways scrolling at phone width on the admin pages, the shop home page and checkout.

## Bugs found by this testing and fixed
Demo-seed SKU clash; form checkbox layout; products table clipped on laptops; variant stock lost when adding the first option; webhook mismatch note rolled back; shop header overflowing on phones; checkout grid overflowing on phones; Turbopack tracing warnings for the upload folder; Next.js 14 security advisories (upgraded to Next 16, React 19, zod 4).

## Not tested (be aware)
- A real PostgreSQL server under load. The test database serves one connection at a time, so the "last unit" race was exercised one request after another. The protection is a single atomic database update, which does not depend on timing, but it has not been load-tested.
- The Cloudinary storage driver and any real payment provider (no accounts or network here). Order emails do not exist yet.
- Browsers other than Chromium (Safari, Firefox), accessibility checks with a screen reader, performance and load.
- Upgrading a production database that already holds real data, apart from the product-status conversion test.
- Hosting on Windows.

The test scripts depend on the sandbox they were written in, so they are not included. They can be adapted on request.

## Demo checkout (test cards, no real payments)
1. In `.env` set `DEMO_PAYMENTS="true"` and restart the server.
2. Add a product to the basket, go to Checkout. A "DEMO MODE" card form appears.
3. Pay with `4242 4242 4242 4242`, any future expiry, any 3 digits. The order is saved and marked Paid (test).
   `4000 0000 0000 0002` simulates a declined card (no order created). Real cards are rejected in the browser.
4. Check Admin > Orders: the order shows as Paid, with a "DEMO payment" event. Card number/expiry/CVC are never sent to or stored on the server.
5. Before real sales set `DEMO_PAYMENTS="false"` and connect a hosted gateway (Stripe Checkout / Payment Links).
