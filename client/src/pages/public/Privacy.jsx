export default function Privacy() {
  return (
    <div className="container-page py-14 sm:py-20">
      <div className="mx-auto max-w-3xl">
        <p className="eyebrow">Legal</p>
        <h1 className="mt-2 text-4xl font-semibold tracking-tight">Privacy Policy</h1>
        <p className="mt-4 text-base leading-7 text-ink-soft">
          This page explains what Book Arena stores and how it is used. It reflects the current
          implementation of the application; there are no advertising, analytics or tracking
          scripts embedded in it.
        </p>

        <div className="mt-10 space-y-9">
          <section>
            <h2 className="text-xl font-semibold">Account information</h2>
            <p className="mt-2 text-sm leading-7 text-ink-soft">
              When you create an account, Book Arena stores your name, username, email address,
              phone number, role (customer or host) and an optional avatar image URL. Passwords
              are hashed with bcrypt and are never stored or returned in plain text.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold">Bookings, facilities and reviews</h2>
            <p className="mt-2 text-sm leading-7 text-ink-soft">
              Booking records store the facility and court you chose, the date and time, the
              price snapshot and the booking status. Hosts can see customer names for bookings
              at their venues, and phone numbers once a booking is confirmed. Reviews you submit
              are shown publicly on the facility page with your display name.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold">Sessions and security data</h2>
            <p className="mt-2 text-sm leading-7 text-ink-soft">
              Signing in creates a refresh session. Only a SHA-256 hash of the refresh token is
              stored, together with the session expiry time, the browser user agent and the IP
              address used to sign in. Both authentication cookies are HttpOnly; the refresh
              cookie is scoped to the authentication endpoints. Sessions are revoked on logout
              and expire automatically.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold">Cookies and browser storage</h2>
            <p className="mt-2 text-sm leading-7 text-ink-soft">
              Book Arena uses two first-party cookies for authentication. It does not use
              advertising or analytics cookies. Your browser may also store your theme choice
              and, if you set one, your chosen discovery location in local storage.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold">Third-party services</h2>
            <p className="mt-2 text-sm leading-7 text-ink-soft">
              If the deployment configures Mapbox, address searches and map picks are sent to
              Mapbox to resolve coordinates. If Cloudinary is configured, facility images you
              upload are stored there; otherwise they are stored on the application server.
              Book Arena does not send your account details to these services.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold">Retention and your choices</h2>
            <p className="mt-2 text-sm leading-7 text-ink-soft">
              Booking, facility and review records are kept so that histories remain accurate.
              Expired sessions are removed automatically. You can update your name, username,
              phone and avatar from your profile; email and role are managed by the platform.
              Account deactivation is handled by platform administrators.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold">Security measures</h2>
            <p className="mt-2 text-sm leading-7 text-ink-soft">
              Access is protected by hashed passwords, server-side role checks, rate limiting
              and origin checks on state-changing requests. No online payments are processed by
              Book Arena, so no card or bank details are collected.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
