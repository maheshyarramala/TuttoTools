# TuttoTools Social Media Platform Integrations & Optional Backend Architecture

**Default Zero-API-Key Mode:** TuttoTools operates 100% free without mandatory API keys, logins, or paid subscriptions. All external platform API integrations are **optional and disabled by default** (`OPTIONAL_SOCIAL_API_ENABLED = false` and `optionalApiEnabled: false` across all platform adapters). Core features — social platform URL detection, URL validation & tracking cleanup, public YouTube thumbnail extraction (`i.ytimg.com`), privacy-enhanced YouTube embeds (`youtube-nocookie.com`), copyable embed HTML, direct public media previews, and all browser-local video/audio tools — work out of the box with zero configuration.

This document defines the modular platform adapter model, official API requirements, and optional Cloudflare Pages Functions backend architecture if an operator ever chooses to enable server-side API metadata lookups.

## 1. Platform Support Matrix & Actual Capabilities

| Platform | Status | Active Today (Zero Credentials) | Optional Server API Capabilities | Permanently Unsupported |
| :--- | :--- | :--- | :--- | :--- |
| **YouTube** | **Limited** | Local URL validation, Video/Short/Live/Playlist ID parsing, tracking cleanup, opt-in official `youtube-nocookie.com` embed player, opt-in official `i.ytimg.com` thumbnails (`maxres`/`sd`/`hq`/`mq`), local creator file handoff | YouTube Data API v3 metadata (`title`, `channelTitle`, `duration`, `publishedAt`) via server `YOUTUBE_API_KEY` | Unauthorized video/audio stream downloading, DRM/paid/private/members-only bypass |
| **Instagram** | **Requires Authorization** | Local Reel/Post/IGTV URL validation, private/Story/DM detection, `igsh`/`utm_*` cleanup, local Batch B file tools | Meta `instagram_oembed` metadata (requires Meta App Review `oEmbed Read` + server `META_APP_ID`/`META_APP_SECRET`); user-owned Business/Creator media via official OAuth 2.0 | Unauthenticated scraping, personal account Basic Display API (retired Dec 2024), Stories/DMs/private accounts, third-party downloading |
| **Facebook** | **Requires Authorization** | Local Watch/Reel/Video/share URL validation, private/checkpoint/Messenger detection, `fbclid` cleanup, local Batch B file tools | Meta `oembed_video`/`oembed_post` metadata (requires Meta App Review + server secrets); authorized Page/user videos via official OAuth 2.0 | Scraping, private groups/messages, arbitrary Facebook video downloading |
| **X (Twitter)** | **Requires Authorization** | Local Post/Status/Space ID extraction, DM/login detection, `s`/`t`/`utm_*` cleanup, local Batch B file tools | X API v2 post & media metadata via server `X_API_BEARER_TOKEN` (or OAuth 2.0 PKCE for user-owned content) | Unofficial scraping services, protected accounts, DMs, arbitrary video downloading |
| **TikTok** | **Unsupported** | Local URL validation & tracking cleanup only | Deferred (requires TikTok Display API audit & OAuth 2.0) | Remote metadata & downloading |
| **Pinterest** | **Unsupported** | Local Pin ID detection only | Deferred (requires Pinterest API v5 OAuth 2.0) | Remote metadata & downloading |
| **Reddit** | **Unsupported** | Local post ID detection; direct `i.redd.it` image preview | Deferred (Reddit Data API requires OAuth & commercial licensing) | `v.redd.it` video downloading & scraping |
| **Direct Public Media URLs** | **Supported** | Local URL validation, tracking cleanup, explicit opt-in browser preview (`.mp4`, `.webm`, `.mp3`, `.wav`, `.jpg`, `.png`, `.webp`) | N/A (runs directly in browser without proxying) | Private/intranet URLs, server-side open proxying |

---

## 2. Official API Documentation & Recurring Costs

1. **YouTube**
   - Docs: [YouTube Data API v3](https://developers.google.com/youtube/v3), [IFrame Player API](https://developers.google.com/youtube/iframe_api_reference), [API Terms](https://developers.google.com/youtube/terms/api-services-terms-of-service)
   - Cost: **Free default quota** of 10,000 units/day (`videos.list` costs 1 unit per lookup).
2. **Instagram & Facebook (Meta)**
   - Docs: [Instagram Platform](https://developers.facebook.com/docs/instagram-platform), [Instagram oEmbed](https://developers.facebook.com/docs/instagram/oembed), [Meta Graph API](https://developers.facebook.com/docs/graph-api), [Facebook Video API](https://developers.facebook.com/docs/video-api), [Meta oEmbed Read](https://developers.facebook.com/docs/plugins/oembed)
   - Cost: **$0 per API call**, but requires a verified Meta Business/Developer App, formal **App Review** for `oEmbed Read` / OAuth permissions, and server-side token hosting.
3. **X (Twitter)**
   - Docs: [X API v2](https://developer.x.com/en/docs/x-api), [Rate Limits](https://developer.x.com/en/docs/x-api/rate-limits), [X oEmbed](https://developer.x.com/en/docs/x-for-websites/oembed-api)
   - Cost: Free tier is heavily read-restricted (~100 posts/month). Production read lookups require **X API Basic (~$200/month)** or **Pro (~$5,000/month)**.
4. **Deferred Platforms**
   - TikTok: [Display API](https://developers.tiktok.com/products/display-api/) (free after app audit, user-owned OAuth only).
   - Pinterest: [Pinterest API v5](https://developers.pinterest.com/docs/api/v5/) (free after app review, OAuth only).
   - Reddit: [Reddit Data API](https://www.reddit.com/dev/api/) (commercial pricing above free non-commercial limits).

---

## 3. Optional Cloudflare Pages Functions Backend Blueprint

TuttoTools currently deploys to Cloudflare Pages as a static SPA (`public/_redirects` serves `/* /index.html 200`). Static hosting does **not** automatically provide a backend or secrets.

When you choose to enable server-side official API metadata lookups at `POST /api/social/resolve`, deploy a Cloudflare Pages Function that wraps the tested, SSRF-hardened handler in `src/services/social/serverSocialResolver.ts`:

```ts
// Example Cloudflare Pages Function: functions/api/social/resolve.ts
import { handleServerSocialResolve, type ServerSocialEnv } from '../../../src/services/social/serverSocialResolver';
import { InMemoryRateLimiter } from '../../../src/services/social/urlSecurityService';

const limiter = new InMemoryRateLimiter(20, 60_000);

export const onRequestPost: PagesFunction<ServerSocialEnv> = async (context) => {
  const clientIp = context.request.headers.get('CF-Connecting-IP') ?? 'unknown';
  let body: { url?: string } = {};
  try {
    body = (await context.request.json()) as { url?: string };
  } catch {
    return new Response(JSON.stringify({ ok: false, code: 'INVALID_URL', error: 'Invalid JSON body.' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    });
  }

  const result = await handleServerSocialResolve(
    { url: body.url ?? '', clientKey: clientIp },
    { env: context.env, rateLimiter: limiter },
  );

  return new Response(JSON.stringify(result.body), {
    status: result.status,
    headers: result.headers,
  });
};
```

### Mandatory Security & Operational Controls
- **Zero Client Secrets**: Store `YOUTUBE_API_KEY`, `META_APP_ID`, `META_APP_SECRET`, and `X_API_BEARER_TOKEN` exclusively as encrypted Cloudflare Pages **Environment Variables (Secrets)** — never in `VITE_*` variables or committed files.
- **No Open Proxy**: `handleServerSocialResolve` only calls hardcoded, allowlisted official API origins (`www.googleapis.com`, `graph.facebook.com`, `api.x.com`) after validating the incoming URL.
- **SSRF & Redirect Defense**: `urlSecurityService.ts` rejects non-HTTPS schemes, embedded credentials, non-443 ports, `localhost`, `.local`/`.internal`, RFC1918 IPv4 (`10/8`, `172.16/12`, `192.168/16`), loopback (`127/8`), link-local/cloud metadata (`169.254.169.254`), CGNAT (`100.64/10`), numeric/octal/hex IP encodings, IPv6 loopback/ULA/link-local/IPv4-mapped forms (`::1`, `fe80::`, `fc00::/7`, `::ffff:7f00:1`), and validates every manual `3xx` redirect hop against the same allowlist (max 3 hops).
- **Resource & Abuse Limits**: Enforces an 8-second upstream `AbortController` timeout, a 512 KB streaming response-size cap, and per-client sliding-window rate limiting (`429` with `Retry-After`).
- **Cloudflare Cost**: Cloudflare Pages Functions include 100,000 free requests/day (Workers Paid plan starts at $5/month for 10M requests/month + optional Durable Objects / KV for distributed rate limiting across edge PoPs).
- **OAuth Token Hygiene (if user-owned OAuth is added later)**: Perform authorization-code exchange strictly server-side, bind CSRF `state` + PKCE `code_verifier` in `HttpOnly; Secure; SameSite=Lax` cookies, and **never** persist OAuth access tokens in browser `localStorage`.
