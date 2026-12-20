/**
 * A small brand-specific proof mark. It avoids a generic check-in-a-circle and
 * keeps the evidence theme literal without adding an icon dependency.
 */
export function CheckTriangle({ size = 16 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
    >
      <path d="M8 1.5 14.5 13H1.5L8 1.5Z" stroke="currentColor" strokeWidth="1.3" />
      <path
        d="m5.1 8.4 1.9 1.9 3.9-4.2"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function BrandMark({ size = 34 }: { size?: number }) {
  return (
    <span className="brand-mark" style={{ width: size, height: size }} aria-hidden="true">
      <span className="brand-bar brand-bar-1" />
      <span className="brand-bar brand-bar-2" />
      <span className="brand-bar brand-bar-3" />
      <span className="brand-dot" />
    </span>
  );
}
