// ClassOrbit logo: a marigold tile holding three columns of timetable blocks, with a small
// satellite on an orbit around it. Colours come from the theme tokens, so it works in Slate and Paper.

export function LogoMark({ size = 36, className = '' }) {
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} className={className} role="img" aria-label="ClassOrbit">
      {/* orbit: drawn first so the tile covers its middle */}
      <ellipse cx="24" cy="24" rx="23" ry="9" transform="rotate(-35 24 24)" fill="none" stroke="var(--accent)" strokeWidth="2.4" opacity="0.9" />
      <rect x="8" y="8" width="32" height="32" rx="9" fill="var(--accent)" />
      {/* three days, blocks of different lengths */}
      <g fill="var(--accent-ink)">
        <rect x="13" y="13" width="5" height="14" rx="1.6" />
        <rect x="21.5" y="13" width="5" height="8" rx="1.6" />
        <rect x="21.5" y="23.5" width="5" height="11.5" rx="1.6" />
        <rect x="30" y="13" width="5" height="5.5" rx="1.6" />
        <rect x="30" y="21" width="5" height="14" rx="1.6" />
        <rect x="13" y="29.5" width="5" height="5.5" rx="1.6" />
      </g>
      {/* the satellite */}
      <circle cx="39.9" cy="9.1" r="4.2" fill="var(--lagoon)" stroke="var(--bg)" strokeWidth="2" />
    </svg>
  )
}

export default function Logo({ size = 36, text = true, className = '' }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <LogoMark size={size} />
      {text && <span className="font-display text-xl font-semibold leading-none tracking-tight">Class<span className="text-accent-text">Orbit</span></span>}
    </span>
  )
}
