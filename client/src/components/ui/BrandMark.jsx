export default function BrandMark({ size = 'md', showWordmark = true }) {
  const iconSize = size === 'sm' ? 'h-6 w-6' : 'h-7 w-7';
  const textSize = size === 'sm' ? 'text-base' : 'text-lg';

  return (
    <span className="inline-flex items-center gap-2.5">
      <span
        className={`inline-flex ${iconSize} items-center justify-center rounded-control bg-primary text-surface shadow-subtle`}
        aria-hidden="true"
      >
        <svg className="h-4 w-4" viewBox="0 0 20 20" fill="none">
          <path
            d="M4 5.5h12M4 10h8M4 14.5h5"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <circle cx="14.5" cy="14" r="2.25" fill="#D96B27" />
        </svg>
      </span>
      {showWordmark && (
        <span className={`font-display ${textSize} font-semibold tracking-tight text-ink`}>
          FixFlow
        </span>
      )}
    </span>
  );
}
