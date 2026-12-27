/**
 * Original minimal geometric emblem for Cloud Dynasty.
 * Represents celestial infinity, architectural sovereignty, and precision.
 */
export function CloudDynastyEmblem({ className = "h-7 w-7" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      {/* Outer celestial diamond frame */}
      <path
        d="M20 3L37 20L20 37L3 20L20 3Z"
        stroke="#AAB7C8"
        strokeWidth="1.2"
        strokeOpacity="0.8"
      />
      {/* Inner dynasty crest diamond */}
      <path
        d="M20 9.5L30.5 20L20 30.5L9.5 20L20 9.5Z"
        stroke="#C8A96B"
        strokeWidth="1.2"
      />
      {/* Horizon arc / cloud crest */}
      <path
        d="M12.5 22.5C15.2 19.2 24.8 19.2 27.5 22.5"
        stroke="#F4F3EF"
        strokeWidth="1.15"
        strokeLinecap="round"
      />
      {/* Sovereign star point */}
      <circle cx="20" cy="14.8" r="1.4" fill="#C8A96B" />
    </svg>
  );
}
