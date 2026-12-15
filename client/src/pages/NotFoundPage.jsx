import { Link } from 'react-router-dom';
import BrandMark from '../components/ui/BrandMark';

export default function NotFoundPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-canvas px-6 py-20 text-center">
      <BrandMark size="sm" />
      <p className="mt-6 font-mono text-xs font-semibold uppercase tracking-widest text-accent">
        404
      </p>
      <h1 className="mt-2 font-display text-2xl font-semibold text-ink">Page not found</h1>
      <p className="mt-2 max-w-sm text-sm text-muted">
        The page you requested does not exist or may have been moved.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Link
          to="/organizations"
          className="rounded-control bg-primary px-4 py-2 text-sm font-medium text-surface shadow-subtle hover:bg-primary-hover"
        >
          Go to organizations
        </Link>
        <Link
          to="/"
          className="rounded-control border border-line bg-surface px-4 py-2 text-sm font-medium text-ink hover:bg-canvas"
        >
          Back to home
        </Link>
      </div>
    </div>
  );
}
