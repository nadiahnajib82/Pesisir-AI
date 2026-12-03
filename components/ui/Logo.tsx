export function Logo({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 34 34" aria-hidden="true">
      <rect width="34" height="34" rx="9" fill="#0F7C7E" />
      <path d="M5 20c4-4 8-4 12 0s8 4 12 0M5 26c4-4 8-4 12 0s8 4 12 0" stroke="#fff" strokeWidth="2.4" fill="none" strokeLinecap="round" />
      <circle cx="22" cy="11" r="4" fill="#9FE3E0" />
    </svg>
  );
}
