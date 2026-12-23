import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Clock, Edit, IndianRupee, Loader2, Plus, Trash2 } from 'lucide-react';
import { hostApi } from '../../api/index.js';
import { useToast } from '../../context/ToastContext.jsx';
import Button from '../../components/ui/Button.jsx';
import BackButton from '../../components/ui/BackButton.jsx';
import Modal from '../../components/ui/Modal.jsx';
import { Badge, EmptyState, ErrorState, PageLoader } from '../../components/ui/Feedback.jsx';
import { Input, Select } from '../../components/ui/Form.jsx';
import {
  ENVIRONMENTS,
  MAX_COURT_PRICE_RUPEES,
  SLOT_DURATIONS,
  SPORTS,
  SPORT_LABELS,
} from '../../utils/constants.js';
import {
  formatDuration,
  formatMoney,
  getApiErrorMessage,
  toPaise,
  toRupees,
} from '../../utils/format.js';
import useScrollToError from '../../hooks/useScrollToError.js';

const emptyCourt = {
  name: '',
  sport: 'football',
  environment: 'outdoor',
  surface: '',
  capacity: '',
  price: '',
  slotDurationMinutes: 60,
};

function CourtSwitch({ court, busy, disabled, onToggle }) {
  const open = court.isActive;

  return (
    <div className="flex items-center gap-2.5">
      <button
        type="button"
        role="switch"
        aria-checked={open}
        aria-label={`${open ? 'Deactivate' : 'Activate'} ${court.name}`}
        disabled={busy || disabled}
        onClick={onToggle}
        className={`focus-ring relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors duration-200 disabled:cursor-wait disabled:opacity-70 ${
          open
            ? 'border-lime-dark/40 bg-lime'
            : 'border-line bg-line dark:border-white/10 dark:bg-white/15'
        }`}
      >
        <span
          aria-hidden="true"
          className={`inline-block h-5 w-5 rounded-full bg-surface shadow-sm transition-transform duration-200 ${
            open ? 'translate-x-[26px]' : 'translate-x-[3px]'
          }`}
        />
      </button>
      <span
        className={`inline-flex min-w-[52px] items-center gap-1 text-xs font-semibold ${
          open ? 'text-ink' : 'text-ink-soft'
        }`}
      >
        {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
        {open ? 'Active' : 'Inactive'}
      </span>
    </div>
  );
}

export default function HostCourts() {
  const { id } = useParams();
  const { toast } = useToast();
  const { registerField, scrollToFirstError } = useScrollToError();
  const [fieldErrors, setFieldErrors] = useState({});
  const [facility, setFacility] = useState(null);
  const [courts, setCourts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyCourt);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [togglingId, setTogglingId] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  async function loadFacility() {
    setLoading(true);
    setError('');
    try {
      const response = await hostApi.getFacility(id);
      setFacility(response.data.facility);
      setCourts(response.data.courts || []);
    } catch (requestError) {
      setError(requestError.message || 'Could not load this facility.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadFacility();
  }, [id]);

  function openCreate() {
    setEditing(null);
    setForm(emptyCourt);
    setFormError('');
    setFieldErrors({});
    setModalOpen(true);
  }

  function openEdit(court) {
    setEditing(court);
    setForm({
      name: court.name,
      sport: court.sport,
      environment: court.environment,
      surface: court.surface || '',
      capacity: court.capacity || '',
      price: String(toRupees(court.pricePerSlotPaise)),
      slotDurationMinutes: court.slotDurationMinutes,
    });
    setFormError('');
    setFieldErrors({});
    setModalOpen(true);
  }

  function updateField(event) {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
    setFieldErrors((current) => ({ ...current, [event.target.name]: undefined }));
    setFormError('');
  }

  async function handleToggle(court) {
    if (togglingId || deleting) return;

    const next = !court.isActive;
    setTogglingId(court._id);
    setCourts((current) =>
      current.map((item) => (item._id === court._id ? { ...item, isActive: next } : item))
    );

    try {
      const response = await hostApi.updateCourt(id, court._id, { isActive: next });
      const updated = response.data.court;
      setCourts((current) =>
        current.map((item) => (item._id === court._id ? updated : item))
      );
      toast(next ? 'Court activated.' : 'Court deactivated.');
    } catch (requestError) {
      setCourts((current) =>
        current.map((item) =>
          item._id === court._id ? { ...item, isActive: court.isActive } : item
        )
      );
      toast(getApiErrorMessage(requestError), 'error');
    } finally {
      setTogglingId(null);
    }
  }

  async function handleSave(event) {
    event.preventDefault();

    const validation = {};
    const price = Number(form.price);

    if (!form.name.trim()) validation.name = 'Enter a court name';

    if (String(form.price).trim() === '' || !Number.isFinite(price) || price <= 0) {
      validation.price = 'Enter a price per slot greater than ₹0.';
    } else if (price > MAX_COURT_PRICE_RUPEES) {
      validation.price = 'Price per slot cannot exceed ₹20,000.';
    }

    if (Object.keys(validation).length) {
      setFieldErrors(validation);
      scrollToFirstError(validation);
      return;
    }

    setSaving(true);
    setFormError('');
    setFieldErrors({});
    try {
      const payload = {
        name: form.name,
        sport: form.sport,
        environment: form.environment,
        surface: form.surface,
        capacity: form.capacity ? Number(form.capacity) : null,
        pricePerSlotPaise: toPaise(form.price),
        slotDurationMinutes: Number(form.slotDurationMinutes),
      };

      if (editing) {
        await hostApi.updateCourt(id, editing._id, payload);
        toast('Court updated.');
      } else {
        await hostApi.createCourt(id, payload);
        toast('Court added.');
      }
      setModalOpen(false);
      await loadFacility();
    } catch (requestError) {
      const priceError = requestError.errors?.pricePerSlotPaise;
      const nameError = requestError.errors?.name;

      setFieldErrors((current) => ({
        ...current,
        ...(priceError ? { price: priceError } : {}),
        ...(nameError ? { name: nameError } : {}),
      }));
      setFormError(getApiErrorMessage(requestError));
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget || deleting) return;

    setDeleting(true);
    try {
      await hostApi.deleteCourt(id, deleteTarget._id);
      toast('Court deleted.');
      setCourts((current) => current.filter((court) => court._id !== deleteTarget._id));
      setDeleteTarget(null);
    } catch (requestError) {
      toast(getApiErrorMessage(requestError), 'error');
    } finally {
      setDeleting(false);
    }
  }

  if (loading) return <PageLoader label="Loading courts…" />;
  if (error || !facility) return <ErrorState message={error} onRetry={loadFacility} />;

  return (
    <div>
      <BackButton fallback={`/host/facilities/${id}`} label="Back to facility" className="mb-4" />

      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow">Courts</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">{facility.name}</h1>
          <p className="mt-2 max-w-2xl text-sm text-ink-soft">
            Add courts, switch them active or inactive, or delete them.
          </p>
        </div>
        <Button type="button" onClick={openCreate}>
          <Plus className="h-4 w-4" /> Add court
        </Button>
      </div>

      {courts.length === 0 ? (
        <div className="mt-6">
          <EmptyState
            icon={Clock}
            title="No courts yet"
            description="This facility can stay published without courts. Add one whenever you are ready to take bookings."
            action={
              <button type="button" className="btn-primary" onClick={openCreate}>
                Add your first court
              </button>
            }
          />
        </div>
      ) : (
        <div className="mt-6 overflow-hidden rounded-3xl border border-line bg-surface">
          <div className="divide-y divide-line">
            {courts.map((court) => {
              const busy = togglingId === court._id;

              return (
                <article
                  key={court._id}
                  className="flex flex-col gap-4 p-4 transition-colors duration-150 hover:bg-canvas/40 sm:p-5 lg:flex-row lg:items-center lg:gap-6"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="truncate text-base font-semibold">{court.name}</h2>
                      <Badge tone={court.isActive ? 'success' : 'neutral'}>
                        {court.isActive ? 'Active' : 'Inactive'}
                      </Badge>
                    </div>
                    <p className="mt-1 text-xs text-ink-soft">
                      {SPORT_LABELS[court.sport] || court.sport} · {court.environment}
                      {court.surface ? ` · ${court.surface}` : ''}
                      {court.capacity ? ` · up to ${court.capacity}` : ''}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-6 gap-y-3 lg:shrink-0 lg:justify-end">
                    <div className="min-w-[90px]">
                      <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-soft">
                        <IndianRupee className="h-3 w-3" /> Price
                      </p>
                      <p className="mt-1 text-sm font-semibold">
                        {formatMoney(court.pricePerSlotPaise)}
                      </p>
                    </div>

                    <div className="min-w-[70px]">
                      <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-soft">
                        <Clock className="h-3 w-3" /> Slot
                      </p>
                      <p className="mt-1 text-sm font-semibold">
                        {formatDuration(court.slotDurationMinutes)}
                      </p>
                    </div>

                    <CourtSwitch
                      court={court}
                      busy={busy}
                      disabled={Boolean(togglingId) || deleting}
                      onToggle={() => handleToggle(court)}
                    />

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        className="btn-secondary h-9 gap-1.5 px-3 py-0 text-xs"
                        onClick={() => openEdit(court)}
                      >
                        <Edit className="h-3.5 w-3.5" /> Edit
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${court.name}`}
                        disabled={deleting}
                        onClick={() => setDeleteTarget(court)}
                        className="focus-ring flex h-9 w-9 items-center justify-center rounded-xl border border-error/25 text-error transition hover:border-error/40 hover:bg-error/10 disabled:opacity-50"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit court' : 'Add court'}
        size="md"
        footer={
          <>
            <button type="button" className="btn-secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </button>
            <Button type="submit" form="court-form" loading={saving}>
              {editing ? 'Save court' : 'Add court'}
            </Button>
          </>
        }
      >
        <form id="court-form" onSubmit={handleSave} className="space-y-4" noValidate>
          {formError ? (
            <div className="rounded-xl border border-error/15 bg-error/5 px-3.5 py-3 text-sm text-error">
              {formError}
            </div>
          ) : null}
          <Input
            ref={registerField('name')}
            label="Court name"
            name="name"
            value={form.name}
            onChange={updateField}
            error={fieldErrors.name}
            placeholder="Turf A"
            required
          />
          <div className="grid grid-cols-2 gap-3">
            <Select label="Sport" name="sport" value={form.sport} onChange={updateField}>
              {SPORTS.map((sport) => (
                <option key={sport.key} value={sport.key}>
                  {sport.label}
                </option>
              ))}
            </Select>
            <Select
              label="Environment"
              name="environment"
              value={form.environment}
              onChange={updateField}
            >
              {ENVIRONMENTS.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Surface"
              name="surface"
              value={form.surface}
              onChange={updateField}
              placeholder="Artificial grass"
            />
            <Input
              label="Capacity"
              name="capacity"
              type="number"
              min="1"
              value={form.capacity}
              onChange={updateField}
              placeholder="10"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input
              ref={registerField('price')}
              label="Price per slot (₹)"
              name="price"
              type="number"
              min="1"
              max={MAX_COURT_PRICE_RUPEES}
              step="0.01"
              inputMode="decimal"
              value={form.price}
              onChange={updateField}
              error={fieldErrors.price}
              help={`Up to ${formatMoney(MAX_COURT_PRICE_RUPEES * 100)} per slot`}
              placeholder="1200"
              required
            />
            <Select
              label="Slot duration"
              name="slotDurationMinutes"
              value={form.slotDurationMinutes}
              onChange={updateField}
            >
              {SLOT_DURATIONS.map((minutes) => (
                <option key={minutes} value={minutes}>
                  {minutes} minutes
                </option>
              ))}
            </Select>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => {
          if (!deleting) setDeleteTarget(null);
        }}
        title="Delete this court?"
        description={deleteTarget?.name}
        footer={
          <>
            <button
              type="button"
              className="btn-secondary"
              disabled={deleting}
              onClick={() => setDeleteTarget(null)}
            >
              Cancel
            </button>
            <Button type="button" variant="danger" loading={deleting} onClick={handleDelete}>
              Delete court
            </Button>
          </>
        }
      >
        <p className="text-sm leading-6 text-ink-soft">
          This removes the court permanently and its name becomes available again.
        </p>
      </Modal>
    </div>
  );
}
