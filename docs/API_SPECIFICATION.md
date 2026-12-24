# Book Arena — API Specification

Base URL: `/api`. All responses are JSON. Authentication uses HttpOnly cookies; there is no bearer-token header flow.

Source of truth: `server/src/app.js`, `server/src/routes/*.js`, `server/src/controllers/*.js`, `server/src/services/*.js`.

## Conventions

### Success envelope

Most endpoints return:

```json
{ "data": { } }
```

List endpoints add:

```json
{
  "data": [],
  "pagination": { "page": 1, "limit": 12, "total": 0, "pages": 1 }
}
```

`GET /api/health` is the exception: it returns `{ "status": "ok", "uptime": 123.45 }` directly.

### Error envelope

`server/src/middleware/error.js` returns:

```json
{
  "message": "Human-readable message",
  "code": "ERROR_CODE",
  "errors": { "field": "Field message" },
  "details": []
}
```

`errors` and `details` appear only when supplied. Server errors (`>= 500`) are logged and replaced with a generic message.

Common codes: `VALIDATION_ERROR`, `INVALID_ID`, `AUTH_REQUIRED`, `INVALID_CREDENTIALS`, `ACCOUNT_DISABLED`, `FORBIDDEN`, `NOT_FOUND`, `INVALID_STATE`, `BUSINESS_RULE_VIOLATION`, `EMAIL_EXISTS`, `USERNAME_EXISTS`, `SLOT_UNAVAILABLE`, `SLUG_EXISTS`, `COURT_NAME_EXISTS`, `REVIEW_EXISTS`, `BOOKING_CODE_CONFLICT`, `DUPLICATE_KEY`, `RATE_LIMITED`, `CSRF_BLOCKED`, `SESSION_REVOKED`, `UPLOAD_FAILED`, `UPLOAD_ERROR`, `PAYLOAD_TOO_LARGE`.

Common statuses: `200`, `201`, `204`, `400`, `401`, `403`, `404`, `409`, `410`, `413`, `422`, `500`, `502`.

### Authentication and roles

- `protect` reads `ba_access` from the HttpOnly cookie, verifies the JWT, reloads the user, rejects inactive accounts and normalizes legacy roles.
- Role checks come from the database user, never from the token or request body.
- Host ownership failures return `404`, not `403`, to avoid id enumeration.
- `POST /api/auth/refresh`, login and registration are rate-limited separately.
- Every non-GET/HEAD/OPTIONS request passes an Origin allow-list check.

### Pagination

`parsePagination` clamps:

- `page`: minimum `1`, default `1`
- `limit`: minimum `1`, maximum `50`
- defaults: facilities/reviews/customer bookings `12`; host/admin lists `20`

### Time and money

- Times are ISO strings in API payloads; slots and opening hours are interpreted in `Asia/Kolkata`.
- Money fields ending in `Paise` are integers.
- `maxPrice` query input is rupees and is multiplied by 100.
- Booking date window: today through 30 days ahead, inclusive in IST.

## Health

| Method | Endpoint | Auth | Response |
|---|---|---|---|
| GET | `/api/health` | Public | `{ status: "ok", uptime: number }` |

## Authentication

Source: `server/src/routes/auth.routes.js`, `server/src/controllers/auth.controller.js`.

| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| POST | `/api/auth/register` | Public | Create customer/host account and start a session |
| POST | `/api/auth/login` | Public | Verify credentials and start a session |
| POST | `/api/auth/refresh` | Refresh cookie | Rotate refresh token and mint an access token |
| POST | `/api/auth/logout` | Public | Revoke the current refresh session if present and clear cookies |
| POST | `/api/auth/logout-all` | Any authenticated role | Revoke every active session for the user |
| GET | `/api/auth/me` | Any authenticated role | Return the current user |

### Registration body

```json
{
  "name": "Aarav Sharma",
  "username": "aarav_sharma",
  "email": "aarav@example.com",
  "phone": "9876543210",
  "password": "Password123",
  "role": "customer"
}
```

Validation:

- `name`, `username`, `email`, `phone`, `password` required.
- username: 3–20 ASCII letters, numbers or underscores.
- email: basic email pattern; stored lowercase.
- phone: Indian mobile `[6-9]` + 9 digits, optional `+91`/leading `0`; stored `+91XXXXXXXXXX`.
- password: 8–72 characters.
- role: `customer` or `host`; legacy `owner` is accepted and stored as `host`; `admin` is rejected.
- duplicate email → `409 EMAIL_EXISTS`; duplicate username (case-insensitive via `normalizedUsername`) → `409 USERNAME_EXISTS`.

Success: `201 { data: { user } }`, with access and refresh cookies.

### Login body

```json
{ "email": "customer@bookarena.dev", "password": "Customer@12345" }
```

Success: `200 { data: { user } }`. Unknown email and wrong password both return `401 INVALID_CREDENTIALS` with the same message. Blocked account → `403 ACCOUNT_DISABLED`.

### Refresh

No body. Requires `ba_refresh` cookie scoped to `/api/auth`. Success returns a rotated refresh cookie and `200 { data: { user } }`.

Reuse of a rotated token revokes the entire session family and returns `401 SESSION_REVOKED`. Missing/invalid/expired token → `401 AUTH_REQUIRED`.

### Logout and logout-all

Both return `204` with no body and clear `ba_access`, `ba_refresh` and the legacy `token` cookie. `logout` does not require a valid access token; it revokes the refresh session if the cookie exists.

## Current user

| Method | Endpoint | Auth | Body |
|---|---|---|---|
| PATCH | `/api/users/me` | Any authenticated role | `name`, `username`, `phone`, `avatar` |

- `name`: minimum 2 characters after trim.
- `username`: same 3–20 pattern; uniqueness checked case-insensitively.
- `phone`: empty string clears it; otherwise must normalize to an Indian mobile.
- `avatar`: `{ url, publicId }`, a URL string, or `null`/empty to clear.
- Email and role cannot be changed here.
- Success: `200 { data: { user } }`.

## Facilities (public)

Source: `server/src/routes/facility.routes.js`, `server/src/controllers/facility.controller.js`.

| Method | Endpoint | Query/body | Response |
|---|---|---|---|
| GET | `/api/facilities` | discovery query params | approved facility cards + pagination |
| GET | `/api/facilities/:slug` | optional `lat`, `lng` | facility, active courts and 8 latest reviews |
| GET | `/api/facilities/:id/availability` | required `date=YYYY-MM-DD` | courts and generated slots |
| GET | `/api/facilities/:id/reviews` | `page`, `limit` | public reviews + pagination |

### Discovery query parameters

| Parameter | Behavior |
|---|---|
| `search` or `q` | Case-insensitive facility **name** regex; address text is not searched |
| `sport` | Exact value in the facility's active-court `sports` array |
| `city` | Exact case-insensitive `address.city` |
| `maxPrice` | Rupees; matches `startingPricePaise <= maxPrice * 100` |
| `minRating` | Matches `ratingAverage >= minRating` |
| `amenities` | Comma-separated; requires all listed amenities |
| `sort` | `recommended` (default), `price_asc`, `rating_desc`, `newest`; `nearest` when coordinates are supplied |
| `lat`, `lng` | Both required together; invalid/partial coordinates → `400 VALIDATION_ERROR` |
| `page`, `limit` | Clamped pagination; default limit 12, max 50 |

Location-aware behavior:

- Haversine straight-line distance, not road distance.
- Results with no location or more than **80 km** away are excluded.
- Distance filtering and sorting happen before pagination.
- Without `lat/lng`, each card has `distanceKm: null`.

Card fields: `id`, `slug`, `name`, `area`, `city`, `coverImage`, `sports`, `amenities`, `startingPricePaise`, `ratingAverage`, `reviewCount`, `createdAt`, `distanceKm`.

### Facility detail

- Only `status: "approved"` is public; otherwise `404 NOT_FOUND`.
- Response shape: `{ data: { facility, reviews } }`; the facility includes canonical data (legacy `owner` removed), `distanceKm`, and **active** courts only.
- Reviews are the latest 8, with customer names shortened by `reviewDisplayName`.
- Querying with only one of `lat`/`lng` returns `400`.

### Availability

- `date` must match `YYYY-MM-DD`; otherwise `400`.
- Outside today..+30 days → `422 BUSINESS_RULE_VIOLATION`.
- Facility closed that IST weekday → `422`.
- Inactive/nonexistent facility → `404`.
- Courts are active only. Each slot state is `available`, `pending`, `booked` or `past`.
- Pending/confirmed bookings are loaded for the day; pending expired holds are expired first.

## Bookings

Source: `server/src/routes/booking.routes.js`, `server/src/controllers/booking.controller.js`, `server/src/services/booking.service.js`.

| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| POST | `/api/bookings` | customer, host | Create a pending hold for 1–8 continuous slots |
| GET | `/api/bookings` | any authenticated role | List the caller's own bookings |
| GET | `/api/bookings/:id` | customer, facility host, admin | Booking detail |
| POST | `/api/bookings/:id/cancel` | customer, facility host, admin | Cancel and release occupancy |
| POST | `/api/bookings/:id/confirm` | customer, host | Confirm the caller's own hold |

### Create body

```json
{ "courtId": "665...", "startAt": "2026-11-20T13:30:00.000Z", "slotCount": 2 }
```

Rules:

- court must exist, be active, and belong to an approved facility;
- start must be a valid 30-minute-aligned slot in the facility's schedule;
- start must be in the future and within the 30-day window;
- facility must be open that IST weekday;
- `slotCount` integer 1–8 and the run must not pass closing time;
- price is the sum of the selected generated slots;
- duration is `slotCount × court.slotDurationMinutes`;
- status `pending`, `expiresAt` now + 5 minutes;
- occupancy keys are one per 30-minute cell across the whole run.

Responses: `201 { data: { booking } }`; validation `400`; unknown court `404`; inactive/not-approved/outside rules `422`; overlap `409 SLOT_UNAVAILABLE`; invalid id `400 INVALID_ID`.

### List my bookings

- Only `customer: req.user._id`, regardless of role.
- Query `status` filters the booking status.
- Adds computed `canCancel`, `canReview`, `hasReview`.
- `canCancel`: pending/confirmed and start in future.
- `canReview`: confirmed, ended, no review.
- Default limit 12, max 50.

### Booking detail

- Customer sees own booking; facility host sees bookings at owned facilities; admin sees any.
- Other users get `404`.
- Host sees customer phone masked unless booking is confirmed.
- Includes one `review` (or `null`) and flags.

### Confirm

- Only the booking's customer can confirm; a host route role does not let a host confirm another customer's booking.
- Already confirmed: returns the booking (idempotent read).
- Expired hold: `410 INVALID_STATE`.
- Cancelled/other status: `422 INVALID_STATE`.
- Rechecks active court, approved facility, future start and hold expiry.
- Atomic `findOneAndUpdate({ status: 'pending', expiresAt: > now, startAt: > now })`; race loser gets `409 INVALID_STATE`.
- No payment record is created.

### Cancel

Body: optional `{ "reason": "..." }`.

- Only pending/confirmed bookings with a future start may be cancelled.
- Any of customer, owning host or admin may cancel.
- Atomic conditional update sets status `cancelled`, `cancelledBy`, reason, timestamp and `refundAmountPaise: 0`.
- Response: `200 { data: { booking, refundAmountPaise: 0 } }`.
- There is no provider refund.

## Reviews

| Method | Endpoint | Auth | Body |
|---|---|---|---|
| POST | `/api/reviews` | customer, host | `{ bookingId, rating, comment? }` |

- Only the booking's customer may review.
- Booking must be `confirmed` and already ended.
- Rating must be an integer 1–5.
- Comment is optional; if supplied, trimmed length must be 10–1,000 characters.
- One review per booking; duplicate → `409 REVIEW_EXISTS`.
- Booking not owned → `403`; not confirmed/not ended → `422`.
- Success: `201 { data: { review, facilityRating } }`.
- Review creation and facility-stat recalculation use a transaction when supported; standalone MongoDB falls back to non-transactional writes.

## Host routes

All host routes require `protect` + `allowRoles('host')`.

Source: `server/src/routes/host.routes.js`.

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/host/dashboard` | Counts, confirmed gross revenue, facilities, 6 recent bookings |
| GET | `/api/host/facilities` | Host's facilities with court counts |
| POST | `/api/host/facilities` | Create and publish a facility, optional courts |
| GET | `/api/host/facilities/:id` | Owned facility plus all courts |
| PATCH | `/api/host/facilities/:id` | Update facility details |
| DELETE | `/api/host/facilities/:id` | Delete facility if it has no bookings |
| POST | `/api/host/facilities/:id/submit` | Resubmit a rejected facility |
| GET | `/api/host/facilities/:id/courts` | List all courts, active and inactive |
| POST | `/api/host/facilities/:id/courts` | Create court |
| PATCH | `/api/host/facilities/:id/courts/:courtId` | Update court or toggle `isActive` |
| DELETE | `/api/host/facilities/:id/courts/:courtId` | Permanently delete court |
| GET | `/api/host/bookings` | Bookings across owned facilities |
| POST | `/api/host/bookings/:id/cancel` | Same cancellation handler as `/api/bookings/:id/cancel` |

`/api/owner/*` mounts the identical router for compatibility.

### Facility create/update body

```json
{
  "name": "Kickoff Turf Arena",
  "description": "At least 40 characters...",
  "phone": "9876543210",
  "address": {
    "line1": "Plot 42",
    "area": "Gachibowli",
    "landmark": "",
    "city": "Hyderabad",
    "state": "Telangana",
    "pincode": "500032"
  },
  "location": {
    "type": "Point",
    "coordinates": [78.3489, 17.4401],
    "latitude": 17.4401,
    "longitude": 78.3489,
    "formattedAddress": "...",
    "city": "Hyderabad",
    "locality": "Gachibowli"
  },
  "images": [{ "url": "https://...", "publicId": "..." }],
  "amenities": ["parking", "floodlights"],
  "rules": "No metal studs.",
  "openingTime": "06:00",
  "closingTime": "23:00",
  "openDays": [0, 1, 2, 3, 4, 5, 6],
  "courts": []
}
```

Facility validation:

- `name` 3–120; `description` 40–2,000;
- `address.line1`, `address.area`, `address.city` required;
- valid GeoJSON point required to create; invalid coordinates also rejected on update;
- at least one open day; closing later than opening; 30-minute time strings;
- images max 6; amenities enum; rules max 500;
- slug generated from name + city and made unique with suffixes;
- new facility status `pending`;
- optional courts are created in the same request; if a court write fails, the newly created courts and facility are deleted as compensating cleanup (not a transaction).

`PATCH` semantics:

- Only fields present are changed.
- Schedule changes (`openingTime`, `closingTime`, `openDays`) are blocked with `409` when future pending/confirmed bookings exist.
- Name change regenerates the slug.
- `courts` is **not** processed by `PATCH`; use court endpoints.

Delete facility:

- `204` on success.
- `409` if **any** booking exists for the facility.
- Deletes its courts first.

Resubmit:

- Only `rejected → pending`; `409` otherwise.
- Revalidates facility content, including map location; courts are not required.

### Court body

```json
{
  "name": "Turf A",
  "sport": "football",
  "environment": "outdoor",
  "surface": "Artificial grass",
  "capacity": 12,
  "pricePerSlotPaise": 120000,
  "slotDurationMinutes": 60,
  "isActive": true
}
```

- `name` 1–60; exact-name uniqueness within facility at the database level.
- sport from the ten supported values; environment `indoor|outdoor`.
- price integer 1–2,000,000 paise (₹20,000); slot duration 30/60/90/120.
- create toggles default active; update supports partial fields.
- delete is permanent and returns `200 { data: { deleted: true } }`.
- court changes recalculate facility `sports`, `startingPricePaise`, `ratingAverage`, `reviewCount`; rating is recalculated from reviews.

### Host bookings query

`facility`, `status`, `from`, `to`, `page`, `limit`. A facility filter must belong to the host or returns `404`. Customer phone is masked unless status is `confirmed`.

## Admin routes

All admin routes require `protect` + `allowRoles('admin')`.

Source: `server/src/routes/admin.routes.js`.

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/admin/dashboard` | Counts and confirmed gross revenue |
| GET | `/api/admin/users` | Search/filter users |
| PATCH | `/api/admin/users/:id/status` | Block/unblock |
| GET | `/api/admin/facilities` | List by status/search |
| GET | `/api/admin/facilities/:id` | Facility plus all courts |
| POST | `/api/admin/facilities/:id/approve` | Approve pending/rejected |
| POST | `/api/admin/facilities/:id/reject` | Reject pending with reason |
| POST | `/api/admin/facilities/:id/suspend` | Suspend approved with reason |
| GET | `/api/admin/bookings` | Platform booking list |
| GET | `/api/admin/bookings/:id` | Booking detail |

### Dashboard response fields

`users`, `hosts`, `facilities`, `pendingFacilities`, `bookings`, `confirmedRevenuePaise`.

Revenue is the sum of `pricePaise` for **confirmed** bookings, not host net.

### Users

Query: `search` (name/email regex), `role` (normalized; matches legacy aliases), `isActive` (`true`/`false`), pagination.

Status body: `{ "isActive": true|false }`. Non-boolean → `400`. Admin accounts cannot be blocked here → `403 FORBIDDEN`.

### Facility moderation

- Approve: only `pending` or `rejected`; no courts required; clears rejection reason; `409` otherwise.
- Reject: only `pending`; non-empty `reason` required; stores reason.
- Suspend: only `approved`; non-empty `reason` required; removes from public discovery.
- All return `200 { data: { facility } }`.

### Admin bookings

Query: `status`, `facility`, `from`, `to`, `page`, `limit`. Returns populated customer (name/email/phone), facility name and court name/sport. No admin cancel endpoint is exposed in the admin router.

## Uploads

| Method | Endpoint | Auth | Content type |
|---|---|---|---|
| POST | `/api/uploads/image` | host, admin | `multipart/form-data`, field `image` |

- Accepted MIME types: JPEG, PNG, WebP.
- Maximum 5 MB.
- Missing file → `400 VALIDATION_ERROR`; wrong type → `400 UNSUPPORTED_TYPE`; oversized → `413 PAYLOAD_TOO_LARGE`.
- Cloudinary configured: uploads to `bookarena/facilities` and returns `{ url, publicId }`.
- Cloudinary absent: writes a random filename under `server/uploads/` and returns `{ url, publicId, local: true }` using the API host.
- Cloudinary upload failure returns `502 UPLOAD_FAILED`.
- Static routes: `/uploads/*` and `/images/*`.

## Route aliases and static paths

- `/api/owner/*` → same host router as `/api/host/*`.
- Legacy cookie `token` is cleared but never read.
- `GET` requests do not require an `Origin` header for CSRF checks; state-changing browser requests do.
