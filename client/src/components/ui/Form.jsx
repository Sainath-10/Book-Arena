import { forwardRef, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { classNames } from '../../utils/format.js';

/**
 * A field's message is rendered with an id derived from the control name so the
 * control can reference it through aria-describedby. Errors and help text are
 * mutually exclusive: an error always replaces the helper line.
 *
 * `reserveMessageSpace` keeps a fixed-height line under the control whether or
 * not there is a message. That is what stops a validation error from changing
 * the height of its row and pushing the rest of the form around.
 */
export function Field({
  label,
  htmlFor,
  error,
  help,
  required,
  reserveMessageSpace = false,
  children,
  className = '',
}) {
  const message = error || help;
  const messageId = !htmlFor ? undefined : `${htmlFor}-${error ? 'error' : 'help'}`;

  return (
    <div className={className}>
      {label ? (
        <label htmlFor={htmlFor} className="label">
          {label}
          {required ? <span className="text-error"> *</span> : null}
        </label>
      ) : null}
      {children}
      {reserveMessageSpace ? (
        <p
          id={message ? messageId : undefined}
          role={error ? 'alert' : undefined}
          className={classNames(
            'mt-1 h-4 truncate text-[11px] leading-4',
            error ? 'font-medium text-error' : 'text-ink-soft'
          )}
        >
          {message || '\u00A0'}
        </p>
      ) : message ? (
        <p
          id={messageId}
          role={error ? 'alert' : undefined}
          className={classNames(
            'mt-1.5 text-xs',
            error ? 'font-medium text-error' : 'text-ink-soft'
          )}
        >
          {message}
        </p>
      ) : null}
    </div>
  );
}

export const Input = forwardRef(function Input(
  {
    label,
    error,
    help,
    required,
    reserveMessageSpace = false,
    className = '',
    id,
    // A control that belongs inside the field (the password reveal), centred on
    // the input itself rather than on the label + input + message stack.
    trailing,
    ...props
  },
  ref
) {
  const inputId = id || props.name;

  const control = (
    <input
      id={inputId}
      ref={ref}
      aria-invalid={error ? true : undefined}
      aria-describedby={
        error ? `${inputId}-error` : help ? `${inputId}-help` : undefined
      }
      className={classNames(
        'input',
        trailing ? 'pr-11' : '',
        error ? 'border-error focus:border-error focus:ring-error/10' : '',
        className
      )}
      {...props}
    />
  );

  return (
    <Field
      label={label}
      htmlFor={inputId}
      error={error}
      help={help}
      required={required}
      reserveMessageSpace={reserveMessageSpace}
    >
      {trailing ? (
        <div className="relative">
          {control}
          <div className="absolute inset-y-0 right-1.5 flex items-center">{trailing}</div>
        </div>
      ) : (
        control
      )}
    </Field>
  );
});

export const PasswordInput = forwardRef(function PasswordInput(
  { className = '', ...props },
  ref
) {
  const [visible, setVisible] = useState(false);

  return (
    <Input
      ref={ref}
      {...props}
      type={visible ? 'text' : 'password'}
      className={className}
      trailing={
        <button
          type="button"
          onClick={() => setVisible((current) => !current)}
          aria-label={visible ? 'Hide password' : 'Show password'}
          aria-pressed={visible}
          className="flex h-9 w-9 items-center justify-center rounded-lg text-ink-soft transition hover:bg-canvas hover:text-ink"
        >
          {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      }
    />
  );
});

export const Select = forwardRef(function Select(
  { label, error, help, required, reserveMessageSpace = false, className = '', id, children, ...props },
  ref
) {
  const selectId = id || props.name;
  return (
    <Field
      label={label}
      htmlFor={selectId}
      error={error}
      help={help}
      required={required}
      reserveMessageSpace={reserveMessageSpace}
    >
      <select
        id={selectId}
        ref={ref}
        aria-invalid={error ? true : undefined}
        aria-describedby={
          error ? `${selectId}-error` : help ? `${selectId}-help` : undefined
        }
        className={classNames('input cursor-pointer', error ? 'border-error' : '', className)}
        {...props}
      >
        {children}
      </select>
    </Field>
  );
});

export const Textarea = forwardRef(function Textarea(
  { label, error, help, required, reserveMessageSpace = false, className = '', id, rows = 4, ...props },
  ref
) {
  const textareaId = id || props.name;
  return (
    <Field
      label={label}
      htmlFor={textareaId}
      error={error}
      help={help}
      required={required}
      reserveMessageSpace={reserveMessageSpace}
    >
      <textarea
        id={textareaId}
        ref={ref}
        rows={rows}
        aria-invalid={error ? true : undefined}
        aria-describedby={
          error ? `${textareaId}-error` : help ? `${textareaId}-help` : undefined
        }
        className={classNames('input resize-y', error ? 'border-error' : '', className)}
        {...props}
      />
    </Field>
  );
});

export function Checkbox({ label, checked, onChange, name, className = '' }) {
  return (
    <label
      className={classNames(
        'flex cursor-pointer items-center gap-2.5 rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink transition hover:border-ink/30',
        className
      )}
    >
      <input
        type="checkbox"
        name={name}
        checked={checked}
        onChange={onChange}
        className="h-4 w-4 rounded border-line text-ink focus:ring-ink/20"
      />
      <span>{label}</span>
    </label>
  );
}
