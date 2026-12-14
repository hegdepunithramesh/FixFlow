import { friendlyError } from '../../utils/apiError';

export default function ErrorBanner({ error, onRetry }) {
  if (!error) return null;

  return (
    <div
      role="alert"
      className="mb-4 rounded-panel border border-danger/30 bg-danger/5 px-4 py-3 text-sm text-danger"
    >
      <div className="flex items-center justify-between gap-3">
        <span>{friendlyError(error)}</span>
        {onRetry && (
          <button type="button" onClick={onRetry} className="font-medium underline">
            Retry
          </button>
        )}
      </div>
    </div>
  );
}
