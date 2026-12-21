import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Building2, Check, UserRound } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import AuthShell from '../../components/layout/AuthShell.jsx';
import Button from '../../components/ui/Button.jsx';
import { Input, PasswordInput } from '../../components/ui/Form.jsx';
import { classNames, getApiErrorMessage } from '../../utils/format.js';
import useScrollToError from '../../hooks/useScrollToError.js';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_PATTERN = /^[a-zA-Z0-9_]{3,20}$/;

/** Mirrors normalisePhone on the API so both sides accept the same numbers. */
function normalisePhone(value) {
  return String(value || '')
    .replace(/[\s-]/g, '')
    .replace(/^\+91/, '')
    .replace(/^0/, '');
}

const ROLE_CONTENT = {
  customer: {
    label: 'Player',
    icon: UserRound,
    heading: 'Create your Player account',
    subtitle: "You're setting up an account to discover and book sports facilities.",
    points: ['Discover sports facilities', 'Compare courts and prices', 'Book available time slots'],
  },
  host: {
    label: 'Host',
    icon: Building2,
    heading: 'Create your Host account',
    subtitle: "You're setting up an account to list and manage your sports facilities.",
    points: ['List sports facilities', 'Manage courts and availability', 'Manage bookings'],
  },
};

const ROLES = ['customer', 'host'];

/**
 * Guidance is contextual, never permanent: a hint appears only while its field
 * has focus, and an error replaces it once the field has been touched or the
 * form has been submitted.
 */
const HINTS = {
  name: 'The name your bookings and invoices should use.',
  username: '3–20 characters using letters, numbers or underscores.',
  email: 'Used for booking confirmations and account recovery.',
  phone: '10-digit Indian mobile number. +91 is optional.',
  password: 'At least 8 characters.',
  confirmPassword: 'Type the same password again.',
};

function validate(values) {
  const errors = {};

  if (!values.name.trim()) errors.name = 'Enter your full name';

  const username = values.username.trim();
  if (!username) errors.username = 'Choose a username';
  else if (!USERNAME_PATTERN.test(username)) {
    errors.username = 'Use 3–20 letters, numbers or underscores';
  }

  const email = values.email.trim();
  if (!email) errors.email = 'Enter your email address';
  else if (!EMAIL_PATTERN.test(email)) errors.email = 'Enter a valid email address';

  const phone = normalisePhone(values.phone);
  if (!phone) errors.phone = 'Enter your phone number';
  else if (!/^[6-9]\d{9}$/.test(phone)) {
    errors.phone = 'Enter a valid 10-digit Indian mobile number';
  }

  if (!values.password) errors.password = 'Enter a password';
  else if (values.password.length < 8) errors.password = 'Use at least 8 characters';
  else if (values.password.length > 72) errors.password = 'Use 72 characters or fewer';

  if (!values.confirmPassword) errors.confirmPassword = 'Re-enter your password';
  else if (values.confirmPassword !== values.password) {
    errors.confirmPassword = 'Passwords do not match';
  }

  return errors;
}

/**
 * Step 1 card. The whole card is the radio: it shows what the account can do,
 * not just its name, so the choice is informed before the form appears.
 */
function RoleCard({ role, active, onSelect }) {
  const content = ROLE_CONTENT[role];
  const Icon = content.icon;

  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      onClick={onSelect}
      className={classNames(
        'focus-ring group relative flex h-full flex-col gap-4 rounded-2xl border p-4 text-left transition duration-200',
        active
          ? 'border-lime-dark/60 bg-lime/10 shadow-[0_1px_0_rgba(0,0,0,0.02)]'
          : 'border-line bg-surface hover:-translate-y-0.5 hover:border-ink/20 hover:bg-canvas'
      )}
    >
      <span className="flex items-start justify-between gap-3">
        <span
          className={classNames(
            'flex h-10 w-10 items-center justify-center rounded-xl transition',
            active ? 'bg-lime text-[#0B0D0C]' : 'bg-canvas text-ink-soft group-hover:text-ink'
          )}
        >
          <Icon className="h-5 w-5" />
        </span>
        <span
          className={classNames(
            'flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition',
            active
              ? 'border-lime-dark bg-lime-dark text-white'
              : 'border-line bg-surface text-transparent'
          )}
        >
          <Check className="h-3 w-3" />
        </span>
      </span>

      <span className="min-w-0">
        <span className="block text-base font-semibold">{content.label}</span>
        <ul className="mt-2 space-y-1.5">
          {content.points.map((point) => (
            <li
              key={point}
              className="grid grid-cols-[auto_1fr] items-start gap-x-2 text-xs leading-5 text-ink-soft"
            >
              <span
                className={classNames(
                  'mt-2 h-1 w-1 shrink-0 rounded-full',
                  active ? 'bg-lime-dark' : 'bg-ink-soft/50'
                )}
              />
              <span className="min-w-0">{point}</span>
            </li>
          ))}
        </ul>
      </span>
    </button>
  );
}

export default function Register() {
  const { user, register } = useAuth();
  const { toast } = useToast();
  const { registerField, scrollToFirstError } = useScrollToError();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const presetRole = searchParams.get('role') === 'host' ? 'host' : null;

  const [step, setStep] = useState('role');
  // Nothing is preselected: Continue stays disabled until a real choice is made.
  const [role, setRole] = useState(presetRole);
  const [form, setForm] = useState({
    name: '',
    username: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
  });
  const [serverErrors, setServerErrors] = useState({});
  const [touched, setTouched] = useState({});
  const [focused, setFocused] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);

  const validation = useMemo(() => validate(form), [form]);
  const content = ROLE_CONTENT[role] || ROLE_CONTENT.customer;

  // Both Player and Host accounts return to the homepage after creation; the
  // role dashboard is a deliberate next step, not an automatic redirect.
  useEffect(() => {
    if (user) navigate('/', { replace: true });
  }, [user, navigate]);

  function shownError(name) {
    if (!submitted && !touched[name]) return undefined;
    return serverErrors[name] || validation[name];
  }

  function hintFor(name) {
    return focused === name && !shownError(name) ? HINTS[name] : undefined;
  }

  function updateField(event) {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
    setServerErrors((current) => ({ ...current, [name]: undefined }));
  }

  function handleFocus(event) {
    setFocused(event.target.name);
  }

  function handleBlur(event) {
    const { name } = event.target;
    setTouched((current) => ({ ...current, [name]: true }));
    setFocused((current) => (current === name ? '' : current));
  }

  function chooseRole(next) {
    setRole(next);
    // Moving between account types updates the registration context without
    // touching what has already been typed.
    setSubmitted(false);
  }

  function goBack() {
    // Deliberately not a submit: the button is type="button" and only switches
    // the step, so no account can be created by navigating backwards.
    setStep('role');
    setSubmitted(false);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitted(true);

    const errors = validate(form);
    if (Object.keys(errors).length) {
      setTouched(Object.keys(form).reduce((all, key) => ({ ...all, [key]: true }), {}));
      scrollToFirstError(errors);
      return;
    }

    setServerErrors({});
    setLoading(true);

    try {
      const created = await register({ ...form, role: role || 'customer' });
      toast(`Welcome to Book Arena, ${created.name.split(' ')[0]}.`);
      navigate('/', { replace: true });
    } catch (requestError) {
      // Field-level problems stay inline; anything else is a toast so the form
      // never grows a block of text that moves the button.
      if (requestError.errors && Object.keys(requestError.errors).length) {
        setServerErrors(requestError.errors);
        scrollToFirstError(requestError.errors);
      } else {
        toast(getApiErrorMessage(requestError), 'error');
      }
    } finally {
      setLoading(false);
    }
  }

  if (step === 'role') {
    return (
      <AuthShell
        title="How would you like to use Book Arena?"
        subtitle="Choose the account that fits you. You can change it on the next step."
        footer={
          <>
            Already have an account?{' '}
            <Link to="/login" className="font-semibold text-ink underline underline-offset-4">
              Log in
            </Link>
          </>
        }
      >
        <div className="wizard-step rounded-3xl border border-line bg-surface p-4 shadow-card sm:p-6">
          <div role="radiogroup" aria-label="Account type" className="grid gap-3 sm:grid-cols-2">
            {ROLES.map((item) => (
              <RoleCard
                key={item}
                role={item}
                active={role === item}
                onSelect={() => chooseRole(item)}
              />
            ))}
          </div>

          <Button
            type="button"
            variant="accent"
            onClick={() => setStep('details')}
            disabled={!role}
            className="mt-5 h-11 w-full text-sm"
          >
            Continue
            <ArrowRight className="h-4 w-4" />
          </Button>

          <p className="mt-3 text-center text-[11px] leading-4 text-ink-soft">
            {role
              ? `Continue as a ${content.label.toLowerCase()}.`
              : 'Select Player or Host to continue.'}
          </p>
        </div>
      </AuthShell>
    );
  }

  const fieldProps = (name) => ({
    name,
    value: form[name],
    onChange: updateField,
    onFocus: handleFocus,
    onBlur: handleBlur,
    error: shownError(name),
    help: hintFor(name),
    reserveMessageSpace: true,
    className: 'h-11',
    required: true,
  });

  return (
    <AuthShell
      title={content.heading}
      subtitle={content.subtitle}
      topSlot={
        <button
          type="button"
          onClick={goBack}
          className="focus-ring inline-flex items-center gap-1.5 rounded-lg text-sm font-medium text-ink-soft transition hover:text-ink"
        >
          <ArrowLeft className="h-4 w-4" />
          Back
        </button>
      }
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-ink underline underline-offset-4">
            Log in
          </Link>
        </>
      }
    >
      <div className="wizard-step rounded-3xl border border-line bg-surface p-4 shadow-card sm:p-6">
        <div className="mb-4 flex items-center gap-3 rounded-2xl border border-line bg-canvas px-3.5 py-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-lime text-[#0B0D0C]">
            <content.icon className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-soft">
              Creating a
            </p>
            <p className="truncate text-sm font-semibold">{content.label} account</p>
          </div>
          <button
            type="button"
            onClick={goBack}
            className="focus-ring shrink-0 rounded-lg text-xs font-semibold text-ink-soft underline underline-offset-4 transition hover:text-ink"
          >
            Change
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate>
          <div className="space-y-1">
            <div className="grid gap-x-4 sm:grid-cols-2 sm:items-start">
              <Input
                ref={registerField('name')}
                label="Full name"
                autoComplete="name"
                placeholder="Aarav Sharma"
                {...fieldProps('name')}
              />
              <Input
                ref={registerField('username')}
                label="Username"
                autoComplete="username"
                placeholder="aarav_sharma"
                {...fieldProps('username')}
              />
            </div>

            <div className="grid gap-x-4 sm:grid-cols-2 sm:items-start">
              <Input
                ref={registerField('email')}
                label="Email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                {...fieldProps('email')}
              />
              <Input
                ref={registerField('phone')}
                label="Phone number"
                type="tel"
                autoComplete="tel"
                inputMode="tel"
                placeholder="9876543210"
                {...fieldProps('phone')}
              />
            </div>

            <div className="grid gap-x-4 sm:grid-cols-2 sm:items-start">
              <PasswordInput
                ref={registerField('password')}
                label="Password"
                autoComplete="new-password"
                placeholder="At least 8 characters"
                {...fieldProps('password')}
              />
              <PasswordInput
                ref={registerField('confirmPassword')}
                label="Confirm password"
                autoComplete="new-password"
                placeholder="Re-enter your password"
                {...fieldProps('confirmPassword')}
              />
            </div>
          </div>

          <div className="mt-4">
            <Button
              type="submit"
              variant="accent"
              loading={loading}
              className="h-11 w-full text-sm"
            >
              Create {content.label} account
            </Button>
          </div>

          <p className="mt-2.5 text-center text-[11px] leading-4 text-ink-soft">
            By creating an account you agree to Book Arena&apos;s booking and cancellation terms.
          </p>
        </form>
      </div>
    </AuthShell>
  );
}
