# Stage 2: Product management

## Run it
1. `npm install`
2. Copy `.env.example` to `.env` and fill in `DATABASE_URL`, `AUTH_SECRET`, `ADMIN_SEED_EMAIL`, `ADMIN_SEED_PASSWORD`. Image storage works out of the box (`STORAGE_DRIVER="local"`).
3. **Database migrations** (`prisma/migrations/`):
   - *New database:* `npx prisma migrate deploy`
   - *You already ran `prisma migrate dev --name init` for Stage 1:* delete the `20261204000000_init` folder from this zip (you have your own), then run `npx prisma migrate deploy`. The Stage 2 migration keeps existing product statuses (PUBLISHED becomes ACTIVE; everything else becomes DRAFT).
4. `npm run db:seed` (owner account + the 10 VALEVOIR collections; safe to repeat)
5. Optional: `npm run db:seed-demo` (12 clearly labelled demo products, including one draft and one archived to show they stay hidden)
6. `npm run dev`, then open `/admin/products`. The storefront is at `/storefront/index.html` and reads the live catalogue.

## Image storage
- `STORAGE_DRIVER="local"`: files go to `UPLOAD_DIR` and are served from `/uploads/...`. Good for development or a single server. Not suitable for serverless hosting (no persistent disk).
- `STORAGE_DRIVER="cloudinary"` with `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`: recommended for production. **This driver is written but was not tested** (no network access here); test one upload before relying on it.
- Checks on every upload: file type identified from the file's bytes (not the name), images up to 8 MB, videos up to 50 MB, max 10 files per request, SVG refused. Local images are re-encoded to WebP at 320/640/1024/1600 px with metadata (EXIF/GPS) removed.
- Removing an image from a product deletes the file only if no other product or variant uses it. `npm run media:cleanup` lists abandoned uploads older than 24 hours (add `--delete` to remove them).

## Database changes (migration `20261205000000_stage2_products`)
- New enum `ProductStatus` (ACTIVE, DRAFT, ARCHIVED) replaces `PublishStatus` on products.
- `Product`: productType, vendor, physical, weightUnit, dimensionUnit, options (JSON); index on (status, createdAt).
- `Variant`: sku now optional, barcode, optionValues (JSON), position, enabled, costPence, allowBackorder, imageId (link to Media).
- `Collection`: position. `Media`: provider, publicId. `InventoryMovement` rows are removed with their variant.

## API routes
All `/api/admin/*` routes need a signed-in admin, reject cross-origin writes, and validate input with Zod. Delete actions need the OWNER or ADMIN role.

| Route | Purpose |
|---|---|
| `GET/POST /api/admin/products` | List (search, filters, sort, pages) / create |
| `GET/PATCH/DELETE /api/admin/products/:id` | Read / update everything (variants, media, collections) / delete |
| `POST /api/admin/products/:id/duplicate` | Copy as a draft |
| `POST /api/admin/products/bulk` | publish, unpublish, archive, delete, set_stock |
| `GET/POST /api/admin/products/:id/variants` | List / add a variant |
| `PATCH/DELETE /api/admin/products/:id/variants/:variantId` | Edit (price, stock, SKU, enabled) / delete |
| `POST /api/admin/media`, `DELETE /api/admin/media/:id` | Upload up to 10 files / delete an unused file |
| `GET /api/admin/collections` | Collections for pickers |
| `GET /api/store/catalog`, `GET /api/store/products/:handle` | Public storefront data: only ACTIVE products and PUBLISHED collections; exact stock is never exposed |
| `GET /uploads/:file` | Serves locally stored files |

## Not done yet (later stages)
Collection editing screens, a media library page, an inventory history page, orders, checkout and payments, customers. Collections can be assigned to products and appear on the storefront, but are created by the seed script for now.
