# API reference

All admin routes need a signed-in admin (session cookie). They return JSON. Errors look like `{"error":"message"}` (validation errors add `"fields":[{"path","message"}]`).
`401` not signed in, `403` not allowed (role) or cross-site request, `404` not found, `409` conflict (duplicate SKU/handle, stock, wrong status), `422` invalid input, `429` too many requests.
Roles: **owner / admin** can do everything. **Staff** can edit products and process orders but cannot delete products, refund, mark unpaid or change settings.
Money is always in pence in the database and in `...Pence` fields; admin product forms use pounds as text ("12.50").

## Products (admin)
| Method and path | Purpose |
|---|---|
| `GET /api/admin/products?q&status&collection&stock&sort&page` | List (20 per page). `status`: ACTIVE, DRAFT, ARCHIVED. `stock`: in, low, out. `sort`: created_asc, price_asc, price_desc |
| `POST /api/admin/products` | Create. Body holds title, descriptionHtml, vendor, productType, tags, status, collectionIds, options, variants, media, inventory and shipping fields, SEO fields, handle |
| `GET / PATCH / DELETE /api/admin/products/:id` | Read / replace everything (variants, media, collections) in one transaction / delete (owner, admin) |
| `POST /api/admin/products/:id/duplicate` | Copy as a draft (SKUs cleared) |
| `POST /api/admin/products/bulk` | `{ids, action}` with action publish, unpublish, archive, delete (owner/admin), set_stock `{stock:{mode:"set"\|"add",quantity}}` |
| `GET / POST /api/admin/products/:id/variants` | List / add a variant |
| `PATCH / DELETE /api/admin/products/:id/variants/:variantId` | Edit price, SKU, stock, enabled / delete (not the last variant) |
| `POST /api/admin/media` | Multipart upload, field `files`, up to 10 files. JPG, PNG, WebP, GIF up to 8 MB; MP4, WebM up to 50 MB. Returns one result per file |
| `DELETE /api/admin/media/:id` | Delete a file that nothing uses |
| `GET /api/admin/collections` | Collections for pickers |

## Orders and inventory (admin)
| Method and path | Purpose |
|---|---|
| `GET /api/admin/orders?q&status&payment&fulfilment&from&to&sort&page` | List |
| `GET /api/admin/orders/export` | CSV with the same filters (max 5,000 rows) |
| `GET /api/admin/orders/:id` | Order with items, payments, timeline, customer |
| `POST /api/admin/orders/:id/actions` | `{action}`: set_status (CONFIRMED, PROCESSING, DISPATCHED, DELIVERED), mark_paid, mark_unpaid, mark_fulfilled, mark_unfulfilled, cancel, refund `{restock}`, add_note `{note}`, set_tracking `{carrier,trackingNumber}` |
| `POST /api/admin/inventory/adjust` | `{variantId, mode:"set"\|"add", quantity, note}` |
| `GET /api/admin/inventory/history?variantId=` | Last 50 stock movements |
| `GET /api/admin/inventory/export` | Stock report CSV |
| `GET / PUT /api/admin/settings/:key` | key: store, delivery, tax, payment (PUT: owner/admin) |

Order rules: cancel only before dispatch (returns stock); refund records the refund and can return stock; cancelled and refunded orders accept notes only; every action is written to the order timeline.

## Shop (public, no sign-in)
| Method and path | Purpose |
|---|---|
| `GET /api/store/catalog` | Published collections and ACTIVE products with images (responsive `srcset`), variants and availability. Exact stock is never shown |
| `GET /api/store/products/:handle` | One product (404 for draft or archived) |
| `GET /api/store/config` | Store name, delivery, tax and payment wording |
| `POST /api/store/checkout` | Body: `email, name, phone?, shipping{line1,line2?,city,county?,postcode}, billing?, items[{variantId,quantity}], idempotencyKey, marketingOptIn?`. Creates an unpaid order and returns `{ref, number, totalPence, paymentStatus, message}`. Prices, stock, delivery and tax are recalculated on the server. Repeating the same `idempotencyKey` returns the same order |

## Payment webhook
`POST /api/webhooks/payments`, header `X-Signature: sha256=<hex>` where hex is HMAC-SHA256 of the raw body using `PAYMENT_WEBHOOK_SECRET`.
Body: `{"provider":"name","providerRef":"unique id","orderRef":"#1001","status":"paid"|"failed"|"refunded","amountPence":14900}`.
A paid event whose amount differs from the order total is refused and noted on the order. Repeated `providerRef` values are ignored. A provider such as Stripe sends its own format, so an adapter that verifies the provider's signature and maps its events to this body still has to be written.

## Other
`GET /uploads/:file` serves locally stored images. `GET /invoice/:orderId` is a printable invoice (admin only).
