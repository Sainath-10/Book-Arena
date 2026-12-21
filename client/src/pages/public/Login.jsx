import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import AuthShell from '../../components/layout/AuthShell.jsx';
import Button from '../../components/ui/Button.jsx';
import { Input, PasswordInput } from '../../components/ui/Form.jsx';
import { getApiErrorMessage } from '../../utils/format.js';
import useScrollToError from '../../hooks/useScrollToError.js';

export default function Login() {
  const { user, login, sessionNote, clearSessionNote } = useAuth();
  const { toast } = useToast();
  const { registerField, scrollToFirstError } = useScrollToError();
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [loading, setLoading] = useState(false);

  // Signing in always lands on the homepage. The role dashboard is one click
  // away, and a stale ?redirect= from a protected page must not send a fresh
  // login somewhere unexpected.
  useEffect(() => {
    if (user) navigate('/', { replace: true });
  }, [user, navigate]);

  function updateField(event) {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
    setFieldErrors((current) => ({ ...current, [event.target.name]: undefined }));
    setError('');
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');

    const validation = {};
    if (!form.email.trim()) validation.email = 'Enter your email address';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      validation.email = 'Enter a valid email address';
    }
    if (!form.password) validation.password = 'Enter your password';

    if (Object.keys(validation).length) {
      setFieldErrors(validation);
      scrollToFirstError(validation);
      return;
    }

    setFieldErrors({});
    setLoading(true);

    try {
      await login(form.email, form.password);
      toast('Welcome back to Book Arena.');
      navigate('/', { replace: true });
    } catch (requestError) {
      setError(getApiErrorMessage(requestError));
      if (requestError.errors) setFieldErrors(requestError.errors);
    } finally {
      clearSessionNote();
      setLoading(false);
    }
  }

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Log in to book a court, manage your facility or approve listings."
      footer={
        <>
          New to Book Arena?{' '}
          <Link to="/register" className="font-semibold text-ink underline underline-offset-4">
            Create an account
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {sessionNote ? (
          <div
            role="status"
            className="rounded-xl border border-warning/25 bg-warning/10 px-3.5 py-3 text-sm text-warning"
          >
            {sessionNote}
          </div>
        ) : null}

        {error ? (
          <div className="rounded-xl border border-error/15 bg-error/5 px-3.5 py-3 text-sm text-error">
            {error}
          </div>
        ) : null}

        <Input
          ref={registerField('email')}
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="you@example.com"
          value={form.email}
          onChange={updateField}
          error={fieldErrors.email}
          required
        />
        <PasswordInput
          ref={registerField('password')}
          label="Password"
          name="password"
          autoComplete="current-password"
          placeholder="Enter your password"
          value={form.password}
          onChange={updateField}
          error={fieldErrors.password}
          required
        />

        <Button type="submit" loading={loading} className="w-full">
          Log in
        </Button>
      </form>

    </AuthShell>
  );
}
