import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LogOut, Mail, ShieldCheck, UserRound } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import Button from '../../components/ui/Button.jsx';
import { Badge } from '../../components/ui/Feedback.jsx';
import { Input } from '../../components/ui/Form.jsx';
import { formatDate, getApiErrorMessage, initials } from '../../utils/format.js';
import useScrollToError from '../../hooks/useScrollToError.js';

const roleLabels = {
  customer: 'Customer',
  host: 'Host',
  admin: 'Admin',
};

export default function Profile() {
  const { user, updateUser, logout } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const { registerField, scrollToFirstError } = useScrollToError();
  const [form, setForm] = useState({ name: '', username: '', phone: '', avatarUrl: '' });
  const [saving, setSaving] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [avatarFailed, setAvatarFailed] = useState(false);

  const role = user?.role || 'customer';

  useEffect(() => {
    setForm({
      name: user?.name || '',
      username: user?.username || '',
      phone: user?.phone || '',
      avatarUrl: user?.avatar?.url || '',
    });
    setAvatarFailed(false);
  }, [user]);

  function updateField(event) {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
    setFieldErrors((current) => ({ ...current, [event.target.name]: undefined }));
    setError('');
    if (event.target.name === 'avatarUrl') setAvatarFailed(false);
  }

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await logout();
    } catch {
      // The auth context clears local session state even if the request fails.
    } finally {
      setLoggingOut(false);
      navigate('/login', { replace: true });
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');

    const username = form.username.trim();
    const validation = {};

    if (form.name.trim().length < 2) validation.name = 'Enter your full name';
    if (!username) validation.username = 'Choose a username';
    else if (!/^[a-zA-Z0-9_]{3,20}$/.test(username)) {
      validation.username = 'Use 3–20 letters, numbers or underscores';
    }
    if (
      form.phone.trim() &&
      !/^(?:\+91)?[6-9]\d{9}$/.test(form.phone.replace(/[\s-]/g, ''))
    ) {
      validation.phone = 'Enter a valid 10-digit Indian mobile number';
    }

    if (Object.keys(validation).length) {
      setFieldErrors(validation);
      scrollToFirstError(validation);
      return;
    }

    setSaving(true);
    setFieldErrors({});

    try {
      await updateUser({
        name: form.name,
        username,
        phone: form.phone,
        avatar: form.avatarUrl ? { url: form.avatarUrl } : undefined,
      });
      toast('Profile updated.');
    } catch (requestError) {
      setError(getApiErrorMessage(requestError));
      if (requestError.errors) {
        setFieldErrors(requestError.errors);
        scrollToFirstError(requestError.errors);
      }
    } finally {
      setSaving(false);
    }
  }

  const displayName = form.name || user?.name || 'Your account';
  const avatarUrl = form.avatarUrl;
  const showAvatar = avatarUrl && !avatarFailed;

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="min-w-0">
        <p className="eyebrow">Your account</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">Profile & settings</h1>
        <p className="mt-2 max-w-2xl text-sm text-ink-soft">
          Keep your contact details current. Your name and phone appear on bookings the venue
          needs to prepare for.
        </p>
      </div>

      <section className="card p-5 sm:p-6">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
          {showAvatar ? (
            <img
              src={avatarUrl}
              alt={displayName}
              onError={() => setAvatarFailed(true)}
              className="h-20 w-20 shrink-0 rounded-2xl bg-canvas object-cover shadow-sm sm:h-24 sm:w-24"
            />
          ) : (
            <span className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl bg-lime text-xl font-bold text-[#0B0D0C] shadow-sm sm:h-24 sm:w-24">
              {initials(displayName)}
            </span>
          )}

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="break-words text-xl font-semibold">{displayName}</h2>
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-canvas px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-soft">
                    <ShieldCheck className="h-3 w-3" /> Verified
                  </span>
                </div>
                <p className="mt-2 flex items-start gap-1.5 text-sm text-ink-soft">
                  <Mail className="mt-0.5 h-4 w-4 shrink-0" />
                  <span className="min-w-0 break-all">{user?.email}</span>
                </p>
                {user?.username ? (
                  <p className="mt-1 break-all text-xs text-ink-soft">@{user.username}</p>
                ) : null}
              </div>

              <Button
                type="button"
                variant="secondary"
                size="sm"
                loading={loggingOut}
                onClick={handleLogout}
                className="shrink-0"
              >
                {loggingOut ? null : <LogOut className="h-3.5 w-3.5" />}
                Logout
              </Button>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-line pt-4 text-xs text-ink-soft">
              <Badge tone={role === 'admin' ? 'warning' : role === 'host' ? 'success' : 'neutral'}>
                {roleLabels[role] || 'Customer'}
              </Badge>
              <span>
                {user?.createdAt
                  ? `Member since ${formatDate(user.createdAt)}`
                  : 'Book Arena member'}
              </span>
            </div>
          </div>
        </div>
      </section>

      <section className="card min-w-0 p-5 sm:p-6">
        <div className="border-b border-line pb-5">
          <h2 className="text-lg font-semibold">Edit profile</h2>
          <p className="mt-1 text-sm text-ink-soft">
            Email and role are managed by Book Arena and cannot be changed here.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-5" noValidate>
          {error ? (
            <div
              role="alert"
              className="rounded-xl border border-error/15 bg-error/5 px-3.5 py-3 text-sm text-error"
            >
              {error}
            </div>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              ref={registerField('name')}
              label="Full name"
              name="name"
              value={form.name}
              onChange={updateField}
              error={fieldErrors.name}
              help="Shown on your bookings."
              required
            />
            <Input
              ref={registerField('username')}
              label="Username"
              name="username"
              value={form.username}
              onChange={updateField}
              error={fieldErrors.username}
              placeholder="aarav_sharma"
              help="3–20 characters. Must be unique."
              required
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              ref={registerField('phone')}
              label="Phone number"
              name="phone"
              type="tel"
              inputMode="tel"
              value={form.phone}
              onChange={updateField}
              error={fieldErrors.phone}
              placeholder="9876543210"
              help="Indian mobile number, with or without +91."
            />
            <Input
              label="Avatar image URL"
              name="avatarUrl"
              value={form.avatarUrl}
              onChange={updateField}
              placeholder="https://…"
              help="Optional. Paste a Cloudinary or other image URL."
            />
          </div>

          <div className="flex flex-wrap items-center gap-3 border-t border-line pt-5">
            <Button type="submit" loading={saving}>
              <UserRound className="h-4 w-4" /> Save changes
            </Button>
            <p className="text-xs text-ink-soft">Changes apply to future bookings.</p>
          </div>
        </form>
      </section>
    </div>
  );
}
