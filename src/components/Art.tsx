// Decorative document illustrations share the appearance tokens.
export function Artwork() {
  return (
    <>
      <svg className="plane" aria-hidden="true" viewBox="0 0 240 180" fill="none" stroke="var(--accent-border)" strokeWidth="2" strokeLinejoin="round">
        <g transform="translate(56 16) rotate(-12 52 70)">
          <rect width="104" height="140" rx="8" fill="var(--panel)" />
          <path d="M20 31h64M20 49h64M20 67h44M20 99h64M20 117h35" strokeLinecap="round" />
          <path d="M82 0v22h22" fill="var(--art-fill)" />
        </g>
      </svg>
      <svg className="folder" aria-hidden="true" viewBox="0 0 240 180" fill="none" stroke="var(--accent-border)" strokeWidth="2" strokeLinejoin="round">
        <path d="M38 67V53a8 8 0 0 1 8-8h51l18 18h82a8 8 0 0 1 8 8v76H38Z" fill="var(--art-fill)" />
        <g transform="translate(91 18) rotate(8 35 50)">
          <rect width="74" height="102" rx="5" fill="var(--panel)" />
          <path d="M14 23h46M14 39h46M14 55h30" strokeLinecap="round" />
        </g>
        <path d="M38 82h165l-12 68H49Z" fill="var(--accent-surface)" />
      </svg>
    </>
  )
}
