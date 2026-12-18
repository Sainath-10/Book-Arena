import { Star } from 'lucide-react';
import { classNames } from '../../utils/format.js';

export default function Rating({
  value = 0,
  count,
  size = 'sm',
  showValue = true,
  className = '',
}) {
  const rounded = Math.round(Number(value || 0));
  const starSize = size === 'lg' ? 'h-5 w-5' : size === 'md' ? 'h-4 w-4' : 'h-3.5 w-3.5';

  return (
    <div className={classNames('flex items-center gap-1.5', className)}>
      <div className="flex items-center gap-0.5" aria-hidden="true">
        {[1, 2, 3, 4, 5].map((star) => (
          <Star
            key={star}
            className={classNames(
              starSize,
              star <= rounded ? 'fill-lime-dark text-lime-dark' : 'fill-line text-line'
            )}
          />
        ))}
      </div>
      {showValue ? (
        <span className="text-xs font-semibold text-ink">
          {Number(value || 0).toFixed(1)}
        </span>
      ) : null}
      {count !== undefined ? (
        <span className="text-xs text-ink-soft">
          {count > 0 ? `(${count})` : 'New'}
        </span>
      ) : null}
    </div>
  );
}
