import { useId } from 'react';

/**
 * Original Exogenesis mark: a black hole with a lensed accretion disk over a
 * retro-futurist horizon grid. Kept in step with public/favicon.svg.
 */
export function Logo({ size = 24 }: { size?: number }) {
  const id = useId().replace(/:/g, '');
  const disk = `disk-${id}`;
  const halo = `halo-${id}`;
  const tile = `tile-${id}`;
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" className="shrink-0">
      <defs>
        <linearGradient id={disk} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="var(--color-cyan)" />
          <stop offset="0.5" stopColor="var(--color-magenta)" />
          <stop offset="1" stopColor="var(--color-violet)" />
        </linearGradient>
        <linearGradient id={halo} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--color-amber)" />
          <stop offset="0.55" stopColor="var(--color-magenta)" />
          <stop offset="1" stopColor="var(--color-violet)" />
        </linearGradient>
        <clipPath id={tile}>
          <rect width="64" height="64" rx="12" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${tile})`} stroke="var(--color-cyan)" strokeWidth="1.6" fill="none" opacity="0.55">
        <path d="M0 44 H64 M0 49 H64 M0 56 H64" />
        <path d="M32 44 L-16 68 M32 44 L4 68 M32 44 L22 68 M32 44 L42 68 M32 44 L60 68 M32 44 L80 68" />
      </g>
      <circle cx="32" cy="25" r="15.5" fill="none" stroke={`url(#${halo})`} strokeWidth="4" />
      <ellipse cx="32" cy="25" rx="27" ry="5" fill="none" stroke={`url(#${disk})`} strokeWidth="2.6" />
      <circle cx="32" cy="25" r="11.5" fill="#000" stroke="#ffe3f3" strokeWidth="1.2" />
      <path d="M5 25 A27 5 0 0 0 59 25" fill="none" stroke={`url(#${disk})`} strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}

export function Wordmark() {
  return (
    <div className="flex items-center gap-2 select-none" title="Exogenesis">
      <Logo />
      <span className="wordmark hidden text-[15px] sm:inline font-semibold tracking-[0.28em] uppercase">
        Exo<span className="text-cyan">genesis</span>
      </span>
    </div>
  );
}
