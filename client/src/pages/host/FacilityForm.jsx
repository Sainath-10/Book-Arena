import { Suspense, lazy, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowRight, Check, MapPin, Plus, Save, Send, Sparkles } from 'lucide-react';
import { hostApi } from '../../api/index.js';
import { useToast } from '../../context/ToastContext.jsx';
import Button from '../../components/ui/Button.jsx';
import BackButton from '../../components/ui/BackButton.jsx';
import { Checkbox, Input, Select, Textarea } from '../../components/ui/Form.jsx';
import ImageUploader from '../../components/ImageUploader.jsx';
import UnifiedSearch from '../../components/search/UnifiedSearch.jsx';
const MapPickerModal = lazy(() => import('../../components/location/MapPickerModal.jsx'));
import { ErrorState, PageLoader, StatusBadge } from '../../components/ui/Feedback.jsx';
import useScrollToError from '../../hooks/useScrollToError.js';
import {
  AMENITIES,
  DEFAULT_FACILITY_IMAGE,
  ENVIRONMENTS,
  MAX_COURT_PRICE_PAISE,
  OPEN_DAYS,
  SLOT_DURATIONS,
  SPORTS,
  TIME_OPTIONS,
} from '../../utils/constants.js';
import { getApiErrorMessage, toPaise } from '../../utils/format.js';
import { formatCoordinate, isValidCoordinatePair } from '../../utils/coordinates.js';

const emptyForm = {
  name: '',
  description: '',
  phone: '',
  address: {
    line1: '',
    area: '',
    landmark: '',
    city: 'Hyderabad',
    state: 'Telangana',
    pincode: '',
  },
  openingTime: '06:00',
  closingTime: '23:00',
  openDays: [0, 1, 2, 3, 4, 5, 6],
  amenities: [],
  rules: '',
  images: [],
  lat: '',
  lng: '',
};

const LOCATION_ERROR = 'Please select and confirm the facility location on the map.';
const MAX_COURT_PRICE_RUPEES = MAX_COURT_PRICE_PAISE / 100;

let courtKey = 0;
function makeCourt() {
  courtKey += 1;
  return {
    key: `court-${courtKey}`,
    name: '',
    sport: SPORTS[0]?.key || 'football',
    environment: 'outdoor',
    surface: '',
    capacity: '',
    price: '',
    slotDurationMinutes: 60,
  };
}

function normalizePhone(value) {
  return String(value || '')
    .replace(/[\s-]/g, '')
    .replace(/^\+91/, '');
}

function timeToMinutes(value) {
  const [hours, minutes] = String(value || '').split(':').map(Number);
  return Number.isFinite(hours) && Number.isFinite(minutes)
    ? hours * 60 + minutes
    : NaN;
}

function validateFacility(form, locationConfirmed) {
  const errors = {};
  const name = form.name.trim();
  const description = form.description.trim();
  const phone = normalizePhone(form.phone);

  if (!name) errors.name = 'Enter a facility name.';
  else if (name.length < 3) errors.name = 'Facility name must be at least 3 characters.';
  else if (name.length > 120) errors.name = 'Facility name must be at most 120 characters.';

  if (!description) errors.description = 'Add a description so players know what to expect.';
  else if (description.length < 40)
    errors.description = 'Add a valid description of at least 40 characters.';
  else if (description.length > 2000)
    errors.description = 'Description must be at most 2,000 characters.';

  if (phone && !/^[6-9]\d{9}$/.test(phone)) {
    errors.phone = 'Enter a valid 10-digit Indian mobile number.';
  }

  if (!form.address.line1.trim()) errors['address.line1'] = 'Enter the facility address.';
  if (!form.address.area.trim()) errors['address.area'] = 'Enter the area or locality.';
  if (!form.address.city.trim()) errors['address.city'] = 'Enter the city.';

  if (!locationConfirmed || !isValidCoordinatePair(form.lat, form.lng)) {
    errors.location = LOCATION_ERROR;
  }

  if (!form.openDays.length) errors.openDays = 'Select at least one open day.';

  if (timeToMinutes(form.closingTime) <= timeToMinutes(form.openingTime)) {
    errors.closingTime = 'Closing time must be later than opening time.';
  }

  return errors;
}

function hasCourtInput(court) {
  return Boolean(
    court.name.trim() ||
      String(court.price).trim() ||
      court.surface.trim() ||
      String(court.capacity).trim()
  );
}

function validateCourts(courts) {
  const errors = {};
  const names = new Map();
  const entered = courts
    .map((court, index) => ({ court, index }))
    .filter(({ court }) => hasCourtInput(court));

  entered.forEach(({ court, index }) => {
    const name = court.name.trim();
    const price = Number(court.price);

    if (!name) {
      errors[`courts.${index}.name`] = 'Enter a court name.';
    } else if (name.length > 60) {
      errors[`courts.${index}.name`] = 'Court name must be at most 60 characters.';
    } else if (names.has(name.toLowerCase())) {
      errors[`courts.${index}.name`] = 'Court names must be unique within this facility.';
    } else {
      names.set(name.toLowerCase(), index);
    }

    if (String(court.price).trim() === '' || !Number.isFinite(price) || price <= 0) {
      errors[`courts.${index}.price`] = 'Enter a price greater than ₹0.';
    } else if (price > MAX_COURT_PRICE_RUPEES) {
      errors[`courts.${index}.price`] = 'Price per slot cannot exceed ₹20,000.';
    }

    if (
      String(court.capacity).trim() &&
      (!Number.isInteger(Number(court.capacity)) || Number(court.capacity) < 1)
    ) {
      errors[`courts.${index}.capacity`] = 'Capacity must be a whole number of at least 1.';
    }
  });

  return errors;
}

export default function FacilityForm() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const { toast } = useToast();
  const { registerField, scrollToFirstError } = useScrollToError();
  const [facility, setFacility] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [loading, setLoading] = useState(isEdit);
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);
  const [resubmitting, setResubmitting] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [locationConfirmed, setLocationConfirmed] = useState(false);
  const [defaultImageRemoved, setDefaultImageRemoved] = useState(false);
  const [confirmedLabel, setConfirmedLabel] = useState('');
  const [mapOpen, setMapOpen] = useState(false);
  const [courts, setCourts] = useState(() => [makeCourt()]);

  async function loadFacility() {
    if (!id) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setLoadError('');
    try {
      const response = await hostApi.getFacility(id);
      const data = response.data.facility;
      const coordinates = data.location?.coordinates || [];
      const hasCoordinates = Array.isArray(coordinates) && coordinates.length === 2;

      setFacility(data);
      setForm({
        name: data.name || '',
        description: data.description || '',
        phone: data.phone || '',
        address: {
          line1: data.address?.line1 || '',
          area: data.address?.area || '',
          landmark: data.address?.landmark || '',
          city: data.address?.city || 'Hyderabad',
          state: data.address?.state || 'Telangana',
          pincode: data.address?.pincode || '',
        },
        openingTime: data.openingTime || '06:00',
        closingTime: data.closingTime || '23:00',
        openDays: data.openDays || [0, 1, 2, 3, 4, 5, 6],
        amenities: data.amenities || [],
        rules: data.rules || '',
        images: (data.images || []).filter((image) => image.url !== DEFAULT_FACILITY_IMAGE),
        lat: hasCoordinates ? String(coordinates[1]) : '',
        lng: hasCoordinates ? String(coordinates[0]) : '',
      });
      setLocationConfirmed(hasCoordinates);
      setConfirmedLabel(
        hasCoordinates
          ? [data.address?.line1, data.address?.area, data.address?.city]
              .filter(Boolean)
              .join(', ')
          : ''
      );
    } catch (requestError) {
      setLoadError(requestError.message || 'Could not load this facility.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadFacility();
  }, [id]);

  function handleVenueSuggestion(next) {
    if (!next) return;

    const latitude = Number(next.latitude);
    const longitude = Number(next.longitude);

    if (!isValidCoordinatePair(latitude, longitude)) return;

    const formatted = (next.placeFormatted || next.label || '').trim();

    setForm((current) => ({
      ...current,
      lat: String(latitude),
      lng: String(longitude),
      address: {
        ...current.address,
        line1: formatted || current.address.line1,
        area: next.locality || current.address.area,
        city: next.city || current.address.city,
        state: next.region || current.address.state,
      },
    }));
    setLocationConfirmed(true);
    setConfirmedLabel(formatted || next.label || '');
    setFieldErrors((current) => ({ ...current, location: undefined }));
  }

  function handleMapConfirm(next) {
    if (!next) return;

    const latitude = Number(next.latitude);
    const longitude = Number(next.longitude);

    if (!isValidCoordinatePair(latitude, longitude)) {
      setFieldErrors((current) => ({
        ...current,
        location: 'That point is outside the valid coordinate range.',
      }));
      return;
    }

    const formatted = (next.placeFormatted || next.label || '').trim();

    setForm((current) => ({
      ...current,
      lat: String(latitude),
      lng: String(longitude),
      address: {
        ...current.address,
        line1: current.address.line1 || formatted.split(',')[0]?.trim() || '',
        area: next.locality || current.address.area,
        city: next.city || current.address.city,
        state: next.region || current.address.state,
      },
    }));
    setLocationConfirmed(true);
    setConfirmedLabel(formatted || next.label || '');
    setFieldErrors((current) => ({ ...current, location: undefined }));
    setMapOpen(false);
  }

  function updateField(event) {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
    setFieldErrors((current) => ({ ...current, [event.target.name]: undefined }));
    setError('');
  }

  function updateAddress(event) {
    const { name, value } = event.target;
    setForm((current) => ({
      ...current,
      address: { ...current.address, [name]: value },
    }));
    setFieldErrors((current) => ({ ...current, [`address.${name}`]: undefined }));

    if (['line1', 'area', 'city'].includes(name) && locationConfirmed) {
      setLocationConfirmed(false);
      setConfirmedLabel('');
    }
  }

  function toggleList(field, value) {
    setForm((current) => {
      const list = current[field];
      const next = list.includes(value)
        ? list.filter((item) => item !== value)
        : [...list, value];
      return { ...current, [field]: next };
    });
    setFieldErrors((current) => ({ ...current, [field]: undefined }));
  }

  function updateCourt(index, event) {
    const { name, value } = event.target;
    setCourts((current) =>
      current.map((court, courtIndex) =>
        courtIndex === index ? { ...court, [name]: value } : court
      )
    );
    setFieldErrors((current) => ({
      ...current,
      [`courts.${index}.${name}`]: undefined,
    }));
  }

  function addCourt() {
    setCourts((current) => [...current, makeCourt()]);
  }

  function removeCourt(index) {
    setCourts((current) => current.filter((_, courtIndex) => courtIndex !== index));
    setFieldErrors((current) => {
      const next = { ...current };
      Object.keys(next).forEach((key) => {
        if (key.startsWith(`courts.${index}.`)) delete next[key];
      });
      return next;
    });
  }

  function buildPayload() {
    return {
      name: form.name,
      description: form.description,
      phone: form.phone,
      address: form.address,
      openingTime: form.openingTime,
      closingTime: form.closingTime,
      openDays: form.openDays,
      amenities: form.amenities,
      rules: form.rules,
      images: form.images,
      location: {
        type: 'Point',
        coordinates: [Number(form.lng), Number(form.lat)],
        latitude: Number(form.lat),
        longitude: Number(form.lng),
        formattedAddress: confirmedLabel || undefined,
        city: form.address.city || '',
        locality: form.address.area || '',
      },
      courts: courts.filter(hasCourtInput).map((court) => ({
        name: court.name,
        sport: court.sport,
        environment: court.environment,
        surface: court.surface,
        capacity: String(court.capacity).trim() ? Number(court.capacity) : null,
        pricePerSlotPaise: toPaise(court.price),
        slotDurationMinutes: Number(court.slotDurationMinutes),
        isActive: true,
      })),
    };
  }

  function validateOrScroll() {
    const validation = {
      ...validateFacility(form, locationConfirmed),
      ...validateCourts(courts),
    };
    if (Object.keys(validation).length === 0) {
      setFieldErrors({});
      return true;
    }

    setFieldErrors(validation);
    scrollToFirstError(validation);
    return false;
  }

  async function saveFacility() {
    const payload = buildPayload();
    const response = isEdit
      ? await hostApi.updateFacility(id, payload)
      : await hostApi.createFacility(payload);
    return response.data.facility;
  }

  async function handleSave(event) {
    event.preventDefault();
    if (saving || resubmitting || !validateOrScroll()) return;

    setSaving(true);
    setError('');
    try {
      await saveFacility();
      toast(isEdit ? 'Facility saved.' : 'Facility published for admin review.');
      navigate('/host/facilities');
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

  async function handleResubmit() {
    if (!id || resubmitting || saving || !validateOrScroll()) return;

    setResubmitting(true);
    setError('');
    try {
      await saveFacility();
      await hostApi.submitFacility(id);
      toast('Facility resubmitted for admin review.');
      navigate('/host/facilities');
    } catch (requestError) {
      setError(getApiErrorMessage(requestError));
      if (requestError.errors) {
        setFieldErrors(requestError.errors);
        scrollToFirstError(requestError.errors);
      }
    } finally {
      setResubmitting(false);
    }
  }

  if (loading) return <PageLoader label="Loading facility…" />;
  if (loadError) return <ErrorState message={loadError} onRetry={loadFacility} />;

  return (
    <div className="mx-auto max-w-5xl">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <BackButton fallback="/host/facilities" label="Back to facilities" className="mb-3" />
          <p className="eyebrow">Host console</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">
            {isEdit ? 'Edit facility' : 'Create a facility'}
          </h1>
          <p className="mt-2 text-sm text-ink-soft">
            {isEdit
              ? 'Update the listing, photos and opening hours.'
              : 'Add the venue details, optionally add courts, and publish it for admin review.'}
          </p>
        </div>
        {facility ? (
          <div className="flex flex-col items-start gap-2 sm:items-end">
            <StatusBadge status={facility.status} kind="facility" />
            {facility.rejectionReason ? (
              <p className="max-w-xs text-right text-xs text-error">{facility.rejectionReason}</p>
            ) : null}
          </div>
        ) : null}
      </div>

      {error ? (
        <div className="mt-5 rounded-xl border border-error/15 bg-error/5 px-4 py-3 text-sm text-error">
          {error}
        </div>
      ) : null}

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_300px]">
        <form onSubmit={handleSave} className="space-y-6" noValidate>
          <section className="card p-5 sm:p-6">
            <h2 className="text-lg font-semibold">The basics</h2>
            <div className="mt-4 space-y-4">
              <Input
                ref={registerField('name')}
                label="Facility name"
                name="name"
                value={form.name}
                onChange={updateField}
                error={fieldErrors.name}
                placeholder="Kickoff Turf Arena"
                required
              />
              <Textarea
                ref={registerField('description')}
                label="Description"
                name="description"
                value={form.description}
                onChange={updateField}
                error={fieldErrors.description}
                help={
                  form.description.trim().length < 40
                    ? `${form.description.trim().length}/40 characters minimum`
                    : undefined
                }
                rows={5}
                placeholder="Tell players what makes this venue worth booking: surface, lighting, parking and anything else they should know."
                required
              />
              <Input
                label="Contact phone"
                name="phone"
                value={form.phone}
                onChange={updateField}
                error={fieldErrors.phone}
                placeholder="9876543210"
              />
            </div>
          </section>

          <section className="card p-5 sm:p-6" ref={registerField('location')}>
            <h2 className="text-lg font-semibold">Address & location</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Input
                ref={registerField('address.line1')}
                label="Full address"
                name="line1"
                value={form.address.line1}
                onChange={updateAddress}
                error={fieldErrors['address.line1']}
                placeholder="Plot 42, Financial District Road"
                required
              />
              <Input
                ref={registerField('address.area')}
                label="Area / locality"
                name="area"
                value={form.address.area}
                onChange={updateAddress}
                error={fieldErrors['address.area']}
                placeholder="Gachibowli"
                required
              />
              <Input
                ref={registerField('address.city')}
                label="City"
                name="city"
                value={form.address.city}
                onChange={updateAddress}
                error={fieldErrors['address.city']}
                placeholder="Hyderabad"
                required
              />
              <Input
                label="State"
                name="state"
                value={form.address.state}
                onChange={updateAddress}
                placeholder="Telangana"
              />
              <Input
                label="Pincode"
                name="pincode"
                value={form.address.pincode}
                onChange={updateAddress}
                placeholder="500032"
              />
              <Input
                label="Nearby landmark (optional)"
                name="landmark"
                value={form.address.landmark}
                onChange={updateAddress}
                placeholder="Opposite the metro station"
              />
            </div>

            <div className="mt-4 rounded-2xl border border-line bg-canvas p-4">
              <p className="label mb-0">Find the venue address</p>
              <p className="mt-1 text-xs leading-5 text-ink-soft">
                Search the address and pick a suggestion. This fills the fields and saves the
                coordinates used for nearby discovery.
              </p>
              <div className="mt-3">
                <UnifiedSearch
                  mode="location"
                  value={
                    locationConfirmed && form.lat
                      ? {
                          label: confirmedLabel,
                          latitude: Number(form.lat),
                          longitude: Number(form.lng),
                        }
                      : null
                  }
                  onLocationSelect={handleVenueSuggestion}
                  onLocationClear={() => {
                    setLocationConfirmed(false);
                    setConfirmedLabel('');
                    setForm((current) => ({ ...current, lat: '', lng: '' }));
                  }}
                  placeholder="Search the venue address or locality"
                  inputClassName="h-11"
                />
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant={locationConfirmed ? 'secondary' : 'primary'}
                  onClick={() => setMapOpen(true)}
                >
                  <MapPin className="h-4 w-4" />
                  {locationConfirmed ? 'Adjust on map' : 'Pin exact spot on map'}
                </Button>
                <p className="text-[11px] text-ink-soft">Required before publishing</p>
              </div>

              {locationConfirmed ? (
                <p className="mt-3 flex items-start gap-2 text-xs text-ink-soft">
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success" />
                  <span className="min-w-0">
                    <span className="block truncate font-medium text-ink">
                      {confirmedLabel || 'Location confirmed'}
                    </span>
                    {formatCoordinate(form.lat)}, {formatCoordinate(form.lng)}
                  </span>
                </p>
              ) : (
                <p className="mt-3 text-xs text-ink-soft">
                  Search the address, then pin the exact entrance on the map and confirm it.
                </p>
              )}

              {fieldErrors.location ? (
                <p className="mt-2 text-xs font-medium text-error">{fieldErrors.location}</p>
              ) : null}
            </div>
          </section>

          <section className="card p-5 sm:p-6">
            <h2 className="text-lg font-semibold">Hours & availability</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Select
                label="Opening time"
                name="openingTime"
                value={form.openingTime}
                onChange={updateField}
              >
                {TIME_OPTIONS.map((time) => (
                  <option key={time} value={time}>
                    {time}
                  </option>
                ))}
              </Select>
              <Select
                ref={registerField('closingTime')}
                label="Closing time"
                name="closingTime"
                value={form.closingTime}
                onChange={updateField}
                error={fieldErrors.closingTime}
              >
                {TIME_OPTIONS.map((time) => (
                  <option key={time} value={time}>
                    {time}
                  </option>
                ))}
              </Select>
            </div>
            <div className="mt-4" ref={registerField('openDays')}>
              <p className="label">
                Open days <span className="text-error">*</span>
              </p>
              <div className="flex flex-wrap gap-2">
                {OPEN_DAYS.map((day) => {
                  const selected = form.openDays.includes(day.value);
                  return (
                    <button
                      key={day.value}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => toggleList('openDays', day.value)}
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                        selected
                          ? 'border-lime bg-lime text-pine shadow-sm'
                          : 'border-line bg-surface text-ink-soft hover:border-ink/20 hover:text-ink'
                      }`}
                    >
                      {selected ? <Check className="h-3.5 w-3.5" /> : null}
                      {day.label}
                    </button>
                  );
                })}
              </div>

              {fieldErrors.openDays ? (
                <p role="alert" className="mt-2 text-xs font-medium text-error">
                  {fieldErrors.openDays}
                </p>
              ) : null}
            </div>
          </section>

          <section className="card p-5 sm:p-6" ref={registerField('courts')}>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <h2 className="text-lg font-semibold">Courts (optional)</h2>
                <p className="mt-1 text-sm text-ink-soft">
                  Add courts now or leave this empty and add them later. A facility with zero
                  courts is valid.
                </p>
              </div>
              <Button
                type="button"
                variant="secondary"
                onClick={addCourt}
                className="w-full shrink-0 whitespace-nowrap sm:w-auto"
              >
                <Plus className="h-4 w-4 shrink-0" /> Add court
              </Button>
            </div>

            {courts.length === 0 ? (
              <p className="mt-4 rounded-2xl border border-dashed border-line bg-canvas/50 p-4 text-sm text-ink-soft">
                No courts added. You can publish the facility and add courts from the courts page.
              </p>
            ) : (
              <div className="mt-4 space-y-4">
                {courts.map((court, index) => (
                  <div key={court.key} className="rounded-2xl border border-line bg-canvas/40 p-4">
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-sm font-semibold">Court {index + 1}</p>
                      <button
                        type="button"
                        onClick={() => removeCourt(index)}
                        className="focus-ring rounded-lg px-2 py-1 text-xs font-semibold text-error hover:bg-error/10"
                      >
                        Remove
                      </button>
                    </div>

                    <div className="mt-3 space-y-3">
                      <Input
                        label="Court name"
                        name="name"
                        value={court.name}
                        onChange={(event) => updateCourt(index, event)}
                        error={fieldErrors[`courts.${index}.name`]}
                        placeholder="Court 1"
                      />
                      <div className="grid grid-cols-2 gap-3">
                        <Select
                          label="Sport"
                          name="sport"
                          value={court.sport}
                          onChange={(event) => updateCourt(index, event)}
                        >
                          {SPORTS.map((sport) => (
                            <option key={sport.key} value={sport.key}>
                              {sport.label}
                            </option>
                          ))}
                        </Select>
                        <Select
                          label="Environment"
                          name="environment"
                          value={court.environment}
                          onChange={(event) => updateCourt(index, event)}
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
                          value={court.surface}
                          onChange={(event) => updateCourt(index, event)}
                          placeholder="Artificial grass"
                        />
                        <Input
                          label="Capacity"
                          name="capacity"
                          type="number"
                          min="1"
                          value={court.capacity}
                          onChange={(event) => updateCourt(index, event)}
                          error={fieldErrors[`courts.${index}.capacity`]}
                          placeholder="10"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <Input
                          label="Price per slot (₹)"
                          name="price"
                          type="number"
                          min="1"
                          max={MAX_COURT_PRICE_RUPEES}
                          step="0.01"
                          inputMode="decimal"
                          value={court.price}
                          onChange={(event) => updateCourt(index, event)}
                          error={fieldErrors[`courts.${index}.price`]}
                          placeholder="1200"
                        />
                        <Select
                          label="Slot duration"
                          name="slotDurationMinutes"
                          value={court.slotDurationMinutes}
                          onChange={(event) => updateCourt(index, event)}
                        >
                          {SLOT_DURATIONS.map((minutes) => (
                            <option key={minutes} value={minutes}>
                              {minutes} minutes
                            </option>
                          ))}
                        </Select>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="card p-5 sm:p-6">
            <h2 className="text-lg font-semibold">Amenities</h2>
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              {AMENITIES.map((amenity) => (
                <Checkbox
                  key={amenity.key}
                  label={amenity.label}
                  checked={form.amenities.includes(amenity.key)}
                  onChange={() => toggleList('amenities', amenity.key)}
                />
              ))}
            </div>
            <div className="mt-4">
              <Textarea
                label="House rules"
                name="rules"
                value={form.rules}
                onChange={updateField}
                rows={3}
                placeholder="No metal studs. Please arrive 10 minutes before your slot."
              />
            </div>
          </section>

          <section className="card p-5 sm:p-6" ref={registerField('images')}>
            <h2 className="text-lg font-semibold">Photos</h2>
            <p className="mt-1 text-sm text-ink-soft">
              Upload up to six images. The first image becomes the cover, and photos are
              optional.
            </p>
            <div className="mt-4">
              <ImageUploader
                images={form.images}
                defaultImage={defaultImageRemoved ? undefined : DEFAULT_FACILITY_IMAGE}
                onRemoveDefault={() => setDefaultImageRemoved(true)}
                onChange={(images) => setForm((current) => ({ ...current, images }))}
              />
            </div>
          </section>

          <div className="flex flex-col gap-2 sm:flex-row">
            <Button type="submit" loading={saving} disabled={resubmitting}>
              {isEdit ? (
                <>
                  <Save className="h-4 w-4" /> Save changes
                </>
              ) : (
                <>
                  <Send className="h-4 w-4" /> Publish facility
                </>
              )}
            </Button>
            {isEdit && facility?.status === 'rejected' ? (
              <Button
                type="button"
                variant="accent"
                loading={resubmitting}
                disabled={saving}
                onClick={handleResubmit}
              >
                <Send className="h-4 w-4" /> Resubmit for review
              </Button>
            ) : null}
            {isEdit && facility?.status === 'pending' ? (
              <span className="flex items-center rounded-xl bg-warning/10 px-3.5 py-2.5 text-xs font-semibold text-warning">
                Waiting for admin review
              </span>
            ) : null}
          </div>
        </form>

        <aside className="space-y-4">
          <div className="card p-5">
            <h3 className="text-sm font-semibold">Publishing</h3>
            <ol className="mt-3 space-y-3 text-sm text-ink-soft">
              <li className="flex gap-2">
                <span className="font-semibold text-ink">1.</span> Complete the facility details
                and confirm the map pin.
              </li>
              <li className="flex gap-2">
                <span className="font-semibold text-ink">2.</span> Add courts if you are ready, or
                leave them for later.
              </li>
              <li className="flex gap-2">
                <span className="font-semibold text-ink">3.</span> Publish once. An admin reviews
                the listing before it appears in discovery.
              </li>
            </ol>
            {isEdit ? (
              <Link to={`/host/facilities/${id}/courts`} className="btn-secondary mt-4 w-full">
                Manage courts <ArrowRight className="h-4 w-4" />
              </Link>
            ) : null}
          </div>

          <div className="rounded-3xl bg-pine p-5 text-white">
            <Sparkles className="h-5 w-5 text-lime" />
            <p className="mt-2 text-sm font-semibold">Make the listing useful</p>
            <p className="mt-1 text-xs leading-5 text-white/65">
              Clear photos, honest amenities and accurate hours are what make customers trust a
              listing enough to book.
            </p>
          </div>
        </aside>
      </div>

      <Suspense fallback={null}>
        <MapPickerModal
          open={mapOpen}
          initialLocation={
            form.lat
              ? { latitude: Number(form.lat), longitude: Number(form.lng), label: confirmedLabel }
              : null
          }
          title="Pin the venue location"
          description="Search for the address, then drop or drag the pin onto the exact entrance."
          confirmLabel="Confirm location"
          onClose={() => setMapOpen(false)}
          onConfirm={handleMapConfirm}
        />
      </Suspense>
    </div>
  );
}
