# Book Arena — Server Guide

This document explains the actual Express/Mongoose backend under `server/`. It is source-verified; see [API_SPECIFICATION.md](API_SPECIFICATION.md) for request/response detail.

## 1. Server overview

The API is an Express 4 application in ES modules running on Node.js. It owns:

- authentication and role/resource authorization;
- facility/court management and approval;
- discovery, distance filtering and availability;
- booking holds, confirmation, cancellation and expiry;
- reviews and rating aggregates;
- dashboard aggregates;
- image uploads;
- admin account moderation.

Technology: Express, Mongoose 8, MongoDB, jsonwebtoken, bcryptjs, cookie-parser, helmet, cors, express-rate-limit, morgan, multer, Cloudinary SDK.

Startup sequence:

```text
server.js
  → dotenv (config/env.js, imported by app chain)
  → validate production JWT secret
  → connectDB()
  → app.listen(PORT)
  → start 60s expiry interval
  → SIGINT/SIGTERM: clear interval, close HTTP server, exit 0
```

`start()` is awaited; any startup failure logs and exits with code 1. There is no retry/backoff for MongoDB.

Client communication is JSON except multipart image upload. Auth relies on cookies, `credentials: true` CORS and `CLIENT_URL`.

## 2. Complete server folder structure

```text
server/
  .env.example
  package.json
  package-lock.json
  docs/
    authentication.md
  public/
    images/default-facility.svg
  scripts/
    dev-memory-db.js
  seed/
    seed.js
  src/
    app.js
    server.js
    config/
      db.js
      env.js
    controllers/
      admin.booking.controller.js
      admin.dashboard.controller.js
      admin.facility.controller.js
      admin.user.controller.js
      auth.controller.js
      booking.controller.js
      facility.controller.js
      host.booking.controller.js
      host.court.controller.js
      host.dashboard.controller.js
      host.facility.controller.js
      review.controller.js
      upload.controller.js
      user.controller.js
    middleware/
      auth.js
      error.js
      notFound.js
      upload.js
    models/
      Booking.js
      Court.js
      Facility.js
      Review.js
      Session.js
      User.js
    routes/
      admin.routes.js
      auth.routes.js
      booking.routes.js
      facility.routes.js
      host.routes.js
      review.routes.js
      upload.routes.js
      user.routes.js
    services/
      availability.service.js
      booking.service.js
      facilityStats.service.js
      session.service.js
    utils/
      AppError.js
      asyncHandler.js
      bookingCode.js
      constants.js
      cookies.js
      displayName.js
      fees.js
      geo.js
      hostAccess.js
      pagination.js
      slotTime.js
      token.js
      transaction.js
      validation.js
  tests/
    api.test.js
    auth.test.js
    booking-concurrency.test.js
    court-lifecycle.test.js
    facility-validation.test.js
    fees.test.js
    legacy-compat.test.js
    profile.test.js
    seed.test.js
```

There is no route barrel/index module, no ORM repository layer and no background worker package.

## 3. Server entry point and middleware order

`server/src/app.js` creates the app. Registration order:

1. `app.set('trust proxy', env.trustProxy)`.
2. Helmet with cross-origin resource policy.
3. CORS with `origin: env.clientUrl`, `credentials: true`.
4. Origin/CSRF guard for every non-GET/HEAD/OPTIONS request.
5. `express.json({ limit: '1mb' })`.
6. `express.urlencoded({ extended: true })`.
7. `cookieParser()`.
8. API-wide rate limiter on `/api`: 300/15 min production, 5,000 development.
9. Morgan `dev` outside production.
10. Ensure `uploads/` directory exists; static `/uploads` and `/images`.
11. `GET /api/health`.
12. Route modules under `/api`.
13. `notFound`.
14. `errorHandler`.

Origin guard behavior:

- No `Origin` header → allowed (curl/server-to-server).
- Production: only exact `CLIENT_URL` origin.
- Development: `CLIENT_URL`, any `localhost` or `127.0.0.1` origin.
- Rejection: `403 { code: 'CSRF_BLOCKED' }`.

CORS also allows only `CLIENT_URL`; a mismatched browser origin fails CORS even though the origin guard has a broader dev allowance.

## 4. Routes, controllers, models

### Route mounting

| Prefix | Router file | Auth |
|---|---|---|
| `/api/auth` | `routes/auth.routes.js` | Mixed/public |
| `/api/users` | `routes/user.routes.js` | Protected |
| `/api/facilities` | `routes/facility.routes.js` | Public |
| `/api/bookings` | `routes/booking.routes.js` | Protected |
| `/api/reviews` | `routes/review.routes.js` | Protected create |
| `/api/host` | `routes/host.routes.js` | `host` only |
| `/api/owner` | same host router | `host` only alias |
| `/api/admin` | `routes/admin.routes.js` | `admin` only |
| `/api/uploads` | `routes/upload.routes.js` | host/admin |

### Endpoint map

**Auth** (`auth.routes.js`)

| Method | Path | Middleware/controller |
|---|---|---|
| POST | `/register` | register limiter → `register` |
| POST | `/login` | login limiter → `login` |
| POST | `/refresh` | refresh limiter → `refresh` |
| POST | `/logout` | `logout` |
| POST | `/logout-all` | `protect` → `logoutAll` |
| GET | `/me` | `protect` → `me` |

**Users**

| Method | Path | Middleware/controller |
|---|---|---|
| PATCH | `/me` | `protect` → `updateMe`; JSON fields only, including an avatar URL |

**Facilities**

| Method | Path | Controller |
|---|---|---|
| GET | `/` | `listFacilities` |
| GET | `/:slug` | `getFacility` |
| GET | `/:id/availability` | `getAvailability` |
| GET | `/:id/reviews` | `listReviews` |

**Bookings**

| Method | Path | Controller |
|---|---|---|
| POST | `/` | `createBooking` |
| GET | `/` | `listMyBookings` |
| GET | `/:id` | `getBooking` |
| POST | `/:id/confirm` | `confirmBooking` |
| POST | `/:id/cancel` | `cancelBooking` |

**Reviews**

| Method | Path | Controller |
|---|---|---|
| POST | `/` | `createReview` |

**Host**

| Method | Path | Controller |
|---|---|---|
| GET | `/dashboard` | `host.dashboard.controller.js#getDashboard` |
| GET | `/facilities` | `host.facility.controller.js#listFacilities` |
| POST | `/facilities` | create (JSON, including image URLs) |
| GET | `/facilities/:id` | get |
| PATCH | `/facilities/:id` | update (JSON, including image URLs) |
| DELETE | `/facilities/:id` | delete |
| POST | `/facilities/:id/submit` | submit rejected facility |
| GET | `/facilities/:id/courts` | `host.court.controller.js#listCourts` |
| POST | `/facilities/:id/courts` | create court |
| PATCH | `/facilities/:id/courts/:courtId` | update court |
| DELETE | `/facilities/:id/courts/:courtId` | delete court |
| GET | `/bookings` | `host.booking.controller.js#listHostBookings` |
| POST | `/bookings/:id/cancel` | shared `booking.controller.js#cancelBooking` |

**Admin**

| Method | Path | Controller |
|---|---|---|
| GET | `/dashboard` | `admin.dashboard.controller.js#getAdminDashboard` |
| GET | `/users` | `admin.user.controller.js#listUsers` |
| PATCH | `/users/:id/status` | `admin.user.controller.js#setUserStatus` |
| GET | `/facilities` | `admin.facility.controller.js#listAdminFacilities` |
| GET | `/facilities/:id` | `admin.facility.controller.js#getAdminFacility` |
| POST | `/facilities/:id/approve` | `admin.facility.controller.js#approveFacility` |
| POST | `/facilities/:id/reject` | `admin.facility.controller.js#rejectFacility` |
| POST | `/facilities/:id/suspend` | `admin.facility.controller.js#suspendFacility` |
| GET | `/bookings` | `admin.booking.controller.js#listAdminBookings` |
| GET | `/bookings/:id` | `admin.booking.controller.js#getAdminBooking` |

**Upload**

| Method | Path | Middleware/controller |
|---|---|---|
| POST | `/image` | `protect`, `allowRoles(host,admin)`, multer `image`, `uploadImage` |

Every route wraps its controller in `asyncHandler`; controllers do not use try/catch for normal error propagation.

## 5. Controllers

| Controller | Responsibility | Main dependencies |
|---|---|---|
| `auth.controller.js` | Register/login/refresh/logout/logout-all/me; cookies, session creation/rotation, legacy username repair | `User`, `session.service`, `cookies`, `token` |
| `user.controller.js` | Own profile update: name, username, phone and avatar URL; admin-safe field filtering | `User`, `validation` |
| `facility.controller.js` | Public list/detail/availability/reviews; filters, distance, pagination | `Facility`, `Court`, `Review`, `availability.service`, `geo`, `pagination` |
| `booking.controller.js` | Create hold, list own bookings, detail, confirm, cancel | `Booking`, `booking.service`, `availability.service` |
| `review.controller.js` | Create review, verify ended confirmed booking, update facility aggregates | `Review`, `Booking`, `Facility`, `facilityStats.service`, `transaction` |
| `host.facility.controller.js` | Owned facility CRUD/submission, slug generation, image URL handling, schedule-conflict and booking-existence guards, stats | `Facility`, `Court`, `Booking`, `facilityStats` |
| `host.court.controller.js` | Owned court CRUD, case-insensitive duplicate check on batch, stats recalculation | `Facility`, `Court`, `facilityStats` |
| `host.booking.controller.js` | Host booking list, phone masking, cancellation through shared service | `Booking`, `booking.service` |
| `host.dashboard.controller.js` | Host counters and recent bookings | `Facility`, `Court`, `Booking` |
| `admin.dashboard.controller.js` | Platform counts and confirmed gross revenue | `User`, `Facility`, `Booking` |
| `admin.user.controller.js` | User search/filter and block/unblock | `User`, `Session` |
| `admin.facility.controller.js` | Facility review queues and approve/reject/suspend transitions | `Facility`, `Court` |
| `admin.booking.controller.js` | Platform booking list and detail | `Booking`, `User`, `Facility`, `Court` |
| `upload.controller.js` | Cloudinary or local disk upload and response shaping | `multer`, Cloudinary SDK, `fs` |

Validation is mostly in controllers using `utils/validation.js` (no schema-validation middleware). Mongoose provides the final schema validation.

Resource authorization:

- Host controllers resolve the facility through `{ _id, ...Facility.ownedBy(user._id) }`, so another host's facility returns `404 FACILITY_NOT_FOUND`.
- Booking detail allows the booking's customer, the facility host (including legacy owner), or an admin.
- Booking confirmation is restricted to the booking's own customer in the service.
- Admin routes are guarded by `allowRoles('admin')`; admins cannot block admins.
- Public routes reveal approved facilities only.

## 6. Services

| Service | Why it exists |
|---|---|
| `booking.service.js` | Single source of truth for booking creation/confirmation/cancellation and state transitions; shared by customer and host controllers |
| `availability.service.js` | Slot generation per date, conflict lookup, expiry sweep, on-demand expiration |
| `session.service.js` | Refresh-session creation, rotation, replay detection, revocation |
| `facilityStats.service.js` | Recalculate `sports`, `startingPricePaise`, `ratingAverage`, `reviewCount` after court/review changes |

There is no generic CRUD service layer; simple reads/writes live in controllers.

## 7. Middleware

| File | Behavior |
|---|---|
| `auth.js` | `protect`: read `ba_access`, verify HS256 JWT, load user, reject missing/blocked, attach `req.user`. `allowRoles(...roles)`: 403 if role absent |
| `error.js` | Central handler: duplicate key mapping, Mongoose validation/cast errors, payload-too-large/multer errors, `AppError`, JWT errors, generic 500 (stack only outside production) |
| `notFound.js` | 404 JSON for unmatched routes |
| `upload.js` | Multer memory storage, 5 MB, JPEG/PNG/WebP only |
| Rate limits (route-level) | Login, registration, refresh; API-wide limit in `app.js` |
| Origin guard (inline) | State-changing CSRF protection |

Error mapping includes:

- `11000` on `occupancyKeys` → `409 SLOT_UNAVAILABLE`.
- Other duplicate keys → a specific code (`EMAIL_EXISTS`, `SLUG_EXISTS`, `COURT_NAME_EXISTS`, `REVIEW_EXISTS`) or `409 DUPLICATE_KEY`.
- Mongoose `ValidationError` → `400 VALIDATION_ERROR` with field errors.
- `CastError` → `400 INVALID_ID`.
- Multer `LIMIT_FILE_SIZE` → `413 PAYLOAD_TOO_LARGE`.
- Other multer errors → `400 UPLOAD_ERROR`.
- Oversized JSON is rejected by `express.json`'s 1 MB limit; there is no dedicated mapping for that body-parser error.
- Invalid/expired access token → `401` (`AUTH_REQUIRED` or `INVALID_TOKEN`).

## 8. Database connection

`server/src/config/db.js`:

- Requires `MONGODB_URI`; missing → throw before connecting.
- `mongoose.connect(uri)` with default Mongoose settings.
- Logs the connected host/database, or `[db] MongoDB connection error` and exits the process with code 1.
- No reconnection policy, pool tuning or read preference is configured.
- `server.js` awaits the connection before listening.

Development options:

- Root `npm run dev` starts an in-memory MongoDB on port `27018`, but the API still reads `MONGODB_URI`.
- `server/.env.example` points at `mongodb://127.0.0.1:27017/bookarena`, so using the bundled DB requires changing the port to `27018` or running your own MongoDB.

## 9. Models and schemas

Detailed field/index tables are in [DATABASE_DESIGN.md](DATABASE_DESIGN.md). Summary:

### `User.js`

Fields: `name`, `email` (unique, lowercase), `password` (bcrypt, `select:false`), `role` (`customer|host|admin`, default customer), `username`, `normalizedUsername`, `phone`, `avatar {url,publicId}`, `isActive`, timestamps.

Behavior:

- Getter maps stored `owner` to `host`.
- `pre('validate')` canonicalizes `owner`.
- `pre('save')` hashes modified passwords.
- `comparePassword`.
- `ensureUsername()` repairs legacy accounts.
- Unique partial `normalizedUsername` index.
- `toJSON` removes password and exposes canonical role.

### `Facility.js`

Fields: `host`, legacy `owner`, `name`, `slug` (unique), `description`, `address` subdocument, `phone`, GeoJSON `location`, `images` (max 6), `amenities`, `rules`, `openingTime`, `closingTime`, `openDays`, derived `sports`, `startingPricePaise`, `status`, `rejectionReason`, rating aggregates, timestamps.

Behavior:

- `ownedBy()` query handles host/legacy owner.
- `toCanonical()` promotes legacy owner.
- `post('init')`/`pre('validate')` normalize ownership.
- Closing time must be after opening time.
- Location pre-save synchronizes lat/lng/formatted address/city.
- Status enum: pending, approved, rejected, suspended.
- Unique slug; 2dsphere location index; text index exists but is not used for discovery search.

### `Court.js`

Fields: `facility`, `name`, `sport`, `environment`, `surface`, `capacity`, `pricePerSlotPaise`, `slotDurationMinutes`, `isActive`, timestamps.

Indexes: unique `{facility,name}` (case-sensitive), `{facility,isActive}`, `{facility,sport}`.

### `Booking.js`

Fields: `bookingCode` (unique), `customer`, `facility`, `court`, name snapshots, `sport`, `startAt`, `endAt`, `durationMinutes`, `pricePaise`, `currency`, fee snapshots, `status`, `expiresAt`, cancellation fields, `refundAmountPaise` default 0, `occupancyKeys`, timestamps.

Behavior: `pre('validate')` computes the 4% fee split when missing.

Index: unique partial multikey `{court,occupancyKeys}` for pending/confirmed.

### `Review.js`

Fields: `booking` (unique), `customer`, `facility`, integer `rating` 1–5, `comment`, timestamps.

### `Session.js`

Fields: `user`, `tokenHash` (unique SHA-256), `previousTokenHash`, `familyId`, `expiresAt` (TTL), `revokedAt`, `lastUsedAt`, `userAgent`, `ip`, timestamps.

## 10. Authentication and security

Detailed flow: [AUTHENTICATION.md](AUTHENTICATION.md).

### Registration

- Accepts `name`, `email`, `username`, `phone`, `password`, `role`.
- Role limited to customer/host; `admin` is rejected.
- Normalizes email lowercase, phone to 10 digits, username trimmed.
- Checks active-email uniqueness and case-insensitive username uniqueness.
- Creates user, repairs username if needed, issues access/refresh cookies.

### Passwords

- bcryptjs, 10 rounds.
- Register/replacement password 8–72 characters.
- Hash excluded from queries by default.

### Access JWT

- HS256, claims `sub`, `role`, `jti`.
- TTL `JWT_ACCESS_TTL`, default `15m`.
- Hard maximum 1 hour parsed by `utils/token.js`.
- Cookie `ba_access`, HttpOnly, path `/`, SameSite per environment, Secure in production.
- `protect` always reloads the user, so role changes/blocks apply immediately.

### Refresh sessions

- 48 random bytes, base64url.
- SHA-256 hash stored; raw value only in the cookie.
- Cookie `ba_refresh`, path `/api/auth`, HttpOnly, default 7 days, SameSite per environment.
- Session stores family ID, previous hash, UA/IP.
- On refresh: find active hash, reject expired, detect `previousTokenHash` reuse, rotate hash, update `lastUsedAt`.
- Replay of a previous token revokes all sessions in the family.
- Logout revokes current session; logout-all revokes every active session for the user.

### Cookies and CSRF

- Development: `SameSite=Lax`, `Secure=false`.
- Production: `SameSite=None`, `Secure=true`.
- Cookies are cleared with matching options on logout.
- No CSRF token. State-changing requests are protected by Origin allow-listing plus SameSite cookies.

### Blocking/legacy

- `isActive=false` blocks login and `protect`.
- Legacy `owner` role is treated as `host`.
- Legacy users without usernames get one on `protect`/login/me.
- Logout-all does not invalidate unexpired access JWTs; access lifetime bounds that window.

### Rate limits

| Scope | Production | Development |
|---|---|---|
| Login | 10 / 15 min / IP | 100 |
| Register | 20 / 15 min / IP | 100 |
| Refresh | 120 / 15 min / IP | 120 |
| All `/api` | 300 / 15 min / IP | 5,000 |

`TRUST_PROXY` controls how `req.ip` is derived.

## 11. Business logic

### Facility lifecycle

`pending → approved | rejected`; `approved → suspended`; `rejected → pending` on host resubmit. Admin approve accepts pending or rejected. Reject only pending. Suspend only approved.

Facility deletion requires zero bookings across all courts and cascades courts. Court deletion is permanent and not blocked by bookings.

Schedule edits are blocked when any future pending/confirmed booking exists, unless opening/closing/open days are unchanged. Updating courts separately updates derived sports/prices.

`PATCH /host/facilities/:id` ignores any `courts` array; courts are persisted only by court endpoints or the create-facility request.

### Discovery

- Public list filters `status: 'approved'`.
- Search `q` is a case-insensitive regex on facility **name** only.
- Sport matches `sports`.
- City matches `address.city`.
- `maxPrice` is rupees, converted to paise.
- `minRating` compares `ratingAverage`.
- Amenities use `$all`.
- With lat/lng: load matching approved docs, compute Haversine distance, filter ≤80 km, sort by distance if requested, then paginate in memory and attach distance.
- Without lat/lng: database sort/pagination.
- Sorts: recommended (`ratingAverage desc`, `reviewCount desc`, `createdAt desc`), price asc, rating desc, newest, nearest.
- Facilities with no coordinates are excluded when an origin is supplied.

Detail resolves by **slug only**, requires approved status publicly, populates host name, active courts and latest 8 reviews.

Availability:

- Date must parse and fall within today..+30 days IST.
- Court slots are generated for the date using facility hours and court duration.
- Existing pending/confirmed bookings mark overlapping slots `booked`/`pending`.
- Inactive courts and closed days produce no slots.
- Past slots on today are marked `past`.

### Booking

See [BOOKING_FLOW.md](BOOKING_FLOW.md) and [BOOKING_CONCURRENCY.md](BOOKING_CONCURRENCY.md).

Key rules: 1–8 continuous slots, 30-minute alignment, 30-day window, five-minute hold, no online payment, 4% commission split, zero recorded refund, cancellation only before start.

`GET /api/bookings` always returns the caller's own bookings regardless of role. Host and admin lists use their own endpoints.

### Reviews

- Caller must own the booking, state must be confirmed, and `endAt` must be in the past.
- One review per booking, enforced by schema plus pre-check.
- Comment trimmed; if present 10–1,000; otherwise `''`.
- Review and facility aggregate update use a transaction when supported.
- `facilityStats` recalculates rating from all reviews and review count.

### Dashboards

- Host counts only owned facilities/courts.
- Host “revenue” is gross `pricePaise` of confirmed bookings, not net host share.
- Admin revenue is also gross confirmed `pricePaise`; booking rows additionally expose commission and net.
- Admin facility count includes all statuses.

### Uploads

- `POST /api/uploads/image`, field `image`, host/admin only.
- Multer memory storage, 5 MB, JPEG/PNG/WebP.
- Cloudinary when all three credentials exist; otherwise writes `server/uploads/`.
- Cloudinary upload uses the `bookarena/facilities` folder with default upload options; no transformation or size cap beyond the 5 MB input limit is applied.
- Local filename is 16 random bytes + safe extension.
- The facility form uploads images one at a time through `/api/uploads/image`, then sends the returned URLs in facility JSON.
- Facility create/update routes do **not** accept multipart image files; they consume JSON image references.
- Failed facility creation cleans up only the facility/court records it created; it does not delete images already uploaded through the separate endpoint.
- There is no image deletion endpoint. Replaced/removed Cloudinary assets are not destroyed.
- `/uploads` and `/images` are served statically.

### Seed

`server/seed/seed.js` is idempotent and guarded. See section 15.

## 12. Booking concurrency

The complete implementation is documented in [BOOKING_CONCURRENCY.md](BOOKING_CONCURRENCY.md). The essential facts:

- One booking document covers 1–8 slots.
- The interval is expanded to 30-minute ISO occupancy keys.
- A unique partial multikey index on `{court, occupancyKeys}` for `pending|confirmed` is the concurrency authority.
- Pending holds expire after five minutes; expiry runs on request paths and every 60 seconds.
- Confirmation and cancellation are atomic conditional updates.
- No distributed lock or booking transaction is used.
- Duplicate occupancy insert becomes `409 SLOT_UNAVAILABLE`.
- Cancelled/expired bookings leave the partial index and release their slots immediately.

## 13. API response and error conventions

Success:

- Most reads/writes: `{ "data": ... }`.
- Paginated: `{ "data": [...], "pagination": { page, limit, total, pages } }`.
- Auth register/login/refresh: `{ "data": { "user": {...} } }`.
- Mutations often add a message: `{ "message": "...", "data": {...} }`.
- Deletes: `{ "message": "..." }`.

Errors:

```json
{
  "message": "Human-readable message",
  "code": "MACHINE_CODE",
  "errors": { "field": "message" }
}
```

`errors` is present for field validation and duplicate fields. `details` is included only when an `AppError` supplies it.

Common statuses:

| Status | Use |
|---|---|
| 200 | Read/update/action success |
| 201 | Register, create booking/facility/court/review |
| 400 | Validation, bad date, invalid slot/state input |
| 401 | Missing/invalid/expired auth, bad credentials |
| 403 | Role/ownership/blocked/CSRF/origin |
| 404 | Missing or unauthorized-to-see resource |
| 409 | Duplicate slot, duplicate identifier, invalid state transition |
| 410 | Expired hold on confirm |
| 413 | Oversized JSON/image |
| 429 | Rate limit |
| 500 | Unexpected error |

## 14. Server environment variables

Full reference: [ENVIRONMENT_VARIABLES.md](ENVIRONMENT_VARIABLES.md).

| Variable | Required | Default | Notes |
|---|---|---|---|
| `NODE_ENV` | No | `development` | `production` changes cookies, JWT secret requirement, limits |
| `PORT` | No | `5000` | API port |
| `MONGODB_URI` | Yes | none | Startup throws if empty |
| `JWT_SECRET` | Production | dev fallback | Production startup fails without it |
| `JWT_ACCESS_TTL` | No | `15m` | Parsed and capped at 1 hour |
| `JWT_REFRESH_TTL_DAYS` | No | `7` | Refresh/session lifetime |
| `CLIENT_URL` | No | `http://localhost:5173` | Exact CORS/origin origin |
| `TRUST_PROXY` | No | production `1`, dev `false` | Express trust proxy |
| `CLOUDINARY_CLOUD_NAME` | No | empty | All three needed for Cloudinary |
| `CLOUDINARY_API_KEY` | No | empty | |
| `CLOUDINARY_API_SECRET` | No | empty | Never expose to client |
| `ADMIN_EMAIL` | No | `admin@bookarena.dev` | Seed |
| `ADMIN_PASSWORD` | Production seed | `Admin@12345` | Required seed override in production |
| `ADMIN_NAME` | No | `Book Arena Admin` | Seed |

## 15. Scripts and seed system

| Script | Command | Purpose |
|---|---|---|
| `start` | `node src/server.js` | Production API |
| `dev` | `nodemon src/server.js` | Watch-mode API |
| `seed` | `node seed/seed.js` | Idempotent demo data |
| `test` | `node --test tests/*.test.js` | Node's built-in test runner |
| `dev:db` | `node scripts/dev-memory-db.js` | In-memory MongoDB on 27018 |

Seed behavior:

- Refuses production unless `ALLOW_SEED=true`.
- In production requires `ADMIN_PASSWORD`; defaults are rejected.
- Creates/updates an admin from `ADMIN_*`.
- Upserts demo accounts and profiles.
- Defines 12 facilities: 10 approved, 2 pending.
- Defines 29 courts and recomputes facility sports/prices.
- Removes only seed-owned demo bookings and their reviews, then recreates 13 bookings and 6 reviews.
- Upsert keys use slugs/emails; safe to rerun.
- Demo users: `admin@bookarena.dev`, `host@bookarena.dev`, `priya@bookarena.dev`, `customer@bookarena.dev`, `diya@bookarena.dev`, `kabir@bookarena.dev`.
- Passwords: `Admin@12345`, `Host@12345`, `Customer@12345` by role.
- Booking codes: `BK-DEMO-*`, `BK-SEED*`, `BK-PEND*`.

## 16. Testing

- Node's built-in `node:test` runner, run as `node --test tests/*.test.js`.
- Supertest for HTTP assertions and `mongodb-memory-server` for an isolated MongoDB.
- HTTP integration files set up their own memory server/fixtures; `fees.test.js` is a pure unit test. There is no shared `helper.js`.
- Nine test files: API, auth, booking concurrency, court lifecycle, facility validation, fees, legacy compatibility, profile and seed.
- Current reference result from `npm test --prefix server`: all tests pass (see [TESTING.md](TESTING.md) for the exact counts observed).
- The concurrency test fires 40 simultaneous creates for one slot and expects exactly one success.
- No test coverage report, no client tests, no E2E tests.

See [TESTING.md](TESTING.md).

## 17. Dependency map

```text
app.js
├── config/env
├── middleware/auth + error + notFound
├── controllers/upload (uploadsDir)
└── routes
    ├── auth → auth.controller → models/User, Session + session.service + utils/token,cookies,validation
    ├── users → user.controller → models/User + utils/validation
    ├── facilities → facility.controller → models/Facility,Court,Review + availability.service, geo, pagination
    ├── bookings → booking.controller → booking.service → models/Booking,Court,Facility; availability.service
    ├── reviews → review.controller → models/Review,Booking,Facility + facilityStats + transaction
    ├── host → host.* controllers → models/Facility,Court,Booking + facilityStats + booking.service
    ├── admin → admin.dashboard/facility/user/booking controllers → models/User,Facility,Court,Booking
    └── uploads → middleware/upload → upload.controller → Cloudinary/local fs
```

All routes use `asyncHandler`, `AppError.js` and shared `validation.js` helpers.

## 18. Extension guide

### Add an API endpoint

1. Create/extend a route module under `server/src/routes/`.
2. Apply `protect` and `allowRoles(...)`.
3. Wrap the controller in `asyncHandler`.
4. Mount the router in `app.js` (or the existing router).
5. Add the client service method and page wiring.
6. Add tests for success, validation and authorization.

### Add a controller method

- Read `req.user`, `req.params`, `req.query`, `req.body`.
- Validate/normalize with `validation.js`.
- Perform the ownership lookup; return `404` rather than leaking another owner's resource.
- Use `AppError` with a status and code.
- Return `{ data }` or `{ message, data }`.

### Add a service

Put logic in `services/` when it is shared across controllers, involves multi-step state transitions, or owns concurrency/invariants. Keep controllers thin for those paths. Export named functions.

### Add a model

- Create `models/Name.js` with `{ timestamps: true }`.
- Add enums/defaults/validation and explicit indexes.
- Avoid duplicating unique ownership rules in controllers only; enforce at the database where concurrency matters.
- Add fixtures/tests and update [DATABASE_DESIGN.md](DATABASE_DESIGN.md).

### Add middleware

- Signature `(req,res,next)` or `(err,req,res,next)`.
- Use `AppError`/the standard error shape.
- Register before routes that need it.
- Middleware that mutates authorization must load current database state if immediate revocation matters.

### Add validation

- Use helpers in `utils/validation.js` for type/length/enum/date/ObjectId.
- Collect field errors into a single `400 VALIDATION_ERROR` where possible.
- Mirror the rules in the client form so users get immediate feedback.

### Add a business feature

Follow the flow in [REQUEST_LIFECYCLE.md](REQUEST_LIFECYCLE.md), add the model/index/route/controller/service/tests, then update the feature map and docs. Never bypass `booking.service` for booking state changes.
