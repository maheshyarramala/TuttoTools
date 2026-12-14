# TuttoTools Deployment Guide (Cloudflare Pages & GitHub)

## 1. GitHub Repository Setup

Repository: `maheshyarramala/TuttoTools`

Recommended branching strategy:
- `main`: Production-ready, verified releases only.
- `develop`: Active integration branch.
- `feature/phase-X-*`: Feature branches per development phase.

Never commit `.env` files, API secrets, or credentials.

## 2. Cloudflare Pages Configuration

TuttoTools builds into a pure static bundle compatible with Cloudflare Pages' free tier:

- **Framework preset:** Vite
- **Build command:** `npm run build`
- **Build output directory:** `dist`
- **Node.js version:** `22` (set the Cloudflare Pages environment variable `NODE_VERSION` to `22`)
- **SPA Routing Fallback:** Handled automatically by `public/_redirects` (`/* /index.html 200`), which Vite copies into `dist/_redirects`.
- **Security headers:** `public/_headers` adds `nosniff`, a strict-origin referrer policy, clickjacking protection, and a Permissions Policy that allows camera access only on the same origin (needed by the QR scanner) while denying microphone and geolocation access.
- **CI:** GitHub Actions runs `npm ci`, tests, TypeScript/ESLint, production build, bundle-size reporting, and full/production dependency audits on pushes and pull requests to `main`. A strict audit-policy check currently permits only the documented IMG.LY → Zod upstream advisory chain; any new or changed vulnerability fails CI. This is a tracked residual risk, not a clean dependency audit.
- **Expected free domain format:** `https://tuttotools.devops-maheshbabu.workers.dev` (depends on project name availability).

No paid Cloudflare Workers, KV, R2, or external databases are required.

## 3. Production Smoke-Test Checklist

Before announcing a live deployment, verify the following manually on the deployed HTTPS URL. CI passing is necessary but does not replace browser/device verification:
- [ ] Homepage (`/`) loads with crisp typography, zero broken assets, and zero console errors.
- [ ] Confirm response headers are present: `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`, and `Permissions-Policy`.
- [ ] Confirm the QR scanner can request camera permission and successfully scan over HTTPS; verify microphone and geolocation remain unavailable.
- [ ] Verify the sitemap includes the home page, all 12 category pages, all 109 tool routes, and the information pages.
- [ ] Direct URL navigation works on refresh for `/tools`, `/categories`, `/tools/pdf`, `/tools/design`, `/tools/qr`, `/tools/media`, `/tools/security`, `/tools/productivity`, `/tools/pdf-merger`, `/tools/color-picker`, `/tools/qr-code-scanner`, `/tools/audio-converter`, `/tools/video-to-gif`, `/tools/media-studio`, `/tools/password-generator`, `/tools/file-signature-inspector`, `/tools/daily-planner`, `/about`, `/privacy`, `/terms`, `/contact`, and `/faq`, and `/tools/sha-hash-generator` redirects cleanly to `/tools/hash-generator`.
- [ ] Global search (`Ctrl/Cmd + K`) and hero search return instant suggestions.
- [ ] Light, Dark, and System themes switch cleanly with readable contrast.
- [ ] Mobile navigation menu opens and closes cleanly without horizontal overflow.
- [ ] `robots.txt` and `sitemap.xml` resolve cleanly at the site root.
- [ ] **Phase 8 Design Suite:** Spot-check Color Picker, Palette Generator (PNG/SVG/CSS export), Gradient Generator, and WCAG Contrast Checker.
- [ ] **Phase 8 QR & Barcode Suite (HTTPS Live Hardware Verification):** Verify QR Code Generator PNG/SVG downloads, Barcode Generator EAN-13 validation & SVG/PNG exports, and manually test **QR Code Scanner** (`/tools/qr-code-scanner`) over HTTPS on desktop and mobile browsers (confirm camera never auto-starts, requests video-only permission, decodes a live QR code, stops the camera indicator LED immediately on stop/decode/navigation, and never auto-opens decoded URLs).
- [ ] **Phase 8 Productivity Suite:** Spot-check Unit Converter, Currency Calculator manual rate notice, Stopwatch CSV export, Calendar Generator print/SVG export, World Clock timezones, and Daily Planner session-only default + opt-in browser save & Clear button.
- [ ] **Phase 9 Media Suite (Real-Browser Codec Verification):** Manually test on Chrome, Firefox, and Safari/Edge with real MP3/WAV audio and short MP4/WebM videos: verify Audio Converter WAV + browser-supported MediaRecorder export, Audio Trimmer waveform & segment preview, Video Trimmer real-time re-encode with audio preservation & cancel cleanup, Video to GIF Web Worker GIF89a output playback, and Video Compressor honest measured size delta.
- [ ] **Media Studio (#109):** Test short MP4/WebM/MOV video and WAV/MP3 audio samples in Chromium, Firefox, and Safari. Verify codec error messaging, trim ranges, audio/video merge synchronization, mute/rotation/speed, frame and GIF output dimensions, measured output sizes, worker cancellation, and cleanup. Confirm subtitle extraction is explicitly unavailable and no media-content upload occurs.
- [ ] **Phase 9 Security Suite (HTTPS Web Crypto Verification):** Verify Password Generator & Secure Random Generator output with zero `localStorage` writes, File Type & Signature Inspector detecting a renamed file extension, File Checksum Calculator SHA-256 verification against a known reference hash, and Text Encoding / Decoding round-trips.
