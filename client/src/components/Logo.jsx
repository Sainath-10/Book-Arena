import { Link } from 'react-router-dom';
import { classNames } from '../utils/format.js';

export default function Logo({ dark = false, className = '' }) {
  return (
    <Link
      to="/"
      className={classNames('inline-flex items-center gap-2.5', className)}
      aria-label="Book Arena home"
    >
      <span
        className={classNames(
          'relative flex h-9 w-9 items-center justify-center rounded-xl border-2',
          dark ? 'border-lime bg-white/5' : 'border-[#0B0D0C] bg-lime'
        )}
      >
        <span className={classNames('h-4 w-px', dark ? 'bg-lime' : 'bg-[#0B0D0C]')} />
        <span
          className={classNames(
            'absolute left-1.5 top-1.5 h-1.5 w-1.5 rounded-full',
            dark ? 'bg-lime' : 'bg-[#0B0D0C]'
          )}
        />
      </span>
      <span
        className={classNames(
          'text-lg font-bold tracking-tight',
          dark ? 'text-white' : 'text-ink'
        )}
      >
        Book Arena
      </span>
    </Link>
  );
}
