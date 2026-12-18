import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { classNames, todayIso } from '../../utils/format.js';

const WEEKDAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function parseIso(iso) {
  const [year, month, day] = String(iso).split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day, 12));
}

function toIso(date) {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function monthStartIso(iso) {
  const date = parseIso(iso);
  return toIso(new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1, 12)));
}

function addMonths(iso, delta) {
  const date = parseIso(iso);
  return toIso(new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + delta, 1, 12)));
}

function addDays(iso, delta) {
  const date = parseIso(iso);
  date.setUTCDate(date.getUTCDate() + delta);
  return toIso(date);
}

function formatDisplay(iso) {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'UTC',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(parseIso(iso));
}

/** Calendar cells for a month, Monday-first, padded with `null` for blanks. */
function buildWeeks(viewMonthIso) {
  const first = parseIso(viewMonthIso);
  const year = first.getUTCFullYear();
  const month = first.getUTCMonth();
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const offset = (new Date(Date.UTC(year, month, 1, 12)).getUTCDay() + 6) % 7;

  const cells = Array.from({ length: offset }, () => null);
  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push(toIso(new Date(Date.UTC(year, month, day, 12))));
  }
  while (cells.length % 7 !== 0) cells.push(null);

  const weeks = [];
  for (let index = 0; index < cells.length; index += 7) {
    weeks.push(cells.slice(index, index + 7));
  }
  return weeks;
}

/**
 * A date field that is a calendar trigger, never a text input.
 *
 * The whole control opens the picker, the displayed value is the single source
 * of truth (`value`), and out-of-range days are disabled rather than validated
 * after the fact. Arrow keys move between days and across month boundaries, so
 * the calendar stays usable without a pointer.
 */
export default function DatePicker({
  id,
  value,
  onChange,
  min,
  max,
  ariaLabel = 'Choose a date',
  className = '',
}) {
  const [open, setOpen] = useState(false);
  const [panelPosition, setPanelPosition] = useState(null);
  const [viewMonth, setViewMonth] = useState(() =>
    monthStartIso(value || min || todayIso())
  );
  const [focusIso, setFocusIso] = useState(value || null);

  const rootRef = useRef(null);
  const triggerRef = useRef(null);
  const panelRef = useRef(null);
  const gridRef = useRef(null);

  const today = todayIso();
  const weeks = useMemo(() => buildWeeks(viewMonth), [viewMonth]);
  const minMonth = min ? monthStartIso(min) : '';
  const maxMonth = max ? monthStartIso(max) : '';
  const viewDate = parseIso(viewMonth);

  /**
   * Anchors the portal directly below the trigger and centres it on the date
   * control. The viewport edges only clamp it when necessary.
   */
  function positionPanel() {
    if (!triggerRef.current || typeof window === 'undefined') return;

    const rect = triggerRef.current.getBoundingClientRect();
    const edge = 8;
    const gap = 8;
    const width = Math.min(304, window.innerWidth - edge * 2);
    const left = Math.min(
      Math.max(rect.left + rect.width / 2 - width / 2, edge),
      Math.max(edge, window.innerWidth - width - edge)
    );
    const spaceBelow = window.innerHeight - rect.bottom - gap - edge;
    const maxHeight = Math.max(160, Math.min(384, spaceBelow));

    setPanelPosition({
      top: rect.bottom + gap,
      left,
      width,
      maxHeight,
    });
  }

  useEffect(() => {
    if (!open) return undefined;

    function handleOutside(event) {
      if (
        !rootRef.current?.contains(event.target) &&
        !panelRef.current?.contains(event.target)
      ) {
        setOpen(false);
      }
    }

    function handleKey(event) {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      }
    }

    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  // The panel is portalled and fixed, so its viewport coordinates must be
  // recalculated once it has rendered and on every subsequent scroll/resize.
  useLayoutEffect(() => {
    if (!open) return;
    positionPanel();
  }, [open]);

  // Scroll events are captured on window so the panel also follows scrolls of
  // any ancestor region, not just the document. Updates are coalesced into one
  // animation frame to keep scrolling smooth, and the calendar closes rather
  // than floating detached if the trigger leaves the viewport.
  useEffect(() => {
    if (!open) return undefined;

    let frame = 0;

    function update() {
      frame = 0;
      const rect = triggerRef.current?.getBoundingClientRect();

      if (rect && (rect.bottom < 0 || rect.top > window.innerHeight)) {
        setOpen(false);
        return;
      }

      positionPanel();
    }

    function schedule() {
      if (frame) return;
      frame = window.requestAnimationFrame(update);
    }

    window.addEventListener('scroll', schedule, { passive: true, capture: true });
    window.addEventListener('resize', schedule);

    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      window.removeEventListener('scroll', schedule, true);
      window.removeEventListener('resize', schedule);
    };
  }, [open]);

  // Move focus into the grid once it exists, including after a month change.
  useEffect(() => {
    if (!open || !focusIso) return;
    gridRef.current?.querySelector(`[data-date="${focusIso}"]`)?.focus();
  }, [open, focusIso, viewMonth]);

  function openCalendar() {
    const fallback = min && today < min ? min : today;
    setViewMonth(monthStartIso(value || fallback));
    setFocusIso(value || fallback);
    positionPanel();
    setOpen(true);
  }

  function choose(iso) {
    onChange(iso);
    setOpen(false);
    triggerRef.current?.focus();
  }

  function handleGridKeyDown(event) {
    const deltas = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -7,
      ArrowDown: 7,
      Home: null,
      End: null,
    };

    if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      const monthDays = weeks.flat().filter(Boolean);
      const target = event.key === 'Home' ? monthDays[0] : monthDays[monthDays.length - 1];
      if (target) setFocusIso(target);
      return;
    }

    if (!(event.key in deltas)) return;
    event.preventDefault();

    const base = focusIso || value || today;
    const next = addDays(base, deltas[event.key]);
    if (min && next < min) return;
    if (max && next > max) return;

    setViewMonth(monthStartIso(next));
    setFocusIso(next);
  }

  const canGoPrevious = !minMonth || addMonths(viewMonth, -1) >= minMonth;
  const canGoNext = !maxMonth || addMonths(viewMonth, 1) <= maxMonth;

  return (
    <div ref={rootRef} className={classNames('relative', className)}>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        onClick={() => (open ? setOpen(false) : openCalendar())}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={value ? `${ariaLabel}: ${formatDisplay(value)}` : ariaLabel}
        className="input relative flex h-11 w-full items-center gap-2.5 pl-10 pr-3 text-left hover:border-ink/30"
      >
        <CalendarDays className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" />
        <span
          className={classNames(
            'min-w-0 flex-1 truncate text-sm',
            value ? 'font-semibold text-ink' : 'text-ink-soft'
          )}
        >
          {value ? formatDisplay(value) : 'Select a date'}
        </span>
        <ChevronDown
          className={classNames(
            'h-4 w-4 shrink-0 text-ink-soft transition duration-200',
            open ? 'rotate-180' : ''
          )}
        />
      </button>

      {open && panelPosition
        ? createPortal(
            <div
              ref={panelRef}
              role="dialog"
              aria-label={ariaLabel}
              style={{
                position: 'fixed',
                top: panelPosition.top,
                left: panelPosition.left,
                width: panelPosition.width,
                maxHeight: panelPosition.maxHeight,
              }}
              className="z-[80] overflow-y-auto animate-scale-in rounded-2xl border border-line bg-elevated p-3 shadow-lift"
            >
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => canGoPrevious && setViewMonth(addMonths(viewMonth, -1))}
              disabled={!canGoPrevious}
              aria-label="Previous month"
              className="focus-ring flex h-8 w-8 items-center justify-center rounded-full border border-line bg-surface text-ink-soft transition hover:border-ink/25 hover:text-ink disabled:cursor-not-allowed disabled:opacity-35"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            <p aria-live="polite" className="text-sm font-semibold tracking-tight">
              {MONTHS[viewDate.getUTCMonth()]} {viewDate.getUTCFullYear()}
            </p>

            <button
              type="button"
              onClick={() => canGoNext && setViewMonth(addMonths(viewMonth, 1))}
              disabled={!canGoNext}
              aria-label="Next month"
              className="focus-ring flex h-8 w-8 items-center justify-center rounded-full border border-line bg-surface text-ink-soft transition hover:border-ink/25 hover:text-ink disabled:cursor-not-allowed disabled:opacity-35"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div
            ref={gridRef}
            role="grid"
            aria-label="Calendar dates"
            onKeyDown={handleGridKeyDown}
            className="mt-2"
          >
            <div role="row" className="grid grid-cols-7 gap-1">
              {WEEKDAYS.map((day) => (
                <span
                  key={day}
                  role="columnheader"
                  className="pb-1 text-center text-[10px] font-semibold uppercase tracking-[0.08em] text-ink-soft"
                >
                  {day}
                </span>
              ))}
            </div>

            {weeks.map((week, weekIndex) => (
              <div
                role="row"
                key={`week-${weekIndex}`}
                className="mt-1 grid grid-cols-7 gap-1"
              >
                {week.map((iso, dayIndex) => {
                  if (!iso) {
                    return <span key={`blank-${weekIndex}-${dayIndex}`} aria-hidden="true" />;
                  }

                  const isSelected = iso === value;
                  const isToday = iso === today;
                  const isDisabled = (min && iso < min) || (max && iso > max);

                  return (
                    <button
                      key={iso}
                      type="button"
                      role="gridcell"
                      data-date={iso}
                      disabled={isDisabled}
                      aria-selected={isSelected}
                      aria-label={formatDisplay(iso)}
                      tabIndex={iso === focusIso ? 0 : -1}
                      onClick={() => choose(iso)}
                      className={classNames(
                        'flex h-9 w-full items-center justify-center rounded-lg text-xs font-medium transition duration-150',
                        isDisabled && 'cursor-not-allowed text-ink-soft/35',
                        !isDisabled &&
                          isSelected &&
                          'bg-lime font-bold text-[#0B0D0C] shadow-sm ring-1 ring-inset ring-lime-dark/50',
                        !isDisabled &&
                          !isSelected &&
                          isToday &&
                          'border border-lime-dark/50 font-semibold text-ink hover:bg-canvas',
                        !isDisabled &&
                          !isSelected &&
                          !isToday &&
                          'text-ink hover:bg-canvas'
                      )}
                    >
                      {Number(iso.slice(-2))}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>

          <p className="mt-3 border-t border-line pt-2 text-center text-[10px] font-medium text-ink-soft">
            Bookings are available from today up to 30 days ahead.
          </p>
            </div>,
            document.body
          )
        : null}
    </div>
  );
}
