import { Link } from 'react-router-dom';

export default function About() {
  return (
    <div className="container-page py-14 sm:py-20">
      <div className="mx-auto max-w-3xl">
        <p className="eyebrow">About</p>
        <h1 className="mt-2 text-4xl font-semibold tracking-tight">Book Arena</h1>
        <p className="mt-4 text-base leading-7 text-ink-soft">
          Book Arena is a sports-facility marketplace for players and venues. It brings real
          court availability, transparent pricing and a calm booking flow together, so a game
          takes minutes to arrange instead of a string of phone calls.
        </p>

        <div className="mt-10 space-y-9">
          <section>
            <h2 className="text-xl font-semibold">For players</h2>
            <p className="mt-2 text-sm leading-7 text-ink-soft">
              Search by sport and location, compare courts, prices and reviews, then pick a
              real time slot. A selected slot is held for five minutes while you review it.
              Book Arena does not collect an online payment: confirming simply reserves the
              slot, and the venue handles payment directly.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold">For hosts</h2>
            <p className="mt-2 text-sm leading-7 text-ink-soft">
              Hosts list their sports facilities, add courts and pricing, and manage bookings
              from a host dashboard. Every new listing is reviewed by a platform admin before
              it appears in discovery, which keeps the catalogue accurate and trustworthy.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold">How a booking works</h2>
            <ol className="mt-3 space-y-2 text-sm leading-7 text-ink-soft">
              <li>1. Choose a facility and date, then select an available time slot.</li>
              <li>2. The slot is held for five minutes while you review the details.</li>
              <li>3. Confirm before the hold expires and the reservation becomes final.</li>
              <li>4. Manage or cancel upcoming bookings from your account.</li>
            </ol>
          </section>

          <div className="flex flex-wrap gap-3 border-t border-line pt-8">
            <Link to="/facilities" className="btn-primary">
              Explore facilities
            </Link>
            <Link to="/register?role=host" className="btn-secondary">
              List your venue
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
