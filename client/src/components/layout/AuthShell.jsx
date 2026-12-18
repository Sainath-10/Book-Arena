import { Check } from 'lucide-react';
import Logo from '../Logo.jsx';
import ThemeToggle from '../ui/ThemeToggle.jsx';
const points = [
  'Real-time court availability',
  'Transparent pricing, no surprises',
  'No online payment needed',
];

export default function AuthShell({ title, subtitle, children, footer, topSlot }) {
  return (
    // Login and registration share one proportion, form width and padding, so
    // moving between them never resizes the form column. These routes sit
    // outside the marketplace chrome: the brand and theme toggle live in the
    // form column instead of a public navbar.
    <div className="grid min-h-screen bg-canvas lg:grid-cols-[1fr_1.1fr]">
      {/* The promotional panel is a viewport-sized column, not a grid row that
          grows with the form beside it. Pinning it to the viewport keeps its
          heading, copy and feature list in exactly the same place while the
          wizard swaps steps on the right. */}
      <div className="relative hidden overflow-hidden bg-pine lg:sticky lg:top-0 lg:block lg:h-screen lg:self-start">
        <img
          src="https://images.unsplash.com/photo-1574629810360-7efbbe195018?auto=format&fit=crop&w=1600&q=85"
          alt="Floodlit football turf at night"
          className="absolute inset-0 h-full w-full object-cover opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-pine via-pine/50 to-transparent" />
        <div className="relative flex h-full flex-col justify-end p-8 xl:p-12">
          <div className="max-w-lg">
            <p className="eyebrow text-lime">Discover. Compare. Play.</p>
            <h1 className="mt-3 font-display text-5xl font-semibold leading-[1.05] tracking-tight text-white xl:text-6xl">
              Your next game
              <span className="mt-1 block font-editorial font-normal italic text-lime">
                starts here.
              </span>
            </h1>
            <p className="mt-5 text-base leading-7 text-white/65">
              Find a court, check the real slots and book in a few calm steps. Book Arena is
              built around a simple promise: the time you choose is the time you get.
            </p>
            <ul className="mt-8 space-y-3">
              {points.map((point) => (
                <li key={point} className="flex items-center gap-3 text-sm text-white/75">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-lime text-[#0B0D0C]">
                    <Check className="h-3.5 w-3.5" />
                  </span>
                  {point}
                </li>
              ))}
            </ul>
          </div>
          <p className="mt-10 text-xs text-white/35">Book smart. Play more.</p>
        </div>
      </div>

      <div className="relative flex items-center justify-center px-4 py-8 sm:px-8 sm:py-10 lg:py-14">
        <div className="w-full max-w-xl">
          <div className="mb-8 flex items-center justify-between gap-4">
            <Logo />
            <ThemeToggle />
          </div>

          {topSlot ? <div className="mb-4">{topSlot}</div> : null}

          <div className="mb-5">
            <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h2>
            <p className="mt-1.5 text-sm leading-6 text-ink-soft">{subtitle}</p>
          </div>

          {children}

          {footer ? <div className="mt-5 text-sm text-ink-soft">{footer}</div> : null}
        </div>
      </div>
    </div>
  );
}
