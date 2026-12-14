# TuttoTools — Free Online Tools Platform

**All Tools. One Destination.**

TuttoTools is a free, privacy-first, browser-based online tools platform designed to cover 113 everyday utilities across 12 categories: PDF, Image, Developer, Data & Spreadsheets, Business, Calculators, Text, Design, QR & Barcode, Media, Security, and Productivity.

---

## Current Status: 113 Tools Across 12 Categories — Phase 18 Professional Advanced Features Upgrade Implemented (43 test files / 348 tests passing)

- **Phase 1 (Completed):** Brand identity, design system, light/dark/system themes, responsive homepage, header & mobile drawer, footer, global search (`Ctrl/Cmd + K`), all 12 category pages, initial 106-tool registry, recently viewed tools (`localStorage`), SEO metadata, sitemap, robots.txt, and base tests.
- **Phase 2 (Completed):** Reusable Tool Engine (`FileUploader`, `ProcessingStatusBar`, `OutputPanel`, `ToolWorkspace`), centralized `fileValidationService` with binary magic-byte signature verification, `fileService` with sanitized filenames, Blob URL lifecycle manager (`ObjectUrlManager`), multi-file ZIP packaging (`JSZip`), 8-state `useProcessingLifecycle` hook, reusable Web Worker runner (`workerClient`, `workerProtocol`, `useWorkerTask`), and full source ESLint linting.
- **Phase 3 (Completed):** Complete 12-tool PDF Suite powered by `pdf-lib`, `pdfjs-dist` (with Vite-bundled local worker), and `JSZip`.
- **Phase 4 (Completed):** Complete 12-tool Image Suite powered by HTML5 Canvas, `createImageBitmap`, strict SVG sanitization, `exifr` (real EXIF parsing), lazy-loaded `@imgly/background-removal` (browser-local ONNX neural segmentation), and `JSZip`.
- **Phase 5 (Completed):** Complete 15-tool Developer Tools Suite (#25–#39) powered by native browser APIs, Web Crypto, isolated Web Workers, lazy-loaded `prettier` + `terser`, `sql-formatter`, `js-yaml`, `marked`, `dompurify`, and `diff`.
- **Phase 6 (Completed):** Complete 8-tool Data & Spreadsheet Suite (#40–#47) powered by `papaparse` (MIT), lazy-loaded SheetJS `xlsx@0.20.3` (Apache-2.0, patched against `GHSA-4r6h-8v6p-xvw6` and `GHSA-5pgg-2g8v-p4x9`), and `JSZip`.
- **Phase 7 (Completed):** Complete 28-tool Business (#48–#55), Calculators (#56–#65), and Text (#66–#75) Suites — local multi-page PDF/print/CSV/300-DPI PNG business document generators powered by lazy-loaded `pdf-lib` & Canvas, decimal-safe financial & DST-immune calendar date calculators with accessible SVG charts, and Unicode grapheme-safe text utilities with ReDoS protection.
- **Phase 8 (Completed):** Complete 21-tool Design (#76–#83), QR & Barcode (#84–#88), and Productivity (#99–#106) Suites — exact WCAG 2.1 contrast & color harmony CSS generators, browser-local QR generation (`qrcode`), local image/opt-in camera QR scanning (`jsqr`), GS1-validated linear barcodes (`jsbarcode`), SI/NIST/IEC unit conversion, manual-rate currency calculator, stopwatch/countdown timers, DST-proof date & calendar tools, IANA World Clock, and session-only-by-default Daily Planner.
- **Phase 9 (Completed):** Complete 10-tool Media (#89–#93) & Security (#94–#98) Suites — Web Audio PCM WAV/MediaRecorder Audio Converter & Trimmer, Canvas + MediaRecorder Video Trimmer & Compressor with honest real-time re-encoding & codec capability disclosures, dedicated Web Worker GIF89a Video to GIF (`gifenc`, MIT, zero deps), Web Crypto CSPRNG Password & Secure Random Generators, magic-byte File Type & Signature Inspector (resolving duplicate SHA entry cleanly with `/tools/sha-hash-generator` redirecting to canonical `/tools/hash-generator`), NIST-verified File Checksum Calculator, and UTF-8-safe Text Encoding/Decoding Tool.
- **Phase 10 (Completed):** Advanced PDF Studio (#107) provides local PDF search/text extraction, OCR, annotations, text/image placement, AcroForm fill, comparison, crop-box and metadata editing, thumbnails, and explicit export. OCR uses the Apache-2.0 Tesseract.js package and fetches/caches selected language assets; PDFs are never uploaded, and OCR does not preserve page formatting.
- **Phase 11 (Completed):** Photo Editor Studio (#108) provides a Fabric.js layered image workspace with text, shapes, drawing, image overlays, transforms, filters, crop, social presets, undo/redo, local project JSON, and PNG/JPEG/WebP export. Raster files stay local; filtered pixel operations use a bundled OffscreenCanvas worker where supported. SVG inputs are intentionally excluded and project files embed images.
- **Phase 12 (Completed):** Media Studio (#109) adds on-demand browser-local audio/video conversion, compression, trimming, merging, mute, rotation, speed, audio extraction, GIFs, frame export, thumbnails, and metadata. Mediabunny uses browser-native codecs, so support varies by device; processing re-encodes and may produce larger output. Embedded subtitle extraction is not supported; real-browser codec verification remains on the deployment checklist.
- **Phase 13 (Completed):** Document Studio (#110) provides browser-local Markdown writing and editing, formal letter/report/meeting/resume templates, safe HTML import and sanitized preview, text/Markdown/HTML export, typography/page-size controls, and browser print-to-PDF. DOCX editing is intentionally not claimed; documents are not uploaded or stored automatically.

**Phase 14 (CI Verified; Deployment Pending):** Chromium browser smoke tests, axe-core critical accessibility gate, production bundle budgets, Cloudflare Pages security/cache headers, and optional automated Pages deployment. Production quality gates and Chromium browser QA passed in the latest verified run; Cloudflare deployment still requires repository credentials and a successful deployment run. See [Phase 14 QA notes](./docs/PHASE14_FINAL_QA.md).

**Phase 15 (Advanced Data Studio — Implemented):** Advanced Data Studio (#111) now includes CSV profiling/statistics, pivot summaries and grouped charts, exact duplicate detection, whitespace cleaning, column filtering/sorting, bounded large-CSV preview, formula-safe CSV/JSON/SQL export, recursive editable JSON/XML trees, SQLite 3 table browsing and read-only SQL queries in a dedicated Web Worker (pinned sql.js WASM is fetched from cdnjs on first use), multi-sheet Excel comparison, formula source/cached-value inspection without execution, JSON-to-XLSX, and workbook-sheet/row JSON export. Limits: CSV/Excel/SQLite files up to 50 MiB; CSV up to 100,000 retained rows and 500 columns; SQLite query results capped at 1,000 displayed rows. SQLite remains read-only. See [Phase 15 implementation notes](./docs/ADVANCED_DATA_STUDIO.md).

**Phase 16 (Website & SEO Studio — Implemented):** Website & SEO Studio (#112) adds meta and social tag generation with previews, robots.txt and XML sitemap builders, Schema.org JSON-LD generation/basic validation, SVG favicon creation, pasted-HTML on-page SEO checks, and keyword density/readability analysis. Processing is browser-local; no live website crawling, Search Console integration, ranking prediction, or external SEO API is claimed. See [Phase 16 implementation notes](./docs/WEBSITE_SEO_STUDIO.md).

**Phase 17 (PDF Redaction Studio — Implemented):** PDF Redaction Studio (#113) adds touch/mouse redaction boxes, multi-page navigation, undo/clear controls, 150/200/300 DPI output, explicit destructive-export confirmation, progress/cancellation, and a flattened image-only PDF rebuilt after opaque black pixels are applied. The source PDF is processed locally and never uploaded. Because every page is rasterized, text search/selection, forms, links, comments, bookmarks, attachments, accessibility tags, and digital signatures are not preserved. It is not a legal certification; users must inspect every redaction before sharing. See [Phase 17 implementation notes](./docs/PDF_REDACTION_STUDIO.md).

**Phase 18 (Professional Advanced Features Upgrade — Implemented & Locally Verified):** Deeply upgraded existing studios and utilities across all 12 categories with zero new npm dependencies: reusable Batch Processing Engine (`useBatchProcessor` + `BatchQueuePanel`), Advanced PDF Studio page ops/headers/watermarks/sticky notes/pixel diff/AcroForm flatten/OCR range & searchable PDF, Photo Editor Studio layer lock/rename/duplicate/group/blend/align/snap/history/clip masks/expanded color adjustments/batch queue, Media Studio live preview/waveform/encoding controls + Audio DSP/batch merge, Website & SEO Studio hardened SVG preview (`DOMPurify` + `data:image/svg+xml` `<img>`) + severity audits + robots/sitemap validators + PDF/CSV/JSON export, Advanced Data Studio multi-filter/sort/safe computed formulas/7 SVG+PNG charts/JSON Schema/JSONPath/Diff/XML XPath/Excel cell diff/SQLite schema & `EXPLAIN QUERY PLAN`, Developer & Security workbenches (JSON workbench, sandboxed HTML/CSS/JS playground with `sandbox="allow-scripts"`, SQL diagnostics, Regex explainer, PEM/X.509 ASN.1 certificate inspector, file-to-Base64), and Business/Calculator/Text/Design/Document upgrades (per-line GST slabs, Delivery Challan, Cash Flow Statement, Loan EMI prepayment & scenario comparison, SIP inflation modeling, readability & Unicode inspectors, Design Tokens, direct `pdf-lib` Document Studio PDF export). See [Phase 18 Feature Audit & Upgrade Summary](./docs/PHASE18_FEATURE_AUDIT.md).

## Creator

**TuttoTools is created and developed by Mahesh Yarramala.**

- Instagram: [@mahesh.yarramala](https://www.instagram.com/mahesh.yarramala/)
- Facebook: [Mahesh Yarramala](https://www.facebook.com/maheshbabuyarramala)

## Core Principles

1. **100% Free** — No paywalls, no subscriptions, no mandatory accounts.
2. **Privacy-First** — Browser-local processing by default so files stay on your device.
3. **Honest Capabilities** — Transparent codec, file-size, real-time re-encoding, and security boundary disclosures; zero fake progress bars or simulated outputs.
4. **Zero Paid AI Dependencies** — Built on reliable open web standards and browser APIs.

## Getting Started Locally

### Prerequisites
- Node.js 22 LTS and npm (Node.js 22 is used by CI and recommended for deployment)

### Install Dependencies
```bash
npm install
```

### Run Development Server
```bash
npm run dev
```
The app runs at `http://localhost:3000`.

### Run Automated Tests
```bash
npm run test
```

### Run TypeScript & ESLint Checks
```bash
npm run lint
```

### Build for Production
```bash
npm run build
```
The static bundle is generated in `dist/`.

## Documentation Index


- **Phase 18 (Professional Advanced Features Upgrade):** See [feature audit & upgrade summary](./docs/PHASE18_FEATURE_AUDIT.md) for the complete 113-tool audit matrix and implemented upgrades.
- **Phase 17 (PDF Redaction Studio):** See [implementation notes](./docs/PDF_REDACTION_STUDIO.md) for irreversible raster redaction, trade-offs, and safety limits.
- **Phase 16 (Website & SEO Studio):** See [implementation notes](./docs/WEBSITE_SEO_STUDIO.md) for local generators, audit scope, and limitations.
- **Phase 15 (Advanced Data Studio):** See the completed feature set and explicit safety limits above; SQLite query execution is read-only and uses a lazily loaded browser Web Worker.
- [`PROJECT_ARCHITECTURE.md`](./PROJECT_ARCHITECTURE.md) — Directory structure, routing, state, and how to add tools/categories.
- [`DEVELOPMENT_ROADMAP.md`](./DEVELOPMENT_ROADMAP.md) — Product phases and delivery status.
- [`docs/PHASE14_FINAL_QA.md`](./docs/PHASE14_FINAL_QA.md) — Browser QA, security headers, bundle budgets, and Cloudflare deployment configuration.
- [`TOOL_REGISTRY.md`](./TOOL_REGISTRY.md) — Complete list of all 113 tools and status tracking.
- [`docs/PHOTO_EDITOR_STUDIO.md`](./docs/PHOTO_EDITOR_STUDIO.md) — Photo editor library choice, licensing, privacy, and limitations.
- [`docs/MEDIA_STUDIO.md`](./docs/MEDIA_STUDIO.md) — Media Studio library licenses, codec limits, supported operations, and resource constraints.
- [`TESTING_GUIDE.md`](./TESTING_GUIDE.md) — Testing strategy and commands.
- [`DEPLOYMENT_GUIDE.md`](./DEPLOYMENT_GUIDE.md) — Cloudflare Pages setup and smoke-test checklist.
- [`PRIVACY_AND_SECURITY.md`](./PRIVACY_AND_SECURITY.md) — Browser-local architecture and security rules.
- [`CHANGELOG.md`](./CHANGELOG.md) — Release history.
