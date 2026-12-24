# Book Arena — System Architecture

Book Arena is one React single-page application, one Express API and one MongoDB database. The client and API are separate npm projects; the root package only orchestrates them.

```text
Browser
  React 18 + Vite SPA
  HttpOnly cookies
        │  JSON / multipart over /api
        ▼
Express 4 API (server/src/app.js)
  ├── Helmet, CORS, Origin guard, rate limits
  ├── auth + user routes
  ├── public facility/review routes
  ├── booking routes
  ├── host routes + /api/owner alias
  ├── admin routes
  ├── upload routes
  └── notFound → errorHandler
        │
        ├── MongoDB / Mongoose
        ├── Cloudinary (optional image storage)
        └── Mapbox (optional location search/map)
```

## Runtime topology

| Component | Entry point | Default port | Notes |
|---|---|---|---|
| Client dev server | `client/vite.config.js` | `5173` | Proxies `/api`, `/uploads`, `/images` to `5000` |
| API | `server/src/server.js` → `src/app.js` | `5000` | Express app + one-minute expiry sweep |
| MongoDB | external `MONGODB_URI` | user-supplied | Required at API startup |
| In-memory dev DB | `server/scripts/dev-memory-db.js` | `27018` | Started by root `npm run dev`; API only uses it if `MONGODB_URI` matches |

`scripts/dev.mjs` starts the in-memory DB first, waits for port `27018`, then starts API and Vite. It does not rewrite `MONGODB_URI`.

## Application layers

| Layer | Location | Responsibility |
|---|---|---|
| Routes | `server/src/routes/*.js` | Path, method, middleware composition |
| Middleware | `server/src/middleware/*.js` | Auth, roles, upload parsing, 404, error normalization |
| Controllers | `server/src/controllers/*.js` | Read request, validate shape, authorize resources, call models/services, shape response |
| Services | `server/src/services/*.js` | Booking creation/confirmation, availability/expiry, session rotation, facility stats |
| Models | `server/src/models/*.js` | Schema, validation, indexes, hooks, legacy normalization |
| Utilities | `server/src/utils/*.js` | Constants, errors, async wrapper, fees, geo, time, cookies, pagination, validation |
| Config | `server/src/config/*.js` | Environment and Mongoose connection |

There is no repository layer, message queue, separate worker process or payment service.

## Frontend structure

- `client/src/main.jsx` mounts `<App />` in React Strict Mode.
- `App.jsx` composes `ThemeProvider → BrowserRouter → ScrollToTop → AuthProvider → ToastProvider → Navbar → Routes`.
- Three layout families:
  - `PublicLayout` — Navbar (global) + public page + `Footer`.
  - `AuthShell` — standalone login/register split layout; no global Navbar or Footer.
  - `DashboardLayout` — global Navbar + role sidebar + page content; no Footer.
- `ProtectedRoute` blocks unauthenticated users and role mismatches after the initial `/auth/me` check.
- Feature state is local React state and URL state. Global providers exist only for auth, theme and toasts. There is no Redux/Zustand/React Query layer.

See [CLIENT.md](CLIENT.md).

## Backend structure

- `app.js` builds middleware and mounts routers.
- `server.js` connects to MongoDB, listens, starts the expiry interval and handles SIGINT/SIGTERM.
- All routes are mounted under `/api`, except static `/uploads` and `/images`.
- `/api/owner` mounts the same router object as `/api/host`.
- Errors flow to `notFound` then `errorHandler`.

See [SERVER.md](SERVER.md).

## Request lifecycle

```mermaid
sequenceDiagram
  participant U as User
  participant C as React page
  participant A as API client
  participant E as Express
  participant M as Middleware
  participant Ctl as Controller/service
  participant D as MongoDB

  U->>C: click / submit
  C->>A: api(path, options)
  A->>E: fetch credentials: include
  E->>M: Helmet/CORS/origin/rate limit/parser
  M->>M: protect + allowRoles (if protected)
  M->>Ctl: route handler
  Ctl->>D: Mongoose query/write
  D-->>Ctl: documents/result
  Ctl-->>A: { data, pagination? }
  A-->>C: payload or ApiError
  C-->>U: render / toast / navigate
```

A detailed trace is in [REQUEST_LIFECYCLE.md](REQUEST_LIFECYCLE.md).

## Authentication architecture

- Access JWT in `ba_access` HttpOnly cookie, path `/`, default 15 minutes, hard-capped at one hour.
- Refresh token is an opaque 48-byte random value in `ba_refresh`, path `/api/auth`, default 7 days.
- Only SHA-256 refresh hashes are stored in `sessions`.
- Refresh rotates in place: old hash moves to `previousTokenHash`, new hash becomes active.
- Replaying a previous hash revokes the entire `familyId`.
- `protect` verifies the JWT and reloads the user from MongoDB, so role changes and blocks apply immediately; revocation of a refresh session does not invalidate an already-issued access JWT before its short TTL.
- `allowRoles` checks the database-loaded role.
- State-changing requests require a trusted `Origin`; `SameSite=Lax` in development and `SameSite=None; Secure` in production.
- CSRF relies on SameSite + Origin checks, not a token.

See [AUTHENTICATION.md](AUTHENTICATION.md).

## Facility and court architecture

1. Host submits facility details with a confirmed GeoJSON point.
2. Optional courts can be included in the same request; the controller saves the facility, then courts, then recalculates stats. If a court fails, it cleans up the new facility and courts.
3. New facility is `pending`; no draft state exists.
4. Admin approves pending/rejected, rejects pending, or suspends approved.
5. A facility with **zero courts** is valid and can be approved.
6. Court create/update/delete recalculates `sports`, `startingPricePaise` and review-derived stats.
7. Court delete is permanent; bookings retain name snapshots.
8. Facility delete is allowed only with zero bookings and cascades courts.

Discovery reads `status: 'approved'` only. Facility cards expose approved-court aggregates, not individual court records. Detail loads active courts.

## Booking architecture

1. Client selects a continuous run of generated slots.
2. API validates court/facility/window/schedule/past/run length.
3. API writes a pending booking with occupancy keys and 5-minute expiry.
4. Unique partial multikey index resolves concurrency.
5. Client displays a countdown and confirms without payment.
6. Confirmation revalidates state and performs one atomic conditional update.
7. Cancellation performs one atomic conditional update and releases the slot through the partial index.
8. Expiry is lazy on request paths plus a 60-second interval.

See [BOOKING_FLOW.md](BOOKING_FLOW.md) and [BOOKING_CONCURRENCY.md](BOOKING_CONCURRENCY.md).

## Database architecture

Six collections: users, facilities, courts, bookings, reviews, sessions. Denormalized snapshots exist on bookings and image metadata. Derived caches exist on facilities. There are no SQL joins; Mongoose populate is used for selected responses.

See [DATABASE_DESIGN.md](DATABASE_DESIGN.md).

## External integrations

| Service | Use | When absent |
|---|---|---|
| Cloudinary | Facility images | Local filesystem under `server/uploads/`, served at `/uploads` |
| Mapbox | Location autocomplete, reverse geocoding, map picker, static map image | Location search/pin UI reports not configured; venue coordinates already saved still work; static map falls back to address panel |
| MongoDB | Persistence | API startup fails with a clear missing-URI/connection error |

No email, SMS, push, payment, analytics or monitoring provider is integrated.

## Build and deployment structure

- Client build: `npm run build` → `client/dist/`.
- No server transpilation; Node runs ES modules directly.
- No Dockerfile, CI workflow, `vercel.json`, `netlify.toml`, Procfile or deployment manifest exists.
- The client can be served by any static host; the API must run as a Node process, and `VITE_API_URL` must point to it.
- Cross-site cookies in production use `SameSite=None; Secure`, so HTTPS is required.
- `CLIENT_URL` must exactly match the browser origin for CORS and the origin guard.

See [DEPLOYMENT.md](DEPLOYMENT.md).

## Architectural constraints and trade-offs

- Availability filtering for distance loads approved facilities into memory, computes Haversine distance and paginates in JavaScript. This is deliberate for the small portfolio dataset, not a scalable geo pipeline.
- Discovery name search uses a regex rather than the existing text index.
- Access-token revocation is bounded by access-token TTL; only refresh rotation/revocation is immediate at the session layer.
- Standalone MongoDB cannot run review transactions; `withTransaction` falls back with a warning.
- The app has no client-side test suite or E2E automation.
