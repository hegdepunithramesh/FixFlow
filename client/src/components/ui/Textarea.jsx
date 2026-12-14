export default function Textarea({ label, error, className = '', ...props }) {
  return (
    <label className="block">
      {label && <span className="mb-1 block text-sm font-medium text-secondary">{label}</span>}
      <textarea
        aria-label={label}
        className={`w-full rounded-control border border-line bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-primary ${className}`}
        {...props}
      />
      {error && <span className="mt-1 block text-xs text-danger">{error}</span>}
    </label>
  );
}
