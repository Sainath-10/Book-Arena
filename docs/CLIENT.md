# Book Arena — Client Guide

This is a guide to the actual `client/` application, not a generic React tutorial. All paths are relative to the repository root.

## 1. Client overview

The client is a React 18 single-page application built with Vite 6 and React Router 6. It is responsible for:

- public discovery and facility detail;
- location search, map selection and browser geolocation;
- login/registration/profile;
- slot selection, checkout countdown and confirmation;
- customer, host and admin dashboards;
- client-side validation, toasts, loading/error states and theme.

It communicates with the API through `window.fetch`, always with `credentials: 'include'`, so the HttpOnly access/refresh cookies travel automatically. It does not read or store tokens in JavaScript.

## 2. Complete client folder structure

```text
client/
  .env.example
  index.html
  package.json
  package-lock.json
  postcss.config.js
  tailwind.config.js
  vite.config.js
  public/
    favicon.svg
    images/default-facility.svg
  src/
    main.jsx
    App.jsx
    index.css
    api/
      client.js
      geocoding.js
      index.js
    components/
      FacilityCard.jsx
      ImageUploader.jsx
      Logo.jsx
      ProfileCompletionBanner.jsx
      StatCard.jsx
      layout/
        AuthShell.jsx
        DashboardLayout.jsx
        Footer.jsx
        Navbar.jsx
        ProtectedRoute.jsx
        PublicLayout.jsx
        ScrollToTop.jsx
      location/
        LocationMenu.jsx
        MapPickerModal.jsx
      search/
        UnifiedSearch.jsx
      ui/
        AmenityIcon.jsx
        BackButton.jsx
        Button.jsx
        DatePicker.jsx
        Dropdown.jsx
        Feedback.jsx
        Form.jsx
        ImageWithFallback.jsx
        Modal.jsx
        Pagination.jsx
        Rating.jsx
        SectionHeading.jsx
        SportIcon.jsx
        ThemeToggle.jsx
    context/
      AuthContext.jsx
      ThemeContext.jsx
      ToastContext.jsx
    hooks/
      useScrollToError.js
    pages/
      admin/
        Bookings.jsx
        Dashboard.jsx
        Facilities.jsx
        Users.jsx
      customer/
        BookingDetail.jsx
        BookingResult.jsx
        Checkout.jsx
        MyBookings.jsx
        Profile.jsx
      host/
        Bookings.jsx
        Courts.jsx
        Dashboard.jsx
        Facilities.jsx
        FacilityForm.jsx
      public/
        About.jsx
        Discover.jsx
        FacilityDetail.jsx
        Home.jsx
        Login.jsx
        NotFound.jsx
        Privacy.jsx
        Register.jsx
    utils/
      constants.js
      coordinates.js
      format.js
      location.js
      maps.js
      slotSelection.js
```

`client/dist/` is generated build output and ignored by Git.

## 3. Application entry point

Actual sequence:

1. Browser loads `client/index.html`.
2. An inline script applies the stored/system theme before paint.
3. `<div id="root">` is the mount point.
4. `/src/main.jsx` loads `index.css` and renders `<React.StrictMode><App /></React.StrictMode>`.
5. `App.jsx` creates the provider/router tree.

```text
index.html
  → src/main.jsx
    → ReactDOM.createRoot(#root)
      → ThemeProvider
        → BrowserRouter
          → ScrollToTop
          → AuthProvider
            → ToastProvider
              → Navbar
              → Routes
```

Provider order matters:

- `ThemeProvider` applies the `dark` class and color scheme.
- `BrowserRouter` provides navigation and location.
- `AuthProvider` performs the initial `/auth/me` check.
- `ToastProvider` renders notifications above the page.

`Navbar` is outside `<Routes>`, so it stays mounted during navigation. `ScrollToTop` resets scroll on pathname/hash changes.

## 4. Routing architecture

Routes are declared in `client/src/App.jsx`.

| Path | Layout | Guard | Page component |
|---|---|---|---|
| `/` | PublicLayout | none | `pages/public/Home.jsx` |
| `/facilities` | PublicLayout | none | `pages/public/Discover.jsx` |
| `/facilities/:slug` | PublicLayout | none | `pages/public/FacilityDetail.jsx` |
| `/about` | PublicLayout | none | `pages/public/About.jsx` |
| `/privacy` | PublicLayout | none | `pages/public/Privacy.jsx` |
| `/checkout/:bookingId` | PublicLayout | customer or host | `pages/customer/Checkout.jsx` |
| `/bookings/:id/result` | PublicLayout | customer or host | `pages/customer/BookingResult.jsx` |
| `*` | PublicLayout | none | `pages/public/NotFound.jsx` |
| `/login` | none (`AuthShell` inside page) | none (redirects if logged in) | `pages/public/Login.jsx` |
| `/register` | none (`AuthShell` inside page) | none (redirects if logged in) | `pages/public/Register.jsx` |
| `/owner/*` | none | none | `LegacyOwnerRedirect` |
| `/dashboard/bookings` | DashboardLayout | customer or host | `pages/customer/MyBookings.jsx` |
| `/dashboard/bookings/:id` | DashboardLayout | customer or host | `pages/customer/BookingDetail.jsx` |
| `/dashboard/profile` | DashboardLayout | customer or host | `pages/customer/Profile.jsx` |
| `/host` | DashboardLayout | host | `pages/host/Dashboard.jsx` |
| `/host/facilities` | DashboardLayout | host | `pages/host/Facilities.jsx` |
| `/host/facilities/new` | DashboardLayout | host | `pages/host/FacilityForm.jsx` |
| `/host/facilities/:id` | DashboardLayout | host | `pages/host/FacilityForm.jsx` |
| `/host/facilities/:id/courts` | DashboardLayout | host | `pages/host/Courts.jsx` |
| `/host/bookings` | DashboardLayout | host | `pages/host/Bookings.jsx` |
| `/admin` | DashboardLayout | admin | `pages/admin/Dashboard.jsx` |
| `/admin/facilities` | DashboardLayout | admin | `pages/admin/Facilities.jsx` |
| `/admin/users` | DashboardLayout | admin | `pages/admin/Users.jsx` |
| `/admin/profile` | DashboardLayout | admin | `pages/customer/Profile.jsx` |
| `/admin/bookings` | DashboardLayout | admin | `pages/admin/Bookings.jsx` |

### Guards and redirects

`ProtectedRoute`:

1. While `AuthContext.loading` is true, renders a page loader.
2. Without a user, redirects to `/login?redirect=<encoded current path+search>`.
3. With the wrong role, redirects to `/` (not a role-specific dashboard).
4. Otherwise renders `<Outlet />`.

Important actual behavior: `Login.jsx` **ignores** the `redirect` query and always navigates to `/` after a successful login. `Register.jsx` also returns to `/`.

`LegacyOwnerRedirect` rewrites `/owner/...` to `/host/...` for old bookmarks. The host guard still applies.

`*` is a child of `PublicLayout`, so an unknown public URL gets the public footer and NotFound page.

### Route-level layout nesting

```text
PublicLayout
  ├── Home / Discover / FacilityDetail / About / Privacy
  ├── ProtectedRoute(customer,host)
  │     ├── Checkout
  │     └── BookingResult
  └── NotFound

Login / Register (AuthShell, no router layout)
LegacyOwnerRedirect

ProtectedRoute(any of customer,host)
  └── DashboardLayout
        ├── MyBookings
        ├── BookingDetail
        └── Profile

ProtectedRoute(host)
  └── DashboardLayout
        ├── HostDashboard
        ├── HostFacilities / FacilityForm / HostCourts / HostBookings

ProtectedRoute(admin)
  └── DashboardLayout
        ├── AdminDashboard / AdminFacilities / AdminUsers
        ├── Profile
        └── AdminBookings
```

## 5. Layout and navigation

### Navbar

File: `client/src/components/layout/Navbar.jsx`.

- Fixed floating bar; hidden entirely on `/login` and `/register`.
- Brand links home.
- Location control visible to non-admin users.
- Explore link for non-admin users; customer “My bookings”; host/admin “Dashboard”.
- Theme toggle.
- Logged out: **Log in** and **Create account** buttons (desktop and mobile menu).
- Logged in: profile avatar links to `/admin/profile` for admins or `/dashboard/profile` otherwise. No logout button in the navbar.
- Mobile drawer includes navigation, profile, and logged-out auth buttons.

Changing location on `/facilities` updates URL `lat/lng/place` and removes `page`; clearing removes location params and resets `sort=nearest`.

### Footer

File: `client/src/components/layout/Footer.jsx`.

Rendered only by `PublicLayout`. It contains brand copy, Explore links, About/Privacy, social platform links, and the copyright line. It does **not** contain Create account and is **not** shared with dashboards or auth pages.

### PublicLayout

File: `client/src/components/layout/PublicLayout.jsx`.

- Reserves top padding for the fixed navbar except on Home.
- Renders `<Outlet />` and the shared Footer.

### DashboardLayout

File: `client/src/components/layout/DashboardLayout.jsx`.

- Fixed global Navbar remains above it.
- Desktop sidebar; mobile drawer.
- Role-specific links:
  - customer: Profile, My bookings
  - host: Profile, Dashboard, Facilities, Bookings, My bookings
  - admin: Profile, Dashboard, Facilities, Users, Bookings
- User card with logout action.
- Renders `ProfileCompletionBanner` and `<Outlet />`.
- No Footer.

### AuthShell

File: `client/src/components/layout/AuthShell.jsx`.

- Two-column desktop layout with promotional image/panel.
- Logo + theme toggle in the form column.
- No global Navbar or Footer.
- Used by Login and the two-step Register wizard.
- On mobile, the promotional panel is hidden.

## 6. Pages explained individually

### `pages/public/Home.jsx`

Purpose: marketplace landing page.

- Data: `facilityApi.list({ limit: 6, sort: nearest|recommended, lat/lng? })`.
- State: stored location, featured facilities, loading, error, reload key.
- Interactions: location menu, “Find courts near me”, sport/category/popular links, host CTA.
- Loading: six skeleton cards.
- Error: `ErrorState` with retry.
- Empty: “No facilities yet”.
- Dependencies: `FacilityCard`, `ImageWithFallback`, `SportIcon`, `LocationMenu`, `SectionHeading`, `Feedback`, `location` utilities.

### `pages/public/Discover.jsx`

Purpose: filterable catalogue.

- Data: `facilityApi.list` with lat/lng, search, sport, maxPrice, minRating, amenities, sort, page, limit 12; abort controller per request.
- State: filters derived from URL, facilities, pagination, loading, error, filter modal, reload key.
- Interactions: search/facility suggestions, location select/clear, sport/sort dropdowns, price input, rating pills, amenity buttons, clear all, pagination, mobile filter modal.
- Loading: six skeleton cards.
- Error: retry.
- Empty: filter-aware empty state with Clear filters.
- URL is the source of truth for filters/location/page.

### `pages/public/FacilityDetail.jsx`

Purpose: venue detail and booking start.

- Data: `facilityApi.getBySlug` with optional origin; `facilityApi.availability(facilityId, date)`; `bookingApi.create`.
- State: facility, reviews, loading/error, gallery index, search origin, date, availability, selected court/start/count, booking loading.
- Interactions: gallery/lightbox keyboard/swipe, date picker, slot click to start/trim/extend a continuous run, duration +/- up to 8 slots, book button, directions link.
- Booking: if unauthenticated, navigates to `/login?redirect=...` (and Login then ignores it and sends the user home); otherwise creates a hold and navigates to `/checkout/:bookingId`.
- Conflict: on `409`, reloads availability.
- Loading: page loader / availability skeleton.
- Error: facility error state with retry; availability inline error.
- Empty: no active courts / no slots.
- Backend dependencies: public facility/detail/availability, booking create.

### `pages/public/Login.jsx`

- AuthShell, email/password fields, client validation, inline server errors, session-expiry note.
- Calls `useAuth().login`.
- On success: toast and navigate `/`.
- If already authenticated: redirect `/`.
- No `redirect` query handling.

### `pages/public/Register.jsx`

- Two-step wizard: role card first (Player/Host), then details.
- `?role=host` preselects host.
- Client validation mirrors API username/email/phone/password rules.
- Password confirmation is client-only; not sent as a separate field.
- Calls `useAuth().register({ name, username, email, phone, password, role })`.
- On success: toast and navigate `/`.
- Contextual hints appear on focus; errors replace hints.

### `pages/public/About.jsx`

Static product explanation and links to discovery/host registration. No API calls.

### `pages/public/Privacy.jsx`

Static privacy summary describing account data, bookings/reviews, sessions, cookies/localStorage and third parties. No API calls. It is product copy, not legal advice.

### `pages/public/NotFound.jsx`

Static 404 with links home. Rendered by the public wildcard route.

### `pages/customer/Checkout.jsx`

Purpose: review/confirm a pending hold.

- Data: `bookingApi.get(bookingId)`; `bookingApi.confirm`.
- State: booking, loading/error, confirming, countdown.
- Countdown updates every second from `booking.expiresAt` while pending.
- Interactions: Confirm Booking; if expired, pick another slot.
- Non-pending bookings show an explanatory state with a link to detail.
- Success: navigate `/bookings/:id/result?status=confirmed`.
- Error: toast, then reload booking.
- Shows slot price, slot count, booking total and “not collected online”.
- Does not call any payment API.

### `pages/customer/BookingResult.jsx`

- Data: `bookingApi.get(id)`.
- Shows confirmed/cancelled/expired/pending result, reference, date/time, facility/court, sport, duration, total and pay-at-venue copy.
- Links to My bookings and Explore.
- Loading/error states.

### `pages/customer/MyBookings.jsx`

- Data: `bookingApi.listMine({ limit: 50 })`; `bookingApi.cancel`.
- Local tabs: Upcoming (pending/confirmed future), Past (confirmed ended), Cancelled (cancelled/expired).
- Cards show status, facility, court, sport, time, duration, code, total and actions.
- Cancel modal calls cancel with a client reason string.
- Review link goes to detail when `canReview`.
- Loading skeleton; error retry; empty state per tab.
- Copy note: success toast says an eligible refund was initiated, but the backend records zero refund.

### `pages/customer/BookingDetail.jsx`

- Data: `bookingApi.get(id)`; `bookingApi.cancel`; `reviewApi.create`.
- Shows game details, total, existing review, review form when `canReview`, cancel modal, complete-booking link for pending, and book-another-court link.
- Review form: 1–5 stars, optional comment, calls `POST /api/reviews`.
- Handles loading/error.
- Host/admin use is not routed to this page, although the API can authorize them.

### `pages/customer/Profile.jsx`

- Shared by customer/host/admin routes.
- Data: `useAuth().updateUser`; profile logout.
- Editable: name, username, phone, avatar URL.
- Read-only: email, role, join date.
- Avatar fallback to initials; server/client validation; scroll-to-first-error.
- Logout button in the header card.
- Uses `PATCH /api/users/me`.

### `pages/host/Dashboard.jsx`

- Data: `hostApi.dashboard`.
- Metrics: facilities, courts, upcoming bookings, gross confirmed revenue.
- Lists six recent bookings and owned facilities with status/edit links.
- Loading/error.
- Quick links: new facility, all bookings, manage facilities.

### `pages/host/Facilities.jsx`

- Data: `hostApi.listFacilities`; `hostApi.submitFacility` for rejected facilities.
- Shows cover, status, area/city, sports, court count, starting price, rejection reason.
- Actions: edit, courts, resubmit (rejected), view live (approved).
- No delete action in the UI.
- Loading/page error/empty.

### `pages/host/FacilityForm.jsx`

- Create and edit in one component.
- Loads owned facility with `hostApi.getFacility`.
- Fields: name, description, phone, address, location search/map pin, opening/closing times, open days, optional courts, amenities, rules, photos.
- Create: validates, sends optional courts, then `hostApi.createFacility`; new facility is pending.
- Edit: `hostApi.updateFacility`; rejected facilities can save then `hostApi.submitFacility`.
- Client validation: name 3–120, description 40–2,000, address line1/area/city, valid pin, at least one open day, closing > opening, courts/price/capacity rules.
- Location: `UnifiedSearch` in location mode fills address coordinates; `MapPickerModal` is lazy-loaded.
- Photos: `ImageUploader`, max 6, optional default placeholder removal.
- Known mismatch: the courts section is rendered on edit, but `PATCH /api/host/facilities/:id` ignores `courts`; court changes must use `/host/facilities/:id/courts`.
- Loading/error states.

### `pages/host/Courts.jsx`

- Data: `hostApi.getFacility`; create/update/delete court.
- Lists all courts, active/inactive.
- Add/edit modal: name, sport, environment, surface, capacity, price (rupees → paise), duration.
- Toggle calls `PATCH` with `{ isActive }` and is optimistic with rollback.
- Delete modal states permanent removal and name reuse.
- Loading/error/empty.
- Recalculates stats server-side after changes.

### `pages/host/Bookings.jsx`

- Data: `hostApi.listBookings({ status, limit: 50 })`; `bookingApi.cancel`.
- Status filter.
- Shows facility/court/sport, start, code, customer name, phone (masked by API unless confirmed), gross/commission/host net.
- Cancel allowed for pending/confirmed future bookings.
- Loading/error/empty.
- Copy note: modal says host cancellations are refunded in full and toast says refund initiated, but backend records zero.

### `pages/admin/Dashboard.jsx`

- Data: `adminApi.dashboard()` and pending facilities (`limit: 5`).
- Metrics: users, hosts, facilities, pending approvals, bookings, gross confirmed revenue.
- Pending queue and quick links.
- Loading/error.
- Note copy: says approve only with at least one active court; API and tests allow zero courts.

### `pages/admin/Facilities.jsx`

- Tabs: pending, approved (“Live”), rejected, suspended.
- Data: `adminApi.listFacilities({ status, limit: 50 })`, `adminApi.getFacility`, approve/reject/suspend.
- Review modal shows host, address, description, image count, amenities and reason textarea.
- Quick approve for pending/rejected; suspend action for approved.
- Reject/suspend require a non-empty reason; approve does not.
- Loading/page error/empty.

### `pages/admin/Users.jsx`

- Data: `adminApi.listUsers({ search, role, limit: 50 })`, `adminApi.setUserStatus`.
- 300 ms debounce on search/role.
- Role filter: all/customer/host/admin.
- Table shows name, email, role, active/blocked and action.
- Admin accounts are protected and have no block button.
- Block/unblock uses `PATCH /api/admin/users/:id/status`.
- Loading/error/empty.

### `pages/admin/Bookings.jsx`

- Data: `adminApi.listBookings({ status, limit: 50 })`.
- Read-only list; status filter.
- Shows code, status, facility/court snapshots, customer, time, sport, total, commission and host net.
- No detail navigation or cancel action, although `GET /api/admin/bookings/:id` exists.
- Loading/error/empty.

## 7. Components architecture

```text
App
├── layout/Navbar
│   ├── Logo
│   ├── ThemeToggle
│   └── LocationMenu
│       ├── UnifiedSearch
│       └── MapPickerModal (lazy)
├── PublicLayout
│   ├── page
│   └── Footer
├── DashboardLayout
│   ├── ProfileCompletionBanner
│   └── page
└── AuthShell
    ├── Logo
    └── ThemeToggle

FacilityCard
├── ImageWithFallback
├── SportIcon
└── format helpers

FacilityDetail
├── DatePicker
├── ImageWithFallback
├── Rating / SportIcon / AmenityIcon
├── PhotoLightbox (local component)
└── Feedback

FacilityForm
├── Form primitives
├── ImageUploader
├── UnifiedSearch
└── MapPickerModal (lazy)
```

Important reusable components:

| Component | Responsibility |
|---|---|
| `Button` | Variants/sizes/loading state |
| `Form` field primitives | Label, accessibility ids, errors/help, password reveal |
| `Feedback` | Loader, skeleton, empty, error, badge, status badge |
| `Modal` | Portal-like fixed dialog, Escape/body scroll, header/footer/body layout |
| `Dropdown` | Keyboard-accessible custom select |
| `DatePicker` | Portalled calendar, min/max, keyboard navigation |
| `ImageWithFallback` | Lazy image with fallback and error state |
| `ImageUploader` | Multi-file upload, 6-image limit, remove/default handling |
| `LocationMenu` | Shared location selector, geolocation, map entry |
| `UnifiedSearch` | Debounced facility/location suggestions |
| `MapPickerModal` | Mapbox map, search, draggable pin, reverse geocode |
| `FacilityCard` | Discovery card |
| `ProfileCompletionBanner` | Prompts for missing username/phone |
| `BackButton` | History-aware back with fallback |
| `Rating` | Star display |
| `Pagination` | Prev/next page controls |

## 8. State management

No external state-management library is installed or used.

| State type | Implementation |
|---|---|
| Authentication | `AuthContext` with `user`, `loading`, `sessionNote`, login/register/logout/logoutAll/refreshUser/updateUser |
| Theme | `ThemeContext` with localStorage + system preference |
| Toasts | `ToastContext` with auto-dismiss queue |
| Server data | Local page state; no React Query/cache layer |
| Filters/location/page | URLSearchParams in `Discover` and navbar links |
| Search origin | localStorage (`bookarena-search-origin`) + custom window event |
| Forms | Local component state; field errors and server errors |
| Loading/error | Local booleans/strings per page |
| Slot selection | Local selection `{ courtId,index }` + `slotCount`; pure helper in `utils/slotSelection.js` |

`AuthContext` details:

- Single in-flight `/auth/me` request, reset after completion.
- `sessionRef` prevents a late `/auth/me` from resurrecting a logged-out user.
- `hadSessionRef` distinguishes first visit from expired session.
- Logout clears local user even if the API request fails.

## 9. API communication

`client/src/api/client.js`:

- Base URL: `import.meta.env.VITE_API_URL || '/api'`, trailing slash removed.
- `fetch` with `credentials: 'include'`.
- JSON bodies by default; `isForm` skips JSON/header for multipart uploads.
- Parses JSON defensively; empty bodies become `null`.
- On `401` (except auth endpoints), performs one shared refresh and replays the original request once.
- Concurrent 401s share one `refreshPromise`, avoiding multiple rotations.
- AbortError is rethrown unchanged.
- Network failure becomes `ApiError` with status `0`, code `NETWORK_ERROR`.
- Server errors become `ApiError` with message/code/errors/details.

Service map (`client/src/api/index.js`):

| Service | Function → endpoint |
|---|---|
| `authApi.register` | POST `/auth/register` |
| `authApi.login` | POST `/auth/login` |
| `authApi.logout` | POST `/auth/logout` |
| `authApi.logoutAll` | POST `/auth/logout-all` |
| `authApi.refresh` | POST `/auth/refresh` |
| `authApi.me` | GET `/auth/me` |
| `authApi.updateMe` | PATCH `/users/me` |
| `facilityApi.list` | GET `/facilities` |
| `facilityApi.getBySlug` | GET `/facilities/:slug` |
| `facilityApi.availability` | GET `/facilities/:id/availability?date=` |
| `facilityApi.reviews` | GET `/facilities/:id/reviews` |
| `bookingApi.create` | POST `/bookings` |
| `bookingApi.listMine` | GET `/bookings` |
| `bookingApi.get` | GET `/bookings/:id` |
| `bookingApi.cancel` | POST `/bookings/:id/cancel` |
| `bookingApi.confirm` | POST `/bookings/:id/confirm` |
| `reviewApi.create` | POST `/reviews` |
| `hostApi.dashboard` | GET `/host/dashboard` |
| `hostApi.listFacilities` | GET `/host/facilities` |
| `hostApi.createFacility` | POST `/host/facilities` |
| `hostApi.getFacility` | GET `/host/facilities/:id` |
| `hostApi.updateFacility` | PATCH `/host/facilities/:id` |
| `hostApi.deleteFacility` | DELETE `/host/facilities/:id` |
| `hostApi.submitFacility` | POST `/host/facilities/:id/submit` |
| `hostApi.listCourts` | GET `/host/facilities/:id/courts` |
| `hostApi.createCourt` | POST `/host/facilities/:id/courts` |
| `hostApi.updateCourt` | PATCH `/host/facilities/:id/courts/:courtId` |
| `hostApi.deleteCourt` | DELETE `/host/facilities/:id/courts/:courtId` |
| `hostApi.listBookings` | GET `/host/bookings` |
| `adminApi.dashboard` | GET `/admin/dashboard` |
| `adminApi.listUsers` | GET `/admin/users` |
| `adminApi.setUserStatus` | PATCH `/admin/users/:id/status` |
| `adminApi.listFacilities` | GET `/admin/facilities` |
| `adminApi.getFacility` | GET `/admin/facilities/:id` |
| `adminApi.approveFacility` | POST `/admin/facilities/:id/approve` |
| `adminApi.rejectFacility` | POST `/admin/facilities/:id/reject` |
| `adminApi.suspendFacility` | POST `/admin/facilities/:id/suspend` |
| `adminApi.listBookings` | GET `/admin/bookings` |
| `adminApi.getBooking` | GET `/admin/bookings/:id` |
| `uploadApi.image` | POST `/uploads/image` multipart `image` |

`client/src/api/geocoding.js` is separate:

- Mapbox Geocoding v6 forward/reverse.
- Public token only (`VITE_MAPBOX_TOKEN`).
- 600 ms caller debounce handled by components; geocoding cache is 5 minutes / 80 entries.
- Filters to `country=in`.
- Query ranking favors named places/localities.
- Reverse geocode rounds coordinates to five decimals for caching.

## 10. Authentication flow

### Initial load

1. `AuthProvider` calls `authApi.me()`.
2. API client permits the shared 401 refresh path.
3. If access cookie expired but refresh is valid, one `/auth/refresh` rotates cookies and `/auth/me` is retried.
4. User set; `loading=false`.
5. On 401 with a prior session, `sessionNote` is set and shown on Login.

### Login/register

1. Page validates.
2. `authApi.login/register` uses `skipAuthRefresh: true`.
3. Server sets both HttpOnly cookies.
4. Context stores user, clears session note and loading.
5. Page navigates home.

### Protected navigation

- `ProtectedRoute` reads context; no cookie access.
- Unauthenticated: `/login?redirect=...`.
- Wrong role: `/`.
- As noted, Login ignores the redirect query.

### Logout

- `AuthContext.logout` clears local state in `finally`, calls API, and navigation is done by Dashboard/Profile.
- API revokes the current refresh session and clears cookies.
- `logoutAll` exists in context/API but has no UI control.

## 11. Styling and design system

- Tailwind CSS with `darkMode: 'class'`.
- CSS variables in `src/index.css` drive canvas/surface/elevated/ink/line/status colors.
- Fixed brand colors: pine (`#0E1F17`), lime (`#CDF564`) and variants.
- Fonts: Inter (body), Manrope (display), Playfair Display (editorial accents).
- Reusable component classes: `container-page`, `card`, `btn-*`, `input`, `label`, `chip`, `skeleton`, `eyebrow`, `focus-ring`.
- Global focus-visible outline, reduced-motion handling, stable scrollbar gutter.
- Theme:
  - initial inline script applies stored/system theme before paint;
  - stored under `bookarena-theme`;
  - system changes followed until the user chooses;
  - meta theme-color updated.
- Responsive patterns: mobile navigation drawers, filter modal, stacked dashboards, horizontal tab strips, safe-area padding in modal footer.

## 12. Forms and validation

- Forms use `noValidate` and explicit client validation.
- `Form.jsx` renders labels, required markers, error/help messages, `aria-invalid`, `aria-describedby`, and an optional reserved message line.
- `useScrollToError` registers fields, sorts by document position, focuses the first invalid control and scrolls it into view.
- Server `errors` object is mapped back to fields where available.
- Non-field errors use alerts or toasts.
- Numeric money inputs are entered in rupees and converted with `toPaise`.

Client/server rule alignment:

| Field | Client | Server |
|---|---|---|
| Username | 3–20 letters/numbers/underscore | same |
| Phone | optional `+91`, `[6-9]` + 9 digits | same normalization |
| Password | 8–72 on register | 8–72 on register |
| Facility description | 40–2,000 | 40 minimum in host controller, 2,000 schema |
| Court price | >0 and ≤₹20,000 | 1–2,000,000 paise |
| Review comment | optional | 10–1,000 if non-empty |

## 13. Feature-specific frontend flows

### Facility discovery

- URL parameters own search/filter/location/page.
- Requests abort when inputs change.
- Location is stored and shared through a custom event.
- Empty and error states are distinct.

### Search and filters

- `UnifiedSearch` first asks the facility API; Mapbox is only called when no facility name matches.
- Debounce: 600 ms suggestions, 350 ms query propagation.
- Sport/sort use `Dropdown`; price is numeric; rating is a pill set; amenities are toggle buttons.
- Discover does not send `city`; the API supports it but the UI does not expose a city text filter.

### Location selection

- Navbar/filter: search, map pin, browser geolocation, clear.
- Home hero: location field + Find courts.
- Host facility form: address autocomplete, map pin, manual address fields.
- Distances are straight-line and require both lat/lng.
- Mapbox absent: search/map report configuration; saved coordinates still render text/address.

### Facility details and gallery

- Gallery uses the facility's own images; fallback asset when empty.
- Lightbox supports arrows, Escape, backdrop, swipe and body scroll lock.

### Availability and slot selection

- Date picker limited to today..+30 days.
- Slot states: available, pending, booked, past.
- One continuous run per booking, max 8.
- Clicking inside a run trims; clicking adjacent extends; clicking elsewhere starts over.
- Duration controls are derived from remaining available slots.

### Booking creation/confirmation

- `POST /bookings` creates the hold.
- Checkout displays five-minute countdown.
- `POST /bookings/:id/confirm` completes it.
- No payment function or provider SDK is present.

### Cancellation

- MyBookings/BookingDetail/host bookings call the cancel endpoint.
- Modal explains cancellation.
- Host/customer copy mentions refunds; backend sets zero.

### Reviews

- Detail page displays only latest 8 from the facility detail payload.
- BookingDetail offers review form when `canReview`.
- Public review pagination endpoint exists but no separate “all reviews” page.

### Dashboards and management

- Host and admin pages fetch on mount/filter change.
- Admin dashboard also fetches five pending facilities.
- Host facility form is the largest form; court changes should be made on the courts page.

## 14. Client environment variables

| Variable | Used in | Purpose |
|---|---|---|
| `VITE_API_URL` | `src/api/client.js` | API base; default `/api` |
| `VITE_MAPBOX_TOKEN` | `src/api/geocoding.js`, `FacilityDetail.jsx` | Public Mapbox token; empty disables search/map/static map |
| `VITE_PROXY_TARGET` | `vite.config.js` | Dev proxy target; default `http://localhost:5000`; not exposed to browser code |

Never place a Mapbox secret token, Cloudinary secret or JWT secret in `VITE_*`; Vite exposes those values to the browser.

## 15. Client scripts and commands

| Command | Effect |
|---|---|
| `npm run dev --prefix client` | Vite dev server on 5173 |
| `npm run build --prefix client` | Production build into `client/dist` |
| `npm run preview --prefix client` | Preview built assets |
| `npm run build` (root) | Same as client build |

## 16. Build and debugging

Build:

```bash
npm run build
```

Verified result: 1,650 modules; main JS ~425 kB, CSS ~58 kB; lazy Mapbox chunk ~1.94 MB with a chunk-size warning. This warning is not a build failure.

Debugging:

- Check `/api/health` first.
- Confirm Vite proxy target and API port.
- Network tab: cookies are HttpOnly; inspect request cookie headers rather than `document.cookie`.
- A 401 on many requests is normal after access expiry; the client should refresh once.
- If Mapbox is blank, check `VITE_MAPBOX_TOKEN`, browser network access and the lazy chunk.
- React StrictMode mounts effects twice in development; auth and data effects guard against duplicate requests.
- `npm run build` does not type-check (plain JSX, no TypeScript).

## 17. Client dependency map

```text
pages
  → api/index.js → api/client.js → fetch
  → context/AuthContext or ToastContext
  → components (layout/ui/feature)
  → utils/format, constants, location, slotSelection, maps

App
  → contexts + layouts + all pages

UnifiedSearch
  → facilityApi + geocoding

LocationMenu
  → UnifiedSearch + lazy MapPickerModal + geocoding

FacilityForm
  → hostApi + uploadApi via ImageUploader
  → UnifiedSearch + lazy MapPickerModal
```

No circular runtime dependency is intentional; utilities are leaf modules and components depend downward.

## 18. Extension guide

### Add a page

1. Create `client/src/pages/<area>/<Name>.jsx` using an existing page as a pattern.
2. Add a route in `client/src/App.jsx` under the correct layout/guard.
3. Add a navbar/sidebar link only if the page should be discoverable.
4. Add service methods to `client/src/api/index.js` if new endpoints are needed.
5. Reuse `PageLoader`, `ErrorState`, `EmptyState` and form primitives.

Example: a host “Facility reviews” page would live at `pages/host/Reviews.jsx`, mount under the host `ProtectedRoute` with `DashboardLayout`, and call an existing/new API service.

### Add a component

- Shared visual primitives → `components/ui/`.
- Layout components → `components/layout/`.
- Feature components → `components/<feature>/` or `components/` if broadly reused.
- Accept `className` and use `classNames` from `utils/format.js`.
- Preserve keyboard/focus behavior and `aria-*` attributes.

### Add a route

- Add `<Route>` inside the correct layout and guard.
- Public pages go inside `PublicLayout`.
- Authenticated pages should be wrapped in `ProtectedRoute` with explicit roles.
- Do not add a second global navbar/footer inside a page.

### Add an API service

```js
export const exampleApi = {
  list: (params = {}) => api(`/example${toQuery(params)}`),
  create: (body) => api('/example', { method: 'POST', body }),
};
```

Reuse `toQuery`, `ApiError`, `skipAuthRefresh` only for auth endpoints, and the shared 401 refresh behavior.

### Add a form

- Use `Input`, `Select`, `Textarea`, `Checkbox` from `ui/Form.jsx`.
- Keep client validation aligned with server rules.
- Use `useScrollToError`.
- Map `error.errors` back to fields.
- Disable the submit button while loading.

### Add a feature

Trace the complete path first:

```text
page interaction
  → api service
  → backend route/middleware
  → controller validation/authorization
  → service/model
  → response
  → page state/error handling
```

Update the server route and controller before wiring UI. Add backend tests for permissions, validation and concurrency if the feature touches bookings.
