export function BrandMark() {
  return (
    <span className="brand-mark" aria-hidden="true">
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <rect x="3.5" y="4.5" width="7" height="7" rx="1.8" />
        <rect x="13.5" y="4.5" width="7" height="7" rx="1.8" />
        <rect x="3.5" y="14.5" width="7" height="5" rx="1.5" />
        <path d="M13.5 17h7M17 13.5v7" />
      </svg>
    </span>
  );
}
