import { classNames } from '../utils/format.js';

export default function StatCard({ label, value, hint, icon: Icon, tone = 'default' }) {
  return (
    <div className="card p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-soft">{label}</p>
          <p className="mt-2 text-3xl font-semibold tracking-tight">{value}</p>
          {hint ? <p className="mt-1 text-xs text-ink-soft">{hint}</p> : null}
        </div>
        {Icon ? (
          <span
            className={classNames(
              'grid h-10 w-10 shrink-0 place-items-center rounded-2xl',
              tone === 'accent' ? 'bg-lime text-[#0B0D0C]' : 'bg-canvas text-ink-soft'
            )}
          >
            <Icon className="h-5 w-5" />
          </span>
        ) : null}
      </div>
    </div>
  );
}
