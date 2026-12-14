import {
  CheckCircle2,
  FileVideo,
  Globe,
  Info,
  KeyRound,
  Slash,
} from 'lucide-react';
import {
  PLATFORM_SUPPORT_LABELS,
  type PlatformSupportStatus,
  type SocialPlatformId,
} from '../../services/social/platformAdapters';

interface PlatformLogoProps {
  platformId: SocialPlatformId;
  className?: string;
}

/**
 * Clean original geometric platform badges designed for TuttoTools.
 * Uses simple inline vector glyphs (zero copied third-party image assets).
 */
export function PlatformLogo({ platformId, className = 'h-4 w-4' }: PlatformLogoProps) {
  switch (platformId) {
    case 'youtube':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <rect x="2.5" y="5" width="19" height="14" rx="4" stroke="currentColor" strokeWidth="1.9" />
          <path d="M10 9.25L15.5 12L10 14.75V9.25Z" fill="currentColor" />
        </svg>
      );
    case 'instagram':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <rect x="3" y="3" width="18" height="18" rx="5" stroke="currentColor" strokeWidth="1.9" />
          <circle cx="12" cy="12" r="4" stroke="currentColor" strokeWidth="1.9" />
          <circle cx="17.2" cy="6.8" r="1.2" fill="currentColor" />
        </svg>
      );
    case 'facebook':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="9.5" stroke="currentColor" strokeWidth="1.9" />
          <path
            d="M13.5 21V13.5H16L16.4 10.7H13.5V9.1C13.5 8.2 13.8 7.6 15 7.6H16.5V5.1C16.2 5.1 15.2 5 14.1 5C11.8 5 10.4 6.4 10.4 8.9V10.7H8V13.5H10.4V21"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'x':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M4.5 4.5L19.5 19.5M19.5 4.5L4.5 19.5"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'tiktok':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M14 4V14.5C14 16.7 12.2 18.5 10 18.5C7.8 18.5 6 16.7 6 14.5C6 12.3 7.8 10.5 10 10.5"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
          />
          <path
            d="M14 4C14.7 6.4 16.5 8 19 8.4"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'pinterest':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="9.5" stroke="currentColor" strokeWidth="1.9" />
          <path
            d="M9.5 19L11.2 13.2M11.2 13.2C10.7 12.5 10.5 11.6 10.7 10.6C11 9.1 12.4 8.2 13.8 8.5C15.2 8.8 15.8 10.2 15.3 11.7C14.8 13.2 13.4 14 12.1 13.7C11.7 13.6 11.4 13.4 11.2 13.2Z"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'reddit':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <circle cx="12" cy="13.5" r="6.5" stroke="currentColor" strokeWidth="1.9" />
          <circle cx="9.6" cy="13" r="1" fill="currentColor" />
          <circle cx="14.4" cy="13" r="1" fill="currentColor" />
          <path d="M9.5 16C10.4 16.8 13.6 16.8 14.5 16" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M12 7L14 4L17 4.8" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="18" cy="5" r="1.2" fill="currentColor" />
        </svg>
      );
    case 'direct-media':
      return <FileVideo className={className} aria-hidden="true" />;
    default:
      return <Globe className={className} aria-hidden="true" />;
  }
}

interface PlatformSupportBadgeProps {
  status: PlatformSupportStatus;
  className?: string;
}

const SUPPORT_BADGE_STYLES: Record<PlatformSupportStatus, string> = {
  supported:
    'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/70 dark:bg-emerald-950/60 dark:text-emerald-300',
  limited:
    'border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-900/70 dark:bg-blue-950/60 dark:text-sky-300',
  'requires-authorization':
    'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/70 dark:bg-amber-950/60 dark:text-amber-300',
  unsupported:
    'border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300',
};

export function PlatformSupportBadge({ status, className = '' }: PlatformSupportBadgeProps) {
  const Icon =
    status === 'supported'
      ? CheckCircle2
      : status === 'limited'
        ? Info
        : status === 'requires-authorization'
          ? KeyRound
          : Slash;

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${SUPPORT_BADGE_STYLES[status]} ${className}`}
    >
      <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
      <span>{PLATFORM_SUPPORT_LABELS[status]}</span>
    </span>
  );
}
