# Book Arena

**Live Demo:** https://book-arena-sainath-10.vercel.app/

**Find a court, pick a real time slot, and reserve it in a few steps.**

Book Arena is a sports-facility booking web app built with the MERN stack. Customers discover approved venues, see which slots are actually free, and hold a booking for a short time before they confirm it. Hosts list their facilities and courts. Admins keep the catalogue clean.

Book Arena does not take money online. It stores the booking total and a 4% platform commission as a record only. Customers pay the venue directly.

---

## What you can do

### As a customer

- Search approved facilities by name, sport, city, price, rating and amenities.
- Set a location and find venues within 80 km, sorted by distance.
- See live availability from the facility's opening hours and each court's slot length.
- Pick 1 to 8 continuous slots on one court and up to 30 days ahead.
- Hold the slots for five minutes, then confirm with no payment step.
- Cancel a future booking and release its slots.
- Leave one review after a confirmed booking ends.

### As a host

- Create a facility with photos, hours, pricing and an optional map pin.
- Add, edit, activate, deactivate and delete courts.
- Send a facility for admin review and resubmit it if it is rejected.
- Follow upcoming bookings and confirmed revenue from a dashboard.

### As an admin

- Approve, reject or suspend facilities.
- Block and unblock non-admin accounts.
- View platform metrics, all facilities and all bookings.

Public sign-up gives **customer** or **host** accounts. Admin accounts come from the seed script or the database.

---

## Quick start

**You need:** Node.js 20 or newer, npm, and MongoDB. You can also use the bundled in-memory database, so a local MongoDB install is optional.

```bash
# 1. Install dependencies for server and client
npm run install:all

# 2. Create your env files
cp server/.env.example server/.env
cp client/.env.example client/.env

# 3. Point the server at the in-memory database
#    Set this line in server/.env:
#    MONGODB_URI=mongodb://127.0.0.1:27018/bookarena

# 4. Seed demo data (first time only)
npm run seed

# 5. Start the database, API and client together
npm run dev
```

Open <http://localhost:5173>. The API runs on <http://localhost:5000>, and its health check is at <http://localhost:5000/api/health>.

`npm run dev` starts the in-memory MongoDB on port 27018, the API on 5000 and Vite on 5173. It waits for the database before it starts the API.

### Using your own MongoDB

Set this in `server/.env` instead, and start the database yourself:

```dotenv
MONGODB_URI=mongodb://127.0.0.1:27017/bookarena
```

Then run the two apps in separate terminals:

```bash
npm run dev --prefix server
npm run dev --prefix client
```

---

## Demo accounts

Run `npm run seed` to load these accounts and sample data:

| Role | Email | Password |
|---|---|---|
| Admin | `admin@bookarena.dev` | `Admin@12345` |
| Host | `host@bookarena.dev` | `Host@12345` |
| Host | `priya@bookarena.dev` | `Host@12345` |
| Customer | `customer@bookarena.dev` | `Customer@12345` |
| Customer | `diya@bookarena.dev` | `Customer@12345` |
| Customer | `kabir@bookarena.dev` | `Customer@12345` |

The seed is safe to run more than once. It updates demo users, facilities and courts in place, and it recreates only demo bookings. The demo set has 6 accounts, 12 facilities (10 approved, 2 pending), 29 courts, 13 bookings and 6 reviews.

These accounts are for local use only. Change the admin password before you seed any shared database.

---

## How a booking works

```text
Find an approved facility
  → pick a date and a run of free slots
  → create a pending hold (expires in 5 minutes)
  → confirm the hold (no payment)
  → confirmed booking, pay the venue directly
```

A few rules keep the schedule honest:

- Slots are 30 minutes wide and built in IST from each facility's hours.
- A booking covers 1 to 8 continuous slots on one court.
- A database-level unique index blocks two active bookings from taking the same slot, even under concurrent requests.
- Expired holds are cleared when bookings are read and by a one-minute sweep.
- Cancelling a future booking releases its slots. The recorded refund is always `0` because no online payment was taken.

---

## Architecture

```text
React SPA (client/)
  │ fetch('/api/...', credentials: 'include')
  ▼
Express API (server/src/app.js)
  ├── Helmet, CORS, origin guard, rate limits
  ├── auth, user, facility, booking, review routes
  ├── host (/api/owner alias), admin, upload routes
  ├── controllers → services → Mongoose models
  └── notFound → errorHandler
        │
        ├── MongoDB
        ├── Cloudinary (optional image storage)
        └── Mapbox (optional maps and location search)
```

### Tech stack

| Layer | Tools |
|---|---|
| Client | React 18, Vite 6, React Router 6, Tailwind CSS 3, Lucide icons |
| Server | Node.js 20+, Express 4, Mongoose 8 |
| Database | MongoDB (local, Atlas or the bundled in-memory server) |
| Auth | HttpOnly JWT access cookie and a rotating refresh session stored as a hash |
| Maps | Mapbox GL and Geocoding v6 (optional) |
| Images | Cloudinary when configured, otherwise local `server/uploads/` |
| Tests | Node test runner, Supertest, `mongodb-memory-server` |

### Design notes

- **Booking safety is enforced in the database.** Each 30-minute slot maps to an occupancy key in a unique partial index, so a race between two customers ends with one clear winner.
- **Sessions rotate.** Refresh tokens are random values stored only as SHA-256 hashes. Every refresh issues a new token. Reusing an old token revokes the whole session.
- **Holds expire on their own.** Pending bookings last five minutes. Confirmation rechecks the state in one atomic update.
- **Money is stored in paise.** All amounts are integers, so no rounding errors can build up.
- **Optional services fail soft.** Without Mapbox, map features hide and the rest of the app works. Without Cloudinary, images go to local disk.

---

## Project structure

```text
client/
  src/
    api/            fetch client, service map, Mapbox geocoding
    components/     layout, location, search, shared UI
    context/        auth, theme and toast providers
    hooks/          reusable hooks
    pages/          public, customer, host and admin pages
    utils/          constants, formatting, location, slots, maps
server/
  src/
    config/         env and database connection
    controllers/    HTTP request handlers
    middleware/     auth, upload, 404 and errors
    models/         User, Facility, Court, Booking, Review, Session
    routes/         route modules
    services/       availability, booking, sessions, facility stats
    utils/          validation, time, fees, tokens, cookies, geo
  scripts/          in-memory development database
  seed/seed.js      idempotent demo data
  tests/            backend test files
docs/               product, architecture, API, client and server docs
scripts/dev.mjs     starts database, API and Vite together
```

---

## Configuration

### Server (`server/.env`)

| Variable | Required | Default | Purpose |
|---|---|---|---|
| `PORT` | No | `5000` | API port |
| `NODE_ENV` | No | `development` | Changes cookie, CORS and rate-limit behavior |
| `CLIENT_URL` | No | `http://localhost:5173` | Allowed CORS and origin-guard origin |
| `MONGODB_URI` | Yes | — | MongoDB connection string |
| `JWT_SECRET` | Yes in production | dev-only fallback | Access-token signing secret |
| `JWT_ACCESS_TTL` | No | `15m` | Access-token lifetime, capped at one hour |
| `JWT_REFRESH_TTL_DAYS` | No | `7` | Refresh-session lifetime |
| `CLOUDINARY_CLOUD_NAME` | No | — | Cloudinary cloud name |
| `CLOUDINARY_API_KEY` | No | — | Cloudinary API key |
| `CLOUDINARY_API_SECRET` | No | — | Cloudinary API secret |
| `ADMIN_NAME` | No | `Book Arena Admin` | Seed admin display name |
| `ADMIN_EMAIL` | No | `admin@bookarena.dev` | Seed admin email |
| `ADMIN_PASSWORD` | No | `Admin@12345` | Seed admin password, required for a production seed |
| `TRUST_PROXY` | No | `0` locally, `1` in production | Number of trusted reverse-proxy hops |
| `ALLOW_SEED` | For a production seed | unset | Must be `true` to seed with `NODE_ENV=production` |
| `MEMORY_DB_PORT` | No | `27018` | Port for the in-memory database (`dev:db` only) |

### Client (`client/.env`)

| Variable | Required | Default | Purpose |
|---|---|---|---|
| `VITE_API_URL` | No | `/api` | API base URL |
| `VITE_MAPBOX_TOKEN` | No | — | Public Mapbox browser token. Map features hide when it is empty |
| `VITE_PROXY_TARGET` | No | `http://localhost:5000` | Vite dev proxy target |

Never put secrets in `VITE_*` variables. Vite sends them to the browser.

---

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start the in-memory database, API and client together |
| `npm run install:all` | Install `server/` and `client/` dependencies |
| `npm run seed` | Load demo data |
| `npm run build` | Build the client for production into `client/dist/` |
| `npm run dev --prefix server` | Run the API with nodemon |
| `npm run start --prefix server` | Run the API with node |
| `npm test --prefix server` | Run the backend tests |
| `npm run dev:db --prefix server` | Run the in-memory MongoDB on port 27018 |
| `npm run dev --prefix client` | Run the Vite dev server |
| `npm run preview --prefix client` | Preview the built client |

---

## Testing

```bash
npm test --prefix server
```

The backend suite uses Node's built-in test runner, Supertest and an in-memory MongoDB. It covers API behavior, authentication, booking concurrency, court lifecycle, facility validation, fee calculation, profile updates and seeding.

The client has no unit tests, and there are no browser end-to-end tests.

---

## API overview

All app endpoints live under `/api`. The main groups are:

| Group | Examples |
|---|---|
| Auth | `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/refresh`, `POST /api/auth/logout`, `GET /api/auth/me` |
| Users | `PATCH /api/users/me` |
| Facilities | `GET /api/facilities`, `GET /api/facilities/:slug`, `GET /api/facilities/:id/availability` |
| Bookings | `POST /api/bookings`, `GET /api/bookings`, `GET /api/bookings/:id`, `POST /api/bookings/:id/confirm`, `POST /api/bookings/:id/cancel` |
| Reviews | `POST /api/reviews` |
| Host | `/api/host/dashboard`, `/api/host/facilities`, `/api/host/facilities/:id/courts`, `/api/host/bookings` |
| Admin | `/api/admin/dashboard`, `/api/admin/users`, `/api/admin/facilities`, `/api/admin/bookings` |
| Uploads | `POST /api/uploads/image` |

See [docs/API_SPECIFICATION.md](docs/API_SPECIFICATION.md) for every endpoint, parameter and response shape.

---

## Documentation

- [docs/PRD.md](docs/PRD.md) — product purpose, roles, user journeys and rules
- [docs/SYSTEM_ARCHITECTURE.md](docs/SYSTEM_ARCHITECTURE.md) — system structure and request flow
- [docs/API_SPECIFICATION.md](docs/API_SPECIFICATION.md) — complete API reference
- [docs/CLIENT.md](docs/CLIENT.md) — frontend guide
- [docs/SERVER.md](docs/SERVER.md) — backend guide

---

## Limitations

Book Arena is a portfolio project, not a commercial product. What it does not have:

- No online payment, refunds, payouts, tax or invoices.
- No email, SMS, push notifications or analytics.
- No draft facility status. New facilities start as `pending`.
- No client tests, end-to-end tests, CI workflow, containers or deployment files.
- No admin booking-detail page. The API supports it, but no screen uses it yet.
- Some cancel screens mention refunds, but the backend always records `0`.
- The facility edit form shows a courts section, but facility updates ignore it. Use the courts page instead.
- After login, the app always returns to `/` and ignores the `?redirect=` value.

For production use, add HTTPS, set a strong `JWT_SECRET`, change `ADMIN_PASSWORD`, set `CLIENT_URL` to your exact site origin, and use a real MongoDB instance with backups.
