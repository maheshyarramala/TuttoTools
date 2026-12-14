# TuttoTools Tool Registry (131 Tools)

**Phase 10–18 Summary:** `131` Available · `0` Partial · `0` Coming Soon · `12` Categories · **Phase 18** deeply upgraded existing studios and utilities across all 12 categories (reusable Batch Processing Engine, Advanced PDF Studio, Photo Editor Studio, Media Studio & Audio DSP, Advanced Data Studio, Website & SEO Studio, Developer/Security workbenches, Business/Financial/Text/Design/Document tools) with zero new npm dependencies.

| # | Category | Tool Name | Slug | Target Phase | Status |
|---:|---|---|---|---:|---|
| 1 | PDF Tools | PDF Merger | `pdf-merger` | Phase 3 | **Available** |
| 2 | PDF Tools | PDF Splitter | `pdf-splitter` | Phase 3 | **Available** |
| 3 | PDF Tools | PDF Compressor | `pdf-compressor` | Phase 3 | **Available** *(Lossless structural rebuild; never silently rasterizes)* |
| 4 | PDF Tools | PDF Rotator | `pdf-rotator` | Phase 3 | **Available** |
| 5 | PDF Tools | PDF Page Reorder | `pdf-page-reorder` | Phase 3 | **Available** |
| 6 | PDF Tools | Extract PDF Pages | `extract-pdf-pages` | Phase 3 | **Available** |
| 7 | PDF Tools | Add Page Numbers | `add-pdf-page-numbers` | Phase 3 | **Available** |
| 8 | PDF Tools | PDF Watermark | `pdf-watermark` | Phase 3 | **Available** |
| 9 | PDF Tools | PDF Signer | `pdf-signer` | Phase 3 | **Available** *(Visual electronic signature only; not PKI/CA digital certificate)* |
| 10 | PDF Tools | PDF to Image | `pdf-to-image` | Phase 3 | **Available** |
| 11 | PDF Tools | PDF Protection & Unlocking | `pdf-protect-unlock` | Phase 3 | **Available** *(RC4-128 protect & verified RC4-40/128 unlock; no password cracking or AES unlock)* |
| 12 | PDF Tools | PDF Viewer and Metadata | `pdf-viewer-metadata` | Phase 3 | **Available** |
| 13 | Image Tools | Image Compressor | `image-compressor` | Phase 4 | **Available** *(Honest size delta; preserves alpha for PNG/WebP/AVIF; batch ZIP)* |
| 14 | Image Tools | Image Resizer | `image-resizer` | Phase 4 | **Available** *(Pixels, aspect lock, presets, percentage, batch ZIP; 8192px/40MP safety cap)* |
| 15 | Image Tools | Image Cropper | `image-cropper` | Phase 4 | **Available** *(Interactive mouse/touch crop frame, aspect ratio presets, exact px inputs)* |
| 16 | Image Tools | Image Converter | `image-converter` | Phase 4 | **Available** *(PNG/JPG/WebP/AVIF where browser supports; animated GIF exports first frame)* |
| 17 | Image Tools | Image Rotator | `image-rotator` | Phase 4 | **Available** *(90°/180°/270° rotate, horizontal/vertical flip, batch ZIP)* |
| 18 | Image Tools | Image Watermark | `image-watermark` | Phase 4 | **Available** *(Text & uploaded logo watermarks, corners/center/tiled, live canvas preview)* |
| 19 | Image Tools | Image Filters | `image-filters` | Phase 4 | **Available** *(9 real pixel filters, presets, compare original, non-destructive export)* |
| 20 | Image Tools | Color Extractor | `color-extractor` | Phase 4 | **Available** *(Deterministic K-Means++ clustering, HEX/RGB/HSL copy, CSS/JSON export)* |
| 21 | Image Tools | Background Removal | `background-removal` | Phase 4 | **Available** *(Local ONNX neural model via WebAssembly; caches model weights in browser; zero image upload)* |
| 22 | Image Tools | Image Metadata Viewer | `image-metadata-viewer` | Phase 4 | **Available** *(Real EXIF/GPS parsing via `exifr`; never invents missing tags; metadata-stripped export)* |
| 23 | Image Tools | Image to Base64 | `image-to-base64` | Phase 4 | **Available** *(Data URI, Raw Base64, HTML `<img>`, CSS background, safe large-output truncation, `.txt` export)* |
| 24 | Image Tools | Base64 to Image | `base64-to-image` | Phase 4 | **Available** *(Binary signature validation, strict SVG sanitization, preview & download)* |
| 25 | Developer Tools | JSON Formatter & Validator | `json-formatter` | Phase 5 | **Available** *(Format 2/4/tab, minify, sort keys, line/column syntax errors, `.json` upload/download)* |
| 26 | Developer Tools | XML Formatter & Validator | `xml-formatter` | Phase 5 | **Available** *(Safe `DOMParser` validation, blocks `<!ENTITY>`, preserves namespaces/CDATA/declarations)* |
| 27 | Developer Tools | HTML Formatter & Minifier | `html-formatter` | Phase 5 | **Available** *(Lazy-loaded Prettier format & safe text minify preserving `<pre>`/`<code>`; never executed)* |
| 28 | Developer Tools | CSS Formatter & Minifier | `css-formatter` | Phase 5 | **Available** *(Prettier PostCSS format & syntax-checked minify preserving `@media` and `calc()`)* |
| 29 | Developer Tools | JavaScript Formatter & Minifier | `javascript-formatter` | Phase 5 | **Available** *(Prettier Babel format & Terser AST minify; never calls `eval`/`Function`)* |
| 30 | Developer Tools | SQL Formatter | `sql-formatter` | Phase 5 | **Available** *(Standard SQL, PostgreSQL, MySQL, SQLite, T-SQL; keyword casing & indent controls)* |
| 31 | Developer Tools | Regex Tester | `regex-tester` | Phase 5 | **Available** *(Isolated Web Worker with 1.5s ReDoS timeout & cancel, flags `g/i/m/s/u`, capture groups)* |
| 32 | Developer Tools | UUID Generator | `uuid-generator` | Phase 5 | **Available** *(RFC 4122 v4 via `crypto.randomUUID` / `getRandomValues`, bulk 1–1000, TXT & CSV export)* |
| 33 | Developer Tools | Hash Generator | `hash-generator` | Phase 5 | **Available** *(Web Crypto SHA-256/384/512 for text & local files up to 150 MB; MD5/SHA-1 excluded)* |
| 34 | Developer Tools | URL Encoder & Decoder | `url-encoder-decoder` | Phase 5 | **Available** *(Component & full-URL modes, malformed `%XX` position detection, `+` decode option)* |
| 35 | Developer Tools | JWT Decoder | `jwt-decoder` | Phase 5 | **Available** *(Inspection-only Base64URL decode, `exp`/`iat`/`nbf` dates, prominent non-verification warning)* |
| 36 | Developer Tools | Unix Timestamp Converter | `timestamp-converter` | Phase 5 | **Available** *(Live epoch clock, auto seconds/ms detection, UTC/Local/ISO 8601/relative, bidirectional)* |
| 37 | Developer Tools | YAML Formatter & Validator | `yaml-formatter` | Phase 5 | **Available** *(Safe YAML 1.2 validation, blocks `!!js/*`, format 2/4 indent, YAML ↔ JSON conversion)* |
| 38 | Developer Tools | Markdown Editor & Preview | `markdown-editor-previewer` | Phase 5 | **Available** *(GFM split-screen preview sanitized via DOMPurify XSS allowlist, `.md` & `.html` export)* |
| 39 | Developer Tools | Text / Code Diff Checker | `text-code-diff` | Phase 5 | **Available** *(Myers line diff, Side-by-Side & Unified views, Web Worker >40 KB, `.diff` patch export)* |
| 40 | Data Tools | CSV Viewer & Editor | `csv-viewer-editor` | Phase 6 | **Available** *(Upload/paste, auto delimiter detection, paginated search/sort, inline cell & header edit, add/delete rows & columns, formula-injection & UTF-8 BOM export)* |
| 41 | Data Tools | CSV to JSON Converter | `csv-to-json` | Phase 6 | **Available** *(Auto delimiter, custom headers, empty-cell modes `""`/`null`/omit, leading-zero preservation, pretty/compact JSON)* |
| 42 | Data Tools | JSON to CSV Converter | `json-to-csv` | Phase 6 | **Available** *(Dot-flatten or JSON-stringify nested objects, column subset selector, table preview, formula-injection protection)* |
| 43 | Data Tools | Excel Viewer | `excel-viewer` | Phase 6 | **Available** *(Lazy SheetJS `.xlsx`/`.xls` parsing, multi-sheet tabs, values vs formulas toggle, search/sort, CSV export; macros/charts/pivots not executed)* |
| 44 | Data Tools | Excel to CSV Converter | `excel-to-csv` | Phase 6 | **Available** *(Single sheet CSV or multi-sheet ZIP archive via JSZip, delimiter & formula/value controls, preview, UTF-8 BOM)* |
| 45 | Data Tools | CSV Merger | `csv-merger` | Phase 6 | **Available** *(Multi-file vertical merge, reorder queue, Strict Match vs Flexible Union, case toggle, duplicate warning & optional dedup)* |
| 46 | Data Tools | CSV Column Extractor | `csv-column-extractor` | Phase 6 | **Available** *(Select columns, custom reorder, inline header rename, empty-row filtering, optional deduplication with count warning)* |
| 47 | Data Tools | Data Validator | `data-validator` | Phase 6 | **Available** *(12 column rules: required, email, phone by country, numeric, integer, strict calendar date, min/max value & length, unique, allowlist; non-mutating cell highlights, invalid-rows CSV & JSON/CSV reports)* |
| 48 | Business Tools | Invoice Generator | `invoice-generator` | Phase 7 | **Available** *(Multi-currency, logo, line items, discount, flat/CGST+SGST/IGST tax, opt-in local template save, print & vector PDF)* |
| 49 | Business Tools | Quotation Generator | `quotation-generator` | Phase 7 | **Available** *(Validity dates, scope/terms, live preview, print, PDF export, 1-click in-memory Convert to Invoice)* |
| 50 | Business Tools | Receipt Generator | `receipt-generator` | Phase 7 | **Available** *(Payment method, reference #, optional balance due, print & vector PDF)* |
| 51 | Business Tools | Purchase Order Generator | `purchase-order-generator` | Phase 7 | **Available** *(Buyer/supplier & delivery address, line items, tax/discount, print & vector PDF)* |
| 52 | Business Tools | Business Card Maker | `business-card-maker` | Phase 7 | **Available** *(3 original templates, custom palette & typography, Front/Back live preview, 300 DPI PNG & 2-page 3.5"×2" PDF)* |
| 53 | Business Tools | Payslip Generator | `payslip-generator` | Phase 7 | **Available** *(Dynamic earnings & deductions, net salary, print & PDF; prominent non-statutory disclosure)* |
| 54 | Business Tools | Expense Report Generator | `expense-report-generator` | Phase 7 | **Available** *(Category totals, session-only receipt image attachments embedded in PDF appendix, print, PDF & formula-safe CSV)* |
| 55 | Business Tools | Profit & Loss Statement Generator | `profit-loss-statement-generator` | Phase 7 | **Available** *(Revenue, COGS, Gross Profit/Margin, OpEx, Other Income/Expenses, Net Profit/Loss & Margin, print, PDF & CSV; non-audited disclosure)* |
| 56 | Calculators | Percentage Calculator | `percentage-calculator` | Phase 7 | **Available** *(4 modes: X% of Y, X is what % of Y, % increase/decrease, % difference with formula breakdown)* |
| 57 | Calculators | Discount Calculator | `discount-calculator` | Phase 7 | **Available** *(Single & stacked sequential discounts, effective combined discount %, optional post-discount tax)* |
| 58 | Calculators | GST Calculator | `gst-calculator` | Phase 7 | **Available** *(INR default, 0/5/12/18/28% slabs + custom, Exclusive & Inclusive, CGST+SGST & IGST split; tax estimate notice)* |
| 59 | Calculators | Profit Margin Calculator | `profit-margin-calculator` | Phase 7 | **Available** *(Forward margin vs. markup comparison + reverse target-margin selling price solver)* |
| 60 | Calculators | Profit & Loss Calculator | `profit-loss-calculator` | Phase 7 | **Available** *(Single or multi-unit profit, loss, or break-even with % on cost and % on revenue)* |
| 61 | Calculators | Loan EMI Calculator | `loan-emi-calculator` | Phase 7 | **Available** *(0% interest support, exact 0.00 closing amortization table, accessible SVG Principal vs. Interest chart; estimate notice)* |
| 62 | Calculators | Compound Interest Calculator | `compound-interest-calculator` | Phase 7 | **Available** *(Annual/semi-annual/quarterly/monthly/daily compounding, optional monthly contributions, SVG yearly growth chart)* |
| 63 | Calculators | Simple Interest Calculator | `simple-interest-calculator` | Phase 7 | **Available** *(Years or months duration, decimal-safe interest & total maturity breakdown)* |
| 64 | Calculators | Age Calculator | `age-calculator` | Phase 7 | **Available** *(Exact local Y/M/D, total months/weeks/days, leap-year Feb 29 next-birthday countdown, strict date validation)* |
| 65 | Calculators | Date Difference Calculator | `date-difference-calculator` | Phase 7 | **Available** *(DST-immune local civil-day math, inclusive end-date toggle, Mon–Fri working days excluding weekends & custom holidays)* |
| 66 | Text Tools | Word Counter | `word-counter` | Phase 7 | **Available** *(Words, chars with/without spaces, sentences, paragraphs, reading & speaking times, `.txt` import/export)* |
| 67 | Text Tools | Character Counter | `character-counter` | Phase 7 | **Available** *(Unicode grapheme clusters via `Intl.Segmenter`, UTF-8 bytes, code units, custom limit & labeled presets)* |
| 68 | Text Tools | Case Converter | `case-converter` | Phase 7 | **Available** *(9 modes: UPPER, lower, Title, Sentence, camelCase, PascalCase, snake_case, kebab-case, tOGGLE cASE)* |
| 69 | Text Tools | Remove Duplicate Lines | `remove-duplicate-lines` | Phase 7 | **Available** *(Order-preserving deduplication, case/trim toggles, keep first or last, removed count)* |
| 70 | Text Tools | Text Sorter | `text-sorter` | Phase 7 | **Available** *(Natural, A–Z, Z–A, numeric asc/desc, reverse, optional case sensitivity, dedup, blank-line preservation)* |
| 71 | Text Tools | Find & Replace Text | `find-replace` | Phase 7 | **Available** *(Case/whole-word/safe regex with ReDoS guard, React `<mark>` highlights, live match count & preview before apply)* |
| 72 | Text Tools | Whitespace Cleaner | `whitespace-cleaner` | Phase 7 | **Available** *(Leading/trailing trim, collapse spaces, compact blank lines, tab normalization, LF/CRLF conversion)* |
| 73 | Text Tools | Line Counter | `line-counter` | Phase 7 | **Available** *(Total, non-empty, blank lines, longest/shortest non-empty/average line lengths)* |
| 74 | Text Tools | Lorem Ipsum Generator | `lorem-ipsum-generator` | Phase 7 | **Available** *(Paragraphs, sentences, or words in Classic Latin or Neutral English placeholder styles)* |
| 75 | Text Tools | Text Reverser | `text-reverser` | Phase 7 | **Available** *(Grapheme-safe full reversal preserving emoji/ZWJ, reverse words, reverse lines, chars within words)* |
| 76 | Design Tools | Color Picker | `color-picker` | Phase 8 | **Available** *(Interactive HSB/HSV canvas, alpha slider, HEX/RGB/HSL/CMYK readouts, 11-step tint/shade scale, optional EyeDropper where supported, WCAG badges, session history)* |
| 77 | Design Tools | Color Palette Generator | `color-palette-generator` | Phase 8 | **Available** *(6 harmony rules, per-swatch lock & nudge, Undo/Redo, WCAG badges, PNG/SVG/CSS/JSON/Tailwind export)* |
| 78 | Design Tools | Gradient Generator | `gradient-generator` | Phase 8 | **Available** *(Linear, Radial & Conic gradients, multi-stop editor, angle/position controls, presets, Undo/Redo, CSS & PNG export)* |
| 79 | Design Tools | CSS Shadow Generator | `css-shadow-generator` | Phase 8 | **Available** *(Multi-layer outer & inset box-shadow builder, reorder/toggle/duplicate, presets, Undo/Redo, copyable CSS)* |
| 80 | Design Tools | Border Radius Generator | `border-radius-generator` | Phase 8 | **Available** *(4-corner independent & 8-value elliptical blob radius, px/%/rem units, presets, Undo/Redo, copyable CSS)* |
| 81 | Design Tools | CSS Button Generator | `css-button-generator` | Phase 8 | **Available** *(Default/Hover/Active/Focus-visible interactive states, typography/padding/border/shadow, live WCAG text contrast check, copyable HTML & CSS)* |
| 82 | Design Tools | Contrast Checker | `contrast-checker` | Phase 8 | **Available** *(Exact WCAG 2.1 luminance & contrast ratio, AA/AAA Normal/Large/UI badges, Swap, Suggest Nearest AA/AAA solver, CSS export)* |
| 83 | Design Tools | HEX / RGB / HSL Converter | `color-converter` | Phase 8 | **Available** *(Live bidirectional HEX/HEXA, RGB/RGBA, HSL/HSLA, HSV & CMYK approximation with alpha support and CSS output)* |
| 84 | QR & Barcode | QR Code Generator | `qr-code-generator` | Phase 8 | **Available** *(Text, URL, Email, Phone, SMS payloads; size/margin/ECC L-H/color controls; scan contrast warning; PNG & SVG download)* |
| 85 | QR & Barcode | QR Code Scanner | `qr-code-scanner` | Phase 8 | **Available** *(Local image upload + opt-in video-only camera scan via `jsQR`; never auto-starts or auto-opens URLs; flags unsafe schemes)* |
| 86 | QR & Barcode | Wi-Fi QR Generator | `wifi-qr-generator` | Phase 8 | **Available** *(ZXing-escaped WPA/WPA2/WPA3, WEP & Open Wi-Fi payloads, hidden SSID, password visibility toggle, printable card; zero `localStorage`)* |
| 87 | QR & Barcode | vCard QR Generator | `vcard-qr-generator` | Phase 8 | **Available** *(Standards-compliant vCard 3.0 contact QR builder, raw payload preview, PNG & SVG download; zero `localStorage`)* |
| 88 | QR & Barcode | Barcode Generator | `barcode-generator` | Phase 8 | **Available** *(CODE128, EAN-13, EAN-8, UPC-A, CODE39 & ITF-14 via `jsbarcode`, strict GS1 Mod-10 check-digit math, SVG & 2× PNG export)* |
| 89 | Media Tools | Audio Converter | `audio-converter` | Phase 9 | **Available** *(Web Audio decode → offline 16/32-bit PCM WAV + runtime-probed MediaRecorder WebM/OGG/M4A; sample rate & mono/stereo controls; batch ZIP; MP3 encode honestly omitted)* |
| 90 | Media Tools | Audio Trimmer | `audio-trimmer` | Phase 9 | **Available** *(Decoded SVG waveform preview, start/end sliders & numeric bounds, segment audition, WAV & runtime-probed MediaRecorder export)* |
| 91 | Media Tools | Video Trimmer | `video-trimmer` | Phase 9 | **Available** *(Video preview, timeline bounds, segment audition, preserve-audio toggle, real-time Canvas + MediaRecorder re-encode with honest non-stream-copy disclosure, 3 min cap)* |
| 92 | Media Tools | Video to GIF | `video-to-gif` | Phase 9 | **Available** *(Dedicated Web Worker `gifenc` GIF89a encoding, 15s / 300-frame / 960px safety caps, FPS/width/64-256 palette/quality controls, estimated size, live GIF preview)* |
| 93 | Media Tools | Video Compressor | `video-compressor` | Phase 9 | **Available** *(Real-time Canvas resolution scaling & MediaRecorder bitrate targets, honest measured size delta, explicit warning when output is not smaller than input, 4 min cap)* |
| 94 | Security Tools | Password Generator | `password-generator` | Phase 9 | **Available** *(Exclusive `crypto.getRandomValues` rejection sampling & Fisher–Yates shuffle; length 4–128, ambiguous filter, custom charset, batch 1–50, entropy guidance; zero `localStorage`)* |
| 95 | Security Tools | File Type & Signature Inspector | `file-signature-inspector` | Phase 9 | **Available** *(Replaces duplicate SHA slot; `/tools/sha-hash-generator` redirects to #33 `/tools/hash-generator`. Reads first 256 bytes locally for 25+ magic signatures, extension-mismatch & executable flags, 128-byte Hex/ASCII dump)* |
| 96 | Security Tools | File Checksum Calculator | `file-checksum-calculator` | Phase 9 | **Available** *(Reuses shared Web Crypto `hashService` up to 150 MB; SHA-256/384/512, expected-digest match/mismatch verifier, `.txt` report; MD5/SHA-1 excluded; integrity vs safety disclosure)* |
| 97 | Security Tools | Secure Random Generator | `secure-random-generator` | Phase 9 | **Available** *(Exclusive `crypto.getRandomValues` CSPRNG; unbiased bounded integers, Hex, Base64, Base64URL, byte arrays & RFC 4122 UUID v4; batch 1–100; zero `localStorage`)* |
| 98 | Security Tools | Text Encoding / Decoding Tool | `text-encoding-decoding` | Phase 9 | **Available** *(UTF-8 safe Base64/Base64URL, URL component/full URI, pure-JS HTML Entities without `innerHTML`, Unicode Escapes, Hex; swap & `.txt` export; prominent Encoding ≠ Encryption warning)* |
| 99 | Productivity Tools | Unit Converter | `unit-converter` | Phase 8 | **Available** *(8 categories: Length, Mass, Temperature, Area, Volume, Speed, Time & SI/IEC Data Storage; swap, precision & formula readout)* |
| 100 | Productivity Tools | Currency Calculator | `currency-calculator` | Phase 8 | **Available** *(Manual user-entered exchange rate calculator with swap, inverse rate, multi-amount table & explicit no-live-FX-feed disclosure)* |
| 101 | Productivity Tools | Stopwatch | `stopwatch` | Phase 8 | **Available** *(Monotonic `performance.now()` precision, Start/Pause/Lap/Reset, fastest/slowest lap highlights, keyboard shortcuts & formula-safe CSV export)* |
| 102 | Productivity Tools | Countdown Timer | `countdown-timer` | Phase 8 | **Available** *(Preset & custom H/M/S durations, live ring progress, Pause/Resume/Reset, optional local Web Audio chime with mute toggle)* |
| 103 | Productivity Tools | Date Calculator | `date-calculator` | Phase 8 | **Available** *(DST-immune Add/Subtract days/weeks/months/years with month-end clamping, exact calendar span & Mon–Fri business days excluding custom holidays)* |
| 104 | Productivity Tools | Calendar Generator | `calendar-generator` | Phase 8 | **Available** *(Single-month & 12-month printable calendars, Sunday/Monday start, ISO week numbers, custom event/holiday tags, Print & SVG export)* |
| 105 | Productivity Tools | World Clock | `world-clock` | Phase 8 | **Available** *(Live multi-city IANA timezone clock via `Intl.DateTimeFormat`, 12/24h toggle, UTC offset, DST status & custom Meeting Time Planner)* |
| 106 | Productivity Tools | Daily Planner | `daily-planner` | Phase 8 | **Available** *(Time-blocked tasks, priority tags, filters, print & validated JSON backup; session-only by default with explicit opt-in browser save & Clear)* |
| 107 | PDF Tools | Advanced PDF Studio | `advanced-pdf-studio` | Phase 10 / 18 | **Available** *(Viewer/search, page ops: blank/duplicate/delete/rotate/reorder/extract, headers/footers/watermarks, sticky notes, AcroForm validation & flatten, optimization presets, pixel-diff compare, page-range OCR & searchable PDF export; crop is not redaction)* |
| 108 | Image Tools | Photo Editor Studio | `photo-editor-studio` | Phase 11 / 18 | **Available** *(Fabric.js layers with lock/rename/duplicate/group/blend/align/snap/grid/zoom/labeled history, expanded color/vignette adjustments, clip masks, integrated Batch Resize/Convert/Optimize queue, local project JSON, PNG/JPEG/WebP export)* |
| 109 | Media Tools | Media Studio | `media-studio` | Phase 12 / 18 | **Available** *(Mediabunny worker + live audio/video preview & waveform, resolution/FPS/bitrate controls, audio/video conversion, compression, trim, merge, rotate, speed, volume, fade, GIF, frames, thumbnail, metadata; browser codec dependent; no subtitle extraction)* |
| 110 | Productivity Tools | Document Studio | `document-studio` | Phase 13 / 18 | **Available** *(Markdown editor with 5 templates, safe HTML import, sanitized preview, readability indicator, Markdown/TXT/HTML export, direct browser-local `pdf-lib` PDF download & print-to-PDF; DOCX not supported)* |
| 111 | Data Tools | Advanced Data Studio | `advanced-data-studio` | Phase 15 / 18 | **Available** *(Multi-filter/sort, split/merge/find-replace/key-dedup/normalize, safe computed formulas, 7 SVG+PNG charts, JSON Schema/JSONPath/Diff/TypeScript/JSON↔XML/XPath, Excel cell-diff & stats, SQLite WASM schema explorer/`EXPLAIN QUERY PLAN`/history/timing/exports)* |
| 112 | Developer Tools | Website & SEO Studio | `website-seo-studio` | Phase 16 / 18 | **Available** *(Meta/social/Twitter previews, robots.txt & XML sitemap builders/validators, Schema.org JSON-LD + rich preview, sanitized SVG favicon via `data:image/svg+xml`, severity-ranked HTML/heading/link/a11y audit, PDF/CSV/JSON audit export, keyword density/readability)* |
| 113 | PDF Tools | PDF Redaction Studio | `pdf-redaction-studio` | Phase 17 | **Available** *(Mouse/touch redaction boxes; opaque pixel redaction; rebuilds image-only pages; 150/200/300 DPI; metadata sanitized; 100-page/20MP limits; no source upload; destructive output loses text/forms/links/attachments/signatures)* |

| 122 | Business Tools | GSTIN Validator | `gstin-validator` | Phase 27 | **Available** |
| 123 | Business Tools | HSN / SAC Finder | `hsn-sac-finder` | Phase 27 | **Available** |
| 124 | Business Tools | Inventory Label Maker | `inventory-label-maker` | Phase 27 | **Available** |
| 125 | PDF Tools | PDF Table Extractor | `pdf-table-extractor` | Phase 28 | **Available** *(Text-position heuristic; CSV export; scanned image-only tables require OCR; review output)* |
| 126 | PDF Tools | PDF Booklet Maker | `pdf-booklet-maker` | Phase 28 | **Available** *(A4/Letter landscape; 2-up duplex imposition; pads signatures to multiples of four; left binding)* |
| 127 | Developer Tools | JSON Diff Checker | `json-diff-checker` | Phase 29 | **Available** *(Structural JSON comparison; added/removed/changed paths; 1 MB per input; 100-depth/5,000-difference guardrails)* |
| 128 | Developer Tools | API Request Builder | `api-request-builder` | Phase 29 | **Available** *(Browser HTTP client; GET/POST/PUT/PATCH/DELETE/HEAD; CORS applies; 30s timeout; 1 MB request/2 MB response limits)* |

| 129 | Image Tools | Photo Collage Maker | `photo-collage-maker` | Phase 30 | **Available** |
| 130 | Image Tools | Social Media Post Maker | `social-media-post-maker` | Phase 30 | **Available** |
| 131 | Image Tools | YouTube Thumbnail Maker | `youtube-thumbnail-maker` | Phase 30 | **Available** |
