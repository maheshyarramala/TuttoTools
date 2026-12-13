import { useId } from 'react';

export type TuttoToolsLogoVariant = 'desktop' | 'mobile' | 'icon' | 'social';

export interface TuttoToolsLogoProps {
  /** Logo presentation variant: desktop lockup, compact mobile lockup, icon-only mark, or square social badge. */
  variant?: TuttoToolsLogoVariant;
  /** Optional override to show or hide the wordmark (always hidden when variant="icon"). */
  showWordmark?: boolean;
  /** Scale preset for the logo mark and wordmark. */
  size?: 'sm' | 'md' | 'lg';
  /** Invert wordmark for dark-only surfaces (such as dark banners or export previews). */
  inverted?: boolean;
  className?: string;
}

export function TuttoToolsLogo({
  variant = 'desktop',
  showWordmark,
  size = 'md',
  inverted = false,
  className = '',
}: TuttoToolsLogoProps) {
  const uid = useId().replace(/:/g, '');
  const bgGradientId = `tt-bg-${uid}`;
  const accentGradientId = `tt-accent-${uid}`;

  const resolvedShowWordmark =
    variant === 'icon' || variant === 'social' ? false : (showWordmark ?? true);

  const iconSizeClass =
    variant === 'social'
      ? size === 'lg'
        ? 'h-20 w-20'
        : size === 'sm'
          ? 'h-12 w-12'
          : 'h-16 w-16'
      : variant === 'mobile'
        ? 'h-7 w-7'
        : size === 'lg'
          ? 'h-10 w-10'
          : size === 'sm'
            ? 'h-7 w-7'
            : 'h-8 w-8';

  const textSizeClass =
    variant === 'mobile'
      ? 'text-[1.05rem]'
      : size === 'lg'
        ? 'text-2xl'
        : size === 'sm'
          ? 'text-lg'
          : 'text-xl';

  const gapClass = variant === 'mobile' ? 'gap-2' : 'gap-2.5';

  const primaryWordClass = inverted ? 'text-white' : 'text-slate-950 dark:text-white';
  const accentWordClass = inverted ? 'text-sky-400' : 'text-blue-600 dark:text-blue-400';

  return (
    <span
      data-brand-logo={variant}
      className={`inline-flex items-center ${gapClass} whitespace-nowrap shrink-0 select-none ${className}`.trim()}
    >
      <svg
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`${iconSizeClass} shrink-0`}
        aria-hidden={resolvedShowWordmark ? 'true' : undefined}
        role={resolvedShowWordmark ? undefined : 'img'}
        aria-label={resolvedShowWordmark ? undefined : 'TuttoTools'}
      >
        <defs>
          <linearGradient id={bgGradientId} x1="4" y1="2" x2="36" y2="38" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#081226" />
            <stop offset="100%" stopColor="#132952" />
          </linearGradient>
          <linearGradient id={accentGradientId} x1="20" y1="10" x2="34" y2="30" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#38BDF8" />
            <stop offset="100%" stopColor="#2563EB" />
          </linearGradient>
        </defs>

        {/* Deep navy rounded container with crisp electric-blue hairline */}
        <rect width="40" height="40" rx={variant === 'social' ? '8' : '10'} fill={`url(#${bgGradientId})`} />
        <rect
          x="0.75"
          y="0.75"
          width="38.5"
          height="38.5"
          rx={variant === 'social' ? '7.25' : '9.25'}
          stroke="#3B82F6"
          strokeOpacity="0.34"
          strokeWidth="1.25"
        />

        {/* Right T crossbar + infinity ribbon (electric blue) */}
        <path
          d="M21.75 11.25H32.25"
          stroke={`url(#${accentGradientId})`}
          strokeWidth="3.2"
          strokeLinecap="round"
        />
        <path
          d="M26.75 11.25V17.5C30.1 17.5 32.75 20.15 32.75 23.5C32.75 26.85 30.1 29.5 26.75 29.5C23.5 29.5 21.8 26.9 20 23.5C18.2 20.1 16.5 17.5 13.25 17.5"
          stroke={`url(#${accentGradientId})`}
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Subtle woven interlock separation at the infinity center */}
        <path
          d="M17.2 27.2C18.5 26 19.3 24.8 20 23.5C20.7 22.2 21.5 21 22.8 19.8"
          stroke="#0D1D3B"
          strokeWidth="5.4"
          strokeLinecap="round"
        />

        {/* Left T crossbar + infinity ribbon (crisp white) */}
        <path
          d="M7.75 11.25H18.25"
          stroke="#FFFFFF"
          strokeWidth="3.2"
          strokeLinecap="round"
        />
        <path
          d="M13.25 11.25V17.5C9.9 17.5 7.25 20.15 7.25 23.5C7.25 26.85 9.9 29.5 13.25 29.5C16.5 29.5 18.2 26.9 20 23.5C21.8 20.1 23.5 17.5 26.75 17.5"
          stroke="#FFFFFF"
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>

      {resolvedShowWordmark && (
        <span
          className={`font-display ${textSizeClass} font-extrabold tracking-tight leading-none`}
        >
          <span className={primaryWordClass}>Tutto</span>
          <span className={accentWordClass}>Tools</span>
        </span>
      )}
    </span>
  );
}
