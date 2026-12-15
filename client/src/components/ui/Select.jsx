export default function Select({
  label,
  ariaLabel,
  hint,
  error,
  className = '',
  children,
  ...props
}) {
  return (
    <label className={`block ${className}`}>
      {label && <span className="mb-1.5 block text-sm font-medium text-secondary">{label}</span>}
      <select
        aria-label={ariaLabel || label}
        className={`w-full rounded-control border bg-surface px-3 py-2 text-sm text-ink outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-primary/15 disabled:cursor-not-allowed disabled:bg-canvas disabled:text-muted ${
          error ? 'border-danger focus:border-danger focus:ring-danger/15' : 'border-line'
        }`}
        {...props}
      >
        {children}
      </select>
      {hint && !error && <span className="mt-1 block text-xs text-muted">{hint}</span>}
      {error && <span className="mt-1 block text-xs text-danger">{error}</span>}
    </label>
  );
}
