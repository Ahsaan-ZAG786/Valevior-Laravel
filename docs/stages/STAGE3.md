# Stage 3: Orders, checkout, inventory and settings

## Run it
1. `npm install`
2. Add to `.env` (see `.env.example`): `PAYMENT_WEBHOOK_SECRET` (only if you will connect a payment provider) and optionally `CHECKOUT_RATE_LIMIT`.
3. `npx prisma migrate deploy` applies `20261206000000_stage3_orders` (new order columns and indexes only; nothing existing is changed).
4. `npm run dev`. Admin: `/admin/orders`, `/admin/inventory`, `/admin/settings`. Storefront: `/storefront/index.html`.
5. Open **Settings** first and check delivery, tax and payment wording. Defaults are only a starting point (delivery £4.95, free over £75, tax off).

## How an order works
- The storefront sends the basket to `POST /api/store/checkout`. The server ignores any price the browser sends: it reads prices, stock, delivery and tax from the database and settings.
- Stock is taken in one atomic step when the order is placed, so two shoppers can't buy the last item. If any line fails, nothing is taken.
- The order is saved as **Pending / Unpaid**. **No payment is taken and no confirmation email is sent**, because neither a payment provider nor an email service is connected. The shopper sees "Awaiting payment" and your payment instructions (Settings).
- A double-clicked or retried checkout can't create two orders (idempotency key).
- **Cancel** returns stock. **Refund** records the refund (you send the money via your payment provider) and can return stock. Stock is restored from the movement log, so it can never be restored twice. Cancelled and refunded orders only accept notes.
- Marking an order paid (or a payment webhook) confirms a pending order. Dispatching marks it fulfilled.
- Roles: staff can process orders; only owner/admin can refund, mark unpaid, delete products or change settings.

## Payment webhook (integration point, adapter still to write)
`POST /api/webhooks/payments` with header `X-Signature: sha256=<HMAC-SHA256 hex of the raw body, key = PAYMENT_WEBHOOK_SECRET>` and body
`{"provider":"yourpsp","providerRef":"pay_123","orderRef":"#1001","status":"paid","amountPence":14900}` (`status`: paid, failed or refunded).
It checks the signature, ignores replays, and refuses (and logs on the order timeline) a payment whose amount doesn't match. Real providers such as Stripe use their own signature and event format, so a small adapter for your chosen provider still has to be written.

## New API routes
`GET /api/admin/orders` (+ `/export` CSV, `/:id`), `POST /api/admin/orders/:id/actions` (set_status, mark_paid/unpaid, mark_fulfilled/unfulfilled, cancel, refund, add_note, set_tracking), `GET /api/admin/inventory/history`, `POST /api/admin/inventory/adjust`, `GET /api/admin/inventory/export`, `GET/PUT /api/admin/settings/:key` (store, delivery, tax, payment), public `POST /api/store/checkout`, `GET /api/store/config`, and `POST /api/webhooks/payments`. Invoices print from `/invoice/:id` (admin only).

## Not done yet
Real card payments and the payment-provider adapter, order emails, discount codes at checkout (Stage 4), customer pages, analytics reports, delivery zones (one flat rate for the UK), partial refunds, editing an order's items, and a different billing address on the storefront form (the API supports it).
