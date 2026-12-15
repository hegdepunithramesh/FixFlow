const TONES = {
  neutral: 'bg-canvas text-secondary border-line',
  primary: 'bg-primary-tint text-primary border-primary/20',
  accent: 'bg-accent-tint text-accent border-accent/25',
  success: 'bg-success/10 text-success border-success/20',
  warning: 'bg-warning/10 text-warning border-warning/20',
  danger: 'bg-danger/10 text-danger border-danger/20',
};

export default function Badge({ tone = 'neutral', className = '', children }) {
  return (
    <span
      className={`inline-flex items-center rounded-control border px-2 py-0.5 text-xs font-medium tracking-tight ${TONES[tone] || TONES.neutral} ${className}`}
    >
      {children}
    </span>
  );
}
