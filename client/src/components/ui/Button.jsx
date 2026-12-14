const VARIANTS = {
  primary: 'bg-primary text-white hover:bg-primary-hover',
  secondary: 'border border-line bg-surface text-ink hover:bg-canvas',
  ghost: 'text-secondary hover:bg-canvas',
  danger: 'border border-danger/30 text-danger hover:bg-danger/5',
};

export default function Button({
  type = 'button',
  variant = 'primary',
  className = '',
  disabled,
  children,
  ...props
}) {
  const base =
    'inline-flex items-center justify-center rounded-control px-3 py-2 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50';

  return (
    <button
      type={type}
      disabled={disabled}
      className={`${base} ${VARIANTS[variant]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
