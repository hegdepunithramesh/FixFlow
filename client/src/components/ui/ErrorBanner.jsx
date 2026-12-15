import { friendlyError } from '../../utils/apiError';

export default function ErrorBanner({ error, onRetry }) {
  if (!error) return null;

  return (
    <div
      role="alert"
      className="mb-4 rounded-panel border border-danger/30 bg-danger/5 px-4 py-3 text-sm text-danger"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <svg
            className="h-4 w-4 shrink-0"
            viewBox="0 0 20 20"
            fill="currentColor"
            aria-hidden="true"
          >
            <path
              fillRule="evenodd"
              d="M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Zm-8-5a.75.75 0 0 1 .75.75v4.5a.75.75 0 0 1-1.5 0v-4.5A.75.75 0 0 1 10 5Zm0 10a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z"
              clipRule="evenodd"
            />
          </svg>
          <span>{friendlyError(error)}</span>
        </div>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="rounded-control border border-danger/30 bg-surface px-2.5 py-1 text-xs font-medium text-danger hover:bg-danger/5"
          >
            Retry
          </button>
        )}
      </div>
    </div>
  );
}
