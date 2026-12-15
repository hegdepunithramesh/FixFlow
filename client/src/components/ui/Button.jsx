const VARIANTS = {
  primary: 'bg-primary text-surface hover:bg-primary-hover shadow-subtle',
  secondary: 'border border-line bg-surface text-ink hover:bg-canvas hover:border-line-strong',
  ghost: 'text-secondary hover:bg-canvas-subtle hover:text-ink',
  danger: 'border border-danger/30 bg-surface text-danger hover:bg-danger/5',
  accent: 'bg-accent text-surface hover:bg-accent/90 shadow-subtle',
};

const SIZES = {
  sm: 'px-2.5 py-1.5 text-xs',
  md: 'px-3.5 py-2 text-sm',
  lg: 'px-5 py-2.5 text-sm',
};

export default function Button({
  type = 'button',
  variant = 'primary',
  size = 'md',
  className = '',
  disabled,
  children,
  ...props
}) {
  const base =
    'inline-flex items-center justify-center gap-1.5 rounded-control font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 disabled:cursor-not-allowed disabled:opacity-50';

  return (
    <button
      type={type}
      disabled={disabled}
      className={`${base} ${SIZES[size] || SIZES.md} ${VARIANTS[variant] || VARIANTS.primary} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
