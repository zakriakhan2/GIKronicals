export function HubMark({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <path d="M24 26V13M24 26L11 34M24 26L37 34" stroke="#FF6B00" strokeWidth="3" strokeLinecap="round" />
      <circle cx="24" cy="26" r="5" fill="#FF6B00" />
      <circle cx="24" cy="9" r="4.5" fill="#FF8533" />
      <circle cx="9" cy="35" r="4.5" fill="#FF8533" />
      <circle cx="39" cy="35" r="4.5" fill="#FF8533" />
    </svg>
  );
}

export function Logo({ size = 32 }: { size?: number }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <HubMark size={size} />
      <span className="font-display text-lg font-semibold tracking-tight text-white">Gikronicles</span>
    </span>
  );
}
