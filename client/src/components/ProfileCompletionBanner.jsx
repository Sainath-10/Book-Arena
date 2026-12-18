import { useState } from 'react';
import { UserRound } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import Button from './ui/Button.jsx';
import { Input } from './ui/Form.jsx';
import { getApiErrorMessage } from '../utils/format.js';

const USERNAME_PATTERN = /^[a-zA-Z0-9_]{3,20}$/;
const PHONE_PATTERN = /^(?:\+91)?[6-9]\d{9}$/;

/**
 * Prompts only for the profile details that are still missing. The API assigns
 * a username to legacy accounts on their first authenticated request, so most
 * visitors see this only for a missing phone number.
 */
export default function ProfileCompletionBanner() {
  const { user, updateUser } = useAuth();
  const { toast } = useToast();
  const [form, setForm] = useState({
    username: user?.username || '',
    phone: user?.phone || '',
  });
  const [fieldErrors, setFieldErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const needsUsername = !user?.username;
  const needsPhone = !user?.phone;

  if (!user || (!needsUsername && !needsPhone)) return null;

  function updateField(event) {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
    setFieldErrors((current) => ({ ...current, [event.target.name]: undefined }));
    setError('');
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');

    const validation = {};
    if (needsUsername) {
      if (!form.username.trim()) validation.username = 'Choose a username';
      else if (!USERNAME_PATTERN.test(form.username.trim())) {
        validation.username = 'Use 3–20 letters, numbers or underscores';
      }
    }
    if (needsPhone) {
      const digits = form.phone.replace(/[\s-]/g, '');
      if (!digits) validation.phone = 'Enter your phone number';
      else if (!PHONE_PATTERN.test(digits)) {
        validation.phone = 'Enter a valid 10-digit Indian mobile number';
      }
    }

    if (Object.keys(validation).length) {
      setFieldErrors(validation);
      return;
    }

    setSaving(true);
    try {
      await updateUser({
        ...(needsUsername ? { username: form.username.trim() } : {}),
        ...(needsPhone ? { phone: form.phone } : {}),
      });
      toast('Profile details saved.');
    } catch (requestError) {
      setError(getApiErrorMessage(requestError));
      if (requestError.errors) setFieldErrors(requestError.errors);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="mb-5 rounded-2xl border border-line bg-surface p-4 sm:p-5"
      noValidate
    >
      <div className="flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-lime/20 text-lime-dark">
          <UserRound className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">Finish your profile</p>
          <p className="mt-0.5 text-xs text-ink-soft">
            Add the missing details below — you can change them later in Profile.
          </p>

          {error ? <p className="mt-2 text-xs font-medium text-error">{error}</p> : null}

          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {needsUsername ? (
              <Input
                label="Username"
                name="username"
                value={form.username}
                onChange={updateField}
                error={fieldErrors.username}
                placeholder="aarav_sharma"
                autoComplete="username"
              />
            ) : null}
            {needsPhone ? (
              <Input
                label="Phone number"
                name="phone"
                type="tel"
                inputMode="tel"
                value={form.phone}
                onChange={updateField}
                error={fieldErrors.phone}
                placeholder="9876543210"
                autoComplete="tel"
              />
            ) : null}
          </div>

          <div className="mt-3">
            <Button type="submit" loading={saving}>
              Save details
            </Button>
          </div>
        </div>
      </div>
    </form>
  );
}
