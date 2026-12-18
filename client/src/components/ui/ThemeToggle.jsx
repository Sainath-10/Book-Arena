import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext.jsx';
import { classNames } from '../../utils/format.js';

/**
 * A compact two-state theme switch. The icon cross-fades and rotates
 * so the control feels intentional rather than like a generic button.
 */
export default function ThemeToggle({ className = '', tone = 'light' }) {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === 'dark';

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={`Switch to ${isDark ? 'light' : 'dark'} theme`}
      className={classNames(
        'group relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full border transition duration-200',
        tone === 'dark'
          ? 'border-white/15 bg-white/5 text-white/70 hover:border-white/25 hover:bg-white/10 hover:text-white'
          : 'border-line bg-surface text-ink-soft hover:border-ink/25 hover:text-ink',
        className
      )}
    >
      <Sun
        className={classNames(
          'absolute h-4 w-4 transition duration-300 ease-out',
          isDark ? 'rotate-0 scale-100 opacity-100' : 'rotate-90 scale-0 opacity-0'
        )}
      />
      <Moon
        className={classNames(
          'absolute h-4 w-4 transition duration-300 ease-out',
          isDark ? '-rotate-90 scale-0 opacity-0' : 'rotate-0 scale-100 opacity-100'
        )}
      />
    </button>
  );
}
