import {
  MAX_SOCIAL_URL_LENGTH,
  normalizeHostname,
  validateSafePublicHttpUrl,
  type SafeUrlCheckResult,
} from './urlSecurityService';

export type SocialPlatformId =
  | 'instagram'
  | 'facebook'
  | 'x'
  | 'youtube'
  | 'tiktok'
  | 'pinterest'
  | 'reddit'
  | 'direct-media'
  | 'user-upload'
  | 'unknown';

export type MediaSourceCapability =
  | 'direct-media-url'
  | 'user-uploaded-media'
  | 'official-api'
  | 'unsupported-url'
  | 'restricted-or-private';

export type DirectMediaKind = 'video' | 'audio' | 'image';

/**
 * Honest platform support indicator required across TuttoTools Social Media UI:
 * - supported: verified working integration
 * - limited: only some permitted/authorized capabilities available
 * - requires-authorization: user account OAuth or approved API credentials required
 * - unsupported: not currently integrated
 */
export type PlatformSupportStatus =
  | 'supported'
  | 'limited'
  | 'requires-authorization'
  | 'unsupported';

export type PlatformIntegrationType =
  | 'official-embed-and-api'
  | 'official-meta-graph-oauth'
  | 'official-x-api-v2'
  | 'deferred-platform-api';

export type PlatformCapabilityKey =
  | 'public-link-preview'
  | 'official-embed-preview'
  | 'thumbnail-preview'
  | 'authorized-media-metadata'
  | 'user-owned-content-access'
  | 'direct-media-url-processing'
  | 'permitted-media-download';

export type CapabilityAvailability =
  | 'available'
  | 'requires-authorization'
  | 'requires-backend'
  | 'unsupported';

export interface PlatformCapabilityDescriptor {
  key: PlatformCapabilityKey;
  label: string;
  availability: CapabilityAvailability;
  note: string;
}

export interface PlatformAuthorizationSpec {
  required: boolean;
  mechanism: string;
  scopes: string[];
  serverEnvVars: string[];
  costNote: string;
}

export interface PlatformDocumentationLink {
  label: string;
  url: string;
}

export interface PlatformErrorGuidance {
  invalidUrl: string;
  restrictedContent: string;
  authorizationRequired: string;
  rateLimited: string;
  timeout: string;
  unsupportedDownload: string;
}

export interface PlatformAdapter {
  id: Exclude<SocialPlatformId, 'direct-media' | 'user-upload' | 'unknown'>;
  name: string;
  shortName: string;
  accentClass: string;
  hosts: string[];
  supportedUrlPatterns: string[];
  enabled: boolean;
  /** Optional server-side API integration flag; strictly disabled by default without credentials. */
  optionalApiEnabled: boolean;
  integrationType: PlatformIntegrationType;
  supportStatus: PlatformSupportStatus;
  supportStatusLabel: string;
  /** Retained for Batch A compatibility */
  integrationStatus: 'planned' | 'available';
  urlDetectionSupported: boolean;
  downloadSupported: boolean;
  capabilities: PlatformCapabilityDescriptor[];
  authorization: PlatformAuthorizationSpec;
  unsupportedConditions: string[];
  errorGuidance: PlatformErrorGuidance;
  documentationLinks: PlatformDocumentationLink[];
  summary: string;
  complianceNote: string;
  matchesHost: (hostname: string) => boolean;
  detectContentType: (url: URL) => {
    contentType: string;
    contentId?: string;
    restricted?: boolean;
    restrictionReason?: string;
  };
}

export type UrlValidationResult = SafeUrlCheckResult;

export interface MediaLinkAnalysis {
  valid: boolean;
  rawInput: string;
  normalizedUrl?: string;
  cleanUrl?: string;
  removedTrackingParams: string[];
  hostname?: string;
  pathname?: string;
  platformId: SocialPlatformId;
  platformName: string;
  supportStatus: PlatformSupportStatus;
  supportStatusLabel: string;
  capability: MediaSourceCapability;
  capabilityLabel: string;
  contentType: string;
  contentId?: string;
  directMediaKind?: DirectMediaKind;
  downloadAvailableNow: boolean;
  statusTone: 'emerald' | 'blue' | 'amber' | 'rose' | 'slate';
  guidance: string;
  privacyNote: string;
  validationError?: string;
  errorCode?: UrlValidationResult['errorCode'];
}

export const MAX_URL_LENGTH = MAX_SOCIAL_URL_LENGTH;

export const PLATFORM_SUPPORT_LABELS: Record<PlatformSupportStatus, string> = {
  supported: 'Supported',
  limited: 'Limited',
  'requires-authorization': 'Requires Authorization',
  unsupported: 'Unsupported',
};

const TRACKING_QUERY_PARAMS = new Set([
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'utm_id',
  'fbclid',
  'gclid',
  'igshid',
  'igsh',
  'si',
  'ref',
  'ref_src',
  'ref_url',
  'feature',
  'share_id',
  'rdid',
  'is_from_webapp',
  'sender_device',
  'sender_web_id',
  'tt_from',
  'u_code',
  's',
  't',
]);

const DIRECT_VIDEO_EXTENSIONS = ['.mp4', '.webm', '.mov', '.m4v', '.ogv'];
const DIRECT_AUDIO_EXTENSIONS = ['.mp3', '.wav', '.ogg', '.m4a', '.aac', '.flac'];
const DIRECT_IMAGE_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp', '.gif', '.avif', '.bmp'];

function hostMatchesList(hostname: string, domains: string[]): boolean {
  const normalized = normalizeHostname(hostname);
  return domains.some(
    (domain) => normalized === domain || normalized.endsWith(`.${domain}`),
  );
}

/**
 * Pure client-side URL safety & syntax validation.
 * Makes ZERO network requests. Rejects unsafe protocols, credentials, and SSRF-sensitive local hosts.
 */
export function validateSafePublicUrl(rawInput: string): UrlValidationResult {
  return validateSafePublicHttpUrl(rawInput);
}

function detectDirectMediaKind(pathname: string): DirectMediaKind | undefined {
  const lower = pathname.toLowerCase();
  if (DIRECT_VIDEO_EXTENSIONS.some((ext) => lower.endsWith(ext))) return 'video';
  if (DIRECT_AUDIO_EXTENSIONS.some((ext) => lower.endsWith(ext))) return 'audio';
  if (DIRECT_IMAGE_EXTENSIONS.some((ext) => lower.endsWith(ext))) return 'image';
  return undefined;
}

function stripTrackingParams(url: URL): { cleanUrl: string; removed: string[] } {
  const copy = new URL(url.toString());
  const removed: string[] = [];
  const keys = Array.from(copy.searchParams.keys());
  for (const key of keys) {
    const lower = key.toLowerCase();
    if (lower.startsWith('utm_') || TRACKING_QUERY_PARAMS.has(lower)) {
      copy.searchParams.delete(key);
      if (!removed.includes(key)) {
        removed.push(key);
      }
    }
  }
  return { cleanUrl: copy.toString(), removed };
}

export const PLATFORM_ADAPTERS: PlatformAdapter[] = [
  {
    id: 'youtube',
    name: 'YouTube',
    shortName: 'YouTube',
    accentClass: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800/70',
    hosts: ['youtube.com', 'youtu.be'],
    supportedUrlPatterns: [
      'https://www.youtube.com/watch?v={videoId}',
      'https://youtu.be/{videoId}',
      'https://www.youtube.com/shorts/{videoId}',
      'https://www.youtube.com/live/{videoId}',
      'https://www.youtube.com/playlist?list={playlistId}',
    ],
    enabled: true,
    optionalApiEnabled: false,
    integrationType: 'official-embed-and-api',
    supportStatus: 'limited',
    supportStatusLabel: PLATFORM_SUPPORT_LABELS.limited,
    integrationStatus: 'available',
    urlDetectionSupported: true,
    downloadSupported: false,
    capabilities: [
      {
        key: 'public-link-preview',
        label: 'Public Link Validation & ID Parsing',
        availability: 'available',
        note: 'Validates Video, Shorts, Live, and Playlist URLs and strips tracking parameters 100% locally with no API key.',
      },
      {
        key: 'thumbnail-preview',
        label: 'Free Public Thumbnail Extraction',
        availability: 'available',
        note: 'Extracts and previews official public thumbnail sizes (1280×720, 640×480, 480×360, 320×180) via i.ytimg.com with zero API keys.',
      },
      {
        key: 'official-embed-preview',
        label: 'Official Privacy-Enhanced Embed',
        availability: 'available',
        note: 'Loads YouTube’s official youtube-nocookie.com embedded player on explicit click with no sign-in or API key.',
      },
      {
        key: 'user-owned-content-access',
        label: 'Local Creator File Processing',
        availability: 'available',
        note: 'Compress, convert, trim, extract frames/thumbnails, or extract audio from your own video files 100% locally.',
      },
      {
        key: 'authorized-media-metadata',
        label: 'Extended API Metadata (Disabled by Default)',
        availability: 'requires-backend',
        note: 'Optional YouTube Data API v3 lookup is disabled by default so no API key is ever required to use TuttoTools.',
      },
      {
        key: 'permitted-media-download',
        label: 'Direct Video Downloading',
        availability: 'unsupported',
        note: 'Not offered — YouTube Terms of Service prohibit unauthorized video downloading or bypassing DRM/access controls.',
      },
    ],
    authorization: {
      required: false,
      mechanism: 'No API key or sign-in required for link validation, tracking cleanup, official thumbnail extraction, or privacy-enhanced embeds.',
      scopes: ['youtube.readonly (optional only if a deployment enables private channel access)'],
      serverEnvVars: ['YOUTUBE_API_KEY'],
      costNote: 'All active YouTube link, thumbnail, and embed features are 100% free with zero API keys or subscriptions.',
    },
    unsupportedConditions: [
      'Arbitrary video or audio stream downloading (violates YouTube Terms of Service).',
      'Private, unlisted-restricted, age-gated, members-only, paid, or DRM-protected videos.',
      'YouTube Studio (/studio) and account settings pages.',
    ],
    errorGuidance: {
      invalidUrl: 'Enter a valid public YouTube URL such as https://www.youtube.com/watch?v=... or https://youtu.be/...',
      restrictedContent: 'YouTube Studio, paid membership, and account pages are private and cannot be accessed.',
      authorizationRequired: 'Extended YouTube API metadata is optional and disabled by default. Public thumbnail extraction and embeds work immediately without any API key.',
      rateLimited: 'Rate limit reached. Please wait and retry shortly.',
      timeout: 'The request timed out. Check your connection and retry.',
      unsupportedDownload: 'TuttoTools does not download YouTube videos. Use YouTube’s official download features where available, or process your own local video files with TuttoTools.',
    },
    documentationLinks: [
      { label: 'YouTube IFrame Player API', url: 'https://developers.google.com/youtube/iframe_api_reference' },
      { label: 'YouTube Data API v3 Overview', url: 'https://developers.google.com/youtube/v3' },
      { label: 'YouTube API Services Terms', url: 'https://developers.google.com/youtube/terms/api-services-terms-of-service' },
    ],
    summary: 'Free zero-key URL validation, tracking cleanup, official public thumbnail extraction, and opt-in privacy-enhanced embed player.',
    complianceNote: 'TuttoTools respects YouTube terms and DRM protections. Direct video downloading is intentionally not provided.',
    matchesHost: (host) => hostMatchesList(host, ['youtube.com', 'youtu.be']),
    detectContentType: (url) => {
      const host = normalizeHostname(url.hostname);
      const path = url.pathname.replace(/\/+$/, '');
      if (/^\/(account|studio|paid_memberships)/i.test(path) || host === 'studio.youtube.com') {
        return {
          contentType: 'Account or Studio Page',
          restricted: true,
          restrictionReason: 'Creator studio, paid membership, and account pages require authentication.',
        };
      }
      if (host === 'youtu.be') {
        const id = path.replace(/^\//, '').split('/')[0];
        return { contentType: 'Video', contentId: id || undefined };
      }
      if (path === '/watch' && url.searchParams.get('v')) {
        return { contentType: 'Video', contentId: url.searchParams.get('v') ?? undefined };
      }
      const shortsMatch = /^\/shorts\/([A-Za-z0-9_-]+)/i.exec(path);
      if (shortsMatch) return { contentType: 'YouTube Short', contentId: shortsMatch[1] };
      const liveMatch = /^\/live\/([A-Za-z0-9_-]+)/i.exec(path);
      if (liveMatch) return { contentType: 'Live Stream', contentId: liveMatch[1] };
      const embedMatch = /^\/embed\/([A-Za-z0-9_-]+)/i.exec(path);
      if (embedMatch) return { contentType: 'Embedded Video', contentId: embedMatch[1] };
      if (path === '/playlist' && url.searchParams.get('list')) {
        return { contentType: 'Playlist', contentId: url.searchParams.get('list') ?? undefined };
      }
      if (/^\/(@[^/]+|channel\/[^/]+|c\/[^/]+)/i.test(path)) {
        return { contentType: 'Channel' };
      }
      return { contentType: 'YouTube Page' };
    },
  },
  {
    id: 'instagram',
    name: 'Instagram',
    shortName: 'Instagram',
    accentClass: 'bg-pink-50 text-pink-700 border-pink-200 dark:bg-pink-950/40 dark:text-pink-300 dark:border-pink-800/70',
    hosts: ['instagram.com', 'instagr.am'],
    supportedUrlPatterns: [
      'https://www.instagram.com/reel/{shortcode}/',
      'https://www.instagram.com/p/{shortcode}/',
      'https://www.instagram.com/tv/{shortcode}/',
    ],
    enabled: true,
    optionalApiEnabled: false,
    integrationType: 'official-meta-graph-oauth',
    supportStatus: 'requires-authorization',
    supportStatusLabel: PLATFORM_SUPPORT_LABELS['requires-authorization'],
    integrationStatus: 'planned',
    urlDetectionSupported: true,
    downloadSupported: false,
    capabilities: [
      {
        key: 'public-link-preview',
        label: 'Local Link Validation & Tracking Cleanup',
        availability: 'available',
        note: 'Recognizes Reels, Posts, and IGTV links and strips igsh/utm tracking parameters locally with no API key.',
      },
      {
        key: 'authorized-media-metadata',
        label: 'Remote Post Metadata (Disabled by Default)',
        availability: 'requires-authorization',
        note: 'Instagram restricts remote metadata retrieval to Meta-approved apps with official authorization; disabled by default.',
      },
      {
        key: 'user-owned-content-access',
        label: 'Authorized Creator/Business Media Access',
        availability: 'requires-authorization',
        note: 'Available only for Professional accounts via official Meta authorization (Instagram Basic Display API was retired Dec 2024).',
      },
      {
        key: 'permitted-media-download',
        label: 'Direct Public Reel/Post Downloading',
        availability: 'unsupported',
        note: 'Not supported — Meta does not offer an unauthenticated public media download API, and TuttoTools never scrapes Instagram.',
      },
    ],
    authorization: {
      required: true,
      mechanism: 'Local link validation and tracking cleanup work free without login; remote Instagram metadata requires official Meta App Review & authorization and is disabled by default.',
      scopes: ['instagram_business_basic', 'oEmbed Read (App Review)'],
      serverEnvVars: ['META_APP_ID', 'META_APP_SECRET'],
      costNote: 'No API keys are required for local link inspection or browser-local video/image tools.',
    },
    unsupportedConditions: [
      'Private accounts, Instagram Stories, Close Friends content, and Direct Messages.',
      'Personal non-Professional accounts (Instagram Basic Display API was discontinued by Meta in Dec 2024).',
      'Unauthenticated media scraping or downloading third-party Reels/Posts without permission.',
    ],
    errorGuidance: {
      invalidUrl: 'Enter a valid public Instagram Post or Reel URL such as https://www.instagram.com/reel/...',
      restrictedContent: 'Instagram Stories, Direct Messages, and login-gated pages are private and never accessed.',
      authorizationRequired: 'Instagram requires official Meta platform authorization for remote metadata access. Local URL cleaning and browser-local video tools remain completely free to use.',
      rateLimited: 'Meta Graph API rate limit reached. Wait before retrying.',
      timeout: 'Meta API request timed out. Please retry.',
      unsupportedDownload: 'Instagram does not permit unauthenticated direct downloading. Export or save your own Reel files and edit/convert them locally in TuttoTools.',
    },
    documentationLinks: [
      { label: 'Instagram Platform API Docs', url: 'https://developers.facebook.com/docs/instagram-platform' },
      { label: 'Meta Instagram oEmbed Read', url: 'https://developers.facebook.com/docs/instagram/oembed' },
      { label: 'Meta Platform Terms', url: 'https://developers.facebook.com/terms' },
    ],
    summary: 'Free local Reel/Post link validation and tracking cleanup ready today; remote media retrieval requires Meta authorization and is disabled by default.',
    complianceNote: 'TuttoTools never asks for Instagram passwords, never scrapes private accounts, and never bypasses Meta access controls.',
    matchesHost: (host) => hostMatchesList(host, ['instagram.com', 'instagr.am']),
    detectContentType: (url) => {
      const path = url.pathname.replace(/\/+$/, '');
      if (/^\/(accounts|direct|login|explore\/people|session)/i.test(path)) {
        return {
          contentType: 'Private or Login-Gated Page',
          restricted: true,
          restrictionReason: 'Account, direct message, and login pages are private and never accessed.',
        };
      }
      const reelMatch = /^\/(?:reels?|p|tv)\/([A-Za-z0-9_-]+)/i.exec(path);
      if (reelMatch) {
        const prefix = path.split('/')[1]?.toLowerCase();
        const label = prefix === 'p' ? 'Post / Carousel' : prefix === 'tv' ? 'IGTV Video' : 'Reel';
        return { contentType: label, contentId: reelMatch[1] };
      }
      const storyMatch = /^\/stories\/([^/]+)(?:\/(\d+))?/i.exec(path);
      if (storyMatch) {
        return {
          contentType: 'Story',
          contentId: storyMatch[2] ?? storyMatch[1],
          restricted: true,
          restrictionReason: 'Instagram Stories require authenticated sessions and cannot be fetched without official authorization.',
        };
      }
      return { contentType: 'Profile or Public Page' };
    },
  },
  {
    id: 'facebook',
    name: 'Facebook',
    shortName: 'Facebook',
    accentClass: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800/70',
    hosts: ['facebook.com', 'fb.watch', 'fb.com'],
    supportedUrlPatterns: [
      'https://www.facebook.com/watch/?v={videoId}',
      'https://www.facebook.com/reel/{reelId}',
      'https://www.facebook.com/{page}/videos/{videoId}',
      'https://fb.watch/{shortId}/',
    ],
    enabled: true,
    optionalApiEnabled: false,
    integrationType: 'official-meta-graph-oauth',
    supportStatus: 'requires-authorization',
    supportStatusLabel: PLATFORM_SUPPORT_LABELS['requires-authorization'],
    integrationStatus: 'planned',
    urlDetectionSupported: true,
    downloadSupported: false,
    capabilities: [
      {
        key: 'public-link-preview',
        label: 'Local Link Validation & fbclid Cleanup',
        availability: 'available',
        note: 'Identifies Watch videos, Reels, and shared links and strips fbclid/utm tracking parameters locally with no API key.',
      },
      {
        key: 'authorized-media-metadata',
        label: 'Remote Video Metadata (Disabled by Default)',
        availability: 'requires-authorization',
        note: 'Facebook requires Meta-approved app authorization for remote metadata access; disabled by default.',
      },
      {
        key: 'user-owned-content-access',
        label: 'Authorized Page / User Video Access',
        availability: 'requires-authorization',
        note: 'Requires explicit Meta OAuth 2.0 consent for content you own or manage.',
      },
      {
        key: 'permitted-media-download',
        label: 'Arbitrary Facebook Video Downloading',
        availability: 'unsupported',
        note: 'Not permitted by Meta Platform Terms for third-party public or private videos.',
      },
    ],
    authorization: {
      required: true,
      mechanism: 'Local link validation and fbclid cleanup work free without login; remote Facebook metadata requires Meta platform authorization and is disabled by default.',
      scopes: ['pages_read_engagement', 'user_videos', 'oEmbed Read (App Review)'],
      serverEnvVars: ['META_APP_ID', 'META_APP_SECRET'],
      costNote: 'No API keys are required for local link inspection or browser-local video tools.',
    },
    unsupportedConditions: [
      'Private groups, friend-only posts, Messenger chats, and login/checkpoint pages.',
      'Arbitrary downloading of third-party Facebook Watch videos or Reels.',
      'Scraping or circumventing Meta authentication.',
    ],
    errorGuidance: {
      invalidUrl: 'Enter a valid public Facebook Watch, Video, or Reel URL.',
      restrictedContent: 'Facebook login, Messenger, checkpoint, and private account pages cannot be accessed.',
      authorizationRequired: 'Facebook requires official Meta platform authorization for remote metadata access. Local URL cleaning and browser-local video tools work free without login.',
      rateLimited: 'Meta Graph API rate limit reached. Please try again later.',
      timeout: 'Meta API request timed out. Please retry.',
      unsupportedDownload: 'Arbitrary Facebook video downloading is not supported. Download your own videos from Facebook’s official settings and process them locally with TuttoTools.',
    },
    documentationLinks: [
      { label: 'Meta Graph API Documentation', url: 'https://developers.facebook.com/docs/graph-api' },
      { label: 'Facebook Video API', url: 'https://developers.facebook.com/docs/video-api' },
      { label: 'Meta oEmbed Read', url: 'https://developers.facebook.com/docs/plugins/oembed' },
    ],
    summary: 'Free local Watch/Reel URL recognition and fbclid cleanup ready today; remote media retrieval requires Meta authorization and is disabled by default.',
    complianceNote: 'Distinguishes public URLs from authorized account content. Private groups, messages, and login-gated posts are never bypassed.',
    matchesHost: (host) => hostMatchesList(host, ['facebook.com', 'fb.watch', 'fb.com']),
    detectContentType: (url) => {
      const host = normalizeHostname(url.hostname);
      const path = url.pathname.replace(/\/+$/, '');
      if (/^\/(login|messages|settings|checkpoint|recover)/i.test(path)) {
        return {
          contentType: 'Private or Login-Gated Page',
          restricted: true,
          restrictionReason: 'Facebook login, messages, and account settings pages are private.',
        };
      }
      if (host === 'fb.watch') {
        const id = path.replace(/^\//, '');
        return { contentType: 'Facebook Watch Short Link', contentId: id || undefined };
      }
      const reelMatch = /^\/reel\/(\d+)/i.exec(path);
      if (reelMatch) return { contentType: 'Reel', contentId: reelMatch[1] };
      const videoMatch = /\/videos\/(?:[^/]+\/)?(\d+)/i.exec(path);
      if (videoMatch) return { contentType: 'Video', contentId: videoMatch[1] };
      if (path.startsWith('/watch') && url.searchParams.get('v')) {
        return { contentType: 'Watch Video', contentId: url.searchParams.get('v') ?? undefined };
      }
      if (/^\/share\/(r|v|p)\//i.test(path)) {
        return { contentType: 'Shared Post / Video Link' };
      }
      return { contentType: 'Public Page or Post' };
    },
  },
  {
    id: 'x',
    name: 'X (Twitter)',
    shortName: 'X / Twitter',
    accentClass: 'bg-slate-100 text-slate-800 border-slate-300 dark:bg-slate-800/80 dark:text-slate-200 dark:border-slate-700',
    hosts: ['x.com', 'twitter.com', 't.co'],
    supportedUrlPatterns: [
      'https://x.com/{username}/status/{postId}',
      'https://twitter.com/{username}/status/{postId}',
      'https://x.com/i/spaces/{spaceId}',
    ],
    enabled: true,
    optionalApiEnabled: false,
    integrationType: 'official-x-api-v2',
    supportStatus: 'requires-authorization',
    supportStatusLabel: PLATFORM_SUPPORT_LABELS['requires-authorization'],
    integrationStatus: 'planned',
    urlDetectionSupported: true,
    downloadSupported: false,
    capabilities: [
      {
        key: 'public-link-preview',
        label: 'Local Status ID Parsing & Link Cleaning',
        availability: 'available',
        note: 'Extracts post IDs and removes tracking parameters (s, t, utm_*) 100% locally with no API key.',
      },
      {
        key: 'authorized-media-metadata',
        label: 'Remote Post Metadata (Disabled by Default)',
        availability: 'requires-authorization',
        note: 'X restricts API read access behind authorized developer subscriptions; remote lookup is disabled by default so no subscription is required.',
      },
      {
        key: 'user-owned-content-access',
        label: 'User-Owned Post Access',
        availability: 'requires-authorization',
        note: 'Requires official X OAuth 2.0 authorization; disabled by default.',
      },
      {
        key: 'permitted-media-download',
        label: 'Direct X Video Downloading',
        availability: 'unsupported',
        note: 'Not supported — TuttoTools never uses unofficial scraping services or hidden proxy downloaders.',
      },
    ],
    authorization: {
      required: true,
      mechanism: 'Local post ID detection and tracking cleanup work free without login; remote X API access requires official authorization and is disabled by default.',
      scopes: ['tweet.read', 'users.read'],
      serverEnvVars: ['X_API_BEARER_TOKEN'],
      costNote: 'No API keys or subscriptions are required for local link inspection or browser-local video tools.',
    },
    unsupportedConditions: [
      'Protected (locked) accounts, Direct Messages, and login flows.',
      'Unofficial third-party X scraping proxies or unauthenticated video extraction.',
      'Remote post metadata lookups without official X API authorization.',
    ],
    errorGuidance: {
      invalidUrl: 'Enter a valid public X/Twitter post URL such as https://x.com/username/status/1234567890.',
      restrictedContent: 'Direct Messages, account settings, and login flows are private and never accessed.',
      authorizationRequired: 'X requires official API authorization for remote post metadata. Local URL cleaning and browser-local video tools work free with zero API keys.',
      rateLimited: 'X API rate limit reached. Wait until the window resets.',
      timeout: 'X API request timed out. Please retry.',
      unsupportedDownload: 'TuttoTools does not scrape X media. Process your own local video clips with TuttoTools’s Video Compressor and Aspect Ratio Converter.',
    },
    documentationLinks: [
      { label: 'X API v2 Documentation', url: 'https://developer.x.com/en/docs/x-api' },
      { label: 'X API Rate Limits & Tiers', url: 'https://developer.x.com/en/docs/x-api/rate-limits' },
      { label: 'X oEmbed Specification', url: 'https://developer.x.com/en/docs/x-for-websites/oembed-api' },
    ],
    summary: 'Free local post ID detection and tracking cleanup ready today; remote X API metadata requires authorization and is disabled by default.',
    complianceNote: 'Never relies on unofficial scraping services. Protected accounts and direct messages are never bypassed.',
    matchesHost: (host) => hostMatchesList(host, ['x.com', 'twitter.com', 't.co']),
    detectContentType: (url) => {
      const host = normalizeHostname(url.hostname);
      const path = url.pathname.replace(/\/+$/, '');
      if (host === 't.co') {
        return { contentType: 'Shortened Redirect Link', contentId: path.replace(/^\//, '') || undefined };
      }
      if (/^\/(messages|settings|i\/flow\/login|login|home)/i.test(path)) {
        return {
          contentType: 'Private or Login-Gated Page',
          restricted: true,
          restrictionReason: 'Direct messages, settings, and login flows are private.',
        };
      }
      const statusMatch = /^\/[^/]+\/status\/(\d+)/i.exec(path);
      if (statusMatch) return { contentType: 'Post / Status', contentId: statusMatch[1] };
      if (/^\/i\/spaces\//i.test(path)) return { contentType: 'Audio Space' };
      if (/^\/i\/broadcasts\//i.test(path)) return { contentType: 'Broadcast' };
      return { contentType: 'Profile or Public Page' };
    },
  },
  {
    id: 'tiktok',
    name: 'TikTok',
    shortName: 'TikTok',
    accentClass: 'bg-cyan-50 text-cyan-800 border-cyan-200 dark:bg-cyan-950/40 dark:text-cyan-300 dark:border-cyan-800/70',
    hosts: ['tiktok.com', 'vm.tiktok.com', 'vt.tiktok.com'],
    supportedUrlPatterns: [
      'https://www.tiktok.com/@{username}/video/{videoId}',
      'https://vm.tiktok.com/{shortCode}/',
    ],
    enabled: false,
    optionalApiEnabled: false,
    integrationType: 'deferred-platform-api',
    supportStatus: 'unsupported',
    supportStatusLabel: PLATFORM_SUPPORT_LABELS.unsupported,
    integrationStatus: 'planned',
    urlDetectionSupported: true,
    downloadSupported: false,
    capabilities: [
      {
        key: 'public-link-preview',
        label: 'Local Link Validation & Tracking Cleanup',
        availability: 'available',
        note: 'Recognizes TikTok video/photo URLs and strips share-tracking parameters locally.',
      },
      {
        key: 'authorized-media-metadata',
        label: 'TikTok Display API Integration',
        availability: 'unsupported',
        note: 'Deferred — requires TikTok Developer App audit and OAuth 2.0 user consent.',
      },
      {
        key: 'permitted-media-download',
        label: 'Direct TikTok Video Downloading',
        availability: 'unsupported',
        note: 'Not supported. Use TuttoTools’s local 9:16 Aspect Ratio Converter on your own vertical video files.',
      },
    ],
    authorization: {
      required: true,
      mechanism: 'TikTok Login Kit / Display API OAuth 2.0 (deferred for a future batch).',
      scopes: ['user.info.basic', 'video.list'],
      serverEnvVars: [],
      costNote: 'No API fee, but requires TikTok Developer App review and backend OAuth handling.',
    },
    unsupportedConditions: [
      'API metadata retrieval and remote downloading are not currently implemented.',
      'Private accounts, DMs, and watermark removal of third-party videos.',
    ],
    errorGuidance: {
      invalidUrl: 'Enter a valid public TikTok URL.',
      restrictedContent: 'Login, messages, and settings pages are private.',
      authorizationRequired: 'TikTok platform API integration is not yet implemented.',
      rateLimited: 'Rate limit reached.',
      timeout: 'Request timed out.',
      unsupportedDownload: 'Direct TikTok downloading is not available. Edit your own 9:16 clips locally with TuttoTools.',
    },
    documentationLinks: [
      { label: 'TikTok for Developers — Display API', url: 'https://developers.tiktok.com/products/display-api/' },
    ],
    summary: 'Local URL recognition and tracking cleanup only; official TikTok API integration is deferred and currently unsupported.',
    complianceNote: 'Direct TikTok downloading is not supported. Use our 9:16 Aspect Ratio Converter and Video Compressor on your own vertical clips.',
    matchesHost: (host) => hostMatchesList(host, ['tiktok.com']),
    detectContentType: (url) => {
      const host = normalizeHostname(url.hostname);
      const path = url.pathname.replace(/\/+$/, '');
      if (/^\/(login|messages|setting)/i.test(path)) {
        return {
          contentType: 'Private or Login-Gated Page',
          restricted: true,
          restrictionReason: 'Login, messages, and settings pages are private.',
        };
      }
      if (host === 'vm.tiktok.com' || host === 'vt.tiktok.com') {
        return { contentType: 'Short Share Link', contentId: path.replace(/^\//, '') || undefined };
      }
      const videoMatch = /^\/@[^/]+\/video\/(\d+)/i.exec(path);
      if (videoMatch) return { contentType: 'Short Video', contentId: videoMatch[1] };
      const photoMatch = /^\/@[^/]+\/photo\/(\d+)/i.exec(path);
      if (photoMatch) return { contentType: 'Photo Post', contentId: photoMatch[1] };
      return { contentType: 'Creator Profile or Page' };
    },
  },
  {
    id: 'pinterest',
    name: 'Pinterest',
    shortName: 'Pinterest',
    accentClass: 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-800/70',
    hosts: ['pinterest.com', 'pin.it'],
    supportedUrlPatterns: [
      'https://www.pinterest.com/pin/{pinId}/',
      'https://pin.it/{shortCode}',
    ],
    enabled: false,
    optionalApiEnabled: false,
    integrationType: 'deferred-platform-api',
    supportStatus: 'unsupported',
    supportStatusLabel: PLATFORM_SUPPORT_LABELS.unsupported,
    integrationStatus: 'planned',
    urlDetectionSupported: true,
    downloadSupported: false,
    capabilities: [
      {
        key: 'public-link-preview',
        label: 'Local Pin URL Validation',
        availability: 'available',
        note: 'Detects Pin IDs and short pin.it links locally without remote requests.',
      },
      {
        key: 'authorized-media-metadata',
        label: 'Pinterest API v5 Integration',
        availability: 'unsupported',
        note: 'Deferred — requires Pinterest Developer App approval and OAuth 2.0.',
      },
      {
        key: 'permitted-media-download',
        label: 'Direct Pin Downloading',
        availability: 'unsupported',
        note: 'Not currently available.',
      },
    ],
    authorization: {
      required: true,
      mechanism: 'Pinterest API v5 OAuth 2.0 (deferred).',
      scopes: ['pins:read', 'boards:read'],
      serverEnvVars: [],
      costNote: 'Free standard access subject to Pinterest Developer App review.',
    },
    unsupportedConditions: [
      'Secret boards, login pages, and unauthorized Pin scraping.',
      'Pinterest API v5 integration is not yet implemented.',
    ],
    errorGuidance: {
      invalidUrl: 'Enter a valid public Pinterest URL.',
      restrictedContent: 'Pinterest login and settings pages are private.',
      authorizationRequired: 'Pinterest API integration is not currently available.',
      rateLimited: 'Rate limit reached.',
      timeout: 'Request timed out.',
      unsupportedDownload: 'Direct Pinterest Pin downloading is not supported.',
    },
    documentationLinks: [
      { label: 'Pinterest API v5 Docs', url: 'https://developers.pinterest.com/docs/api/v5/' },
    ],
    summary: 'Local Pin ID detection only; official Pinterest API v5 integration is deferred and currently unsupported.',
    complianceNote: 'Direct Pin downloading is not enabled. Secret boards and login-gated pages are never accessed.',
    matchesHost: (host) =>
      host === 'pin.it' ||
      hostMatchesList(host, ['pinterest.com']) ||
      /^(?:[a-z0-9-]+\.)?pinterest\.[a-z.]{2,}$/i.test(normalizeHostname(host)),
    detectContentType: (url) => {
      const host = normalizeHostname(url.hostname);
      const path = url.pathname.replace(/\/+$/, '');
      if (/^\/(login|settings|password)/i.test(path)) {
        return {
          contentType: 'Private or Login-Gated Page',
          restricted: true,
          restrictionReason: 'Pinterest login and settings pages are private.',
        };
      }
      if (host === 'pin.it') {
        return { contentType: 'Short Pin Link', contentId: path.replace(/^\//, '') || undefined };
      }
      const pinMatch = /^\/pin\/(\d+)/i.exec(path);
      if (pinMatch) return { contentType: 'Pin', contentId: pinMatch[1] };
      return { contentType: 'Board or Profile' };
    },
  },
  {
    id: 'reddit',
    name: 'Reddit',
    shortName: 'Reddit',
    accentClass: 'bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-950/40 dark:text-orange-300 dark:border-orange-800/70',
    hosts: ['reddit.com', 'redd.it', 'i.redd.it', 'v.redd.it'],
    supportedUrlPatterns: [
      'https://www.reddit.com/r/{subreddit}/comments/{postId}/...',
      'https://redd.it/{postId}',
      'https://i.redd.it/{file}.jpg',
    ],
    enabled: false,
    optionalApiEnabled: false,
    integrationType: 'deferred-platform-api',
    supportStatus: 'unsupported',
    supportStatusLabel: PLATFORM_SUPPORT_LABELS.unsupported,
    integrationStatus: 'planned',
    urlDetectionSupported: true,
    downloadSupported: false,
    capabilities: [
      {
        key: 'public-link-preview',
        label: 'Local Subreddit Post Detection',
        availability: 'available',
        note: 'Extracts post IDs and cleans tracking params locally.',
      },
      {
        key: 'direct-media-url-processing',
        label: 'Direct i.redd.it Public Image Preview',
        availability: 'available',
        note: 'Direct public image file links (i.redd.it/*.jpg|png|webp) support opt-in browser preview.',
      },
      {
        key: 'authorized-media-metadata',
        label: 'Reddit Data API Integration',
        availability: 'unsupported',
        note: 'Not enabled — requires official Reddit OAuth authorization and API licensing.',
      },
      {
        key: 'permitted-media-download',
        label: 'Direct v.redd.it Video Downloading',
        availability: 'unsupported',
        note: 'Not currently available.',
      },
    ],
    authorization: {
      required: true,
      mechanism: 'Optional Reddit OAuth 2.0 Data API (disabled).',
      scopes: ['read'],
      serverEnvVars: [],
      costNote: 'No API key required for local link detection and direct i.redd.it image previews.',
    },
    unsupportedConditions: [
      'Private subreddits, Reddit messages, and login pages.',
      'Reddit API metadata & v.redd.it video muxing are not currently implemented.',
    ],
    errorGuidance: {
      invalidUrl: 'Enter a valid public Reddit post or i.redd.it image URL.',
      restrictedContent: 'Reddit messages, account preferences, and login pages are private.',
      authorizationRequired: 'Reddit API integration is not currently available.',
      rateLimited: 'Rate limit reached.',
      timeout: 'Request timed out.',
      unsupportedDownload: 'Direct Reddit video downloading is not supported.',
    },
    documentationLinks: [
      { label: 'Reddit Data API Documentation', url: 'https://www.reddit.com/dev/api/' },
    ],
    summary: 'Local post ID detection and direct i.redd.it image preview; Reddit Data API integration is deferred and currently unsupported.',
    complianceNote: 'Direct Reddit media downloading is not enabled. Private subreddits and messages are never accessed.',
    matchesHost: (host) => hostMatchesList(host, ['reddit.com', 'redd.it']),
    detectContentType: (url) => {
      const host = normalizeHostname(url.hostname);
      const path = url.pathname.replace(/\/+$/, '');
      if (/^\/(login|message|prefs|settings|account)/i.test(path)) {
        return {
          contentType: 'Private or Login-Gated Page',
          restricted: true,
          restrictionReason: 'Reddit messages, account preferences, and login pages are private.',
        };
      }
      if (host === 'i.redd.it' || host === 'v.redd.it') {
        return { contentType: host === 'i.redd.it' ? 'Reddit Hosted Image' : 'Reddit Hosted Video' };
      }
      const postMatch = /^\/r\/[^/]+\/comments\/([a-z0-9]+)/i.exec(path);
      if (postMatch) return { contentType: 'Subreddit Post', contentId: postMatch[1] };
      if (host === 'redd.it') {
        return { contentType: 'Short Post Link', contentId: path.replace(/^\//, '') || undefined };
      }
      return { contentType: 'Subreddit or Profile' };
    },
  },
];

export function getPlatformAdapterById(id: SocialPlatformId): PlatformAdapter | undefined {
  return PLATFORM_ADAPTERS.find((adapter) => adapter.id === id);
}

export interface SourceCapabilityCard {
  id: MediaSourceCapability;
  title: string;
  statusLabel: string;
  availableNow: boolean;
  description: string;
}

export const SOURCE_CAPABILITY_OVERVIEW: SourceCapabilityCard[] = [
  {
    id: 'user-uploaded-media',
    title: 'User-Owned Local Media Files',
    statusLabel: 'Supported',
    availableNow: true,
    description:
      'Upload your own MP4, WebM, MOV, or image files directly into TuttoTools to convert ratios, extract audio, capture frames, generate thumbnails, compress, or inspect metadata 100% locally.',
  },
  {
    id: 'direct-media-url',
    title: 'Public Direct Media URLs',
    statusLabel: 'Supported',
    availableNow: true,
    description:
      'Inspect and clean public links ending in direct media extensions (.mp4, .webm, .jpg, .png, .webp, .mp3, .wav) with explicit user-triggered browser preview.',
  },
  {
    id: 'official-api',
    title: 'Zero-Key Public Previews & Optional APIs',
    statusLabel: 'Limited / Auth Required',
    availableNow: false,
    description:
      'YouTube supports free link validation, official thumbnail extraction, and privacy-enhanced embeds with zero API keys. Remote APIs for Instagram, Facebook, X, TikTok, Pinterest, and Reddit are optional and disabled by default.',
  },
  {
    id: 'restricted-or-private',
    title: 'Private, Login-Gated & DRM Content',
    statusLabel: 'Unsupported',
    availableNow: false,
    description:
      'TuttoTools never requests social passwords, never bypasses logins or private accounts, never scrapes protected media, and never circumvents DRM or platform terms.',
  },
];

/**
 * Pure client-side media link analyzer.
 * Validates URL safety, strips tracking parameters, identifies platform/source capability,
 * and returns honest capability metadata without making ANY network requests.
 */
export function analyzeMediaUrl(rawInput: string): MediaLinkAnalysis {
  const validation = validateSafePublicUrl(rawInput);
  if (!validation.valid || !validation.parsedUrl || !validation.normalizedUrl) {
    return {
      valid: false,
      rawInput,
      removedTrackingParams: [],
      platformId: 'unknown',
      platformName: 'Invalid URL',
      supportStatus: 'unsupported',
      supportStatusLabel: PLATFORM_SUPPORT_LABELS.unsupported,
      capability: 'unsupported-url',
      capabilityLabel: 'Validation Required',
      contentType: 'Invalid Link',
      downloadAvailableNow: false,
      statusTone: 'rose',
      guidance: validation.errorMessage ?? 'Enter a valid public URL.',
      privacyNote: 'Checked 100% locally in your browser — no network request was made.',
      validationError: validation.errorMessage,
      errorCode: validation.errorCode,
    };
  }

  const parsed = validation.parsedUrl;
  const hostname = normalizeHostname(parsed.hostname);
  const { cleanUrl, removed } = stripTrackingParams(parsed);
  const directKind = detectDirectMediaKind(parsed.pathname);

  // Check registered social platform adapters first
  const matchedAdapter = PLATFORM_ADAPTERS.find((adapter) => adapter.matchesHost(hostname));
  if (matchedAdapter) {
    const detected = matchedAdapter.detectContentType(parsed);

    if (detected.restricted) {
      return {
        valid: true,
        rawInput,
        normalizedUrl: validation.normalizedUrl,
        cleanUrl,
        removedTrackingParams: removed,
        hostname,
        pathname: parsed.pathname,
        platformId: matchedAdapter.id,
        platformName: matchedAdapter.name,
        supportStatus: 'unsupported',
        supportStatusLabel: PLATFORM_SUPPORT_LABELS.unsupported,
        capability: 'restricted-or-private',
        capabilityLabel: 'Restricted / Login-Gated',
        contentType: detected.contentType,
        contentId: detected.contentId,
        downloadAvailableNow: false,
        statusTone: 'rose',
        guidance:
          detected.restrictionReason ??
          matchedAdapter.errorGuidance.restrictedContent,
        privacyNote:
          'Analyzed locally in your browser. TuttoTools never asks for platform credentials or bypasses privacy settings.',
      };
    }

    // If a Reddit CDN link (e.g. i.redd.it/abc.png) is a direct image file, mark as direct-media-url
    if (directKind) {
      return {
        valid: true,
        rawInput,
        normalizedUrl: validation.normalizedUrl,
        cleanUrl,
        removedTrackingParams: removed,
        hostname,
        pathname: parsed.pathname,
        platformId: matchedAdapter.id,
        platformName: matchedAdapter.name,
        supportStatus: 'supported',
        supportStatusLabel: PLATFORM_SUPPORT_LABELS.supported,
        capability: 'direct-media-url',
        capabilityLabel: `Direct ${directKind.toUpperCase()} URL`,
        contentType: `${matchedAdapter.name} ${detected.contentType}`,
        contentId: detected.contentId,
        directMediaKind: directKind,
        downloadAvailableNow: false,
        statusTone: 'emerald',
        guidance: `Public direct ${directKind} file link detected on ${matchedAdapter.name}. You can copy the clean link or trigger an optional local browser preview below.`,
        privacyNote:
          'URL inspection ran locally with zero external requests. Preview only loads if you explicitly click Preview Direct Media.',
      };
    }

    const statusTone: MediaLinkAnalysis['statusTone'] =
      matchedAdapter.supportStatus === 'limited'
        ? 'blue'
        : matchedAdapter.supportStatus === 'requires-authorization'
          ? 'amber'
          : 'slate';

    const capabilityLabel =
      matchedAdapter.supportStatus === 'limited'
        ? 'Limited · Official Embed & Thumbnails'
        : matchedAdapter.supportStatus === 'requires-authorization'
          ? 'Requires Authorization · Local Inspection Ready'
          : 'Unsupported API · Local Link Cleaning Ready';

    const guidance =
      matchedAdapter.id === 'youtube'
        ? `YouTube ${detected.contentType} recognized. You can copy the tracking-free link, load official opt-in thumbnail previews or the privacy-enhanced YouTube embed player, or process your own video files locally. Direct YouTube downloading is not provided.`
        : matchedAdapter.supportStatus === 'requires-authorization'
          ? `${matchedAdapter.name} ${detected.contentType} recognized. Official metadata access requires ${matchedAdapter.authorization.mechanism}. Direct third-party downloading is not available; you can copy the clean link or process your own files locally.`
          : `${matchedAdapter.name} ${detected.contentType} recognized. Official API integration for ${matchedAdapter.name} is not currently available, so only local URL inspection and tracking-parameter cleanup are active.`;

    return {
      valid: true,
      rawInput,
      normalizedUrl: validation.normalizedUrl,
      cleanUrl,
      removedTrackingParams: removed,
      hostname,
      pathname: parsed.pathname,
      platformId: matchedAdapter.id,
      platformName: matchedAdapter.name,
      supportStatus: matchedAdapter.supportStatus,
      supportStatusLabel: matchedAdapter.supportStatusLabel,
      capability: 'official-api',
      capabilityLabel,
      contentType: detected.contentType,
      contentId: detected.contentId,
      downloadAvailableNow: false,
      statusTone,
      guidance,
      privacyNote: `${matchedAdapter.complianceNote} No request was sent to ${matchedAdapter.name}.`,
    };
  }

  // Public direct media URL on any other public domain
  if (directKind) {
    return {
      valid: true,
      rawInput,
      normalizedUrl: validation.normalizedUrl,
      cleanUrl,
      removedTrackingParams: removed,
      hostname,
      pathname: parsed.pathname,
      platformId: 'direct-media',
      platformName: 'Direct Media URL',
      supportStatus: 'supported',
      supportStatusLabel: PLATFORM_SUPPORT_LABELS.supported,
      capability: 'direct-media-url',
      capabilityLabel: `Direct ${directKind.toUpperCase()} URL`,
      contentType: `Direct ${directKind.charAt(0).toUpperCase() + directKind.slice(1)} File`,
      directMediaKind: directKind,
      downloadAvailableNow: false,
      statusTone: 'emerald',
      guidance: `Public direct ${directKind} link detected. You can copy the cleaned URL or optionally preview the direct media file in your browser if the host permits cross-origin loading.`,
      privacyNote:
        'Checked locally in your browser. TuttoTools does not proxy or store external media URLs.',
    };
  }

  // Valid public URL on an unrecognized website
  return {
    valid: true,
    rawInput,
    normalizedUrl: validation.normalizedUrl,
    cleanUrl,
    removedTrackingParams: removed,
    hostname,
    pathname: parsed.pathname,
    platformId: 'unknown',
    platformName: hostname,
    supportStatus: 'unsupported',
    supportStatusLabel: PLATFORM_SUPPORT_LABELS.unsupported,
    capability: 'unsupported-url',
    capabilityLabel: 'Unsupported Platform URL',
    contentType: 'General Web Page',
    downloadAvailableNow: false,
    statusTone: 'amber',
    guidance:
      'This URL is a valid public web link, but it is not a direct media file (.mp4, .webm, .jpg, .png, .mp3) or a supported social media platform. You can still copy the cleaned URL or process a local media file directly.',
    privacyNote: 'Inspected locally in your browser with zero external network requests.',
  };
}
