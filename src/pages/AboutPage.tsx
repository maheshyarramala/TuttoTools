import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { SeoHead } from '../components/seo/SeoHead';
import { Breadcrumbs } from '../components/ui/Breadcrumbs';
import { TOTAL_CATEGORIES_COUNT, TOTAL_TOOLS_COUNT } from '../registry/toolRegistry';
import {
  buildBreadcrumbListSchema,
  buildOrganizationSchema,
  resolveSiteOrigin,
} from '../services/seo/structuredData';

const ROADMAP_PHASES = [
  { phase: 'Phase 1–2', title: 'Platform Foundation & Tool Engine', status: 'Completed', detail: 'Branding, design system, light/dark themes, search, routing, SEO, binary file validation, ZIP downloads, Blob URL cleanup, and Web Worker pipeline.' },
  { phase: 'Phase 3–4', title: 'PDF & Image Suites', status: 'Completed', detail: 'Browser-local PDF manipulation (pdf-lib, PDF.js, JSZip) and canvas/WASM image processing including compression, resizing, cropping, conversion, filters, EXIF, and local background removal.' },
  { phase: 'Phase 5–6', title: 'Developer & Data Suites', status: 'Completed', detail: '15 developer utilities (JSON, XML, HTML, CSS, JS, SQL, Worker-safe Regex, JWT, YAML, Markdown, Diff) and CSV/Excel spreadsheet tools with formula-injection protection.' },
  { phase: 'Phase 7–9', title: 'Business, Calculators, Text, Design, QR, Media & Security', status: 'Completed', detail: 'Commercial document & PDF generators, decimal-safe financial calculators, Unicode text tools, WCAG design generators, QR/Barcode tools, Web Audio/Canvas media utilities, and Web Crypto security tools.' },
  { phase: 'Phase 10–12', title: 'Advanced PDF, Photo Editor & Media Studios', status: 'Completed', detail: 'Browser-local OCR, PDF annotations/redaction/comparison, layered Photo Editor Studio, and worker-based Media Studio for audio/video conversion, trimming, merging, and GIF export.' },
  { phase: 'Phase 13–17', title: 'Document, Data & SEO Studios', status: 'Completed', detail: 'Document Studio with Markdown, DOCX & PDF export, Advanced Data Studio (profiling, pivots, SQLite, JSON/XML trees), Website SEO Studio, and PDF Redaction Studio.' },
  { phase: 'Phase 18', title: 'Pro Photo Editor, Meme Maker & Office Converters', status: 'Completed', detail: 'Upgraded Photo Editor with masks & batch processing, Telugu + English Photo & Video Meme Maker, plus Excel-to-Word, Excel/CSV-to-JSON/HTML, Word/Images-to-PDF, and PDF-to-Word/Text converters.' },
];

export function AboutPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
      <SeoHead
        title="About TuttoTools — All Tools. One Destination."
        description={`Learn about TuttoTools's ${TOTAL_TOOLS_COUNT} genuinely functional, free, browser-based utilities with no accounts or paywalls.`}
        canonicalPath="/about"
        structuredData={[
          buildOrganizationSchema(resolveSiteOrigin()),
          buildBreadcrumbListSchema(resolveSiteOrigin(), [
            { label: 'Home', to: '/' },
            { label: 'About', to: '/about' },
          ]),
        ]}
      />

      <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: 'About' }]} />

      <h1 className="font-display text-3xl font-extrabold tracking-tight text-slate-950 sm:text-4xl dark:text-white">
        About TuttoTools
      </h1>
      <p className="mt-2 text-sm font-semibold text-blue-700 dark:text-blue-400">
        All Tools. One Destination. · Create · Convert · Edit · Simplify
      </p>
      <p className="mt-4 text-base leading-relaxed text-slate-600 dark:text-slate-300">
        TuttoTools is an independent, free online tools platform built around a simple premise:
        everyday digital work should not require subscriptions, mandatory accounts, intrusive file
        uploads, or cluttered websites.
      </p>

      <div className="mt-10 grid grid-cols-1 gap-6 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0D172E]/80">
          <p className="font-display text-2xl font-bold text-blue-700 tabular-nums dark:text-blue-400">
            {TOTAL_TOOLS_COUNT}
          </p>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Available everyday tools across {TOTAL_CATEGORIES_COUNT} categories
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0D172E]/80">
          <p className="font-display text-2xl font-bold text-blue-700 tabular-nums dark:text-blue-400">
            100% Free
          </p>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Zero paywalls, zero trials, no registration required
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0D172E]/80">
          <p className="font-display text-2xl font-bold text-blue-700 tabular-nums dark:text-blue-400">
            Browser-First
          </p>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Files stay on your device whenever technically possible
          </p>
        </div>
      </div>

      <section className="mt-12">
        <h2 className="font-display text-2xl font-bold text-slate-950 dark:text-white">
          Our Engineering Principles
        </h2>
        <div className="mt-4 space-y-4 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
          <p>
            <strong className="font-semibold text-slate-900 dark:text-slate-100">
              Genuine functionality only.
            </strong>{' '}
            Every tool listed in TuttoTools runs real, browser-local processing with verifiable
            outputs — never placeholder screens, fake progress bars, or unimplemented stubs.
          </p>
          <p>
            <strong className="font-semibold text-slate-900 dark:text-slate-100">
              Honest technical disclosures.
            </strong>{' '}
            When browser capabilities have natural limits—such as codec support in media tools,
            manual exchange rates in currency math, or local vs. AI background removal—TuttoTools
            states those limits plainly.
          </p>
          <p>
            <strong className="font-semibold text-slate-900 dark:text-slate-100">
              Sustainable, low-overhead architecture.
            </strong>{' '}
            By running computations directly in modern browsers using Web APIs and Web Workers,
            TuttoTools avoids costly server infrastructure so tools stay permanently free.
          </p>
        </div>
      </section>

      <section className="mt-12 rounded-2xl border border-slate-200 bg-slate-50 p-6 dark:border-slate-800 dark:bg-[#0D172E]/70">
        <h2 className="font-display text-2xl font-bold text-slate-950 dark:text-white">
          Created & Developed by
        </h2>
        <p className="mt-3 text-base font-semibold text-slate-900 dark:text-slate-100">
          Mahesh Yarramala
        </p>
        <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
          TuttoTools is an independent project created to make useful everyday digital tools
          accessible in one simple, privacy-conscious place.
        </p>
        <div className="mt-4 flex flex-wrap gap-3 text-sm font-semibold">
          <a
            href="https://www.instagram.com/mahesh.yarramala/"
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-11 items-center rounded-lg border border-slate-300 px-4 text-slate-700 transition-colors hover:border-blue-500 hover:text-blue-700 dark:border-slate-700 dark:text-slate-200 dark:hover:text-blue-400"
          >
            Instagram · @mahesh.yarramala
          </a>
          <a
            href="https://www.facebook.com/maheshbabuyarramala"
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-11 items-center rounded-lg border border-slate-300 px-4 text-slate-700 transition-colors hover:border-blue-500 hover:text-blue-700 dark:border-slate-700 dark:text-slate-200 dark:hover:text-blue-400"
          >
            Facebook · Mahesh Yarramala
          </a>
        </div>
      </section>

      <section className="mt-12 border-t border-slate-200 pt-10 dark:border-slate-800">
        <h2 className="font-display text-2xl font-bold text-slate-950 dark:text-white">
          Phased Development Roadmap
        </h2>
        <div className="mt-6 divide-y divide-slate-200 border-y border-slate-200 dark:divide-slate-800 dark:border-slate-800">
          {ROADMAP_PHASES.map((item) => (
            <div
              key={item.phase}
              className="flex flex-col gap-1 py-4 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6"
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  <span className="font-mono text-blue-700 dark:text-blue-400">{item.phase}</span>
                  <span className="mx-2 text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
                  {item.title}
                </p>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{item.detail}</p>
              </div>
              <span className="shrink-0 text-xs font-medium text-slate-500 dark:text-slate-400">
                {item.status}
              </span>
            </div>
          ))}
        </div>
      </section>

      <div className="mt-10">
        <Link
          to="/tools"
          className="inline-flex h-11 items-center gap-2 rounded-lg bg-blue-600 px-6 text-sm font-semibold text-white transition-colors hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500"
        >
          Explore the Tool Directory
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}
