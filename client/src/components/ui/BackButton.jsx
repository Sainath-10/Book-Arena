import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { classNames } from '../../utils/format.js';

/**
 * One back control for every deep page.
 *
 * React Router reports `key === 'default'` for the first entry of the session,
 * which is what a link opened directly in a new tab looks like. In that case
 * history has nowhere meaningful to go, so the page's own parent route is used
 * instead of dumping the visitor on an unrelated page.
 */
export default function BackButton({
  fallback = '/',
  label = 'Back',
  className = 'mb-5',
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const canGoBack = Boolean(location.key) && location.key !== 'default';

  function handleBack() {
    if (canGoBack) {
      navigate(-1);
      return;
    }
    navigate(fallback, { replace: true });
  }

  return (
    <button
      type="button"
      onClick={handleBack}
      className={classNames(
        'focus-ring inline-flex items-center gap-2 rounded-lg text-sm font-medium text-ink-soft transition hover:text-ink',
        className
      )}
    >
      <ArrowLeft className="h-4 w-4" />
      {label}
    </button>
  );
}
