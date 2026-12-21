import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  ImageOff,
  MapPin,
  Minus,
  Plus,
  ShieldCheck,
  X,
} from 'lucide-react';
import { bookingApi, facilityApi } from '../../api/index.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import BackButton from '../../components/ui/BackButton.jsx';
import DatePicker from '../../components/ui/DatePicker.jsx';
import ImageWithFallback from '../../components/ui/ImageWithFallback.jsx';
import { DEFAULT_FACILITY_IMAGE } from '../../utils/constants.js';
import Rating from '../../components/ui/Rating.jsx';
import SportIcon from '../../components/ui/SportIcon.jsx';
import AmenityIcon from '../../components/ui/AmenityIcon.jsx';
import { ErrorState, PageLoader } from '../../components/ui/Feedback.jsx';
import {
  BOOKING_HOLD_MINUTES,
  CANCELLATION_POLICY,
  AMENITY_LABELS,
  OPEN_DAYS,
  SPORT_LABELS,
} from '../../utils/constants.js';
import {
  formatDate,
  formatDateTime,
  formatDuration,
  formatMoney,
  getApiErrorMessage,
  mapboxStaticUrl,
  maxBookingDate,
  todayIso,
} from '../../utils/format.js';
import { googleMapsUrl } from '../../utils/maps.js';
import { applySlotClick, MAX_SLOTS_PER_BOOKING } from '../../utils/slotSelection.js';
import {
  DISCOVERY_SORT_DEFAULT,
  discoveryPath,
  onLocationChange,
  readStoredLocation,
} from '../../utils/location.js';

const slotStyles = {
  available: 'border-line bg-surface text-ink hover:border-ink hover:bg-canvas',
  selected: 'border-lime-dark bg-lime text-[#0B0D0C] shadow-sm',
  pending: 'border-warning/25 bg-warning/10 text-warning cursor-not-allowed',
  booked: 'border-line bg-canvas text-ink-soft/80 cursor-not-allowed line-through',
  past: 'border-transparent bg-canvas text-ink-soft/60 cursor-not-allowed',
};

function slotRangeLabel(slots) {
  if (slots.length === 1) return slots[0].label;
  const first = slots[0].label.split(' – ')[0];
  const last = slots[slots.length - 1].label.split(' – ')[1] || slots[slots.length - 1].label;
  return `${first} – ${last}`;
}

function clockLabel(value) {
  return new Date(value).toLocaleTimeString('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata',
  });
}

function buildSelection(court, slots) {
  return {
    courtId: court.courtId,
    courtName: court.name,
    sport: court.sport,
    slots,
    startAt: slots[0].startAt,
    endAt: slots[slots.length - 1].endAt,
    pricePaise: slots.reduce((total, slot) => total + slot.pricePaise, 0),
    durationMinutes: slots.length * court.slotDurationMinutes,
    label: slotRangeLabel(slots),
  };
}

/**
 * Full-screen photo viewer for the gallery.
 *
 * It reads the facility's own image array, so there is no second list to keep
 * in sync. Navigation wraps at both ends, the arrow keys only listen while the
 * viewer is mounted, and the body scroll lock is restored on close.
 */
function PhotoLightbox({ images, index, alt, onIndexChange, onClose }) {
  const dialogRef = useRef(null);
  const swipeStart = useRef(null);
  const [failed, setFailed] = useState(false);
  const open = index !== null && index !== undefined && images.length > 0;

  function go(step) {
    onIndexChange((index + step + images.length) % images.length);
  }

  // A failed load must not stay failed when the viewer moves to another photo.
  useEffect(() => {
    setFailed(false);
  }, [index]);

  useEffect(() => {
    if (!open) return undefined;

    function handleKey(event) {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        go(1);
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        go(-1);
      }
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKey);
    dialogRef.current?.focus();

    return () => {
      window.removeEventListener('keydown', handleKey);
      document.body.style.overflow = previousOverflow;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, index, onClose]);

  if (!open) return null;

  const image = images[index] || images[0];
  const stop = (event) => event.stopPropagation();

  function handleTouchStart(event) {
    swipeStart.current = event.touches[0]?.clientX ?? null;
  }

  function handleTouchEnd(event) {
    const start = swipeStart.current;
    const end = event.changedTouches[0]?.clientX;
    swipeStart.current = null;
    if (start === null || end === undefined || end === null) return;
    if (Math.abs(end - start) > 40) go(end < start ? 1 : -1);
  }

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={`${alt} photo viewer`}
      tabIndex={-1}
      onClick={onClose}
      className="fixed inset-0 z-[80] flex animate-fade-in items-center justify-center bg-black/85 p-4 outline-none backdrop-blur-sm"
    >
      <button
        type="button"
        onClick={(event) => {
          stop(event);
          onClose();
        }}
        aria-label="Close photo viewer"
        className="focus-ring absolute right-4 top-4 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20"
      >
        <X className="h-5 w-5" />
      </button>

      {images.length > 1 ? (
        <>
          <button
            type="button"
            onClick={(event) => {
              stop(event);
              go(-1);
            }}
            aria-label="Previous photo"
            className="focus-ring absolute left-2 top-1/2 z-10 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20 sm:left-6"
          >
            <ChevronLeft className="h-6 w-6" />
          </button>
          <button
            type="button"
            onClick={(event) => {
              stop(event);
              go(1);
            }}
            aria-label="Next photo"
            className="focus-ring absolute right-2 top-1/2 z-10 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20 sm:right-6"
          >
            <ChevronRight className="h-6 w-6" />
          </button>
        </>
      ) : null}

      <figure
        onClick={stop}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className="flex max-h-full max-w-full flex-col items-center"
      >
        {failed ? (
          <img
            src={DEFAULT_FACILITY_IMAGE}
            alt={`${alt} default cover`}
            draggable={false}
            className="max-h-[80vh] w-auto max-w-full rounded-2xl object-contain shadow-lift"
          />
        ) : !image?.url ? (
          <div className="flex h-64 w-[min(90vw,32rem)] items-center justify-center rounded-2xl bg-white/5 text-white/40">
            <ImageOff className="h-8 w-8" />
          </div>
        ) : (
          <img
            src={image.url}
            alt={`${alt} photo ${index + 1}`}
            onError={() => setFailed(true)}
            draggable={false}
            className="max-h-[80vh] w-auto max-w-full rounded-2xl object-contain shadow-lift"
          />
        )}
        <figcaption className="pointer-events-none mt-3 rounded-full bg-black/40 px-3 py-1 text-xs font-medium text-white/80">
          {index + 1} / {images.length}
        </figcaption>
      </figure>
    </div>
  );
}

export default function FacilityDetail() {
  const { slug } = useParams();
  const { user } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [facility, setFacility] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  // Which photo the lightbox is showing; null means the viewer is closed.
  const [lightboxIndex, setLightboxIndex] = useState(null);
  // The shared customer location: only the displayed distance depends on it.
  const [searchOrigin, setSearchOrigin] = useState(readStoredLocation);

  const [date, setDate] = useState(todayIso());
  const [availability, setAvailability] = useState([]);
  const [availabilityLoading, setAvailabilityLoading] = useState(false);
  const [availabilityError, setAvailabilityError] = useState('');
  // A booking is one start time plus a run of consecutive slots, so the
  // selection is an index/count pair rather than free-form slot clicking.
  const [selection, setSelection] = useState(null);
  const [slotCount, setSlotCount] = useState(1);
  const [bookingLoading, setBookingLoading] = useState(false);

  async function loadFacility(origin = readStoredLocation(), { quiet = false } = {}) {
    if (!quiet) setLoading(true);
    setError('');
    try {
      const response = await facilityApi.getBySlug(
        slug,
        origin ? { lat: origin.latitude, lng: origin.longitude } : {}
      );
      setFacility(response.data.facility);
      setReviews(response.data.reviews || []);
      setLightboxIndex(null);
    } catch (requestError) {
      setError(requestError.message || 'Could not load this facility.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    // The displayed distance is measured from the shared customer location, so
    // changing it re-anchors the page — quietly, without the full-page loader.
    loadFacility(searchOrigin, { quiet: Boolean(facility) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug, searchOrigin?.latitude, searchOrigin?.longitude]);

  useEffect(() => onLocationChange(() => setSearchOrigin(readStoredLocation())), []);

  async function loadAvailability(selectedDate) {
    if (!facility?._id) return;
    setAvailabilityLoading(true);
    setAvailabilityError('');
    setSelection(null);
    setSlotCount(1);
    try {
      const response = await facilityApi.availability(facility._id, selectedDate);
      setAvailability(response.data.courts || []);
    } catch (requestError) {
      setAvailability([]);
      setAvailabilityError(requestError.message || 'Could not load availability.');
    } finally {
      setAvailabilityLoading(false);
    }
  }

  /**
   * A booking is one continuous run of slots, so a click extends the run it
   * touches, trims the run it is already part of, or starts a new one. The
   * rules themselves live in utils/slotSelection.js; this only filters out
   * slots that are not free and applies the result.
   */
  function selectSlot(court, index) {
    const slot = court.slots[index];
    if (!slot || slot.state !== 'available') return;

    const next = applySlotClick({ selection, slotCount }, { courtId: court.courtId, index });

    if (next.blocked) {
      toast(`A single booking covers up to ${MAX_SLOTS_PER_BOOKING} consecutive slots.`, 'info');
      return;
    }

    setSelection(next.selection);
    setSlotCount(next.slotCount);
  }

  function extendDuration() {
    if (!canExtend) return;
    setSlotCount((count) => Math.min(MAX_SLOTS_PER_BOOKING, count + 1));
  }

  function shrinkDuration() {
    setSlotCount((count) => Math.max(1, count - 1));
  }

  useEffect(() => {
    if (facility?._id) loadAvailability(date);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [facility?._id, date]);

  async function handleBook() {
    if (!selected) return;

    if (!user) {
      navigate(`/login?redirect=${encodeURIComponent(location.pathname)}`);
      return;
    }

    setBookingLoading(true);
    try {
      const response = await bookingApi.create({
        courtId: selected.courtId,
        startAt: selected.startAt,
        slotCount: selected.slots.length,
      });
      navigate(`/checkout/${response.data.booking._id}`);
    } catch (requestError) {
      toast(getApiErrorMessage(requestError), 'error');
      if (requestError.status === 409) {
        loadAvailability(date);
      }
    } finally {
      setBookingLoading(false);
    }
  }

  if (loading) {
    return (
      <div className="container-page py-16">
        <PageLoader label="Opening facility details…" />
      </div>
    );
  }

  if (error || !facility) {
    return (
      <div className="container-page py-16">
        <ErrorState message={error} onRetry={() => loadFacility()} />
        <div className="mt-5 text-center">
          <Link
            to={discoveryPath(readStoredLocation(), { sort: DISCOVERY_SORT_DEFAULT })}
            className="btn-secondary"
          >
            Back to explore
          </Link>
        </div>
      </div>
    );
  }

  const images = facility.images?.length
    ? facility.images
    : [{ url: DEFAULT_FACILITY_IMAGE }];
  // The cover is index 0 and the previews are the next two photos, so the
  // gallery is a slice of the facility's own array — never a second list.
  const sideImages = images.slice(1, 3);
  // Everything past the three visible slots is only reachable from the viewer;
  // the "+N" overlay on the last preview counts exactly those photos.
  const hiddenImageCount = Math.max(images.length - 3, 0);
  const mapToken = import.meta.env.VITE_MAPBOX_TOKEN;
  const coordinates = facility.location?.coordinates;
  const mapUrl = coordinates
    ? mapboxStaticUrl(coordinates[0], coordinates[1], mapToken)
    : '';
  const address = facility.address || {};
  // Built from the venue's own pin, never from the customer's coordinates, with
  // the saved address as a fallback when the venue has no pin.
  const mapsUrl = googleMapsUrl({ coordinates, address });
  const distanceKm = facility.distanceKm;
  const isNew = !facility.reviewCount;

  // The selected run is derived, so the end time and total always follow the
  // duration control and can never point at a slot that is no longer free.
  const activeCourt = selection
    ? availability.find((court) => court.courtId === selection.courtId)
    : null;
  const runSlots = activeCourt
    ? activeCourt.slots.slice(selection.index, selection.index + slotCount)
    : [];
  const selected =
    activeCourt &&
    runSlots.length === slotCount &&
    runSlots.every((slot) => slot.state === 'available')
      ? buildSelection(activeCourt, runSlots)
      : null;
  const followingSlot = activeCourt
    ? activeCourt.slots[selection.index + slotCount]
    : null;
  const canExtend = Boolean(
    followingSlot &&
      followingSlot.state === 'available' &&
      slotCount < MAX_SLOTS_PER_BOOKING
  );

  return (
    <div className="container-page py-6 sm:py-8">
      {/* Opening this page directly has no history to return to, so the listing
          fallback keeps the visitor's selected location (and therefore the
          same distances and ordering) instead of dropping it. */}
      <BackButton
        fallback={discoveryPath(readStoredLocation(), { sort: DISCOVERY_SORT_DEFAULT })}
        label="Back to facilities"
      />

      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-success/10 px-2.5 py-1 text-[11px] font-semibold text-success">
              <ShieldCheck className="h-3.5 w-3.5" /> Verified venue
            </span>
            {(facility.sports || []).map((sport) => (
              <span key={sport} className="chip">
                <SportIcon sport={sport} className="h-3.5 w-3.5" />
                {SPORT_LABELS[sport] || sport}
              </span>
            ))}
          </div>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">{facility.name}</h1>
          <p className="mt-2 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm text-ink-soft">
            <MapPin className="h-4 w-4 shrink-0" />
            {[address.line1, address.area, address.city].filter(Boolean).join(', ')}
            {distanceKm !== null && distanceKm !== undefined ? (
              <>
                <span aria-hidden="true">·</span>
                <span className="whitespace-nowrap font-medium text-ink">
                  {distanceKm} km away
                </span>
                <span className="whitespace-nowrap text-xs">approx.</span>
              </>
            ) : null}
          </p>
          {!searchOrigin ? (
            <p className="mt-1.5 text-xs text-ink-soft">
              Select your location to see how far this venue is.
            </p>
          ) : null}
        </div>
        <div className="flex items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-3 shadow-card">
          <Rating value={facility.ratingAverage} count={facility.reviewCount} size="md" />
          <span className="h-8 w-px bg-line" />
          <div className="text-xs text-ink-soft">
            {isNew ? 'New listing' : `${facility.reviewCount} verified reviews`}
          </div>
        </div>
      </div>

      <div
        className={`mt-6 grid gap-3 ${
          sideImages.length ? 'sm:grid-cols-[1.7fr_1fr]' : ''
        }`}
      >
        {/* Every tile opens the viewer instead of replacing the cover, so the
            gallery keeps its exact shape while the photos are browsed. */}
        <button
          type="button"
          onClick={() => setLightboxIndex(0)}
          aria-label={`Open photo 1 of ${images.length}`}
          className="focus-ring overflow-hidden rounded-3xl"
        >
          <ImageWithFallback
            src={images[0]?.url}
            fallbackSrc={DEFAULT_FACILITY_IMAGE}
            alt={`${facility.name} photo 1`}
            className="h-[200px] w-full sm:h-[260px] lg:h-[290px]"
            imageClassName="transition duration-500"
          />
        </button>
        {sideImages.length ? (
          <div
            className={`grid gap-3 sm:h-[260px] sm:grid-cols-1 sm:grid-rows-2 lg:h-[290px] ${
              sideImages.length === 1 ? 'grid-cols-1' : 'grid-cols-2'
            }`}
          >
            {sideImages.map((image, index) => {
              const imageIndex = index + 1;
              // Only the last visible preview carries the count, and only when
              // there really is something behind it.
              const remaining =
                imageIndex === sideImages.length ? hiddenImageCount : 0;
              return (
                <button
                  key={image.url || imageIndex}
                  type="button"
                  onClick={() => setLightboxIndex(imageIndex)}
                  aria-label={
                    remaining
                      ? `Open gallery, ${remaining} more ${
                          remaining === 1 ? 'photo' : 'photos'
                        }`
                      : `Open photo ${imageIndex + 1} of ${images.length}`
                  }
                  className="focus-ring relative overflow-hidden rounded-2xl border-2 border-transparent text-left transition hover:opacity-95"
                >
                  <ImageWithFallback
                    src={image.url}
                    fallbackSrc={DEFAULT_FACILITY_IMAGE}
                    alt={`${facility.name} photo ${imageIndex + 1}`}
                    className="aspect-[16/9] w-full sm:aspect-auto sm:h-full"
                  />
                  {remaining ? (
                    <span className="absolute inset-0 flex items-center justify-center bg-black/55 text-lg font-semibold text-white">
                      +{remaining}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        ) : null}
      </div>

      <PhotoLightbox
        images={images}
        index={lightboxIndex}
        alt={facility.name}
        onIndexChange={setLightboxIndex}
        onClose={() => setLightboxIndex(null)}
      />

      <div className="mt-8 grid gap-7 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="order-2 space-y-8 lg:order-1">
          <section>
            <h2 className="text-xl font-semibold">About this venue</h2>
            <p className="mt-3 whitespace-pre-line text-sm leading-7 text-ink-soft">
              {facility.description || 'This facility has not added a description yet.'}
            </p>
            {facility.rules ? (
              <div className="mt-4 flex gap-3 rounded-2xl border border-line bg-surface p-4 text-sm text-ink-soft">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                <span>{facility.rules}</span>
              </div>
            ) : null}
          </section>

          <section>
            <h2 className="text-xl font-semibold">Amenities</h2>
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
              {(facility.amenities || []).map((amenity) => (
                <div key={amenity} className="flex items-center gap-2 rounded-xl border border-line bg-surface px-3 py-2.5 text-sm text-ink-soft">
                  <AmenityIcon amenity={amenity} className="h-4 w-4 text-ink" />
                  {AMENITY_LABELS[amenity] || amenity}
                </div>
              ))}
              {!facility.amenities?.length ? (
                <p className="text-sm text-ink-soft">Amenities have not been listed yet.</p>
              ) : null}
            </div>
          </section>

          <section>
            <h2 className="text-xl font-semibold">Courts & pricing</h2>
            <div className="mt-4 overflow-hidden rounded-2xl border border-line bg-surface">
              {(facility.courts || []).map((court) => (
                <div key={court._id} className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3.5 last:border-b-0">
                  <div>
                    <p className="text-sm font-semibold">{court.name}</p>
                    <p className="mt-0.5 flex items-center gap-1.5 text-xs text-ink-soft">
                      <SportIcon sport={court.sport} className="h-3.5 w-3.5" />
                      {SPORT_LABELS[court.sport]} · {court.environment}
                      {court.surface ? ` · ${court.surface}` : ''}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-semibold">{formatMoney(court.pricePerSlotPaise)}</p>
                    <p className="text-xs text-ink-soft">{formatDuration(court.slotDurationMinutes)} slot</p>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section>
            <h2 className="text-xl font-semibold">Location & hours</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div className="rounded-2xl border border-line bg-surface p-4">
                <p className="flex items-center gap-2 text-sm font-semibold">
                  <Clock className="h-4 w-4" /> Opening hours
                </p>
                <p className="mt-2 text-sm text-ink-soft">
                  {facility.openingTime} – {facility.closingTime}
                </p>
                <p className="mt-1 text-xs text-ink-soft">
                  Open:{' '}
                  {facility.openDays?.length === 7
                    ? 'Every day'
                    : (facility.openDays || [])
                        .map((day) => OPEN_DAYS.find((item) => item.value === day)?.label || day)
                        .join(', ')}
                </p>
              </div>
              <div className="overflow-hidden rounded-2xl border border-line bg-surface">
                {mapUrl ? (
                  <img src={mapUrl} alt={`Map of ${facility.name}`} className="h-40 w-full object-cover" />
                ) : (
                  <div className="flex h-40 flex-col items-center justify-center bg-canvas px-4 text-center">
                    <MapPin className="h-5 w-5 text-ink-soft" />
                    <p className="mt-2 text-sm font-medium">
                      {address.area || address.city || 'Address not mapped'}
                    </p>
                    {address.area && address.city ? (
                      <p className="mt-1 text-xs text-ink-soft">{address.city}</p>
                    ) : null}
                  </div>
                )}
              </div>
            </div>
            {mapsUrl ? (
              <a
                href={mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-secondary focus-ring mt-4 w-full gap-2 sm:w-auto"
              >
                <MapPin className="h-4 w-4 text-lime-dark" />
                Get directions
                <ExternalLink className="ml-1 h-3.5 w-3.5 text-ink-soft" />
              </a>
            ) : (
              <p className="mt-4 text-xs leading-5 text-ink-soft">
                This venue has not shared a map pin yet.
              </p>
            )}
          </section>

          <section>
            <div className="flex items-end justify-between gap-3">
              <h2 className="text-xl font-semibold">Reviews</h2>
              <span className="text-xs text-ink-soft">{facility.reviewCount || 0} total</span>
            </div>
            <div className="mt-4 space-y-3">
              {reviews.length === 0 ? (
                <div className="rounded-2xl border border-line bg-surface p-5 text-sm text-ink-soft">
                  {isNew
                    ? 'This is a new listing. Play a game and be the first to review it.'
                    : 'No reviews have been published yet.'}
                </div>
              ) : (
                reviews.map((review) => (
                  <div key={review.id} className="rounded-2xl border border-line bg-surface p-4">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold">{review.customerName}</p>
                        <p className="text-[11px] text-ink-soft">{formatDateTime(review.createdAt)}</p>
                      </div>
                      <Rating value={review.rating} showValue={false} />
                    </div>
                    {review.comment ? (
                      <p className="mt-3 text-sm leading-6 text-ink-soft">{review.comment}</p>
                    ) : null}
                    <p className="mt-2 flex items-center gap-1 text-[11px] font-medium text-success">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Verified booking
                    </p>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>

        <aside className="order-1 lg:order-2">
          <div className="sticky top-24 rounded-3xl border border-line bg-surface p-5 shadow-soft">
            <div className="flex items-baseline justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-ink-soft">Starting from</p>
                <p className="mt-1 text-3xl font-semibold">{formatMoney(facility.startingPricePaise)}</p>
              </div>
              <span className="chip">per slot</span>
            </div>

            <div className="mt-5">
              <label className="label" htmlFor="booking-date">
                Choose a date
              </label>
              <DatePicker
                id="booking-date"
                value={date}
                onChange={setDate}
                min={todayIso()}
                max={maxBookingDate()}
                ariaLabel="Choose a booking date"
              />
            </div>

            <div className="mt-5 space-y-5">
              {availabilityLoading ? (
                <div className="space-y-3">
                  <div className="skeleton h-4 w-1/2" />
                  <div className="skeleton h-10 w-full" />
                  <div className="skeleton h-10 w-full" />
                </div>
              ) : availabilityError ? (
                <div className="rounded-xl bg-error/5 p-3 text-sm text-error">{availabilityError}</div>
              ) : availability.length === 0 ? (
                <div className="rounded-xl bg-canvas p-3 text-sm text-ink-soft">No courts are available for this date.</div>
              ) : (
                availability.map((court) => (
                  <div key={court.courtId}>
                    <div className="flex items-center justify-between gap-2">
                      <p className="flex items-center gap-1.5 text-sm font-semibold">
                        <SportIcon sport={court.sport} className="h-4 w-4" />
                        {court.name}
                      </p>
                      <span className="text-xs text-ink-soft">{formatMoney(court.pricePerSlotPaise)}</span>
                    </div>
                    <div className="mt-2 grid grid-cols-3 gap-1.5">
                      {(court.slots || []).map((slot, index) => {
                        const runStart =
                          selection?.courtId === court.courtId ? selection.index : -1;
                        const isSelected =
                          runStart >= 0 &&
                          index >= runStart &&
                          index < runStart + slotCount;
                        const state = isSelected ? 'selected' : slot.state;
                        const disabled = slot.state !== 'available';
                        return (
                          <button
                            key={slot.startAt}
                            type="button"
                            disabled={disabled}
                            onClick={() => selectSlot(court, index)}
                            title={`${slot.label} · ${slot.state}`}
                            aria-label={`${court.name} ${slot.label} ${slot.state}`}
                            aria-pressed={isSelected}
                            className={`rounded-lg border px-1.5 py-2 text-[11px] font-semibold transition ${slotStyles[state] || slotStyles.available}`}
                          >
                            {slot.label.split(' – ')[0]}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))
              )}
            </div>

            {selected ? (
              <div className="mt-4 rounded-2xl border border-lime-dark/30 bg-lime/20 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{selected.courtName}</p>
                    <p className="mt-0.5 text-xs text-ink-soft">
                      {formatDate(selected.startAt)} ·{' '}
                      {SPORT_LABELS[selected.sport] || selected.sport}
                    </p>
                  </div>
                  <p className="shrink-0 text-sm font-semibold">
                    {formatMoney(selected.pricePaise)}
                  </p>
                </div>

                <div className="mt-3 rounded-xl border border-lime-dark/25 bg-surface p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={shrinkDuration}
                      disabled={slotCount <= 1}
                      aria-label={`Decrease duration, currently ${formatDuration(
                        selected.durationMinutes
                      )}`}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-line bg-surface text-ink transition hover:border-ink/30 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Minus className="h-4 w-4" />
                    </button>
                    <div className="min-w-0 text-center">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-soft">
                        Duration
                      </p>
                      <p className="text-sm font-semibold leading-5">
                        {formatDuration(selected.durationMinutes)}
                      </p>
                      <p className="text-[11px] text-ink-soft">
                        {clockLabel(selected.startAt)} – {clockLabel(selected.endAt)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={extendDuration}
                      disabled={!canExtend}
                      aria-label="Increase duration by one slot"
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-line bg-surface text-ink transition hover:border-ink/30 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  className="btn-accent mt-3 w-full"
                  onClick={handleBook}
                  disabled={bookingLoading}
                >
                  {bookingLoading
                    ? 'Reserving…'
                    : user
                      ? `Book ${formatDuration(selected.durationMinutes)}`
                      : 'Log in to book'}
                </button>
                <p className="mt-2 text-center text-[11px] leading-4 text-ink-soft">
                  One booking covers the whole run. The slot is reserved for{' '}
                  {BOOKING_HOLD_MINUTES} minutes while you review it — no online payment is taken.
                </p>
              </div>
            ) : (
              <p className="mt-4 rounded-xl border border-line bg-canvas p-3 text-xs leading-5 text-ink-soft">
                Pick a start time, then tap the next slot to extend the booking. One booking
                always covers a continuous run.
              </p>
            )}

            <div className="mt-5 border-t border-line pt-4">
              <p className="text-xs font-semibold text-ink">Cancellation policy</p>
              <p className="mt-1 text-xs leading-5 text-ink-soft">{CANCELLATION_POLICY}</p>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
