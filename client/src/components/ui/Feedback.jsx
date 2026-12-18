import {
  AlertTriangle,
  Inbox,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { classNames } from '../../utils/format.js';

export function PageLoader({ label = 'Loading Book Arena…' }) {
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3 text-ink-soft">
      <Loader2 className="h-7 w-7 animate-spin text-ink" />
      <p className="text-sm font-medium">{label}</p>
    </div>
  );
}

export function Skeleton({ className = '' }) {
  return <div className={classNames('skeleton', className)} />;
}

export function EmptyState({ icon: Icon = Inbox, title, description, action }) {
  return (
    <div className="card flex flex-col items-center px-6 py-14 text-center">
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-canvas text-ink-soft">
        <Icon className="h-6 w-6" />
      </div>
      <h3 className="text-lg font-semibold">{title}</h3>
      {description ? (
        <p className="mt-2 max-w-md text-sm leading-6 text-ink-soft">{description}</p>
      ) : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

export function ErrorState({ message = 'Something went wrong.', onRetry }) {
  return (
    <div className="card flex flex-col items-center px-6 py-12 text-center">
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-error/10 text-error">
        <AlertTriangle className="h-6 w-6" />
      </div>
      <h3 className="text-lg font-semibold">Could not load this page</h3>
      <p className="mt-2 max-w-md text-sm leading-6 text-ink-soft">{message}</p>
      {onRetry ? (
        <button type="button" className="btn-secondary mt-5" onClick={onRetry}>
          <RefreshCw className="h-4 w-4" />
          Try again
        </button>
      ) : null}
    </div>
  );
}

const toneClasses = {
  neutral: 'bg-canvas text-ink-soft border-line',
  success: 'bg-success/10 text-success border-success/15',
  warning: 'bg-warning/10 text-warning border-warning/15',
  error: 'bg-error/10 text-error border-error/15',
  info: 'bg-info/10 text-info border-info/15',
};

export function Badge({ tone = 'neutral', children, className = '' }) {
  return (
    <span
      className={classNames(
        'inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-semibold',
        toneClasses[tone] || toneClasses.neutral,
        className
      )}
    >
      {children}
    </span>
  );
}

const bookingStatusTone = {
  pending: 'warning',
  confirmed: 'success',
  cancelled: 'error',
  expired: 'neutral',
};

const facilityStatusTone = {
  pending: 'warning',
  approved: 'success',
  rejected: 'error',
  suspended: 'error',
};

const rawStatusLabels = {
  pending: 'Pending',
  confirmed: 'Confirmed',
  cancelled: 'Cancelled',
  expired: 'Expired',
  approved: 'Live',
  rejected: 'Changes needed',
  suspended: 'Suspended',
};

export function StatusBadge({ status, kind = 'booking' }) {
  const toneMap = kind === 'facility' ? facilityStatusTone : bookingStatusTone;

  return (
    <Badge tone={toneMap[status] || 'neutral'}>
      {rawStatusLabels[status] || status}
    </Badge>
  );
}
