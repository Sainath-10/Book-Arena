# Book Arena — Product Requirements

This document describes the product intent and the behavior that is actually implemented. Requirements that the current code does not satisfy are called out explicitly instead of being presented as fact.

## Product

Book Arena is a personal portfolio project for discovering sports facilities and reserving court time. It is intentionally smaller than a commercial marketplace.

Core promise: **availability, pricing and reservation in a few clear steps, with payment handled at the venue.**

## Users and jobs

| Role | Job to be done |
|---|---|
| Customer / Player | Find a suitable approved venue, reserve a real slot and manage the booking |
| Host | Publish and maintain a venue, courts and pricing, then manage incoming bookings |
| Admin | Protect catalogue quality and account safety |

Public registration offers Player and Host accounts. Admin accounts are provisioned by seed/database only.

## Current user journeys

### Customer

1. Open the homepage or Explore.
2. Optionally set a location (search, map pin or browser geolocation).
3. Filter by name, sport, price, rating, amenities and sort order.
4. Open an approved facility; inspect photos, amenities, courts, hours, map and reviews.
5. Choose a date within today..+30 days and select a continuous slot run.
6. Submit the hold; the API creates a pending booking for five minutes.
7. Review the countdown and confirm without an online payment.
8. See the result page and manage the booking from My bookings.
9. Cancel before start, or review after a confirmed booking has ended.

### Host

1. Register as a host.
2. Create a facility with a confirmed map pin and optional courts.
3. Publish it for admin review (`pending`).
4. Add/edit/activate/deactivate/delete courts from the courts page.
5. Monitor facilities, courts, upcoming bookings and gross confirmed revenue.
6. Manage bookings across owned facilities and cancel eligible future bookings.
7. If rejected, edit and resubmit.

### Admin

1. Review pending facilities.
2. Approve, reject with a reason, or suspend an approved facility with a reason.
3. Search users and block/unblock non-admin accounts.
4. View platform counts, confirmed gross revenue, all facilities and all bookings.

## Implemented feature requirements

### Discovery

- Only `approved` facilities appear publicly.
- Search is by facility **name**, not full address text.
- Supported filters: sport, city, max price (rupees), minimum rating, amenities (all required), page/limit.
- Sort: recommended, price ascending, rating descending, newest; nearest when lat/lng are supplied.
- An origin is optional; supplying it filters to 80 km straight-line distance and defaults to nearest sort.
- Facilities without coordinates are excluded from location-aware results.

### Facility and court

- A facility can be created with **zero courts**.
- New facilities start `pending`; there is no draft state.
- Approval is allowed with zero courts.
- Court names are unique within a facility at the database level; deletion frees the exact name.
- Court deletion is permanent and not blocked by current or historical bookings.
- Booking records retain facility/court name snapshots.
- Opening-hour/day changes are blocked while future active bookings exist.
- Facility deletion is blocked if any booking exists.
- A host can only access their own facilities; ownership failures return `404`.

### Booking

- A booking covers 1–8 continuous slots on one court.
- Pending holds expire after five minutes.
- Confirmation has no online payment step.
- The customer pays the venue directly.
- Cancellation releases the slot and sets `refundAmountPaise` to `0`.
- Booking window: today through 30 days ahead in IST.
- Bookings require approved facility, active court, open weekday and future start.

### Reviews

- Only the customer who owns a confirmed booking can review it.
- The booking must have ended.
- One review per booking.
- Rating 1–5 integer; comment optional but 10–1,000 characters when present.
- Facility rating average and review count are recomputed.

### Accounts

- Registration: customer/host, unique email, case-insensitive unique username, Indian mobile, 8–72 character password.
- Profile edit: name, username, phone, avatar URL.
- Email and role are not editable through the profile endpoint.
- Admin can block non-admin accounts; blocked users cannot log in and `protect` rejects them.
- Legacy `owner` roles are exposed as `host`.
- Legacy accounts without usernames receive a unique one on the first authenticated request.

### UI behavior

- One global navbar above all routes except `/login` and `/register`.
- Logged-out navbar: **Log in** and **Create account**.
- No navbar logout action. Logout is in the dashboard sidebar and Profile page.
- Footer appears on public-layout pages only; dashboards and auth pages do not use it.
- Light/dark theme follows the system until the user chooses a theme; the choice is stored in localStorage.
- Search origin is stored in localStorage and shared across navbar/home/discovery.
- Forms validate client-side and render server field errors inline.

## Business rules

| Rule | Current implementation |
|---|---|
| Roles | `customer`, `host`, `admin`; `owner` is a legacy alias |
| Commission | 4% of booking total, deducted from host share |
| Customer total | Booking `pricePaise`; no fee added on top |
| Online payment | None |
| Refund on cancellation | `0`; no online money was collected |
| Hold duration | 5 minutes |
| Occupancy granularity | 30 minutes |
| Max slots per booking | 8 |
| Booking horizon | 30 days |
| Discovery radius | 80 km |
| Court price ceiling | ₹20,000 per slot |
| Facility image limit | 6 |
| Upload limit | 5 MB per image |
| Review window | After confirmed booking end |
| Access token default | 15 minutes, hard-capped at 1 hour |
| Refresh session default | 7 days |

## Requirement vs. current implementation

The earlier documentation described several requirements that the current source does not satisfy. These are preserved here as intended requirements, but the implemented behavior is authoritative.

| Stated requirement | Actual current behavior |
|---|---|
| “Navbar has no Create account button” | Logged-out navbar **does** show Create account; mobile menu too |
| “Shared footer contains Create account” | Footer has Explore/About/social links; **no** Create account link |
| “Footer is identical on public, dashboard and auth pages” | Footer is only rendered by `PublicLayout`; dashboards and auth pages have no footer |
| “Navbar has no logout action” | True; logout is in the dashboard sidebar and Profile page |
| “Date picker is centred on its trigger” | True in `DatePicker.jsx`; the panel is portalled, centred and clamped to the viewport |
| “No booking-history restriction on court deletion” | True; court deletion is permanent |
| “Admin should approve only facilities with an active court” (admin UI copy) | Implementation allows approval with zero courts; the UI note is stricter than the API |
| “Cancellation refunds are initiated” (UI copy) | Backend always records zero refund; no payment was collected online |

## Non-goals

- Online payment collection, provider checkout, payouts, taxes or invoices.
- Real-time chat, notifications or email delivery.
- Draft/publish workflow beyond `pending → approved/rejected/suspended`.
- Multi-tenant staff accounts or granular permissions.
- Analytics, advertising, recommendation ML or search infrastructure.
- Native mobile applications.
- Production operations (autoscaling, queues, observability stack, backups).

## Future ideas (not implemented)

These are product ideas only; none of them exist in the codebase:

- Online payment and refunds, if the product becomes commercial.
- Saved/favourite facilities.
- Notifications for booking reminders and host decisions.
- Recurring bookings and waitlists.
- Admin booking detail UI.
- Client/E2E test coverage and CI.
- Production deployment manifests and observability.
- Full-text address search instead of name regex.
