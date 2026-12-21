import { Link } from 'react-router-dom';
import { ArrowLeft, MapPinOff } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="flex min-h-[calc(100vh-6rem)] flex-col items-center justify-center bg-canvas px-4 pb-16 pt-12 text-center sm:pt-16">
      <div className="flex h-16 w-16 items-center justify-center rounded-3xl bg-surface shadow-card">
        <MapPinOff className="h-8 w-8 text-ink-soft" />
      </div>
      <p className="mt-6 text-sm font-semibold uppercase tracking-[0.18em] text-ink-soft">404</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight">This court is off the map</h1>
      <p className="mt-2 max-w-md text-sm leading-6 text-ink-soft">
        The page you are looking for does not exist or may have moved. Head back to the
        marketplace and find your next game.
      </p>
      <Link to="/" className="btn-primary mt-6">
        <ArrowLeft className="h-4 w-4" /> Back to Book Arena
      </Link>
    </div>
  );
}
