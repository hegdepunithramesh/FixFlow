const TONES = {
  success: 'border-success/25 bg-success/5 text-success',
  info: 'border-primary/20 bg-primary-tint text-primary',
  warning: 'border-warning/25 bg-warning/5 text-warning',
};

export default function StatusBanner({ tone = 'success', children, className = '' }) {
  if (!children) return null;

  return (
    <div
      role="status"
      className={`mb-4 rounded-panel border px-4 py-3 text-sm ${TONES[tone] || TONES.success} ${className}`}
    >
      {children}
    </div>
  );
}
