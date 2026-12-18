import { Link } from 'react-router-dom';
import { Instagram, MessageCircle, Youtube } from 'lucide-react';
import Logo from '../Logo.jsx';

const exploreLinks = [
  { label: 'Home', to: '/' },
  { label: 'Explore facilities', to: '/facilities' },
  { label: 'Football turfs', to: '/facilities?sport=football' },
  { label: 'Badminton courts', to: '/facilities?sport=badminton' },
];

const aboutLinks = [
  { label: 'About Us', to: '/about' },
  { label: 'Privacy Policy', to: '/privacy' },
];

// Lucide has no Discord glyph, so the closest neutral mark is used with an
// explicit accessible label. Links point at the platform home pages, never at
// invented Book Arena profiles.
const socialLinks = [
  { label: 'Instagram', href: 'https://www.instagram.com/', icon: Instagram },
  { label: 'Discord', href: 'https://discord.com/', icon: MessageCircle },
  { label: 'YouTube', href: 'https://www.youtube.com/', icon: Youtube },
];

const columnHeading =
  'text-xs font-semibold uppercase tracking-[0.18em] text-white/45';
const footerLink = 'transition duration-150 hover:text-lime';

export default function Footer() {
  return (
    <footer className="bg-pine text-white">
      <div className="container-page grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-[1.7fr_1fr_1fr_1fr] lg:gap-8">
        <div className="max-w-sm sm:col-span-2 lg:col-span-1">
          <Logo dark />
          <p className="mt-4 text-sm leading-6 text-white/65">
            Discover. Compare. Play. Book Arena brings real court availability, transparent
            pricing and a calm booking experience together.
          </p>
        </div>

        <nav aria-label="Explore">
          <p className={columnHeading}>Explore</p>
          <div className="mt-4 flex flex-col gap-2 text-sm text-white/70">
            {exploreLinks.map((link) => (
              <Link key={link.label} className={footerLink} to={link.to}>
                {link.label}
              </Link>
            ))}
          </div>
        </nav>

        <nav aria-label="About Book Arena">
          <p className={columnHeading}>About</p>
          <div className="mt-4 flex flex-col gap-2 text-sm text-white/70">
            {aboutLinks.map((link) => (
              <Link key={link.label} className={footerLink} to={link.to}>
                {link.label}
              </Link>
            ))}
          </div>
        </nav>

        <div>
          <p className={columnHeading}>Follow Us</p>
          <div className="mt-4 flex items-center gap-2">
            {socialLinks.map((link) => {
              const Icon = link.icon;
              return (
                <a
                  key={link.label}
                  href={link.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={link.label}
                  className="focus-ring flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/[0.04] text-white/70 transition duration-150 hover:border-lime/60 hover:bg-white/[0.08] hover:text-lime"
                >
                  <Icon className="h-4 w-4" />
                </a>
              );
            })}
          </div>
        </div>
      </div>

      <div className="border-t border-white/10">
        <div className="container-page flex flex-col gap-2 py-5 text-xs text-white/40 sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} Book Arena. All rights reserved.</p>
          <p>Made for every game.</p>
        </div>
      </div>
    </footer>
  );
}
