import { useEffect, useId, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { classNames } from '../../utils/format.js';

/**
 * A keyboard-accessible custom select. The menu always opens below the
 * trigger so it never covers the hero heading or flips unexpectedly.
 */
export default function Dropdown({
  value,
  onChange,
  options,
  placeholder = 'Select',
  ariaLabel,
  renderLeading,
  className = '',
  buttonClassName = '',
  menuClassName = '',
}) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const rootRef = useRef(null);
  const buttonRef = useRef(null);
  const listId = useId();

  const selectedIndex = options.findIndex((option) => option.value === value);
  const selected = selectedIndex >= 0 ? options[selectedIndex] : null;

  useEffect(() => {
    if (!open) return undefined;

    function handleOutside(event) {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    }

    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open]);

  useEffect(() => {
    if (open) setActiveIndex(selectedIndex >= 0 ? selectedIndex : 0);
  }, [open, selectedIndex]);

  function choose(option) {
    onChange(option.value);
    setOpen(false);
    buttonRef.current?.focus();
  }

  function handleKeyDown(event) {
    if (event.key === 'Escape') {
      setOpen(false);
      return;
    }

    if (!open && ['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(event.key)) {
      event.preventDefault();
      setOpen(true);
      return;
    }

    if (!open) return;

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((index) => (index + 1) % options.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((index) => (index - 1 + options.length) % options.length);
    } else if (event.key === 'Home') {
      event.preventDefault();
      setActiveIndex(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      setActiveIndex(options.length - 1);
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (options[activeIndex]) choose(options[activeIndex]);
    } else if (event.key === 'Tab') {
      setOpen(false);
    }
  }

  return (
    <div ref={rootRef} className={classNames('relative', className)}>
      <button
        ref={buttonRef}
        type="button"
        className={classNames(
          'focus-ring flex w-full items-center justify-between gap-2 text-left text-sm font-medium text-ink transition',
          buttonClassName
        )}
        onClick={() => setOpen((current) => !current)}
        onKeyDown={handleKeyDown}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={ariaLabel}
      >
        <span className="flex min-w-0 items-center gap-2">
          {renderLeading ? renderLeading(selected) : null}
          <span className={classNames('truncate', selected ? 'text-ink' : 'text-ink-soft')}>
            {selected?.label || placeholder}
          </span>
        </span>
        <ChevronDown
          className={classNames(
            'h-4 w-4 shrink-0 text-ink-soft transition duration-200',
            open ? 'rotate-180' : ''
          )}
        />
      </button>

      {open ? (
        <div
          id={listId}
          role="listbox"
          aria-label={ariaLabel}
          className={classNames(
            'absolute left-0 right-0 top-full z-[70] mt-2 max-h-72 origin-top animate-scale-in overflow-y-auto rounded-2xl border border-line bg-elevated p-1.5 shadow-soft',
            menuClassName
          )}
        >
          {options.map((option, index) => {
            const isSelected = option.value === value;
            return (
              <button
                key={option.value || 'any'}
                type="button"
                role="option"
                aria-selected={isSelected}
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => choose(option)}
                className={classNames(
                  'flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition',
                  index === activeIndex ? 'bg-canvas text-ink' : 'text-ink-soft',
                  isSelected ? 'font-semibold text-ink' : ''
                )}
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  {renderLeading ? renderLeading(option) : null}
                  <span className="truncate">{option.label}</span>
                </span>
                {isSelected ? <Check className="h-4 w-4 shrink-0 text-ink" /> : null}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
