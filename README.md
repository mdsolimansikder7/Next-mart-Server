# Nextmart Backend API

Production-ready multi-vendor digital product marketplace backend built with **Node.js**, **Express.js (JavaScript / ES Modules)**, **MongoDB (Mongoose)**, **Stripe Checkout & Webhooks**, **Better Auth JWT/Session verification**, and **Zod** validation.

---

## Architecture & Folder Structure

Modular architecture organized by domain (`routes / controllers / services / middlewares / models / validations`):

```text
src/
├── config/
│   ├── database.js          # MongoDB connection & lifecycle
│   ├── env.js               # Zod-validated environment configuration
│   └── stripe.js            # Stripe SDK client
├── middlewares/
│   ├── errorHandler.js      # Central error handler (AppError, Zod, Mongoose)
│   ├── notFound.js          # 404 handler
│   ├── rateLimiter.js       # Global, strict, and AI rate limiters
│   └── validate.js          # Zod body/query/params validation middleware
├── modules/
│   ├── admin/               # Admin user, seller application, product, order, payment, review & coupon management
│   ├── ai/                  # POST /api/ai/recommend (Gemini / OpenAI with timeout & DB validation)
│   ├── analytics/           # Buyer, Seller, and Admin MongoDB aggregation pipelines
│   ├── auth/                # Better Auth JWT/session verification & RBAC middlewares
│   ├── categories/          # Public categories + Admin category CRUD
│   ├── orders/              # Buyer orders, ownership checks, and signed download URLs
│   ├── payments/            # Stripe Checkout Session creation & idempotent raw-body webhook
│   ├── products/            # Public catalog (approved only, search, filters, sort, pagination)
│   ├── reviews/             # Verified-purchase review CRUD & rating aggregation
│   ├── seller/              # Seller product CRUD, private file upload, sales & 90/10 earnings
│   └── users/               # Profile (whitelisted fields), wishlist, seller applications, featured creators
├── scripts/
│   └── seed.js              # Seeds default categories and initial admin account
├── utils/
│   ├── AppError.js
│   ├── apiResponse.js
│   ├── asyncHandler.js
│   ├── fileStorage.js       # Private local file storage (outside public serving)
│   └── signedUrl.js         # HMAC-SHA256 temporary signed download tokens
├── app.js                   # Express app wiring (helmet, strict CORS, raw webhook route, modules)
└── server.js                # Server bootstrap & graceful shutdown
```

---

## MongoDB Collections (Strictly 6)

| # | Collection | Embedded Data | Key Indexes |
|---|---|---|---|
| 1 | `users` | `wishlist`, `sellerApplication`, `verification`, `usedCoupons`, `managedCoupons` (admin coupons) | `{ email: 1 }` (unique), `{ role: 1, status: 1 }`, `{ 'sellerApplication.status': 1, 'sellerApplication.appliedAt': -1 }`, `{ 'managedCoupons.code': 1 }` |
| 2 | `products` | `updateLog` | `{ status: 1, category: 1, price: 1, totalSales: -1, createdAt: -1 }`, `{ status: 1, createdAt: -1 }`, `{ status: 1, totalSales: -1, averageRating: -1 }`, `{ status: 1, price: 1, createdAt: -1 }`, `{ status: 1, fileType: 1, createdAt: -1 }`, `{ status: 1, averageRating: -1, reviewCount: -1 }`, text index on `{ name, description, tags }`, `{ sellerId: 1, status: 1, createdAt: -1 }`, `{ slug: 1 }` (unique) |
| 3 | `orders` | `items` (with 10% commission & 90% seller net snapshot) | `{ buyerId: 1, createdAt: -1 }`, `{ orderNumber: 1 }` (unique), `{ stripeSessionId: 1 }` (sparse), `{ status: 1, createdAt: -1 }`, `{ 'items.sellerId': 1, status: 1, createdAt: -1 }` |
| 4 | `payments` | — | `{ transactionId: 1 }` (unique), `{ stripeSessionId: 1 }` (sparse), `{ orderId: 1 }`, `{ buyerId: 1, createdAt: -1 }`, `{ status: 1, createdAt: -1 }` |
| 5 | `reviews` | — | `{ productId: 1, userId: 1 }` (unique), `{ productId: 1, isRemoved: 1, createdAt: -1 }`, `{ userId: 1, isRemoved: 1, createdAt: -1 }`, `{ isRemoved: 1, createdAt: -1 }` |
| 6 | `categories` | — | `{ slug: 1 }` (unique), `{ name: 1 }` (unique) |

> **Design Note:** Admin-managed coupons are embedded in `users.managedCoupons` so the database strictly maintains **exactly 6 collections** while providing full persistent Coupon CRUD and checkout validation.

---

## How Express Verifies Better Auth & Google OAuth Tokens (Auth & RBAC)

Protected routes use `verifyToken` in [`src/modules/auth/auth.middleware.js`](src/modules/auth/auth.middleware.js) backed by [`src/modules/auth/auth.service.js`](src/modules/auth/auth.service.js):

1. **Token / Session Extraction:**
   - First checks `Authorization: Bearer <jwt>`.
   - Second checks the `nextmart_token` HttpOnly JWT cookie (issued by backend Google OAuth / token exchange).
   - Third checks for Better Auth session cookies (`better-auth.session_token` or `__Secure-better-auth.session_token`).
   - Missing credentials immediately return `401 Unauthorized` (`code: 'UNAUTHORIZED'`).
2. **Cryptographic Verification:**
   - **JWT path (`Bearer` header or `nextmart_token` cookie):** Verifies the JWT signature and expiration using `jose.jwtVerify` with `AUTH_SECRET` (`HS256`/`HS384`/`HS512`). If `BETTER_AUTH_URL` is configured and asymmetric JWTs are used, it automatically falls back to Better Auth's remote JWKS endpoint (`${BETTER_AUTH_URL}/api/auth/jwks`).
   - **Better Auth session cookie path:** Forwards the cookie header to Better Auth's `${BETTER_AUTH_URL}/api/auth/get-session` endpoint with an 8-second timeout.
   - Expired tokens return `401 Unauthorized` (`code: 'TOKEN_EXPIRED'`); tampered/invalid tokens or sessions return `401 Unauthorized` (`code: 'INVALID_TOKEN'` / `'INVALID_SESSION'`).
3. **Authoritative Database Lookup (Zero Client Trust):**
   - Extracts the verified `email` (and `sub`/`authUserId`) from the verified payload — **never** trusts any client-sent `userId`, `role`, or `status`.
   - Resolves the user in MongoDB `users`. On first login (including Google OAuth signup), automatically provisions the user with `role: 'buyer'` and `status: 'active'`.
4. **Account Status, Reusable RBAC & Ownership Middlewares:**
   - If `user.status === 'blocked'`, `verifyToken` immediately returns `403 Forbidden` (`code: 'ACCOUNT_BLOCKED'`) — blocked users lose **all** authenticated actions.
   - Reusable role middlewares (`verifyAdmin`, `verifySeller`, `verifyBuyer`, and `authorizeRoles(...)`) check `req.user.role` loaded from MongoDB and return `403 Forbidden` (`code: 'FORBIDDEN_ROLE'`) on mismatch.
   - Resource ownership middlewares (`verifyOwnership`, `verifyProductOwnership`, `verifyOrderOwnership`, `verifyReviewOwnership`) verify the resource owner against `req.user.id` and return `403 Forbidden` (`code: 'FORBIDDEN_OWNERSHIP'`) or `404 Not Found`.
   - Users cannot modify their own `role` or `status` (strict Zod `.strict()` whitelists on profile routes + self-modification guards on admin routes), and the system prevents demoting or blocking the **last active admin**.

---

## Core Engineering Challenges Summary

1. **Server-Side Search, Filtering & Sorting (`GET /api/products`):**
   - Dynamic MongoDB search across `name`, `description`, `shortDescription`, and `tags` (`?search=`).
   - Combinable URL query filters: `category` (slug, name, or ObjectId), `minPrice`, `maxPrice`, `rating`, `fileType` (`figma`, `zip`, `pdf`, `svg`, `psd`, `epub`, `pptx`, `html`), and `creator`.
   - Backend sorting (`?sort=`): `newest` / `recently_added` (default: `createdAt: -1`), `best_selling` (`totalSales: -1`), `price_asc` (`price: 1`), `price_desc` (`price: -1`), and `popular` (`averageRating: -1`).
2. **Server-Side Pagination:**
   - Implemented across public catalog (`/explore` → `GET /api/products`) and all dashboard resource listings (`/dashboard/products`, `/dashboard/users`, `/dashboard/applications`, `/dashboard/orders`, `/dashboard/payments`, `/dashboard/purchases`, `/dashboard/sales`, `/dashboard/reviews`).
   - Standardized response envelope (`sendPaginated`): `{ success: true, data, total, page, totalPages, limit, pageSize }`.
3. **MongoDB Aggregation Pipelines & Indexing (`GET /api/analytics/{buyer|seller|admin}`):**
   - Pure MongoDB `$match` → `$unwind` → `$lookup` → `$group` → `$project` → `$sort` pipelines in [`src/modules/analytics/analytics.service.js`](src/modules/analytics/analytics.service.js) compute total sales, gross/net revenue (90/10 split), monthly trends, user registrations, average ratings, category distributions, and top-performing products directly inside MongoDB.

---

## Environment Variables

Copy `.env.example` to `.env` and fill in the required values:

| Variable | Required | Description |
|---|---|---|
| `MONGODB_URI` | Yes | MongoDB connection string |
| `STRIPE_SECRET_KEY` | Yes | Stripe secret key (`sk_test_...` / `sk_live_...`) |
| `STRIPE_WEBHOOK_SECRET` | Yes | Stripe webhook signing secret (`whsec_...`) |
| `AI_API_KEY` | Yes | Gemini or OpenAI API key for `/api/ai/recommend` |
| `CLIENT_URL` | Yes | Allowed frontend origin for strict CORS & Stripe redirect URLs |
| `AUTH_SECRET` | Yes | Shared Better Auth secret (minimum 16 chars) for JWT verification |
| `PORT` | No | Server port (default: `5000`) |
| `NODE_ENV` | No | `development`, `production`, or `test` (default: `development`) |
| `BETTER_AUTH_URL` | No | Better Auth base URL (enables JWKS & session cookie verification) |
| `AI_PROVIDER` | No | `auto` (default), `gemini`, or `openai` |
| `AI_MODEL` | No | Override default model (`gemini-2.0-flash` or `gpt-4o-mini`) |
| `SIGNED_URL_TTL_SECONDS` | No | Download link expiry in seconds (default: `900`) |
| `FILE_STORAGE_DIR` | No | Private digital file storage directory (default: `./storage/private-files`) |
| `JWT_EXPIRES_IN` | No | Backend-signed JWT expiration duration (default: `7d`) |
| `GOOGLE_CLIENT_ID` | For Google OAuth | Google OAuth 2.0 Client ID |
| `GOOGLE_SECRET_ID` | For Google OAuth | Google OAuth 2.0 Client Secret (also accepts `GOOGLE_CLIENT_SECRET`) |
| `GOOGLE_CALLBACK_URL` | No | Override OAuth callback URL (default: `<host>/api/auth/google/callback`) |
| `GOOGLE_SUCCESS_REDIRECT_URL` | No | Frontend redirect URL after Google callback (default: `${CLIENT_URL}/auth/callback`) |
| `GOOGLE_FAILURE_REDIRECT_URL` | No | Frontend redirect URL on Google auth error (default: `${CLIENT_URL}/login`) |

---

## API Endpoints Overview

### Health & Auth
- `GET /api/health` — Service & DB health check
- `GET /api/auth/me` — Current authenticated MongoDB user profile & role (accepts `Authorization: Bearer <jwt>`, `nextmart_token` HttpOnly cookie, or Better Auth session cookie)
- `GET /api/auth/google` — Redirects to Google OAuth 2.0 consent screen (PKCE + signed state cookie; optional `?redirect=/path`)
- `GET /api/auth/google/url` — Returns `{ authUrl, callbackUrl }` JSON while setting the OAuth state cookie
- `GET /api/auth/google/callback` — Exchanges Google code, verifies Google ID token via JWKS, syncs MongoDB user, sets `nextmart_token` HttpOnly cookie, and redirects to `${CLIENT_URL}/auth/callback?token=<jwt>`
- `POST /api/auth/google` (alias: `POST /api/auth/google/token`) — Direct login with Google `{ idToken }`, `{ credential }`, or `{ accessToken }`; returns `{ token, user }` and sets `nextmart_token` cookie
- `POST /api/auth/logout` — Clears the `nextmart_token` HttpOnly cookie

### Public Catalog
- `GET /api/products` — Approved products with `search`, `category`, `minPrice`, `maxPrice`, `rating`, `fileType`, `sort` (`price_asc`, `price_desc`, `newest`, `best_selling`), and pagination `{ data, total, page, totalPages, limit }`
- `GET /api/products/featured` — Top 6 featured approved products
- `GET /api/products/trending` — Trending approved products by `totalSales`
- `GET /api/products/:id` — Product detail (publicly approved only)
- `GET /api/creators/featured` — Featured creators with sales & rating metrics
- `GET /api/reviews/latest` — Latest non-removed reviews
- `GET /api/categories` — Active categories with approved product counts

### Buyer
- `GET /api/users/profile` & `PATCH /api/users/profile` — Profile (whitelisted fields only)
- `GET /api/users/wishlist`, `POST /api/users/wishlist/:productId`, `DELETE /api/users/wishlist/:productId`
- `POST /api/users/seller-application` & `GET /api/users/seller-application` (also aliased under `/api/buyer/*`)
- `POST /api/payments/cart-preview` & `POST /api/payments/create-checkout-session`
- `GET /api/orders/my`, `GET /api/orders/:id`, `PATCH /api/orders/:id/cancel`
- `GET /api/orders/:orderId/download/:productId` — Generate temporary signed download URL (paid buyers only)
- `GET /api/orders/download?token=...` — Stream digital file via verified signed token
- `GET /api/reviews/my`, `POST /api/reviews`, `PATCH /api/reviews/:id`, `DELETE /api/reviews/:id`

### Seller (`verifyToken` + `verifySeller`)
- `POST /api/seller/upload-file` — Upload digital asset to private storage (returns opaque `fileKey`)
- `GET /api/seller/products`, `POST /api/seller/products`, `GET /api/seller/products/:id`, `PATCH /api/seller/products/:id`, `DELETE /api/seller/products/:id`
- `GET /api/seller/sales`, `GET /api/seller/earnings` (10% commission / 90% net, paid orders only)
- `GET /api/seller/reviews`, `GET /api/seller/profile`, `PATCH /api/seller/profile`

### Admin (`verifyToken` + `verifyAdmin`)
- `GET /api/admin/users`, `PATCH /api/admin/users/:id/role`, `PATCH /api/admin/users/:id/status`
- `GET /api/admin/seller-applications`, `PATCH /api/admin/seller-applications/:id/approve`, `PATCH /api/admin/seller-applications/:id/reject`
- `GET /api/admin/products`, `PATCH /api/admin/products/:id/approve`, `PATCH /api/admin/products/:id/reject`, `PATCH /api/admin/products/:id/archive`, `PATCH /api/admin/products/:id/featured`, `DELETE /api/admin/products/:id`
- `GET /api/admin/orders` (search by orderId/orderNumber/buyer email, filter by status — read-only, admin cannot mark orders paid)
- `GET /api/admin/payments` (search by transactionId, filter by status — safe summary only)
- `GET /api/admin/reviews`, `PATCH /api/admin/reviews/:id/remove` (requires reason)
- `GET /api/admin/coupons`, `POST /api/admin/coupons`, `PATCH /api/admin/coupons/:code`, `DELETE /api/admin/coupons/:code`
- `POST /api/categories`, `PATCH /api/categories/:id`, `DELETE /api/categories/:id`

### Stripe Webhook
- `POST /api/payments/webhook` — Raw body signature verification (`checkout.session.completed`, `checkout.session.expired`, `checkout.session.async_payment_failed`, `payment_intent.payment_failed`), strictly idempotent.

### Analytics & AI
- `GET /api/analytics/buyer` — Buyer totals, monthly spending, category distribution
- `GET /api/analytics/seller` — Seller totals, monthly sales/revenue, average rating, category distribution, best sellers
- `GET /api/analytics/admin` — Platform totals, monthly sales/revenue, registrations per month, category distribution, best sellers
- `POST /api/ai/recommend` — `{ query }` → AI-ranked approved products with short reasons

---

## Local Development

```bash
npm install
cp .env.example .env
npm run seed
npm run dev
```

### Production Start

```bash
npm start
```
