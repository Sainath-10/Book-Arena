import { Link } from 'react-router-dom';
import { MapPin, Star } from 'lucide-react';
import ImageWithFallback from './ui/ImageWithFallback.jsx';
import SportIcon from './ui/SportIcon.jsx';
import { DEFAULT_FACILITY_IMAGE, SPORT_LABELS } from '../utils/constants.js';
import { formatDistanceKm, formatMoney } from '../utils/format.js';

/**
 * Discovery card. The body is a strict column: media, then a text block whose
 * rows are separated by explicit margins, and a footer pinned to the bottom.
 * Every row is `min-w-0` so a long name, locality or price truncates instead of
 * pushing the card wider than its grid track.
 */
export default function FacilityCard({ facility }) {
  const hasDistance =
    facility.distanceKm !== null && facility.distanceKm !== undefined;
  const sports = facility.sports || [];
  const hasRating = Number(facility.reviewCount) > 0;
  const locality =
    [facility.area, facility.city].filter(Boolean).join(', ') || 'Location not listed';

  return (
    <Link
      to={`/facilities/${facility.slug}`}
      className="group flex h-full min-w-0 flex-col overflow-hidden rounded-2xl border border-line bg-surface transition duration-200 hover:-translate-y-0.5 hover:border-ink/15 hover:shadow-soft focus-ring"
    >
      <div className="relative aspect-[4/3] w-full shrink-0 overflow-hidden bg-canvas">
        <ImageWithFallback
          src={facility.coverImage || DEFAULT_FACILITY_IMAGE}
          fallbackSrc={DEFAULT_FACILITY_IMAGE}
          alt={`${facility.name} sports facility`}
          className="h-full w-full"
          imageClassName="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]"
        />

        <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-3">
          {sports.length ? (
            <span className="inline-flex max-w-[65%] items-center gap-1.5 rounded-full bg-pine/85 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur">
              <SportIcon sport={sports[0]} className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{SPORT_LABELS[sports[0]] || sports[0]}</span>
            </span>
          ) : (
            <span />
          )}

          {hasRating ? (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-surface/95 px-2 py-1 text-[11px] font-semibold text-ink backdrop-blur">
              <Star className="h-3 w-3 fill-lime-dark text-lime-dark" />
              {Number(facility.ratingAverage).toFixed(1)}
              <span className="font-normal text-ink-soft">({facility.reviewCount})</span>
            </span>
          ) : (
            <span className="shrink-0 rounded-full bg-surface/95 px-2 py-1 text-[11px] font-semibold text-ink-soft backdrop-blur">
              New
            </span>
          )}
        </div>
      </div>

      <div className="flex min-w-0 flex-1 flex-col p-4">
        <h3 className="line-clamp-1 text-[15px] font-semibold leading-6 tracking-tight">
          {facility.name}
        </h3>

        <div className="mt-1 flex min-w-0 items-center gap-1.5 text-xs text-ink-soft">
          <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate">{locality}</span>
          {hasDistance ? (
            <span
              className="shrink-0 whitespace-nowrap text-[11px] font-medium text-ink"
              title="Straight-line distance from your selected location"
            >
              ≈ {formatDistanceKm(facility.distanceKm)} away
            </span>
          ) : null}
        </div>

        {sports.length ? (
          <div className="mb-3 mt-3 flex min-w-0 flex-wrap items-center gap-1.5">
            {sports.slice(0, 2).map((sport) => (
              <span key={sport} className="chip whitespace-nowrap">
                <SportIcon sport={sport} className="h-3 w-3" />
                {SPORT_LABELS[sport] || sport}
              </span>
            ))}
            {sports.length > 2 ? (
              <span className="chip whitespace-nowrap">+{sports.length - 2}</span>
            ) : null}
          </div>
        ) : (
          <div className="mb-3" />
        )}

        <div className="mt-auto flex min-w-0 items-end justify-between gap-3 border-t border-line/70 pt-3">
          <p className="flex min-w-0 items-baseline gap-1 whitespace-nowrap">
            <span className="text-[11px] font-medium text-ink-soft">From</span>
            <span className="text-[15px] font-bold tracking-tight">
              {formatMoney(facility.startingPricePaise)}
            </span>
            <span className="text-[11px] font-medium text-ink-soft">/ slot</span>
          </p>
          <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold text-ink-soft transition group-hover:text-ink">
            View <span aria-hidden="true">→</span>
          </span>
        </div>
      </div>
    </Link>
  );
}
