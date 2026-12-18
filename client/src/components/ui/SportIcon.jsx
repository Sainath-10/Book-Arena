import { Trophy } from 'lucide-react';

/*
 * Sports have their own shapes, so a shared circle icon reads as noise.
 * These are small hand-drawn glyphs on the same 24x24 grid as lucide, which
 * keeps sizing and alignment identical everywhere a sport appears.
 */
const glyphs = {
  football: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7.4l3.4 2.5-1.3 4h-4.2l-1.3-4z" />
      <path d="M12 3.2v4.2M4.3 9.3l4.5.6M5.7 18.1l3.6-2.9M18.3 18.1l-3.6-2.9M19.7 9.3l-4.5.6" />
    </>
  ),
  cricket: (
    <>
      <path d="M3.9 19.7l2.7-1 9.1-9.1a1.9 1.9 0 0 0 0-2.7l-.9-.9a1.9 1.9 0 0 0-2.7 0l-9.1 9.1-1 2.7a.8.8 0 0 0 1 1z" />
      <path d="M13.6 7.1l2.3 2.3" />
      <circle cx="19.2" cy="18.4" r="1.9" />
      <path d="M20.5 17.1l-.7-.7" />
    </>
  ),
  badminton: (
    <>
      <path d="M8.4 3.2h7.2l1.5 8.6H6.9z" />
      <path d="M10.1 5.6l1.5 6.2M13.9 5.6l-1.5 6.2" />
      <circle cx="12" cy="16.6" r="3.1" />
    </>
  ),
  tennis: (
    <>
      <ellipse cx="9.9" cy="8.7" rx="4.6" ry="6.1" transform="rotate(-35 9.9 8.7)" />
      <path d="M13.1 12.9l5.4 5.8" />
      <path d="M6.9 6.4l4.9 4.9" />
      <circle cx="19.6" cy="4.6" r="1.6" />
    </>
  ),
  basketball: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3v18" />
      <path d="M5.2 5.4c3 2.5 3 10.7 0 13.2M18.8 5.4c-3 2.5-3 10.7 0 13.2" />
    </>
  ),
  volleyball: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 3c2.4 3.7 3 7.7 2.3 11.7" />
      <path d="M4.5 7.3c3 .6 6.2 2.1 8.1 4.7" />
      <path d="M19.5 7.3c-1.6 3.2-4.4 5.6-7.8 6.6" />
    </>
  ),
  pickleball: (
    <>
      <ellipse cx="9.8" cy="9" rx="6" ry="6.5" />
      <path d="M13.9 13.5l4.9 5" />
      <circle cx="19.6" cy="5.9" r="1.6" />
    </>
  ),
  padel: (
    <>
      <ellipse cx="9.8" cy="9" rx="6" ry="6.5" />
      <path d="M13.9 13.5l4.9 5" />
      <circle cx="8.2" cy="7.6" r="0.8" fill="currentColor" stroke="none" />
      <circle cx="11.4" cy="7.6" r="0.8" fill="currentColor" stroke="none" />
      <circle cx="9.8" cy="10.8" r="0.8" fill="currentColor" stroke="none" />
    </>
  ),
  table_tennis: (
    <>
      <ellipse cx="9.9" cy="10" rx="6.5" ry="6" />
      <path d="M14.4 14.7l4.1 4.1" />
      <circle cx="19.7" cy="6" r="1.4" />
    </>
  ),
};

// Box cricket is played with the same bat and ball.
const aliases = { box_cricket: 'cricket' };

export default function SportIcon({ sport, className = 'h-4 w-4' }) {
  const glyph = glyphs[aliases[sport] || sport];

  if (!glyph) {
    return <Trophy className={className} aria-hidden="true" />;
  }

  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      {glyph}
    </svg>
  );
}
