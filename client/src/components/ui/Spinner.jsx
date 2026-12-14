export default function Spinner({ label = 'Loading…' }) {
  return (
    <div className="flex items-center gap-2 py-6 text-sm text-muted" role="status">
      <span className="h-3 w-3 animate-spin rounded-full border-2 border-line border-t-primary" />
      <span>{label}</span>
    </div>
  );
}
